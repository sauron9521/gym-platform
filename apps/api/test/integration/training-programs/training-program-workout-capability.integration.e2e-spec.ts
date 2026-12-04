import { randomUUID } from 'node:crypto';

import { ForbiddenException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { UsersRepository } from '../../../src/core/accounts/repositories/users.repository.js';
import { TrainingProgramWorkoutRepository } from '../../../src/core/training-programs/repositories/training-program-workout.repository.js';
import { TrainingProgramWorkoutService } from '../../../src/core/training-programs/services/training-program-workout.service.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Training program workout write capability (PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let repository: TrainingProgramWorkoutRepository;
  let service: TrainingProgramWorkoutService;
  let users: UsersRepository;
  const userIds: string[] = [];
  const programIds: string[] = [];
  const exerciseIds: string[] = [];

  async function fixture() {
    const trainer = await prisma.user.create({
      data: {
        email: 'program-workout-' + randomUUID() + '@example.test',
        passwordHash: 'fixture-hash',
        role: 'ATHLETE',
      },
    });
    userIds.push(trainer.id);
    await prisma.trainerProfile.create({
      data: {
        userId: trainer.id,
        isActive: true,
        approvedAt: new Date(),
        approvedById: trainer.id,
      },
    });
    const program = await prisma.trainingProgram.create({ data: { trainerId: trainer.id } });
    programIds.push(program.id);
    const version = await prisma.trainingProgramVersion.create({
      data: {
        programId: program.id,
        version: 1,
        title: 'Workout capability regression',
        durationWeeks: 1,
      },
    });
    const workout = await prisma.trainingProgramWorkout.create({
      data: { versionId: version.id, weekNumber: 1, dayNumber: 1, title: 'Test workout' },
    });
    const library = await prisma.exercise.create({
      data: { name: 'Workout capability reference', source: 'GLOBAL', exerciseType: 'STRENGTH' },
    });
    exerciseIds.push(library.id);
    const exercise = await prisma.trainingProgramExercise.create({
      data: {
        workoutId: workout.id,
        exerciseId: library.id,
        exerciseNameSnapshot: library.name,
        exerciseTypeSnapshot: 'STRENGTH',
        sortOrder: 0,
      },
    });
    const set = await prisma.trainingProgramSet.create({
      data: { programExerciseId: exercise.id, setNumber: 1, plannedReps: 8 },
    });
    return { trainer, program, version, workout, exercise, set };
  }

  beforeAll(async () => {
    useTestDatabase();
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    repository = app.get(TrainingProgramWorkoutRepository);
    service = app.get(TrainingProgramWorkoutService);
    users = app.get(UsersRepository);
  }, 30_000);

  afterAll(async () => {
    try {
      if (!prisma) return;
      await prisma.trainingProgramVersion.deleteMany({ where: { programId: { in: programIds } } });
      await prisma.trainingProgram.deleteMany({ where: { id: { in: programIds } } });
      await prisma.exercise.deleteMany({ where: { id: { in: exerciseIds } } });
      await prisma.trainerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await app?.close();
    }
  }, 20_000);

  it('rejects all three repository writes after Trainer revocation and preserves nested data', async () => {
    const f = await fixture();
    const ids = [f.program.id, f.version.id, f.trainer.id] as const;
    await repository.updateWorkout(...ids, f.workout.id, { title: 'Allowed' });
    await prisma.trainerProfile.update({
      where: { userId: f.trainer.id },
      data: { isActive: false, revokedAt: new Date(), revokedById: f.trainer.id },
    });
    const before = await prisma.trainingProgramVersion.findUniqueOrThrow({
      where: { id: f.version.id },
    });
    for (const call of [
      () => repository.createWorkout(...ids, { weekNumber: 1, dayNumber: 2, title: 'Denied' }),
      () => repository.updateWorkout(...ids, f.workout.id, { title: 'Denied' }),
      () => repository.deleteWorkout(...ids, f.workout.id),
    ]) {
      await expect(call()).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(
      await prisma.trainingProgramWorkout.findMany({ where: { versionId: f.version.id } }),
    ).toEqual([expect.objectContaining({ id: f.workout.id, title: 'Allowed' })]);
    expect(
      await prisma.trainingProgramExercise.findUniqueOrThrow({ where: { id: f.exercise.id } }),
    ).toEqual(f.exercise);
    expect(await prisma.trainingProgramSet.findUniqueOrThrow({ where: { id: f.set.id } })).toEqual(
      f.set,
    );
    expect(
      await prisma.trainingProgramVersion.findUniqueOrThrow({ where: { id: f.version.id } }),
    ).toEqual(before);
  });

  it('rejects a foreign owner or foreign workout, while allowing owned create and delete', async () => {
    const a = await fixture();
    const b = await fixture();
    const own = [a.program.id, a.version.id, a.trainer.id] as const;
    const foreign = [b.program.id, b.version.id, a.trainer.id] as const;
    const before = await prisma.trainingProgramWorkout.findMany({
      where: { versionId: b.version.id },
    });
    const beforeA = await prisma.trainingProgramVersion.findUniqueOrThrow({
      where: { id: a.version.id },
    });
    const beforeB = await prisma.trainingProgramVersion.findUniqueOrThrow({
      where: { id: b.version.id },
    });
    await expect(
      repository.createWorkout(...foreign, { weekNumber: 1, dayNumber: 2, title: 'Denied' }),
    ).rejects.toMatchObject({ code: 'P2025' });
    await expect(
      repository.updateWorkout(...foreign, b.workout.id, { title: 'Denied' }),
    ).rejects.toMatchObject({ code: 'P2025' });
    await expect(repository.deleteWorkout(...foreign, b.workout.id)).rejects.toMatchObject({
      code: expect.stringMatching(/^P(2025|2017)$/),
    });
    await expect(
      repository.updateWorkout(...own, b.workout.id, { title: 'Denied' }),
    ).rejects.toMatchObject({ code: 'P2025' });
    await expect(repository.deleteWorkout(...own, b.workout.id)).rejects.toMatchObject({
      code: expect.stringMatching(/^P(2025|2017)$/),
    });
    expect(
      await prisma.trainingProgramWorkout.findMany({ where: { versionId: b.version.id } }),
    ).toEqual(before);
    expect(
      await prisma.trainingProgramVersion.findUniqueOrThrow({ where: { id: a.version.id } }),
    ).toEqual(beforeA);
    expect(
      await prisma.trainingProgramVersion.findUniqueOrThrow({ where: { id: b.version.id } }),
    ).toEqual(beforeB);
    await repository.createWorkout(...own, { weekNumber: 1, dayNumber: 2, title: 'Allowed new' });
    const created = await prisma.trainingProgramWorkout.findFirstOrThrow({
      where: { versionId: a.version.id, dayNumber: 2 },
    });
    await repository.deleteWorkout(...own, created.id);
    expect(
      await prisma.trainingProgramWorkout.findUnique({ where: { id: created.id } }),
    ).toBeNull();
  });

  it('serializes a stale positive service preflight against a concurrent revocation', async () => {
    const f = await fixture();
    let markHeld!: () => void;
    let release!: () => void;
    let markAttempt!: () => void;
    const held = new Promise<void>((resolve) => {
      markHeld = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const attempted = new Promise<void>((resolve) => {
      markAttempt = resolve;
    });
    const original = users.findCapabilitySnapshotForWrite.bind(users);
    const spy = vi
      .spyOn(users, 'findCapabilitySnapshotForWrite')
      .mockImplementation(async (tx, id) => {
        if (id === f.trainer.id) markAttempt();
        return original(tx, id);
      });
    const moderation = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${f.trainer.id} FOR UPDATE`;
        await tx.trainerProfile.update({
          where: { userId: f.trainer.id },
          data: { isActive: false, revokedAt: new Date(), revokedById: f.trainer.id },
        });
        markHeld();
        await gate;
      },
      { timeout: 10_000 },
    );
    try {
      await held;
      const pending = service
        .updateWorkout(
          { id: f.trainer.id, role: 'ATHLETE' },
          f.program.id,
          f.version.id,
          f.workout.id,
          { title: 'Denied race' },
        )
        .then(
          () => 'UNEXPECTED_WRITE',
          (error: unknown) => error,
        );
      // Race the signal against completion so a regression fails instead of hanging.
      expect(await Promise.race([attempted.then(() => 'LOCKED_CHECK'), pending])).toBe(
        'LOCKED_CHECK',
      );
      release();
      await moderation;
      expect(await pending).toBeInstanceOf(ForbiddenException);
      expect(
        await prisma.trainingProgramWorkout.findUniqueOrThrow({ where: { id: f.workout.id } }),
      ).toMatchObject({ title: 'Test workout' });
    } finally {
      release();
      spy.mockRestore();
      await moderation;
    }
  }, 20_000);
});
