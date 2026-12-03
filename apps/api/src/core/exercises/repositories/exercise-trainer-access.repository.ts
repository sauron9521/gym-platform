import { Inject, Injectable } from '@nestjs/common';

import {
  ACCOUNT_CAPABILITIES_READER,
  type AccountCapabilitiesReader,
} from '#core/accounts/public-api';
import type { Prisma } from '#prisma/client';
import { PrismaService } from '#infra/database/index';

const activeOwner = {
  deletedAt: null,
  status: 'ACTIVE',
  role: { not: 'ADMIN' },
} satisfies Prisma.UserWhereInput;

function ownedExerciseWhere(exerciseId: string, athleteId: string): Prisma.ExerciseWhereInput {
  return {
    id: exerciseId,
    source: 'ATHLETE_CUSTOM',
    createdById: athleteId,
    isArchived: false,
    createdBy: { is: activeOwner },
  };
}

/** Do not wait on an account lock after acquiring resource locks.
 * Other exercise/workout writes may hold the account before the resource;
 * fail closed on contention rather than introducing a reverse-order wait.
 */
async function lockActiveOwner(tx: Prisma.TransactionClient, athleteId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "users"
    WHERE "id" = ${athleteId}
      AND "deleted_at" IS NULL AND "status" = 'ACTIVE' AND "role" <> 'ADMIN'
    FOR SHARE SKIP LOCKED
  `;
  return rows.length === 1;
}

/** Lock the recipient account against approval creation and current profile
 * against moderation. A skipped existing profile must never be interpreted
 * as a profile-less legacy Trainer.
 */
async function lockEligibleTrainer(
  tx: Prisma.TransactionClient,
  trainerId: string,
  accountCapabilities: AccountCapabilitiesReader,
): Promise<boolean> {
  const users = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "users"
    WHERE "id" = ${trainerId}
      AND "deleted_at" IS NULL AND "status" = 'ACTIVE' AND "role" <> 'ADMIN'
    FOR UPDATE SKIP LOCKED
  `;
  if (users.length !== 1) return false;
  const profiles = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "trainer_profiles"
    WHERE "user_id" = ${trainerId}
    FOR SHARE SKIP LOCKED
  `;
  const account = await tx.user.findUnique({
    where: { id: trainerId },
    select: { trainerProfile: { select: { id: true } } },
  });
  if (!account || (account.trainerProfile && profiles[0]?.id !== account.trainerProfile.id)) {
    return false;
  }
  // The contract reuses this transaction and the same already-held locks.
  return (await accountCapabilities.getAccountCapabilitiesForWrite(tx, trainerId)).trainer;
}

const exerciseTrainerAccessSelect = {
  id: true,
  exerciseId: true,
  trainerId: true,
  grantedAt: true,
  revokedAt: true,
} as const;

type ExerciseLockRow = {
  id: string;
  visibility: 'PRIVATE' | 'SELECTED_TRAINERS' | null;
};

export type GrantTrainerAccessResult =
  | { status: 'NOT_FOUND' }
  | { status: 'PRIVATE' }
  | { status: 'NO_ACTIVE_RELATIONSHIP' }
  | {
      status: 'GRANTED';
      grant: {
        id: string;
        exerciseId: string;
        trainerId: string;
        grantedAt: Date;
        revokedAt: Date | null;
      };
    };

@Injectable()
export class ExerciseTrainerAccessRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ACCOUNT_CAPABILITIES_READER)
    private readonly accountCapabilities: AccountCapabilitiesReader,
  ) {}

  /**
   * Lock the active relationship before the exercise, matching termination.
   * The relationship lock serializes termination and grant creation; the
   * exercise lock serializes concurrent visibility changes and archiving.
   */
  async grant(
    exerciseId: string,
    athleteId: string,
    trainerId: string,
  ): Promise<GrantTrainerAccessResult> {
    return this.prisma.$transaction(async (tx) => {
      // Always lock the relationship first, matching termination's lock order.
      // Taking the exercise lock first can deadlock with termination, which
      // locks the relationship before revoking exercise grants.
      const relationships = await tx.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM trainer_athletes
        WHERE athlete_id = ${athleteId}
          AND trainer_id = ${trainerId}
          AND status = 'ACTIVE'
        FOR UPDATE
      `;

      if (!relationships.length) {
        // Preserve 404 for unknown, foreign, or archived exercises without
        // taking an exercise lock in the opposite order.
        const owned = await tx.exercise.findFirst({
          where: ownedExerciseWhere(exerciseId, athleteId),
          select: { id: true, visibility: true },
        });
        if (!owned) return { status: 'NOT_FOUND' };
        if (owned.visibility !== 'SELECTED_TRAINERS') {
          return { status: 'PRIVATE' };
        }
        return { status: 'NO_ACTIVE_RELATIONSHIP' };
      }

      const exercises = await tx.$queryRaw<ExerciseLockRow[]>`
        SELECT id, visibility::text AS visibility
        FROM exercises
        WHERE id = ${exerciseId}
          AND created_by_id = ${athleteId}
          AND source = 'ATHLETE_CUSTOM'
          AND is_archived = FALSE
        FOR UPDATE
      `;

      const exercise = exercises[0];
      if (!exercise || !(await lockActiveOwner(tx, athleteId))) {
        return { status: 'NOT_FOUND' };
      }

      if (exercise.visibility !== 'SELECTED_TRAINERS') {
        return { status: 'PRIVATE' };
      }

      if (!(await lockEligibleTrainer(tx, trainerId, this.accountCapabilities))) {
        return { status: 'NO_ACTIVE_RELATIONSHIP' };
      }

      const grant = await tx.exerciseTrainerAccess.upsert({
        where: {
          exerciseId_trainerId: { exerciseId, trainerId },
        },
        create: { exerciseId, trainerId },
        update: { revokedAt: null, grantedAt: new Date() },
        select: exerciseTrainerAccessSelect,
      });

      return { status: 'GRANTED', grant };
    });
  }

  async list(exerciseId: string, athleteId: string) {
    const owned = await this.prisma.exercise.findFirst({
      where: ownedExerciseWhere(exerciseId, athleteId),
      select: { id: true },
    });

    if (!owned) {
      return null;
    }

    // Never show a stale grant from a terminated relationship.
    return this.prisma.exerciseTrainerAccess.findMany({
      where: {
        exerciseId,
        revokedAt: null,
        exercise: { is: ownedExerciseWhere(exerciseId, athleteId) },
        trainer: {
          trainerRelationships: {
            some: { athleteId, status: 'ACTIVE' },
          },
        },
      },
      select: exerciseTrainerAccessSelect,
      orderBy: [{ grantedAt: 'desc' }, { trainerId: 'asc' }],
    });
  }

  async revoke(exerciseId: string, athleteId: string, trainerId: string) {
    return this.prisma.$transaction(async (tx) => {
      const exercises = await tx.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM exercises
        WHERE id = ${exerciseId}
          AND created_by_id = ${athleteId}
          AND source = 'ATHLETE_CUSTOM'
          AND is_archived = FALSE
        FOR UPDATE
      `;

      if (!exercises.length || !(await lockActiveOwner(tx, athleteId))) {
        return false;
      }

      // Deleting an already revoked or absent grant is idempotent.
      await tx.exerciseTrainerAccess.updateMany({
        where: { exerciseId, trainerId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return true;
    });
  }
}
