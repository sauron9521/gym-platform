import type { Prisma } from '#prisma/client';

const activeParticipant = {
  deletedAt: null,
  status: 'ACTIVE',
  role: { not: 'ADMIN' },
} satisfies Prisma.UserWhereInput;

const activeTrainer = {
  ...activeParticipant,
  OR: [
    { trainerProfile: { is: { isActive: true } } },
    { role: 'TRAINER' as const, trainerProfile: { is: null } },
  ],
} satisfies Prisma.UserWhereInput;

/** A revoked but active Trainer retains restricted cleanup/history access. */
export function trainerRelationshipReadWhere(
  actorId: string,
  requireTrainerCapability = false,
): Prisma.TrainerAthleteRelationshipWhereInput {
  return {
    trainerId: actorId,
    trainer: { is: requireTrainerCapability ? activeTrainer : activeParticipant },
  };
}

export function participantRelationshipReadWhere(
  actorId: string,
): Prisma.TrainerAthleteRelationshipWhereInput {
  return {
    OR: [
      trainerRelationshipReadWhere(actorId),
      { athleteId: actorId, athlete: { is: activeParticipant } },
    ],
  };
}

/**
 * Full contact details are available to the current active athlete, or to
 * the still-authorized active trainer while the relationship remains open.
 * Repeat persisted capability checks in SQL after the service preflight.
 */
export function fullRelationshipReadWhere(
  actorId: string,
  hasTrainerCapability: boolean,
): Prisma.TrainerAthleteRelationshipWhereInput {
  const allowed: Prisma.TrainerAthleteRelationshipWhereInput[] = [
    { athleteId: actorId, athlete: { is: activeParticipant } },
  ];

  if (hasTrainerCapability) {
    allowed.push({
      ...trainerRelationshipReadWhere(actorId, true),
      status: { in: ['ACTIVE', 'PENDING'] },
    });
  }

  return { OR: allowed };
}

/** Dashboard metrics are restricted to live collaborations between eligible accounts. */
export function activeDashboardRelationshipWhere(
  trainerId: string,
): Prisma.TrainerAthleteRelationshipWhereInput {
  return {
    ...trainerRelationshipReadWhere(trainerId, true),
    status: 'ACTIVE',
    athlete: { is: activeParticipant },
  };
}

/** Exercise context grants depend on the current requesting participant.
 * Preserve the other participant's existing active-collaboration rights. */
export function athleteExerciseRelationshipWhere(
  athleteId: string,
): Prisma.TrainerAthleteRelationshipWhereInput {
  return { athleteId, status: 'ACTIVE', athlete: { is: activeParticipant } };
}
