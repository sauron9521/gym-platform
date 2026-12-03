import { randomUUID } from 'node:crypto';

import { ConflictException, NotFoundException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { UsersRepository } from '../../../src/core/accounts/repositories/users.repository.js';
import { PendingInvitationConflict } from '../../../src/core/trainer-athlete-relationships/application/pending-invitation-transition.js';
import { TrainerAthletesRepository } from '../../../src/core/trainer-athlete-relationships/repositories/trainer-athletes.repository.js';
import { TrainerAthleteTerminationService } from '../../../src/core/trainer-athlete-relationships/services/trainer-athlete-termination.service.js';
import { TrainerDashboardService } from '../../../src/core/trainer-athlete-relationships/services/trainer-dashboard.service.js';
import { TrainerAthletesService } from '../../../src/core/trainer-athlete-relationships/services/trainer-athletes.service.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Relationship read capability (PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let service: TrainerAthletesService;
  let users: UsersRepository;
  let dashboard: TrainerDashboardService;
  let relationships: TrainerAthletesRepository;
  let termination: TrainerAthleteTerminationService;
  const userIds: string[] = [];

  async function fixture() {
    const trainer = await prisma.user.create({
      data: { email: randomUUID() + '@example.test', passwordHash: 'fixture', role: 'ATHLETE' },
    });
    userIds.push(trainer.id);
    const athlete = await prisma.user.create({
      data: { email: randomUUID() + '@example.test', passwordHash: 'fixture', role: 'ATHLETE' },
    });
    userIds.push(athlete.id);
    await prisma.trainerProfile.create({
      data: {
        userId: trainer.id,
        isActive: true,
        approvedAt: new Date(),
        approvedById: trainer.id,
      },
    });
    const relationship = await prisma.trainerAthleteRelationship.create({
      data: {
        trainerId: trainer.id,
        athleteId: athlete.id,
        initiatedById: trainer.id,
        status: 'ACTIVE',
      },
    });
    return { trainer, athlete, relationship };
  }

  beforeAll(async () => {
    useTestDatabase();
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    service = app.get(TrainerAthletesService);
    users = app.get(UsersRepository);
    dashboard = app.get(TrainerDashboardService);
    relationships = app.get(TrainerAthletesRepository);
    termination = app.get(TrainerAthleteTerminationService);
  }, 30_000);

  afterAll(async () => {
    try {
      if (!prisma) return;
      await prisma.outboxEvent.deleteMany({ where: { actorUserId: { in: userIds } } });
      await prisma.workout.deleteMany({ where: { createdById: { in: userIds } } });
      await prisma.trainingProgramAssignment.deleteMany({
        where: { assignedById: { in: userIds } },
      });
      await prisma.trainingProgramVersion.deleteMany({
        where: { program: { trainerId: { in: userIds } } },
      });
      await prisma.trainingProgram.deleteMany({ where: { trainerId: { in: userIds } } });
      await prisma.trainerAthleteRelationship.deleteMany({ where: { trainerId: { in: userIds } } });
      await prisma.trainerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await app?.close();
    }
  }, 20_000);

  it.each(['athlete', 'trainer'] as const)(
    'denies %s list and detail after suspension during the capability preflight',
    async (side) => {
      const { trainer, athlete, relationship } = await fixture();
      const actor = { id: side === 'trainer' ? trainer.id : athlete.id, role: 'ATHLETE' as const };
      const query = { page: 1, limit: 10 };
      await expect(service.findMany(actor, query)).resolves.toMatchObject({
        data: [{ id: relationship.id, athlete: { email: athlete.email } }],
        meta: { total: 1 },
      });
      await expect(service.findOne(relationship.id, actor)).resolves.toMatchObject({
        id: relationship.id,
        athlete: { email: athlete.email },
      });
      const original = users.findCapabilitySnapshot.bind(users);
      for (const action of ['list', 'detail'] as const) {
        await prisma.user.update({ where: { id: actor.id }, data: { status: 'ACTIVE' } });
        const spy = vi.spyOn(users, 'findCapabilitySnapshot').mockImplementationOnce(async (id) => {
          const result = await original(id);
          await prisma.user.update({ where: { id: actor.id }, data: { status: 'SUSPENDED' } });
          return result;
        });
        try {
          if (action === 'list') {
            await expect(service.findMany(actor, query)).resolves.toMatchObject({
              data: [],
              meta: { total: 0 },
            });
          } else {
            await expect(service.findOne(relationship.id, actor)).rejects.toBeInstanceOf(
              NotFoundException,
            );
          }
          expect(spy).toHaveBeenCalledExactlyOnceWith(actor.id);
        } finally {
          spy.mockRestore();
        }
      }
    },
  );

  it('denies trainer-scoped list after revocation while preserving restricted general history', async () => {
    const { trainer, athlete, relationship } = await fixture();
    const actor = { id: trainer.id, role: 'ATHLETE' as const };
    const query = { page: 1, limit: 10, scope: 'trainer' as const };
    await expect(service.findMany(actor, query)).resolves.toMatchObject({
      data: [{ id: relationship.id }],
      meta: { total: 1 },
    });
    const original = users.findCapabilitySnapshot.bind(users);
    const spy = vi.spyOn(users, 'findCapabilitySnapshot').mockImplementationOnce(async (id) => {
      const result = await original(id);
      await prisma.trainerProfile.update({
        where: { userId: trainer.id },
        data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
      });
      return result;
    });
    try {
      await expect(service.findMany(actor, query)).resolves.toMatchObject({
        data: [],
        meta: { total: 0 },
      });
    } finally {
      spy.mockRestore();
    }
    const general = await service.findMany(actor, { page: 1, limit: 10 });
    expect(general.meta.total).toBe(1);
    expect(general.data[0]).toMatchObject({ id: relationship.id, athleteId: athlete.id });
    expect(general.data[0]?.athlete).not.toHaveProperty('email');
    const detail = await service.findOne(relationship.id, actor);
    expect(detail.athlete).not.toHaveProperty('email');
  });

  it.each(['trainer suspension', 'athlete suspension', 'trainer revocation'] as const)(
    'excludes dashboard metrics after %s during capability preflight',
    async (change) => {
      const { trainer, athlete, relationship } = await fixture();
      const actor = { id: trainer.id, role: 'ATHLETE' as const };
      const now = new Date('2026-12-01T12:00:00Z');
      const program = await prisma.trainingProgram.create({
        data: { trainerId: trainer.id, status: 'PUBLISHED' },
      });
      const version = await prisma.trainingProgramVersion.create({
        data: {
          programId: program.id,
          version: 1,
          title: 'Dashboard fixture',
          status: 'PUBLISHED',
        },
      });
      const assignment = await prisma.trainingProgramAssignment.create({
        data: {
          versionId: version.id,
          trainerAthleteId: relationship.id,
          athleteId: athlete.id,
          assignedById: trainer.id,
          status: 'ACTIVE',
        },
      });
      await prisma.workout.create({
        data: {
          title: 'Completed dashboard fixture',
          athleteId: athlete.id,
          createdById: trainer.id,
          programAssignmentId: assignment.id,
          status: 'COMPLETED',
          completedAt: new Date(now.getTime() - 86_400_000),
        },
      });

      const metrics = { activeProgramAssignments: 1, completedProgramWorkouts30d: 1 };
      await expect(dashboard.overview(actor, now)).resolves.toMatchObject({
        activeClients: 1,
        ...metrics,
      });
      await expect(dashboard.clientProgress(actor, relationship.id, now)).resolves.toMatchObject(
        metrics,
      );

      const original = users.findCapabilitySnapshot.bind(users);
      for (const action of ['overview', 'detail'] as const) {
        if (change === 'trainer revocation') {
          await prisma.trainerProfile.update({
            where: { userId: trainer.id },
            data: { isActive: true, revokedAt: null, revokedById: null },
          });
        } else {
          const id = change === 'trainer suspension' ? trainer.id : athlete.id;
          await prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } });
        }
        const spy = vi.spyOn(users, 'findCapabilitySnapshot').mockImplementationOnce(async (id) => {
          const snapshot = await original(id);
          if (change === 'trainer revocation') {
            await prisma.trainerProfile.update({
              where: { userId: trainer.id },
              data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
            });
          } else {
            const suspendedId = change === 'trainer suspension' ? trainer.id : athlete.id;
            await prisma.user.update({ where: { id: suspendedId }, data: { status: 'SUSPENDED' } });
          }
          return snapshot;
        });
        try {
          if (action === 'overview') {
            await expect(dashboard.overview(actor, now)).resolves.toMatchObject({
              activeClients: 0,
              activeProgramAssignments: 0,
              completedProgramWorkouts30d: 0,
            });
          } else {
            await expect(dashboard.clientProgress(actor, relationship.id, now)).rejects.toThrow(
              new NotFoundException('Active trainer client not found'),
            );
          }
          expect(spy).toHaveBeenCalledExactlyOnceWith(trainer.id);
        } finally {
          spy.mockRestore();
        }
      }
    },
  );

  it.each(['trainer', 'athlete'] as const)(
    'rejects invitation creation and acceptance when the %s is suspended',
    async (side) => {
      const { trainer, athlete, relationship } = await fixture();
      await prisma.trainerAthleteRelationship.update({
        where: { id: relationship.id },
        data: { status: 'PENDING' },
      });
      await prisma.user.update({
        where: { id: side === 'trainer' ? trainer.id : athlete.id },
        data: { status: 'SUSPENDED' },
      });
      await expect(
        relationships.acceptPendingInvitation({
          relationshipId: relationship.id,
          actorId: athlete.id,
          respondedAt: new Date(),
        }),
      ).rejects.toBeInstanceOf(PendingInvitationConflict);
      expect(
        await prisma.trainerAthleteRelationship.findUniqueOrThrow({
          where: { id: relationship.id },
        }),
      ).toMatchObject({ status: 'PENDING', respondedAt: null });
      await prisma.trainerAthleteRelationship.delete({ where: { id: relationship.id } });
      await expect(
        relationships.createWithCurrentCapabilities({
          trainerId: trainer.id,
          athleteId: athlete.id,
          initiatedById: trainer.id,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(
        await prisma.trainerAthleteRelationship.count({
          where: { trainerId: trainer.id, athleteId: athlete.id },
        }),
      ).toBe(0);
    },
  );

  it.each(['trainer', 'athlete'] as const)(
    'requires the current recipient of a %s-initiated invitation at the repository boundary',
    async (side) => {
      const { trainer, athlete, relationship } = await fixture();
      const initiator = side === 'trainer' ? trainer.id : athlete.id;
      const recipient = side === 'trainer' ? athlete.id : trainer.id;
      const outsider = await prisma.user.create({
        data: {
          email: `outsider-${relationship.id}@example.test`,
          passwordHash: 'fixture-hash',
          role: 'ATHLETE',
        },
      });
      userIds.push(outsider.id);
      await prisma.trainerAthleteRelationship.update({
        where: { id: relationship.id },
        data: { status: 'PENDING', initiatedById: initiator },
      });
      const command = { relationshipId: relationship.id, respondedAt: new Date() };
      for (const actorId of [initiator, outsider.id]) {
        await expect(
          relationships.acceptPendingInvitation({ ...command, actorId }),
        ).rejects.toBeInstanceOf(PendingInvitationConflict);
      }
      expect(
        await prisma.trainerAthleteRelationship.findUniqueOrThrow({
          where: { id: relationship.id },
        }),
      ).toMatchObject({ status: 'PENDING', respondedAt: null });
      const eventKey = `trainer-relationship:${relationship.id}:trainer.invitation.accepted:v1`;
      expect(await prisma.outboxEvent.count({ where: { eventKey } })).toBe(0);
      await expect(
        relationships.acceptPendingInvitation({ ...command, actorId: recipient }),
      ).resolves.toMatchObject({ status: 'ACTIVE', respondedAt: command.respondedAt });
      expect(await prisma.outboxEvent.count({ where: { eventKey, actorUserId: recipient } })).toBe(
        1,
      );
    },
  );

  it('serializes invitation acceptance against a participant suspension that commits first', async () => {
    const { trainer, athlete, relationship } = await fixture();
    await prisma.trainerAthleteRelationship.update({
      where: { id: relationship.id },
      data: { status: 'PENDING' },
    });
    let acceptance: Promise<unknown> | undefined;
    let blocked = false;
    await prisma.$transaction(
      async (tx) => {
        const [holder] = await tx.$queryRaw<Array<{ pid: number }>>`
        SELECT pg_backend_pid() AS pid FROM "users" WHERE "id" = ${athlete.id} FOR UPDATE
      `;
        acceptance = relationships
          .acceptPendingInvitation({
            relationshipId: relationship.id,
            actorId: athlete.id,
            respondedAt: new Date(),
          })
          .then(
            () => 'ACCEPTED',
            (error: unknown) => error,
          );
        for (let attempt = 0; attempt < 40; attempt++) {
          const [state] = await tx.$queryRaw<Array<{ blocked: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity AS activity
            WHERE activity.datname = current_database()
              AND ${holder!.pid} = ANY(pg_blocking_pids(activity.pid))
          ) AS blocked
        `;
          if (state?.blocked) {
            blocked = true;
            break;
          }
          await new Promise<void>((resolve) => setTimeout(resolve, 50));
        }
        await tx.user.update({ where: { id: athlete.id }, data: { status: 'SUSPENDED' } });
      },
      { timeout: 15_000 },
    );
    expect(blocked).toBe(true);
    expect(await acceptance).toBeInstanceOf(PendingInvitationConflict);
    expect(
      await prisma.trainerAthleteRelationship.findUniqueOrThrow({
        where: { id: relationship.id },
      }),
    ).toMatchObject({ trainerId: trainer.id, status: 'PENDING', respondedAt: null });
  }, 20_000);

  it.each(['DECLINED', 'CANCELLED', 'TERMINATED'] as const)(
    'denies %s after suspension but permits active cleanup after trainer revocation',
    async (status) => {
      const { trainer, athlete, relationship } = await fixture();
      const actorId = trainer.id;
      const pending = status !== 'TERMINATED';
      if (pending) {
        await prisma.trainerAthleteRelationship.update({
          where: { id: relationship.id },
          data: {
            status: 'PENDING',
            initiatedById: status === 'DECLINED' ? athlete.id : trainer.id,
          },
        });
      }
      await prisma.trainerProfile.update({
        where: { userId: trainer.id },
        data: { isActive: false, revokedAt: new Date(), revokedById: trainer.id },
      });
      const cleanup = () =>
        status === 'TERMINATED'
          ? termination.terminateWithExerciseCopies({
              id: relationship.id,
              actorId,
              redactForTrainer: true,
            })
          : relationships.closePendingInvitation(
              status === 'DECLINED'
                ? { relationshipId: relationship.id, actorId, status, respondedAt: new Date() }
                : {
                    relationshipId: relationship.id,
                    actorId,
                    status,
                    endedAt: new Date(),
                    endReason: null,
                  },
            );
      await prisma.user.update({ where: { id: actorId }, data: { status: 'SUSPENDED' } });
      if (status === 'TERMINATED') {
        await expect(cleanup()).resolves.toEqual({ status: 'STATE_CHANGED' });
      } else {
        await expect(cleanup()).rejects.toBeInstanceOf(PendingInvitationConflict);
      }
      expect(
        await prisma.trainerAthleteRelationship.findUniqueOrThrow({
          where: { id: relationship.id },
        }),
      ).toMatchObject({
        status: pending ? 'PENDING' : 'ACTIVE',
        endedAt: null,
        respondedAt: null,
      });
      expect(await prisma.outboxEvent.count({ where: { actorUserId: actorId } })).toBe(0);
      await prisma.user.update({ where: { id: actorId }, data: { status: 'ACTIVE' } });
      const result = await cleanup();
      const row = 'relationship' in result ? result.relationship : result;
      expect(row).toMatchObject({ status, athleteId: athlete.id });
      expect(row).not.toHaveProperty('athlete.email');
      expect(await prisma.outboxEvent.count({ where: { actorUserId: actorId } })).toBe(1);
    },
  );
});
