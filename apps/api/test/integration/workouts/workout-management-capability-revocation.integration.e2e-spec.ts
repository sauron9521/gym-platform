import { randomUUID } from 'node:crypto';

import { ForbiddenException, NotFoundException, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { WorkoutsRepository } from '../../../src/core/workouts/repositories/workouts.repository.js';
import { WorkoutsService } from '../../../src/core/workouts/services/workouts.service.js';
import { UsersRepository } from '../../../src/core/accounts/repositories/users.repository.js';
import { UsersService } from '../../../src/core/accounts/services/users.service.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Workout management capability revocation (PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let workouts: WorkoutsService;
  let users: UsersService;
  let usersRepository: UsersRepository;
  const suffix = randomUUID();
  let athleteId = '';
  const workoutIds: string[] = [];

  beforeAll(async () => {
    useTestDatabase();
    const moduleRef = await Test.createTestingModule({
      imports: [await ConfigModule.forRoot({ isGlobal: true }), AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    workouts = app.get(WorkoutsService);
    users = app.get(UsersService);
    usersRepository = app.get(UsersRepository);

    const athlete = await prisma.user.create({
      data: {
        email: `workout-management-lock-${suffix}@example.test`,
        passwordHash: 'fixture-hash',
        role: 'ATHLETE',
      },
      select: { id: true },
    });
    athleteId = athlete.id;
  }, 20_000);

  afterAll(async () => {
    try {
      if (!prisma) return;
      if (workoutIds.length > 0) {
        await prisma.workout.deleteMany({ where: { id: { in: workoutIds } } });
      }
      if (athleteId) {
        await prisma.user.deleteMany({ where: { id: athleteId } });
      }
    } finally {
      await app?.close();
    }
  }, 20_000);

  it('preserves personal workout ownership across independent staff membership changes', async () => {
    const grantor = await prisma.user.create({
      data: { email: randomUUID() + '@example.test', passwordHash: 'fixture', role: 'ADMIN' },
    });
    const foreign = await prisma.user.create({
      data: { email: randomUUID() + '@example.test', passwordHash: 'fixture', role: 'ATHLETE' },
    });
    const actor = { id: athleteId, role: 'ATHLETE' as const };
    const other = { id: foreign.id, role: 'ATHLETE' as const };
    const workout = await prisma.workout.create({
      data: { title: 'Own workout', athleteId, createdById: athleteId },
    });
    workoutIds.push(workout.id);
    try {
      const assertScope = async () => {
        await expect(workouts.findOne(workout.id, actor)).resolves.toMatchObject({
          id: workout.id,
        });
        await expect(workouts.findOne(workout.id, other)).rejects.toBeInstanceOf(NotFoundException);
      };
      await assertScope();
      const membership = await prisma.adminMembership.create({
        data: {
          userId: athleteId,
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
          origin: 'EXPLICIT_ASSIGNMENT',
          grantedAt: new Date(),
          grantedById: grantor.id,
        },
      });
      await assertScope();
      await prisma.adminMembership.update({
        where: { userId: athleteId },
        data: { role: 'MODERATOR' },
      });
      await assertScope();
      await prisma.adminMembership.update({
        where: { userId: athleteId },
        data: { status: 'REVOKED', revokedAt: membership.grantedAt!, revokedById: grantor.id },
      });
      await assertScope();
      await workouts.update(workout.id, actor, { title: 'Still owned' });
      expect(await prisma.workout.findUnique({ where: { id: workout.id } })).toMatchObject({
        title: 'Still owned',
        athleteId,
      });
    } finally {
      await prisma.adminMembership.deleteMany({ where: { userId: athleteId } });
      await prisma.user.deleteMany({ where: { id: { in: [grantor.id, foreign.id] } } });
    }
  });

  it.each(['suspension', 'Admin promotion'] as const)(
    'denies stale positive workout reads after %s',
    async (change) => {
      await prisma.user.update({
        where: { id: athleteId },
        data: { status: 'ACTIVE', role: 'ATHLETE' },
      });
      const workout = await prisma.workout.create({
        data: {
          title: `Read eligibility ${suffix}`,
          athleteId,
          createdById: athleteId,
          status: 'COMPLETED',
          completedAt: new Date(),
          idempotencyKey: randomUUID(),
          idempotencyFingerprint: 'fixture',
        },
        select: { id: true, idempotencyKey: true },
      });
      workoutIds.push(workout.id);
      const repository = app!.get(WorkoutsRepository);
      const actor = { id: athleteId, role: 'ATHLETE' as const };
      const query = { page: 1, limit: 100 };
      const original = usersRepository.findCapabilitySnapshot.bind(usersRepository);
      const data =
        change === 'suspension' ? { status: 'SUSPENDED' as const } : { role: 'ADMIN' as const };
      const spy = vi.spyOn(usersRepository, 'findCapabilitySnapshot');
      async function stalePreflight() {
        await prisma.user.update({
          where: { id: athleteId },
          data: { status: 'ACTIVE', role: 'ATHLETE' },
        });
        spy.mockImplementationOnce(async (id) => {
          const snapshot = await original(id);
          await prisma.user.update({ where: { id }, data });
          return snapshot;
        });
      }
      try {
        expect(await workouts.findOne(workout.id, actor)).toMatchObject({ id: workout.id });
        expect(await repository.findCompletedExport(workout.id, athleteId)).not.toBeNull();
        expect(
          await repository.findByIdempotencyKey(athleteId, workout.idempotencyKey!),
        ).not.toBeNull();

        await stalePreflight();
        expect(await workouts.findMany(actor, query)).toMatchObject({
          data: [],
          meta: { total: 0 },
        });
        await stalePreflight();
        expect(await workouts.findMany(actor, { ...query, view: 'summary' })).toMatchObject({
          data: [],
          meta: { total: 0 },
        });
        await stalePreflight();
        await expect(workouts.findOne(workout.id, actor)).rejects.toBeInstanceOf(NotFoundException);
        await stalePreflight();
        await expect(
          workouts.exportCompleted(workout.id, actor, { locale: 'en' }),
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(
          await repository.findByIdempotencyKey(athleteId, workout.idempotencyKey!),
        ).toBeNull();
      } finally {
        spy.mockRestore();
        await prisma.user.update({
          where: { id: athleteId },
          data: { status: 'ACTIVE', role: 'ATHLETE' },
        });
      }
    },
  );

  it.each(['edit', 'cancel'] as const)(
    'denies a stale Athlete %s when promotion commits before the locked write',
    async (operation) => {
      await prisma.user.update({ where: { id: athleteId }, data: { role: 'ATHLETE' } });
      const initialTitle = `Workout ${operation} ${suffix}`;
      const workout = await prisma.workout.create({
        data: { title: initialTitle, athleteId, createdById: athleteId },
        select: { id: true },
      });
      workoutIds.push(workout.id);

      let markHeld!: () => void;
      const held = new Promise<void>((resolve) => {
        markHeld = resolve;
      });
      let releaseLock!: () => void;
      const release = new Promise<void>((resolve) => {
        releaseLock = resolve;
      });
      let markAttempted!: () => void;
      const attempted = new Promise<void>((resolve) => {
        markAttempted = resolve;
      });

      const original = usersRepository.findCapabilitySnapshotForWrite.bind(usersRepository);
      const spy = vi.spyOn(usersRepository, 'findCapabilitySnapshotForWrite');
      spy.mockImplementation(async (tx, id) => {
        if (id === athleteId) markAttempted();
        return original(tx, id);
      });

      const moderation = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT "id" FROM "users" WHERE "id" = ${athleteId} FOR UPDATE
        `;
        await tx.user.update({ where: { id: athleteId }, data: { role: 'ADMIN' } });
        markHeld();
        await release;
      });

      let pending: Promise<unknown> | undefined;
      try {
        await held;
        // Before moderation commits, an ordinary preflight still sees Athlete.
        expect((await users.getAccountCapabilities(athleteId)).athlete).toBe(true);

        const actor = { id: athleteId, role: 'ATHLETE' as const };
        pending = (
          operation === 'edit'
            ? workouts.update(workout.id, actor, { title: 'MUST NOT WRITE' })
            : workouts.cancel(workout.id, actor)
        ).then(
          () => 'UNEXPECTED_WRITE',
          (error: unknown) => error,
        );

        // The final User row lock must wait behind the uncommitted promotion.
        await attempted;
        releaseLock();
        await moderation;
        await expect(pending).resolves.toBeInstanceOf(ForbiddenException);
        expect(
          await prisma.workout.findUniqueOrThrow({
            where: { id: workout.id },
            select: { title: true, status: true },
          }),
        ).toEqual({ title: initialTitle, status: 'PLANNED' });
      } finally {
        releaseLock();
        spy.mockRestore();
        await moderation;
        if (pending) await pending;
      }
    },
    20_000,
  );
});
