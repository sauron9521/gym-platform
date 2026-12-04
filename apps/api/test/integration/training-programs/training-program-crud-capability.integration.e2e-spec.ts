import { DraftVersionStateChanged } from '../../../src/core/training-programs/application/draft-version-update.js';
import { randomUUID } from 'node:crypto';

import { ForbiddenException, NotFoundException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { UsersRepository } from '../../../src/core/accounts/repositories/users.repository.js';
import { TrainingProgramCrudRepository } from '../../../src/core/training-programs/repositories/training-program-crud.repository.js';
import { TrainingProgramAccessService } from '../../../src/core/training-programs/services/training-program-access.service.js';
import { TrainingProgramCrudService } from '../../../src/core/training-programs/services/training-program-crud.service.js';
import { TrainingProgramVersionRepository } from '../../../src/core/training-programs/repositories/training-program-version.repository.js';
import { TrainingProgramVersionService } from '../../../src/core/training-programs/services/training-program-version.service.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Training program lifecycle write capability (PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let repository: TrainingProgramCrudRepository;
  let service: TrainingProgramCrudService;
  let users: UsersRepository;
  let versions: TrainingProgramVersionRepository;
  let versionService: TrainingProgramVersionService;
  let access: TrainingProgramAccessService;
  const userIds: string[] = [];
  const exerciseIds: string[] = [];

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
    versions = app.get(TrainingProgramVersionRepository);
    versionService = app.get(TrainingProgramVersionService);
    access = app.get(TrainingProgramAccessService);
  }, 30_000);

  afterAll(async () => {
    try {
      if (!prisma) return;
      await prisma.trainingProgramVersion.deleteMany({
        where: { program: { trainerId: { in: userIds } } },
      });
      await prisma.trainingProgram.deleteMany({ where: { trainerId: { in: userIds } } });
      await prisma.exercise.deleteMany({ where: { id: { in: exerciseIds } } });
      await prisma.adminMembership.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.trainerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await app?.close();
    }
  }, 20_000);

  it('keeps owned program access independent of staff membership without granting foreign access', async () => {
    const owner = await trainerFixture();
    const foreign = await trainerFixture();
    const grantor = await prisma.user.create({
      data: { email: randomUUID() + '@example.test', passwordHash: 'fixture', role: 'ADMIN' },
    });
    userIds.push(grantor.id);
    const actor = { id: owner.id, role: 'ATHLETE' as const };
    const foreignActor = { id: foreign.id, role: 'ATHLETE' as const };
    const program = await repository.createProgramWithDraft({
      trainerId: owner.id,
      title: 'Own program',
    });
    const other = await repository.createProgramWithDraft({
      trainerId: foreign.id,
      title: 'Foreign program',
    });
    const assertScope = async () => {
      await expect(service.findOne(program.id, actor)).resolves.toMatchObject({ id: program.id });
      await expect(service.findMany(actor, { page: 1, limit: 10 })).resolves.toMatchObject({
        data: [{ id: program.id }],
        meta: { total: 1 },
      });
      await expect(service.findOne(other.id, actor)).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.findOne(program.id, foreignActor)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    };
    await assertScope();
    const membership = await prisma.adminMembership.create({
      data: {
        userId: owner.id,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        origin: 'EXPLICIT_ASSIGNMENT',
        grantedAt: new Date(),
        grantedById: grantor.id,
      },
    });
    await assertScope();
    await prisma.adminMembership.update({
      where: { userId: owner.id },
      data: { role: 'MODERATOR' },
    });
    await assertScope();
    await prisma.adminMembership.update({
      where: { userId: owner.id },
      data: { status: 'REVOKED', revokedAt: membership.grantedAt!, revokedById: grantor.id },
    });
    await assertScope();
    await prisma.trainerProfile.update({
      where: { userId: owner.id },
      data: { isActive: false, revokedAt: new Date(), revokedById: grantor.id },
    });
    await expect(service.findOne(program.id, actor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      repository.createProgramWithDraft({ trainerId: owner.id, title: 'Denied' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(await prisma.trainingProgram.findUnique({ where: { id: program.id } })).toMatchObject({
      id: program.id,
      trainerId: owner.id,
      status: 'DRAFT',
    });
  });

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

  it.each(['list', 'detail'] as const)(
    'denies %s when Trainer approval is revoked after a positive preflight',
    async (action) => {
      const trainer = await trainerFixture();
      const program = await repository.createProgramWithDraft({
        trainerId: trainer.id,
        title: 'Private program',
      });
      const actor = { id: trainer.id, role: 'ATHLETE' as const };
      await expect(service.findOne(program.id, actor)).resolves.toMatchObject({ id: program.id });
      await expect(service.findMany(actor, { page: 1, limit: 10 })).resolves.toMatchObject({
        data: [{ id: program.id }],
        meta: { total: 1 },
      });
      const original = users.findCapabilitySnapshot.bind(users);
      const spy = vi.spyOn(users, 'findCapabilitySnapshot').mockImplementationOnce(async (id) => {
        const snapshot = await original(id);
        await prisma.trainerProfile.update({
          where: { userId: trainer.id },
          data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
        });
        return snapshot;
      });
      try {
        if (action === 'list') {
          await expect(service.findMany(actor, { page: 1, limit: 10 })).resolves.toMatchObject({
            data: [],
            meta: { total: 0 },
          });
        } else {
          await expect(service.findOne(program.id, actor)).rejects.toBeInstanceOf(
            NotFoundException,
          );
        }
        expect(spy).toHaveBeenCalledExactlyOnceWith(trainer.id);
      } finally {
        spy.mockRestore();
      }
    },
  );

  async function publishedFixture(trainerId: string) {
    return prisma.trainingProgram.create({
      data: {
        trainerId,
        status: 'PUBLISHED',
        versions: {
          create: {
            version: 1,
            title: 'Published fixture',
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
        },
      },
      include: { versions: true },
    });
  }

  it.each(['list', 'published', 'detail'] as const)(
    'denies version %s when Trainer approval is revoked after program lookup',
    async (action) => {
      const trainer = await trainerFixture();
      const program = await publishedFixture(trainer.id);
      const versionId = program.versions[0]!.id;
      const actor = { id: trainer.id, role: 'ATHLETE' as const };
      await expect(versionService.findVersions(program.id, actor)).resolves.toMatchObject([
        { id: versionId },
      ]);
      await expect(
        versionService.findPublishedVersions(program.id, actor, { limit: 10 }),
      ).resolves.toMatchObject({ data: [{ id: versionId }], nextBeforeVersion: null });
      await expect(versionService.findVersion(program.id, versionId, actor)).resolves.toMatchObject(
        {
          id: versionId,
        },
      );

      const original = service.findOne.bind(service);
      const spy = vi.spyOn(service, 'findOne').mockImplementationOnce(async (id, currentActor) => {
        const result = await original(id, currentActor);
        await prisma.trainerProfile.update({
          where: { userId: trainer.id },
          data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
        });
        return result;
      });
      try {
        if (action === 'list') {
          await expect(versionService.findVersions(program.id, actor)).resolves.toEqual([]);
        } else if (action === 'published') {
          await expect(
            versionService.findPublishedVersions(program.id, actor, { limit: 10 }),
          ).resolves.toEqual({ data: [], nextBeforeVersion: null });
        } else {
          await expect(
            versionService.findVersion(program.id, versionId, actor),
          ).rejects.toBeInstanceOf(NotFoundException);
        }
        expect(spy).toHaveBeenCalledExactlyOnceWith(program.id, actor);
      } finally {
        spy.mockRestore();
      }
    },
  );

  it.each(['capability', 'parent'] as const)(
    'denies editor draft access when approval is revoked after %s lookup',
    async (boundary) => {
      const trainer = await trainerFixture();
      const program = await repository.createProgramWithDraft({
        trainerId: trainer.id,
        title: 'Private editor draft',
      });
      const draft = await prisma.trainingProgramVersion.findFirstOrThrow({
        where: { programId: program.id, status: 'DRAFT' },
      });
      const actor = { id: trainer.id, role: 'ATHLETE' as const };
      await expect(access.assertEditableDraft(actor, program.id, draft.id)).resolves.toMatchObject({
        id: draft.id,
      });
      const revoke = () =>
        prisma.trainerProfile.update({
          where: { userId: trainer.id },
          data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
        });
      const originalCapability = users.findCapabilitySnapshot.bind(users);
      const originalParent = repository.findProgramById.bind(repository);
      const spy =
        boundary === 'capability'
          ? vi.spyOn(users, 'findCapabilitySnapshot').mockImplementationOnce(async (id) => {
              const result = await originalCapability(id);
              await revoke();
              return result;
            })
          : vi.spyOn(repository, 'findProgramById').mockImplementationOnce(async (id, where) => {
              const result = await originalParent(id, where);
              await revoke();
              return result;
            });
      try {
        await expect(access.assertEditableDraft(actor, program.id, draft.id)).rejects.toThrow(
          new NotFoundException(
            boundary === 'capability'
              ? 'Training program not found.'
              : 'Program version not found.',
          ),
        );
        expect(spy).toHaveBeenCalledTimes(1);
      } finally {
        spy.mockRestore();
      }
    },
  );

  it('does not disclose existing drafts after approval is revoked during clone preflight', async () => {
    const trainer = await trainerFixture();
    const foreign = await trainerFixture();
    const program = await repository.createProgramWithDraft({
      trainerId: trainer.id,
      title: 'Private existing draft',
    });
    const actor = { id: trainer.id, role: 'ATHLETE' as const };
    const before = await prisma.trainingProgramVersion.findMany({
      where: { programId: program.id },
    });
    await expect(versions.findDraftVersion(program.id, foreign.id)).resolves.toBeNull();
    await expect(versions.findDraftVersion(program.id, trainer.id)).resolves.toMatchObject({
      id: before[0]!.id,
    });
    const original = service.findOne.bind(service);
    const spy = vi.spyOn(service, 'findOne').mockImplementationOnce(async (id, currentActor) => {
      const result = await original(id, currentActor);
      await prisma.trainerProfile.update({
        where: { userId: trainer.id },
        data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
      });
      return result;
    });
    try {
      await expect(versionService.createNextDraft(program.id, actor)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(spy).toHaveBeenCalledExactlyOnceWith(program.id, actor);
      await expect(versions.findDraftVersion(program.id, trainer.id)).resolves.toBeNull();
      expect(
        await prisma.trainingProgramVersion.findMany({ where: { programId: program.id } }),
      ).toEqual(before);
    } finally {
      spy.mockRestore();
    }
  });

  it('clones only an owned non-archived program for an active Trainer', async () => {
    const owner = await trainerFixture();
    const foreign = await trainerFixture();
    const program = await publishedFixture(owner.id);
    await expect(
      versions.createDraftFromLatestPublished(program.id, foreign.id),
    ).resolves.toBeNull();
    expect(
      await prisma.trainingProgramVersion.findMany({ where: { programId: program.id } }),
    ).toEqual(program.versions);
    await expect(
      versions.createDraftFromLatestPublished(program.id, owner.id),
    ).resolves.toMatchObject({ version: 2, status: 'DRAFT', title: 'Published fixture' });
    await expect(versions.createDraftFromLatestPublished(program.id, owner.id)).resolves.toBeNull();

    const archived = await publishedFixture(owner.id);
    await repository.archiveProgram(archived.id, owner.id);
    await expect(
      versions.createDraftFromLatestPublished(archived.id, owner.id),
    ).resolves.toBeNull();
  });

  it('rejects cloning after revocation without creating a draft', async () => {
    const trainer = await trainerFixture();
    const program = await publishedFixture(trainer.id);
    await prisma.trainerProfile.update({
      where: { userId: trainer.id },
      data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
    });
    await expect(
      versions.createDraftFromLatestPublished(program.id, trainer.id),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(
      await prisma.trainingProgramVersion.findMany({ where: { programId: program.id } }),
    ).toEqual(program.versions);
  });

  it('updates metadata only for an owned draft of a non-archived program', async () => {
    const owner = await trainerFixture();
    const foreign = await trainerFixture();
    const program = await repository.createProgramWithDraft({
      trainerId: owner.id,
      title: 'Initial',
    });
    const draft = await prisma.trainingProgramVersion.findFirstOrThrow({
      where: { programId: program.id, status: 'DRAFT' },
    });

    await expect(
      versions.updateDraftVersion(program.id, draft.id, foreign.id, { title: 'Denied' }),
    ).rejects.toBeInstanceOf(DraftVersionStateChanged);
    await expect(
      versions.updateDraftVersion(program.id, draft.id, owner.id, { title: 'Updated' }),
    ).resolves.toMatchObject({ title: 'Updated' });

    await repository.archiveProgram(program.id, owner.id);
    await expect(
      versions.updateDraftVersion(program.id, draft.id, owner.id, { title: 'Denied' }),
    ).rejects.toBeInstanceOf(DraftVersionStateChanged);
    expect(
      await prisma.trainingProgramVersion.findUniqueOrThrow({ where: { id: draft.id } }),
    ).toMatchObject({ title: 'Updated' });
  });

  it.each(['create', 'archive', 'clone', 'edit', 'publish'] as const)(
    'serializes %s after a stale positive preflight against concurrent revocation',
    async (action) => {
      const trainer = await trainerFixture();
      const program =
        action === 'clone'
          ? await publishedFixture(trainer.id)
          : await repository.createProgramWithDraft({
              trainerId: trainer.id,
              title: 'Existing',
            });
      if (action === 'publish') {
        const exercise = await prisma.exercise.create({
          data: {
            name: 'Publication capability fixture',
            source: 'GLOBAL',
            exerciseType: 'STRENGTH',
          },
        });
        exerciseIds.push(exercise.id);
        const draft = await prisma.trainingProgramVersion.findFirstOrThrow({
          where: { programId: program.id, status: 'DRAFT' },
        });
        await prisma.trainingProgramWorkout.create({
          data: {
            versionId: draft.id,
            weekNumber: 1,
            dayNumber: 1,
            title: 'Publication fixture',
            exercises: {
              create: {
                exerciseId: exercise.id,
                exerciseNameSnapshot: exercise.name,
                exerciseTypeSnapshot: exercise.exerciseType,
                sortOrder: 0,
                sets: { create: { setNumber: 1, setType: 'WORKING', plannedReps: 8 } },
              },
            },
          },
        });
      }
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
        const operations = {
          create: () => service.create(actor, { title: 'Denied race' }),
          archive: () => service.archive(program.id, actor),
          clone: () => versionService.createNextDraft(program.id, actor),
          publish: () => versionService.publishVersion(program.id, before.versions[0]!.id, actor),
          edit: () =>
            versionService.updateDraftVersion(program.id, before.versions[0]!.id, actor, {
              title: 'Denied race',
              durationWeeks: 4,
            }),
        };
        const operation = operations[action]();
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
