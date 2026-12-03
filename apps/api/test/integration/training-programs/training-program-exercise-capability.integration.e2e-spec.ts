import { randomUUID } from 'node:crypto';

import { ForbiddenException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { UsersRepository } from '../../../src/core/accounts/repositories/users.repository.js';
import { TrainingProgramExerciseRepository } from '../../../src/core/training-programs/repositories/training-program-exercise.repository.js';
import { TrainingProgramExerciseService } from '../../../src/core/training-programs/services/training-program-exercise.service.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Training program exercise write capability (PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let repository: TrainingProgramExerciseRepository;
  let service: TrainingProgramExerciseService;
  let users: UsersRepository;
  const userIds: string[] = [];
  const programIds: string[] = [];
  const exerciseIds: string[] = [];

  async function fixture() {
    const trainer = await prisma.user.create({
      data: {
        email: 'program-exercise-' + randomUUID() + '@example.test',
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
        title: 'Exercise capability regression',
        durationWeeks: 1,
      },
    });
    const workout = await prisma.trainingProgramWorkout.create({
      data: { versionId: version.id, weekNumber: 1, dayNumber: 1, title: 'Test workout' },
    });
    const library = await prisma.exercise.create({
      data: { name: 'Exercise capability reference', source: 'GLOBAL', exerciseType: 'STRENGTH' },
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
    repository = app.get(TrainingProgramExerciseRepository);
    service = app.get(TrainingProgramExerciseService);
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

  it('rejects all three repository writes after Trainer revocation and leaves the draft unchanged', async () => {
    const f = await fixture();
    const ids = [f.program.id, f.version.id, f.workout.id, f.trainer.id] as const;
    await repository.updateProgramExercise(...ids, f.exercise.id, { notes: 'Allowed' });
    await prisma.trainerProfile.update({
      where: { userId: f.trainer.id },
      data: { isActive: false, revokedAt: new Date(), revokedById: f.trainer.id },
    });
    const before = await prisma.trainingProgramVersion.findUniqueOrThrow({
      where: { id: f.version.id },
    });
    for (const call of [
      () => repository.updateProgramExercise(...ids, f.exercise.id, { notes: 'Denied' }),
      () => repository.deleteProgramExercise(...ids, f.exercise.id),
      () => repository.reorderProgramExercises(...ids, [f.exercise.id]),
    ]) {
      await expect(call()).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(
      await prisma.trainingProgramExercise.findMany({ where: { workoutId: f.workout.id } }),
    ).toEqual([expect.objectContaining({ id: f.exercise.id, sortOrder: 0, notes: 'Allowed' })]);
    expect(await prisma.trainingProgramSet.findUniqueOrThrow({ where: { id: f.set.id } })).toEqual(
      f.set,
    );
    expect(
      await prisma.trainingProgramVersion.findUniqueOrThrow({ where: { id: f.version.id } }),
    ).toEqual(before);
  });

  it('rejects foreign owner and workout ancestry before reordering children', async () => {
    const a = await fixture();
    const b = await fixture();
    const second = await prisma.trainingProgramExercise.create({
      data: {
        workoutId: b.workout.id,
        exerciseId: a.exercise.exerciseId,
        exerciseNameSnapshot: 'Second reference',
        exerciseTypeSnapshot: 'STRENGTH',
        sortOrder: 1,
      },
    });
    const before = await prisma.trainingProgramExercise.findMany({
      where: { workoutId: b.workout.id },
      orderBy: { sortOrder: 'asc' },
    });
    const order = [second.id, b.exercise.id];
    const draftBefore = await prisma.trainingProgramVersion.findUniqueOrThrow({
      where: { id: a.version.id },
    });
    await expect(
      repository.reorderProgramExercises(
        a.program.id,
        a.version.id,
        b.workout.id,
        a.trainer.id,
        order,
      ),
    ).rejects.toMatchObject({ code: 'P2025' });
    await expect(
      repository.reorderProgramExercises(
        b.program.id,
        b.version.id,
        b.workout.id,
        a.trainer.id,
        order,
      ),
    ).rejects.toMatchObject({ code: 'P2025' });
    await expect(
      repository.updateProgramExercise(
        b.program.id,
        b.version.id,
        b.workout.id,
        a.trainer.id,
        b.exercise.id,
        { notes: 'Denied' },
      ),
    ).rejects.toMatchObject({ code: 'P2025' });
    await expect(
      repository.deleteProgramExercise(
        b.program.id,
        b.version.id,
        b.workout.id,
        a.trainer.id,
        b.exercise.id,
      ),
    ).rejects.toMatchObject({ code: 'P2025' });
    expect(
      await prisma.trainingProgramExercise.findMany({
        where: { workoutId: b.workout.id },
        orderBy: { sortOrder: 'asc' },
      }),
    ).toEqual(before);
    expect(
      await prisma.trainingProgramVersion.findUniqueOrThrow({ where: { id: a.version.id } }),
    ).toEqual(draftBefore);
    await expect(
      repository.reorderProgramExercises(
        b.program.id,
        b.version.id,
        b.workout.id,
        b.trainer.id,
        order,
      ),
    ).resolves.toMatchObject({ id: b.version.id });
    expect(
      await prisma.trainingProgramExercise.findMany({
        where: { workoutId: b.workout.id },
        orderBy: { sortOrder: 'asc' },
        select: { id: true },
      }),
    ).toEqual(order.map((id) => ({ id })));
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
        .updateExercise(
          { id: f.trainer.id, role: 'ATHLETE' },
          f.program.id,
          f.version.id,
          f.workout.id,
          f.exercise.id,
          { notes: 'Denied race' },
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
        await prisma.trainingProgramExercise.findUniqueOrThrow({ where: { id: f.exercise.id } }),
      ).toMatchObject({ notes: null });
    } finally {
      release();
      spy.mockRestore();
      await moderation;
    }
  }, 20_000);
});
