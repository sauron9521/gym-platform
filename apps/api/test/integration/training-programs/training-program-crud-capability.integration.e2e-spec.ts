import { randomUUID } from 'node:crypto';

import { ForbiddenException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { UsersRepository } from '../../../src/core/accounts/repositories/users.repository.js';
import { TrainingProgramCrudRepository } from '../../../src/core/training-programs/repositories/training-program-crud.repository.js';
import { TrainingProgramCrudService } from '../../../src/core/training-programs/services/training-program-crud.service.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Training program lifecycle write capability (PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let repository: TrainingProgramCrudRepository;
  let service: TrainingProgramCrudService;
  let users: UsersRepository;
  const userIds: string[] = [];

  async function trainerFixture() {
    const trainer = await prisma.user.create({
      data: {
        email: 'program-crud-' + randomUUID() + '@example.test',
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
    return trainer;
  }

  beforeAll(async () => {
    useTestDatabase();
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    repository = app.get(TrainingProgramCrudRepository);
    service = app.get(TrainingProgramCrudService);
    users = app.get(UsersRepository);
  }, 30_000);

  afterAll(async () => {
    try {
      if (!prisma) return;
      await prisma.trainingProgramVersion.deleteMany({
        where: { program: { trainerId: { in: userIds } } },
      });
      await prisma.trainingProgram.deleteMany({ where: { trainerId: { in: userIds } } });
      await prisma.trainerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await app?.close();
    }
  }, 20_000);

  it('creates an initial draft and rejects both lifecycle writes after revocation', async () => {
    const trainer = await trainerFixture();
    const program = await repository.createProgramWithDraft({
      trainerId: trainer.id,
      title: 'Allowed',
    });
    const before = await prisma.trainingProgram.findUniqueOrThrow({
      where: { id: program.id },
      include: { versions: true },
    });
    expect(before).toMatchObject({
      trainerId: trainer.id,
      status: 'DRAFT',
      versions: [{ version: 1, status: 'DRAFT', title: 'Allowed' }],
    });
    await prisma.trainerProfile.update({
      where: { userId: trainer.id },
      data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
    });
    await expect(
      repository.createProgramWithDraft({ trainerId: trainer.id, title: 'Denied' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(repository.archiveProgram(program.id, trainer.id)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(
      await prisma.trainingProgram.findMany({
        where: { trainerId: trainer.id },
        include: { versions: true },
      }),
    ).toEqual([before]);
  });

  it('rejects foreign archive and permits a single archive by the active owner', async () => {
    const owner = await trainerFixture();
    const foreign = await trainerFixture();
    const program = await repository.createProgramWithDraft({
      trainerId: owner.id,
      title: 'Owned',
    });
    const before = await prisma.trainingProgram.findUniqueOrThrow({
      where: { id: program.id },
      include: { versions: true },
    });
    await expect(repository.archiveProgram(program.id, foreign.id)).rejects.toMatchObject({
      code: 'P2025',
    });
    expect(
      await prisma.trainingProgram.findUniqueOrThrow({
        where: { id: program.id },
        include: { versions: true },
      }),
    ).toEqual(before);
    await expect(repository.archiveProgram(program.id, owner.id)).resolves.toMatchObject({
      status: 'ARCHIVED',
    });
    await expect(repository.archiveProgram(program.id, owner.id)).rejects.toMatchObject({
      code: 'P2025',
    });
    expect(
      await prisma.trainingProgramVersion.findMany({ where: { programId: program.id } }),
    ).toEqual(before.versions);
  });

  it.each(['create', 'archive'] as const)(
    'serializes %s after a stale positive preflight against concurrent revocation',
    async (action) => {
      const trainer = await trainerFixture();
      const program = await repository.createProgramWithDraft({
        trainerId: trainer.id,
        title: 'Existing',
      });
      const before = await prisma.trainingProgram.findUniqueOrThrow({
        where: { id: program.id },
        include: { versions: true },
      });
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
          if (id === trainer.id) markAttempt();
          return original(tx, id);
        });
      const moderation = prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${trainer.id} FOR UPDATE`;
          await tx.trainerProfile.update({
            where: { userId: trainer.id },
            data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
          });
          markHeld();
          await gate;
        },
        { timeout: 10_000 },
      );
      try {
        await held;
        const actor = { id: trainer.id, role: 'ATHLETE' as const };
        const operation =
          action === 'create'
            ? service.create(actor, { title: 'Denied race' })
            : service.archive(program.id, actor);
        const pending = operation.then(
          () => 'UNEXPECTED_WRITE',
          (error: unknown) => error,
        );
        expect(await Promise.race([attempted.then(() => 'LOCKED_CHECK'), pending])).toBe(
          'LOCKED_CHECK',
        );
        release();
        await moderation;
        expect(await pending).toBeInstanceOf(ForbiddenException);
        expect(
          await prisma.trainingProgram.findMany({
            where: { trainerId: trainer.id },
            include: { versions: true },
          }),
        ).toEqual([before]);
      } finally {
        release();
        spy.mockRestore();
        await moderation;
      }
    },
    20_000,
  );
});
