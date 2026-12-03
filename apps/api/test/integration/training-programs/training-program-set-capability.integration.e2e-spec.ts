import { randomUUID } from 'node:crypto';

import { ForbiddenException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { UsersRepository } from '../../../src/core/accounts/repositories/users.repository.js';
import { TrainingProgramSetRepository } from '../../../src/core/training-programs/repositories/training-program-set.repository.js';
import { TrainingProgramSetService } from '../../../src/core/training-programs/services/training-program-set.service.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Training program set write capability (PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let repository: TrainingProgramSetRepository;
  let service: TrainingProgramSetService;
  let users: UsersRepository;
  const userIds: string[] = [];
  const programIds: string[] = [];
  const exerciseIds: string[] = [];

  async function fixture() {
    const trainer = await prisma.user.create({
      data: {
        email: 'program-set-' + randomUUID() + '@example.test',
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
        title: 'Set capability regression',
        durationWeeks: 1,
      },
    });
    const workout = await prisma.trainingProgramWorkout.create({
      data: { versionId: version.id, weekNumber: 1, dayNumber: 1, title: 'Test workout' },
    });
    const library = await prisma.exercise.create({
      data: { name: 'Set capability reference', source: 'GLOBAL', exerciseType: 'STRENGTH' },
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
    repository = app.get(TrainingProgramSetRepository);
    service = app.get(TrainingProgramSetService);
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

  it('rejects all four repository writes after Trainer revocation and leaves the draft unchanged', async () => {
    const f = await fixture();
    const ids = [f.program.id, f.version.id, f.workout.id, f.exercise.id, f.trainer.id] as const;
    // Positive control: the same active trainer can mutate the draft.
    await repository.updateProgramSet(...ids, f.set.id, { plannedReps: 10 });
    await prisma.trainerProfile.update({
      where: { userId: f.trainer.id },
      data: { isActive: false, revokedAt: new Date(), revokedById: f.trainer.id },
    });
    const before = await prisma.trainingProgramVersion.findUniqueOrThrow({
      where: { id: f.version.id },
    });
    for (const call of [
      () => repository.createProgramSet(...ids, { setNumber: 2 }),
      () => repository.updateProgramSet(...ids, f.set.id, { plannedReps: 15 }),
      () => repository.deleteProgramSet(...ids, f.set.id),
      () => repository.reorderProgramSets(...ids, [f.set.id]),
    ]) {
      await expect(call()).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(
      await prisma.trainingProgramSet.findMany({ where: { programExerciseId: f.exercise.id } }),
    ).toEqual([expect.objectContaining({ id: f.set.id, setNumber: 1, plannedReps: 10 })]);
    expect(
      await prisma.trainingProgramVersion.findUniqueOrThrow({ where: { id: f.version.id } }),
    ).toEqual(before);
  });

  it('rejects reorder against a different workout or foreign exercise even at the repository boundary', async () => {
    const a = await fixture();
    const b = await fixture();
    const second = await prisma.trainingProgramSet.create({
      data: { programExerciseId: b.exercise.id, setNumber: 2, plannedReps: 10 },
    });
    const before = await prisma.trainingProgramSet.findMany({
      where: { programExerciseId: b.exercise.id },
      orderBy: { setNumber: 'asc' },
    });
    await expect(
      repository.reorderProgramSets(
        a.program.id,
        a.version.id,
        b.workout.id,
        b.exercise.id,
        a.trainer.id,
        [second.id, b.set.id],
      ),
    ).rejects.toMatchObject({ code: 'P2025' });
    expect(
      await prisma.trainingProgramSet.findMany({
        where: { programExerciseId: b.exercise.id },
        orderBy: { setNumber: 'asc' },
      }),
    ).toEqual(before);
    await expect(
      repository.reorderProgramSets(
        a.program.id,
        a.version.id,
        a.workout.id,
        a.exercise.id,
        a.trainer.id,
        [a.set.id],
      ),
    ).resolves.toMatchObject({ id: a.version.id });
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
        .updateSet(
          { id: f.trainer.id, role: 'ATHLETE' },
          f.program.id,
          f.version.id,
          f.workout.id,
          f.exercise.id,
          f.set.id,
          { plannedReps: 17 },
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
        await prisma.trainingProgramSet.findUniqueOrThrow({ where: { id: f.set.id } }),
      ).toMatchObject({ plannedReps: 8 });
    } finally {
      release();
      spy.mockRestore();
      await moderation;
    }
  }, 20_000);
});
