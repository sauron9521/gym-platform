import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { PrismaModule, PrismaService } from '../../../src/infra/database/index.js';
import { TrainingProgramAssignmentRepository } from '../../../src/core/training-programs/repositories/training-program-assignment.repository.js';
import {
  assignmentFullReadWhere,
  assignmentParticipantWhere,
} from '../../../src/core/training-programs/policies/training-program-assignment-read.policy.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('TrainingProgramAssignmentRepository eligibility (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let repository: TrainingProgramAssignmentRepository;

  let trainerId: string;
  let athleteId: string;
  let reviewerId: string;
  let relationshipId: string;
  let programId: string;
  let versionId: string;
  let exerciseId: string;

  const createAssignment = () =>
    repository.createAssignmentForActiveRelationship({
      programId,
      versionId,
      trainerAthleteId: relationshipId,
      trainerId,
      athleteId,
    });

  beforeAll(async () => {
    useTestDatabase();

    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule],
      providers: [TrainingProgramAssignmentRepository],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    repository = app.get(TrainingProgramAssignmentRepository);

    const suffix = randomUUID();
    const trainer = await prisma.user.create({
      data: {
        email: `assignment-state-trainer-${suffix}@example.com`,
        passwordHash: 'test-password-hash',
        role: 'TRAINER',
      },
      select: { id: true },
    });
    trainerId = trainer.id;

    const athlete = await prisma.user.create({
      data: {
        email: `assignment-state-athlete-${suffix}@example.com`,
        passwordHash: 'test-password-hash',
        role: 'ATHLETE',
      },
      select: { id: true },
    });
    athleteId = athlete.id;

    const reviewer = await prisma.user.create({
      data: {
        email: `assignment-state-reviewer-${suffix}@example.com`,
        passwordHash: 'test-password-hash',
        role: 'ADMIN',
      },
      select: { id: true },
    });
    reviewerId = reviewer.id;

    const relationship = await prisma.trainerAthleteRelationship.create({
      data: {
        trainerId,
        athleteId,
        initiatedById: trainerId,
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    relationshipId = relationship.id;

    const exercise = await prisma.exercise.create({
      data: {
        name: 'Assignment source availability regression',
        source: 'GLOBAL',
        exerciseType: 'STRENGTH',
      },
      select: { id: true },
    });
    exerciseId = exercise.id;
  }, 20_000);

  beforeEach(async () => {
    const program = await prisma.trainingProgram.create({
      data: {
        trainerId,
        status: 'PUBLISHED',
        versions: {
          create: {
            title: 'Published Program',
            version: 1,
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
        },
      },
      select: {
        id: true,
        versions: { select: { id: true } },
      },
    });
    programId = program.id;
    versionId = program.versions[0]!.id;

    await prisma.trainingProgramWorkout.create({
      data: {
        versionId,
        weekNumber: 1,
        dayNumber: 1,
        title: 'Published program with a real source',
        exercises: {
          create: [
            {
              exerciseId,
              exerciseNameSnapshot: 'Assignment source availability regression',
              exerciseTypeSnapshot: 'STRENGTH',
              sortOrder: 0,
              sets: {
                create: { setNumber: 1, plannedReps: 8 },
              },
            },
          ],
        },
      },
    });
  });

  afterEach(async () => {
    await prisma.trainingProgramAssignment.deleteMany({
      where: { versionId },
    });
    await prisma.trainingProgramVersion.deleteMany({
      where: { programId },
    });
    await prisma.trainingProgram.delete({ where: { id: programId } });
    await prisma.exercise.update({
      where: { id: exerciseId },
      data: { isArchived: false },
    });
  });

  afterAll(async () => {
    if (exerciseId) {
      await prisma.exercise.delete({ where: { id: exerciseId } });
    }
    if (relationshipId) {
      await prisma.trainerAthleteRelationship.delete({
        where: { id: relationshipId },
      });
    }
    if (athleteId) {
      await prisma.user.delete({ where: { id: athleteId } });
    }
    if (trainerId) {
      await prisma.user.delete({ where: { id: trainerId } });
    }
    if (reviewerId) {
      await prisma.user.delete({ where: { id: reviewerId } });
    }
    await app?.close();
  }, 20_000);

  it('completes a TRAINER-role account own athlete assignment and locks current account state', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();

    await prisma.user.update({ where: { id: athleteId }, data: { role: 'TRAINER' } });
    try {
      const result = await repository.completeAssignmentIfNoUnfinishedWorkouts({
        assignmentId: assignment!.id,
        athleteId,
        completedAt: new Date(),
      });
      expect(result.status).toBe('COMPLETED');
      expect(
        await prisma.trainingProgramAssignment.findUnique({
          where: { id: assignment!.id },
          select: { status: true },
        }),
      ).toMatchObject({ status: 'COMPLETED' });
    } finally {
      await prisma.user.update({ where: { id: athleteId }, data: { role: 'ATHLETE' } });
    }
  });

  it('does not complete a stale ATHLETE session after its account becomes admin', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();
    await prisma.user.update({ where: { id: athleteId }, data: { role: 'ADMIN' } });

    try {
      const result = await repository.completeAssignmentIfNoUnfinishedWorkouts({
        assignmentId: assignment!.id,
        athleteId,
        completedAt: new Date(),
      });
      expect(result.status).toBe('NOT_ACTIVE');
      expect(
        await prisma.trainingProgramAssignment.findUnique({
          where: { id: assignment!.id },
          select: { status: true },
        }),
      ).toMatchObject({ status: 'ACTIVE' });
    } finally {
      await prisma.user.update({ where: { id: athleteId }, data: { role: 'ATHLETE' } });
    }
  });

  it('preserves an active assignment when athlete suspension commits before completion', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();
    const assignmentId = assignment!.id;
    let completion:
      ReturnType<typeof repository.completeAssignmentIfNoUnfinishedWorkouts> | undefined;
    try {
      await prisma.$transaction(
        async (tx) => {
          await tx.user.update({ where: { id: athleteId }, data: { status: 'SUSPENDED' } });
          const [holder] = await tx.$queryRaw<Array<{ pid: number }>>`
            SELECT pg_backend_pid()::integer AS pid
          `;

          completion = repository.completeAssignmentIfNoUnfinishedWorkouts({
            assignmentId,
            athleteId,
            completedAt: new Date(),
          });
          void completion.catch(() => undefined);
          // Observe the database lock wait before allowing the suspension to commit.
          let blocked = false;
          for (let attempt = 0; attempt < 60; attempt++) {
            const [state] = await prisma.$queryRaw<Array<{ blocked: boolean }>>`
              SELECT EXISTS (
                SELECT 1 FROM pg_stat_activity
                WHERE datname = current_database()
                  AND ${holder!.pid} = ANY(pg_blocking_pids(pid))
              ) AS blocked
            `;
            if (state?.blocked) {
              blocked = true;
              break;
            }
            await new Promise<void>((resolve) => setTimeout(resolve, 50));
          }
          expect(blocked).toBe(true);
        },
        { timeout: 15_000 },
      );

      await expect(completion).resolves.toEqual({ status: 'NOT_ACTIVE' });
      expect(
        await prisma.trainingProgramAssignment.findUniqueOrThrow({
          where: { id: assignmentId },
          select: { status: true, completedAt: true },
        }),
      ).toEqual({ status: 'ACTIVE', completedAt: null });
    } finally {
      if (completion) await completion.catch(() => undefined);
      await prisma.user.update({ where: { id: athleteId }, data: { status: 'ACTIVE' } });
    }
  }, 20_000);

  it('allows only one concurrent completion and retains the winning timestamp', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();

    const assignmentId = assignment!.id;
    const timestamps = [new Date('2026-01-01T10:00:00Z'), new Date('2026-01-01T10:01:00Z')];
    const results = await Promise.all(
      timestamps.map((completedAt) =>
        repository.completeAssignmentIfNoUnfinishedWorkouts({
          assignmentId,
          athleteId,
          completedAt,
        }),
      ),
    );

    expect(results.map((result) => result.status).sort()).toEqual(['COMPLETED', 'NOT_ACTIVE']);
    const winner = results.findIndex((result) => result.status === 'COMPLETED');
    const saved = await prisma.trainingProgramAssignment.findUniqueOrThrow({
      where: { id: assignmentId },
      select: { status: true, completedAt: true },
    });
    expect(saved).toEqual({ status: 'COMPLETED', completedAt: timestamps[winner] });

    const replay = await repository.completeAssignmentIfNoUnfinishedWorkouts({
      assignmentId,
      athleteId,
      completedAt: new Date('2026-01-01T10:02:00Z'),
    });
    expect(replay).toEqual({ status: 'NOT_ACTIVE' });
    expect(
      await prisma.trainingProgramAssignment.findUniqueOrThrow({
        where: { id: assignmentId },
        select: { status: true, completedAt: true },
      }),
    ).toEqual(saved);
  });

  it('allows a newly approved ATHLETE-role trainer to cancel a current assignment', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();

    await prisma.user.update({ where: { id: trainerId }, data: { role: 'ATHLETE' } });
    await prisma.trainerProfile.create({
      data: { userId: trainerId, isActive: true, approvedAt: new Date(), approvedById: reviewerId },
    });

    try {
      const cancelled = await repository.cancelAssignmentIfTrainerEligible({
        assignmentId: assignment!.id,
        trainerId,
        endedAt: new Date(),
        reason: 'Changed training goals',
      });
      expect(cancelled).toMatchObject({ status: 'CANCELLED', endReason: 'Changed training goals' });
      expect(
        await prisma.trainingProgramAssignment.findUnique({
          where: { id: assignment!.id },
          select: { status: true },
        }),
      ).toMatchObject({ status: 'CANCELLED' });
    } finally {
      await prisma.trainerProfile.deleteMany({ where: { userId: trainerId } });
      await prisma.user.update({ where: { id: trainerId }, data: { role: 'TRAINER' } });
    }
  });

  it('allows only one concurrent cancellation and preserves the winning metadata', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();

    const assignmentId = assignment!.id;
    const requests = [
      { endedAt: new Date('2026-01-01T10:00:00Z'), reason: 'First request' },
      { endedAt: new Date('2026-01-01T10:01:00Z'), reason: 'Second request' },
    ];
    const results = await Promise.all(
      requests.map((request) =>
        repository.cancelAssignmentIfTrainerEligible({ assignmentId, trainerId, ...request }),
      ),
    );

    expect(results.filter((result) => result !== null)).toHaveLength(1);
    expect(results.filter((result) => result === null)).toHaveLength(1);
    const winner = requests[results.findIndex((result) => result !== null)]!;
    const saved = await prisma.trainingProgramAssignment.findUniqueOrThrow({
      where: { id: assignmentId },
      select: { status: true, endedAt: true, endedById: true, endReason: true },
    });
    expect(saved).toEqual({
      status: 'CANCELLED',
      endedAt: winner.endedAt,
      endedById: trainerId,
      endReason: winner.reason,
    });

    const replay = await repository.cancelAssignmentIfTrainerEligible({
      assignmentId,
      trainerId,
      endedAt: new Date('2026-01-01T10:02:00Z'),
      reason: 'Repeated request',
    });
    expect(replay).toBeNull();
    expect(
      await prisma.trainingProgramAssignment.findUniqueOrThrow({
        where: { id: assignmentId },
        select: { status: true, endedAt: true, endedById: true, endReason: true },
      }),
    ).toEqual(saved);
  });

  it('refuses cancellation after trainer revocation, even for the old TRAINER role', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();

    await prisma.trainerProfile.create({
      data: { userId: trainerId, isActive: true, approvedAt: new Date(), approvedById: reviewerId },
    });

    try {
      await prisma.trainerProfile.update({
        where: { userId: trainerId },
        data: { isActive: false, revokedAt: new Date(), revokedById: reviewerId },
      });
      const cancelled = await repository.cancelAssignmentIfTrainerEligible({
        assignmentId: assignment!.id,
        trainerId,
        endedAt: new Date(),
        reason: null,
      });
      expect(cancelled).toBeNull();
      expect(
        await prisma.trainingProgramAssignment.findUnique({
          where: { id: assignment!.id },
          select: { status: true },
        }),
      ).toMatchObject({ status: 'ACTIVE' });
    } finally {
      await prisma.trainerProfile.deleteMany({ where: { userId: trainerId } });
    }
  });

  it('does not cancel an ended trainer-athlete collaboration', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();
    await prisma.trainerAthleteRelationship.update({
      where: { id: relationshipId },
      data: { status: 'TERMINATED' },
    });

    try {
      const result = await repository.cancelAssignmentIfTrainerEligible({
        assignmentId: assignment!.id,
        trainerId,
        endedAt: new Date(),
        reason: 'Too late',
      });
      expect(result).toBeNull();
      expect(
        await prisma.trainingProgramAssignment.findUnique({
          where: { id: assignment!.id },
          select: { status: true },
        }),
      ).toMatchObject({ status: 'ACTIVE' });
    } finally {
      await prisma.trainerAthleteRelationship.update({
        where: { id: relationshipId },
        data: { status: 'ACTIVE' },
      });
    }
  });

  it('creates an assignment when relationship, version and program are eligible', async () => {
    const assignment = await createAssignment();

    expect(assignment).toMatchObject({
      versionId,
      athleteId,
      trainerAthleteId: relationshipId,
      assignedById: trainerId,
      status: 'ACTIVE',
    });

    expect(
      await prisma.trainingProgramAssignment.count({
        where: { versionId, athleteId },
      }),
    ).toBe(1);
  });

  it('supports approved ATHLETE-role trainers and blocks revoked TrainerProfiles at write time', async () => {
    await prisma.user.update({
      where: { id: trainerId },
      data: { role: 'ATHLETE' },
    });
    await prisma.trainerProfile.create({
      data: {
        userId: trainerId,
        isActive: true,
        approvedAt: new Date(),
        approvedById: reviewerId,
      },
    });

    try {
      const authorized = await createAssignment();
      expect(authorized).toMatchObject({ assignedById: trainerId, athleteId });

      await prisma.trainingProgramAssignment.delete({
        where: { id: authorized!.id },
      });

      await prisma.trainerProfile.update({
        where: { userId: trainerId },
        data: { isActive: false, revokedAt: new Date(), revokedById: reviewerId },
      });

      expect(await createAssignment()).toBeNull();
      expect(await prisma.trainingProgramAssignment.count({ where: { versionId } })).toBe(0);
    } finally {
      await prisma.trainerProfile.deleteMany({ where: { userId: trainerId } });
      await prisma.user.update({
        where: { id: trainerId },
        data: { role: 'TRAINER' },
      });
    }
  });

  it.each(['trainer', 'athlete'] as const)('rejects creation for a suspended %s', async (role) => {
    const id = role === 'trainer' ? trainerId : athleteId;
    await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
    try {
      expect(await createAssignment()).toBeNull();
      expect(await prisma.trainingProgramAssignment.count({ where: { versionId } })).toBe(0);
    } finally {
      await prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } });
    }
  });

  it('preserves an active assignment when the cancelling Trainer is suspended', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();
    await prisma.user.update({ where: { id: trainerId }, data: { status: 'SUSPENDED' } });
    try {
      await expect(
        repository.cancelAssignmentIfTrainerEligible({
          assignmentId: assignment!.id,
          trainerId,
          endedAt: new Date(),
          reason: 'Reassigned',
        }),
      ).resolves.toBeNull();
      expect(
        await prisma.trainingProgramAssignment.findUniqueOrThrow({ where: { id: assignment!.id } }),
      ).toMatchObject({ status: 'ACTIVE', endedAt: null, endedById: null, endReason: null });
    } finally {
      await prisma.user.update({ where: { id: trainerId }, data: { status: 'ACTIVE' } });
    }
  });

  it('denies assignment writes for an athlete promoted to admin', async () => {
    await prisma.user.update({
      where: { id: athleteId },
      data: { role: 'ADMIN' },
    });
    try {
      expect(await createAssignment()).toBeNull();
      expect(await prisma.trainingProgramAssignment.count({ where: { versionId } })).toBe(0);
    } finally {
      await prisma.user.update({
        where: { id: athleteId },
        data: { role: 'ATHLETE' },
      });
    }
  });

  it('serializes assignment creation against a concurrent trainer approval revocation', async () => {
    await prisma.trainerProfile.create({
      data: {
        userId: trainerId,
        isActive: true,
        approvedAt: new Date(),
        approvedById: reviewerId,
      },
    });

    let creation:
      | ReturnType<TrainingProgramAssignmentRepository['createAssignmentForActiveRelationship']>
      | undefined;
    let blocked = false;

    try {
      await prisma.$transaction(
        async (tx) => {
          const [holder] = await tx.$queryRaw<Array<{ pid: number }>>`
            SELECT pg_backend_pid()::integer AS pid
            FROM "trainer_profiles"
            WHERE "user_id" = ${trainerId}
            FOR UPDATE
          `;
          expect(holder).toBeDefined();

          creation = createAssignment();

          for (let attempt = 0; attempt < 60; attempt++) {
            const [state] = await prisma.$queryRaw<Array<{ is_blocked: boolean }>>`
              SELECT EXISTS (
                SELECT 1 FROM pg_stat_activity AS activity
                WHERE activity.datname = current_database()
                  AND ${holder!.pid} = ANY(pg_blocking_pids(activity.pid))
              ) AS is_blocked
            `;
            if (state?.is_blocked) {
              blocked = true;
              break;
            }
            await new Promise<void>((resolve) => setTimeout(resolve, 50));
          }

          expect(blocked).toBe(true);
          await tx.trainerProfile.update({
            where: { userId: trainerId },
            data: { isActive: false, revokedAt: new Date(), revokedById: reviewerId },
          });
        },
        { timeout: 15_000 },
      );

      expect(await creation).toBeNull();
      expect(await prisma.trainingProgramAssignment.count({ where: { versionId } })).toBe(0);
    } finally {
      if (creation) await creation.catch(() => undefined);
      await prisma.trainerProfile.deleteMany({ where: { userId: trainerId } });
    }
  }, 25_000);

  it.each(['athlete', 'trainer'] as const)(
    'excludes a suspended %s from full and historical assignment reads',
    async (side) => {
      const assignment = await createAssignment();
      expect(assignment).not.toBeNull();
      const assignmentId = assignment!.id;
      const actorId = side === 'trainer' ? trainerId : athleteId;
      const otherId = side === 'trainer' ? athleteId : trainerId;
      const historyWhere = assignmentParticipantWhere(actorId);
      const fullWhere = assignmentFullReadWhere(actorId);

      await prisma.user.update({ where: { id: actorId }, data: { status: 'SUSPENDED' } });
      try {
        const page = await repository.findManyAssignmentsForParticipant(
          { where: historyWhere, skip: 0, take: 10 },
          actorId,
        );
        expect(page.data).toHaveLength(0);
        expect(page.meta.total).toBe(0);
        expect(await repository.findAssignmentDetailsById(assignmentId, fullWhere)).toBeNull();
        expect(
          await repository.findRestrictedAssignmentById(assignmentId, historyWhere),
        ).toBeNull();
        const otherView = await repository.findAssignmentDetailsById(
          assignmentId,
          assignmentFullReadWhere(otherId),
        );
        expect(otherView?.id).toBe(assignmentId);
      } finally {
        await prisma.user.update({ where: { id: actorId }, data: { status: 'ACTIVE' } });
      }
    },
  );

  it('redacts active trainer assignment contacts after approval revocation', async () => {
    const reviewer = await prisma.user.create({
      data: {
        email: `assignment-read-reviewer-${randomUUID()}@example.com`,
        passwordHash: 'test-password-hash',
        role: 'ADMIN',
      },
    });
    let profileCreated = false;

    try {
      await prisma.trainerProfile.create({
        data: {
          userId: trainerId,
          isActive: true,
          approvedAt: new Date(),
          approvedById: reviewer.id,
        },
      });
      profileCreated = true;

      const assignment = await createAssignment();
      expect(assignment).not.toBeNull();

      const listBefore = await repository.findManyAssignmentsForParticipant(
        { where: assignmentParticipantWhere(trainerId), skip: 0, take: 10 },
        trainerId,
      );
      expect(listBefore.data).toHaveLength(1);
      expect(listBefore.data[0]?.athlete).toHaveProperty('email');

      await prisma.trainerProfile.update({
        where: { userId: trainerId },
        data: { isActive: false, revokedAt: new Date(), revokedById: reviewer.id },
      });

      const listAfter = await repository.findManyAssignmentsForParticipant(
        { where: assignmentParticipantWhere(trainerId), skip: 0, take: 10 },
        trainerId,
      );
      expect(listAfter.data).toHaveLength(1);
      expect(listAfter.data[0]?.athlete).not.toHaveProperty('email');

      const full = await repository.findAssignmentById(
        assignment!.id,
        assignmentFullReadWhere(trainerId),
      );
      expect(full).toBeNull();

      const restricted = await repository.findRestrictedAssignmentById(
        assignment!.id,
        assignmentParticipantWhere(trainerId),
      );
      expect(restricted?.athlete).not.toHaveProperty('email');
      expect(restricted?.status).toBe('ACTIVE');
    } finally {
      if (profileCreated) {
        await prisma.trainerProfile.delete({ where: { userId: trainerId } });
      }
      await prisma.user.delete({ where: { id: reviewer.id } });
    }
  });

  it('keeps full own-athlete history when the user also has trainer capability', async () => {
    const assignment = await createAssignment();
    expect(assignment).not.toBeNull();

    await prisma.user.update({ where: { id: athleteId }, data: { role: 'TRAINER' } });

    try {
      await prisma.trainingProgramAssignment.update({
        where: { id: assignment!.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      const history = await repository.findManyAssignmentsForParticipant(
        { where: assignmentParticipantWhere(athleteId), skip: 0, take: 10 },
        athleteId,
      );
      expect(history.data).toHaveLength(1);
      expect(history.data[0]?.athlete).toHaveProperty('email');

      const full = await repository.findAssignmentDetailsById(
        assignment!.id,
        assignmentFullReadWhere(athleteId),
      );
      expect(full?.athlete).toHaveProperty('email');
    } finally {
      await prisma.user.update({ where: { id: athleteId }, data: { role: 'ATHLETE' } });
    }
  });

  it('rejects an unpublished version without inserting an assignment', async () => {
    await prisma.trainingProgramVersion.update({
      where: { id: versionId },
      data: { status: 'DRAFT', publishedAt: null },
    });

    expect(await createAssignment()).toBeNull();
    expect(
      await prisma.trainingProgramAssignment.count({
        where: { versionId },
      }),
    ).toBe(0);
  });

  it('rejects an archived program without inserting an assignment', async () => {
    await prisma.trainingProgram.update({
      where: { id: programId },
      data: { status: 'ARCHIVED' },
    });

    expect(await createAssignment()).toBeNull();
    expect(
      await prisma.trainingProgramAssignment.count({
        where: { versionId },
      }),
    ).toBe(0);
  });

  it('rejects a version belonging to a different program', async () => {
    const other = await prisma.trainingProgram.create({
      data: {
        trainerId,
        status: 'PUBLISHED',
        versions: {
          create: {
            version: 1,
            title: 'Different Program',
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
        },
      },
      select: { id: true, versions: { select: { id: true } } },
    });
    try {
      const assignment = await repository.createAssignmentForActiveRelationship({
        programId,
        versionId: other.versions[0]!.id,
        trainerAthleteId: relationshipId,
        trainerId,
        athleteId,
      });
      expect(assignment).toBeNull();
    } finally {
      await prisma.trainingProgramVersion.deleteMany({
        where: { programId: other.id },
      });
      await prisma.trainingProgram.delete({ where: { id: other.id } });
    }
  });

  it('rejects assignment when a previously published exercise is now archived', async () => {
    await prisma.exercise.update({
      where: { id: exerciseId },
      data: { isArchived: true },
    });

    expect(await createAssignment()).toBeNull();
    expect(
      await prisma.trainingProgramAssignment.count({
        where: { versionId, athleteId },
      }),
    ).toBe(0);

    // Neither the published version nor its historical exercise snapshot is
    // changed simply because the source became unavailable.
    const version = await prisma.trainingProgramVersion.findUniqueOrThrow({
      where: { id: versionId },
      select: {
        status: true,
        workouts: {
          select: {
            exercises: {
              select: { exerciseId: true, exerciseNameSnapshot: true },
            },
          },
        },
      },
    });
    expect(version.status).toBe('PUBLISHED');
    expect(version.workouts[0]?.exercises[0]).toEqual({
      exerciseId,
      exerciseNameSnapshot: 'Assignment source availability regression',
    });
  });

  it('waits on an archiving exercise before creating a new assignment', async () => {
    let creation:
      | ReturnType<TrainingProgramAssignmentRepository['createAssignmentForActiveRelationship']>
      | undefined;
    let blocked = false;

    await prisma.$transaction(
      async (tx) => {
        const [holder] = await tx.$queryRaw<Array<{ pid: number }>>`
        SELECT pg_backend_pid()::integer AS pid
        FROM "exercises"
        WHERE "id" = ${exerciseId}
        FOR UPDATE
      `;
        expect(holder).toBeDefined();

        creation = createAssignment();

        for (let attempt = 0; attempt < 60; attempt++) {
          const [state] = await prisma.$queryRaw<Array<{ is_blocked: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity AS activity
            WHERE activity.datname = current_database()
              AND ${holder!.pid} = ANY(pg_blocking_pids(activity.pid))
          ) AS is_blocked
        `;
          if (state?.is_blocked) {
            blocked = true;
            break;
          }
          await new Promise<void>((resolve) => setTimeout(resolve, 50));
        }

        await tx.exercise.update({
          where: { id: exerciseId },
          data: { isArchived: true },
        });
      },
      { timeout: 15_000 },
    );

    expect(blocked).toBe(true);
    expect(await creation).toBeNull();
    expect(
      await prisma.trainingProgramAssignment.count({
        where: { versionId, athleteId },
      }),
    ).toBe(0);
  }, 20_000);

  it('serializes creation with a concurrent program archive', async () => {
    let creation:
      | ReturnType<TrainingProgramAssignmentRepository['createAssignmentForActiveRelationship']>
      | undefined;
    let blocked = false;

    await prisma.$transaction(
      async (tx) => {
        const [holder] = await tx.$queryRaw<Array<{ pid: number }>>`
          SELECT pg_backend_pid()::integer AS pid
          FROM "training_programs"
          WHERE "id" = ${programId}
          FOR UPDATE
        `;
        expect(holder).toBeDefined();

        creation = createAssignment();

        // Wait until the second connection reaches the program row lock.
        for (let attempt = 0; attempt < 60; attempt++) {
          const [state] = await prisma.$queryRaw<Array<{ is_blocked: boolean }>>`
            SELECT EXISTS (
              SELECT 1
              FROM pg_stat_activity AS activity
              WHERE activity.datname = current_database()
                AND ${holder!.pid} = ANY(
                  pg_blocking_pids(activity.pid)
                )
            ) AS is_blocked
          `;

          if (state?.is_blocked) {
            blocked = true;
            break;
          }
          await new Promise<void>((resolve) => setTimeout(resolve, 50));
        }

        expect(blocked).toBe(true);

        await tx.trainingProgram.update({
          where: { id: programId },
          data: { status: 'ARCHIVED' },
        });
      },
      { timeout: 15_000 },
    );

    expect(await creation).toBeNull();
    expect(
      await prisma.trainingProgramAssignment.count({
        where: { versionId },
      }),
    ).toBe(0);
  }, 25_000);
});
