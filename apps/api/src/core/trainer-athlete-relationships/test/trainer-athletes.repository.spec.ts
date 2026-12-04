import { publishRelationshipTransition } from '../repositories/publish-relationship-transition.js';
import { ConflictException } from '@nestjs/common';

import { PrismaService } from '#infra/database/index';
import { Prisma } from '#prisma/client';

import { InvitationAlreadyExists } from '../application/create-invitation.js';
import { PendingInvitationConflict } from '../application/pending-invitation-transition.js';
import { TrainerAthletesRepository } from '../repositories/trainer-athletes.repository.js';
import { fullRelationshipReadWhere } from '../policies/trainer-athlete-read.policy.js';
import {
  trainerAthleteHistoricalSelect,
  trainerAthleteSelect,
} from '../selects/trainer-athlete.select.js';

vi.mock('../repositories/publish-relationship-transition.js', () => ({
  publishRelationshipTransition: vi.fn(),
}));

describe('TrainerAthletesRepository', () => {
  let repository: TrainerAthletesRepository;

  const prisma = {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    user: { findMany: vi.fn() },

    trainerAthleteRelationship: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    repository = new TrainerAthletesRepository(prisma as unknown as PrismaService);
  });

  describe('findMany', () => {
    it('should return relationships with pagination metadata', async () => {
      const relationships = [
        {
          id: 'relationship-1',
          trainerId: 'trainer-1',
          athleteId: 'athlete-1',
          status: 'ACTIVE',
        },
      ];

      const where = {
        trainerId: 'trainer-1',
        status: 'ACTIVE',
      } satisfies Prisma.TrainerAthleteRelationshipWhereInput;

      prisma.$transaction.mockResolvedValue([relationships, 12]);

      const result = await repository.findMany({
        where,
        skip: 10,
        take: 5,
      });

      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenCalledWith({
        where,
        skip: 10,
        take: 5,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: trainerAthleteSelect,
      });

      expect(prisma.trainerAthleteRelationship.count).toHaveBeenCalledWith({
        where,
      });

      expect(prisma.$transaction).toHaveBeenCalledOnce();

      expect(result).toEqual({
        data: relationships,
        meta: {
          total: 12,
          skip: 10,
          take: 5,
          totalPages: 3,
        },
      });
    });

    it('should use custom ordering when provided', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);

      await repository.findMany({
        where: { athleteId: 'athlete-1' },
        skip: 0,
        take: 10,
        orderBy: [{ status: 'asc' }],
      });

      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ status: 'asc' }],
        }),
      );
    });

    it('should return empty results when no relationships exist', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);

      const result = await repository.findMany({
        where: { trainerId: 'trainer-1' },
        skip: 0,
        take: 10,
      });

      expect(result).toEqual({
        data: [],
        meta: {
          total: 0,
          skip: 0,
          take: 10,
          totalPages: 0,
        },
      });
    });
  });

  describe('findManyForParticipant', () => {
    it('never requeries open trainer contact fields after capability revocation', async () => {
      prisma.$transaction.mockResolvedValue([
        [
          { id: 'open', trainerId: 'trainer-1', athleteId: 'athlete-1', status: 'ACTIVE' },
          { id: 'pending', trainerId: 'trainer-1', athleteId: 'athlete-2', status: 'PENDING' },
        ],
        2,
      ]);

      const result = await repository.findManyForParticipant(
        { where: { trainerId: 'trainer-1' }, skip: 0, take: 20 },
        'trainer-1',
        false,
      );

      expect(result.data).toHaveLength(2);
      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenCalledTimes(1);
    });

    it('restricts the second SQL query to the current athlete side after revocation', async () => {
      const actorId = 'dual-user';
      const where = { OR: [{ trainerId: actorId }, { athleteId: actorId }] };
      prisma.$transaction.mockResolvedValue([
        [
          { id: 'former-trainer-open', trainerId: actorId, athleteId: 'other', status: 'ACTIVE' },
          {
            id: 'own-athlete-history',
            trainerId: 'trainer-2',
            athleteId: actorId,
            status: 'TERMINATED',
          },
        ],
        2,
      ]);
      prisma.trainerAthleteRelationship.findMany.mockResolvedValue([
        { id: 'own-athlete-history', athleteId: actorId, status: 'TERMINATED' },
      ]);

      await repository.findManyForParticipant({ where, skip: 0, take: 10 }, actorId, false);

      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenNthCalledWith(2, {
        where: {
          AND: [
            where,
            {
              id: { in: ['own-athlete-history'] },
              ...fullRelationshipReadWhere(actorId, false),
            },
          ],
        },
        select: trainerAthleteSelect,
      });
    });

    it('redacts trainer history but preserves athlete and open records', async () => {
      const actorId = 'dual-user';
      const where = {
        OR: [{ trainerId: actorId }, { athleteId: actorId }],
      } satisfies Prisma.TrainerAthleteRelationshipWhereInput;
      const restricted = [
        {
          id: 'trainer-history',
          trainerId: actorId,
          athleteId: 'athlete-1',
          status: 'TERMINATED',
          athlete: { id: 'athlete-1' },
        },
        {
          id: 'athlete-history',
          trainerId: 'other-trainer',
          athleteId: actorId,
          status: 'TERMINATED',
          athlete: { id: actorId },
        },
        {
          id: 'open-relationship',
          trainerId: actorId,
          athleteId: 'athlete-2',
          status: 'ACTIVE',
          athlete: { id: 'athlete-2' },
        },
      ];
      prisma.$transaction.mockResolvedValue([restricted, 3]);
      prisma.trainerAthleteRelationship.findMany.mockResolvedValue([
        {
          ...restricted[1],
          athlete: { id: actorId, email: 'me@example.com' },
        },
        {
          ...restricted[2],
          athlete: { id: 'athlete-2', email: 'active@example.com' },
        },
      ]);

      const result = await repository.findManyForParticipant(
        { where, skip: 0, take: 10 },
        actorId,
        true,
      );

      expect(result.data[0]).toEqual(restricted[0]);
      expect(result.data[0]?.athlete).not.toHaveProperty('email');
      expect(result.data[1]?.athlete).toHaveProperty('email', 'me@example.com');
      expect(result.data[2]?.athlete).toHaveProperty('email', 'active@example.com');
      expect(result.meta).toEqual({ total: 3, skip: 0, take: 10, totalPages: 1 });

      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenNthCalledWith(2, {
        where: {
          AND: [
            where,
            {
              id: { in: ['athlete-history', 'open-relationship'] },
              ...fullRelationshipReadWhere(actorId, true),
            },
          ],
        },
        select: expect.any(Object),
      });
    });

    it('does not requery contact fields for only historical trainer-side records', async () => {
      prisma.$transaction.mockResolvedValue([
        [{ id: 'former', trainerId: 'trainer-1', athleteId: 'athlete-1', status: 'DECLINED' }],
        1,
      ]);
      const result = await repository.findManyForParticipant(
        { where: { trainerId: 'trainer-1' }, skip: 0, take: 20 },
        'trainer-1',
        true,
      );

      expect(result.data).toHaveLength(1);
      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('findRestrictedById', () => {
    it('keeps only the restricted projection for open or ended relationships', async () => {
      prisma.trainerAthleteRelationship.findFirst.mockResolvedValue({
        id: 'active-relationship',
        status: 'ACTIVE',
      });

      const result = await repository.findRestrictedById('active-relationship', {
        trainerId: 'trainer-1',
      });

      expect(result).toMatchObject({ status: 'ACTIVE' });
      expect(prisma.trainerAthleteRelationship.findFirst).toHaveBeenCalledWith({
        where: {
          AND: [{ id: 'active-relationship' }, { trainerId: 'trainer-1' }],
        },
        select: trainerAthleteHistoricalSelect,
      });
    });
  });

  describe('findById', () => {
    it('should return a relationship by ID with conditions', async () => {
      const relationship = {
        id: 'relationship-1',
        trainerId: 'trainer-1',
        athleteId: 'athlete-1',
        status: 'ACTIVE',
      };

      prisma.trainerAthleteRelationship.findFirst.mockResolvedValue(relationship);

      const result = await repository.findById('relationship-1', {
        trainerId: 'trainer-1',
        status: 'ACTIVE',
      });

      expect(prisma.trainerAthleteRelationship.findFirst).toHaveBeenCalledWith({
        where: {
          AND: [
            { id: 'relationship-1' },
            {
              trainerId: 'trainer-1',
              status: 'ACTIVE',
            },
          ],
        },
        select: trainerAthleteSelect,
      });

      expect(result).toEqual(relationship);
    });

    it('should return null when relationship does not exist', async () => {
      prisma.trainerAthleteRelationship.findFirst.mockResolvedValue(null);

      const result = await repository.findById('missing-id');

      expect(result).toBeNull();
    });
  });

  describe('findOpenByPair', () => {
    it('should find a pending or active relationship', async () => {
      const relationship = {
        id: 'relationship-1',
        status: 'ACTIVE',
      };

      prisma.trainerAthleteRelationship.findFirst.mockResolvedValue(relationship);

      const result = await repository.findOpenByPair('trainer-1', 'athlete-1');

      expect(prisma.trainerAthleteRelationship.findFirst).toHaveBeenCalledWith({
        where: {
          trainerId: 'trainer-1',
          athleteId: 'athlete-1',
          status: {
            in: ['PENDING', 'ACTIVE'],
          },
        },
        select: {
          id: true,
          status: true,
        },
      });

      expect(result).toEqual(relationship);
    });

    it('should return null when no open relationship exists', async () => {
      prisma.trainerAthleteRelationship.findFirst.mockResolvedValue(null);

      const result = await repository.findOpenByPair('trainer-1', 'athlete-1');

      expect(result).toBeNull();
    });
  });

  describe('createWithCurrentCapabilities', () => {
    const invitation = {
      trainerId: 'trainer-1',
      athleteId: 'athlete-1',
      initiatedById: 'trainer-1',
    };

    const trainer = { id: 'trainer-1', role: 'TRAINER', trainerProfile: null };
    const athlete = { id: 'athlete-1', role: 'ATHLETE', trainerProfile: null };

    const tx = {
      $queryRaw: vi.fn(),
      user: { findMany: vi.fn() },
      trainerAthleteRelationship: { create: vi.fn() },
    };

    beforeEach(() => {
      vi.resetAllMocks();
      tx.$queryRaw.mockResolvedValueOnce([{ id: 'athlete-1' }, { id: 'trainer-1' }]);
      tx.$queryRaw.mockResolvedValueOnce([{ id: 'profile-1' }]);
      tx.user.findMany.mockResolvedValue([trainer, athlete]);
      tx.trainerAthleteRelationship.create.mockResolvedValue({
        id: 'relationship-1',
        ...invitation,
        status: 'PENDING',
      });
      prisma.$transaction.mockImplementation(async (callback) => callback(tx));
    });

    it('locks both users and the trainer profile before inserting', async () => {
      const result = await repository.createWithCurrentCapabilities(invitation);

      expect(result).toMatchObject({ status: 'PENDING', ...invitation });
      expect(publishRelationshipTransition).toHaveBeenCalledExactlyOnceWith(tx, result);
      expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
      expect(tx.$queryRaw.mock.calls[0]?.[0].join('')).toContain('FOR UPDATE');
      expect(tx.$queryRaw.mock.calls[0]?.[1].values).toEqual(['athlete-1', 'trainer-1']);
      expect(tx.$queryRaw.mock.calls[1]?.[0].join('')).toContain('"trainer_profiles"');
      expect(tx.$queryRaw.mock.calls[1]?.[0].join('')).toContain('FOR UPDATE');
      expect(tx.$queryRaw.mock.calls[1]?.[1]).toBe('trainer-1');
      expect(tx.user.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['athlete-1', 'trainer-1'] }, deletedAt: null, status: 'ACTIVE' },
        select: {
          id: true,
          role: true,
          trainerProfile: { select: { isActive: true } },
        },
      });
      expect(tx.trainerAthleteRelationship.create).toHaveBeenCalledWith({
        data: {
          trainer: { connect: { id: 'trainer-1' } },
          athlete: { connect: { id: 'athlete-1' } },
          initiatedBy: { connect: { id: 'trainer-1' } },
        },
        select: trainerAthleteSelect,
      });
    });

    it('supports an approved ATHLETE-role trainer', async () => {
      tx.user.findMany.mockResolvedValue([
        { ...trainer, role: 'ATHLETE', trainerProfile: { isActive: true } },
        athlete,
      ]);

      await expect(repository.createWithCurrentCapabilities(invitation)).resolves.toMatchObject({
        status: 'PENDING',
      });
    });

    it('refuses to insert when an existing TrainerProfile is revoked', async () => {
      tx.user.findMany.mockResolvedValue([
        { ...trainer, trainerProfile: { isActive: false } },
        athlete,
      ]);

      await expect(repository.createWithCurrentCapabilities(invitation)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.trainerAthleteRelationship.create).not.toHaveBeenCalled();
    });

    it('rejects the athlete becoming admin between preflight and transaction', async () => {
      tx.user.findMany.mockResolvedValue([trainer, { ...athlete, role: 'ADMIN' }]);

      await expect(repository.createWithCurrentCapabilities(invitation)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.trainerAthleteRelationship.create).not.toHaveBeenCalled();
    });

    it('rejects missing or soft-deleted participants', async () => {
      tx.user.findMany.mockResolvedValue([trainer]);

      await expect(repository.createWithCurrentCapabilities(invitation)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.trainerAthleteRelationship.create).not.toHaveBeenCalled();
    });

    it('rejects a missing account lock before querying the profile', async () => {
      tx.$queryRaw.mockReset();
      tx.$queryRaw.mockResolvedValueOnce([{ id: 'trainer-1' }]);

      await expect(repository.createWithCurrentCapabilities(invitation)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.$queryRaw).toHaveBeenCalledOnce();
      expect(tx.trainerAthleteRelationship.create).not.toHaveBeenCalled();
    });

    it('rolls back rather than bypassing the guard on a DB error', async () => {
      const error = new Error('Database unavailable');
      tx.$queryRaw.mockReset();
      tx.$queryRaw.mockRejectedValueOnce(error);

      await expect(repository.createWithCurrentCapabilities(invitation)).rejects.toBe(error);
      expect(tx.trainerAthleteRelationship.create).not.toHaveBeenCalled();
    });

    it('translates duplicate invitation writes after the transaction rejects', async () => {
      tx.trainerAthleteRelationship.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '7.10.1',
        }),
      );

      await expect(repository.createWithCurrentCapabilities(invitation)).rejects.toBeInstanceOf(
        InvitationAlreadyExists,
      );
      expect(tx.trainerAthleteRelationship.create).toHaveBeenCalledOnce();
    });

    it('preserves unrelated Prisma transaction failures', async () => {
      const error = new Prisma.PrismaClientKnownRequestError('Transaction conflict', {
        code: 'P2034',
        clientVersion: '7.10.1',
      });
      prisma.$transaction.mockRejectedValueOnce(error);

      await expect(repository.createWithCurrentCapabilities(invitation)).rejects.toBe(error);
    });

    it('prevents malformed requests from writing a non-participant initiator', async () => {
      await expect(
        repository.createWithCurrentCapabilities({ ...invitation, initiatedById: 'outsider' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('acceptPendingInvitation', () => {
    const command = {
      relationshipId: 'relationship-1',
      actorId: 'athlete-1',
      respondedAt: new Date('2026-11-01T10:00:00.000Z'),
    };

    beforeEach(() => {
      prisma.$queryRaw
        .mockResolvedValueOnce([
          { trainerId: 'trainer-1', athleteId: 'athlete-1', initiatedById: 'trainer-1' },
        ])
        .mockResolvedValueOnce([{ id: 'athlete-1' }, { id: 'trainer-1' }])
        .mockResolvedValueOnce([]);
      prisma.user.findMany.mockResolvedValue([
        { id: 'trainer-1', role: 'TRAINER', trainerProfile: null },
        { id: 'athlete-1', role: 'ATHLETE', trainerProfile: null },
      ]);
    });

    it('locks the pending relationship, users and trainer profile before acceptance', async () => {
      const accepted = { id: command.relationshipId, status: 'ACTIVE' };
      prisma.trainerAthleteRelationship.update.mockResolvedValueOnce(accepted);

      await expect(repository.acceptPendingInvitation(command)).resolves.toBe(accepted);
      expect(publishRelationshipTransition).toHaveBeenCalledExactlyOnceWith(prisma, accepted);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
      expect(prisma.$queryRaw.mock.calls[0]?.[0].join('')).toContain('FOR UPDATE');
      expect(prisma.$queryRaw.mock.calls[0]?.[0].join('')).toContain('"trainer_athletes"');
      expect(prisma.$queryRaw.mock.calls[1]?.[1].values).toEqual(['athlete-1', 'trainer-1']);
      expect(prisma.$queryRaw.mock.calls[2]?.[0].join('')).toContain('"trainer_profiles"');
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['athlete-1', 'trainer-1'] }, deletedAt: null, status: 'ACTIVE' },
        select: { id: true, role: true, trainerProfile: { select: { isActive: true } } },
      });

      expect(prisma.trainerAthleteRelationship.update).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: command.relationshipId,
          status: 'PENDING',
          trainerId: 'trainer-1',
          athleteId: 'athlete-1',
          initiatedById: 'trainer-1',
        },
        data: { status: 'ACTIVE', respondedAt: command.respondedAt },
        select: trainerAthleteSelect,
      });
    });

    it.each(['trainer-1', 'outsider'])(
      'denies acceptance by non-recipient %s before any participant lock or write',
      async (actorId) => {
        await expect(
          repository.acceptPendingInvitation({ ...command, actorId }),
        ).rejects.toBeInstanceOf(PendingInvitationConflict);
        expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
        expect(prisma.user.findMany).not.toHaveBeenCalled();
        expect(prisma.trainerAthleteRelationship.update).not.toHaveBeenCalled();
        expect(publishRelationshipTransition).not.toHaveBeenCalled();
      },
    );

    it('denies acceptance when either account is no longer eligible', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 'trainer-1', role: 'TRAINER', trainerProfile: null },
      ]);
      await expect(repository.acceptPendingInvitation(command)).rejects.toBeInstanceOf(
        PendingInvitationConflict,
      );
      expect(prisma.trainerAthleteRelationship.update).not.toHaveBeenCalled();
      expect(publishRelationshipTransition).not.toHaveBeenCalled();
    });

    it('denies acceptance when the trainer profile is revoked', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 'trainer-1', role: 'TRAINER', trainerProfile: { isActive: false } },
        { id: 'athlete-1', role: 'ATHLETE', trainerProfile: null },
      ]);
      await expect(repository.acceptPendingInvitation(command)).rejects.toBeInstanceOf(
        PendingInvitationConflict,
      );
      expect(prisma.trainerAthleteRelationship.update).not.toHaveBeenCalled();
      expect(publishRelationshipTransition).not.toHaveBeenCalled();
    });

    it('translates a failed conditional write to an acceptance conflict', async () => {
      prisma.trainerAthleteRelationship.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '7.10.1',
        }),
      );

      await expect(repository.acceptPendingInvitation(command)).rejects.toBeInstanceOf(
        PendingInvitationConflict,
      );
    });

    it('preserves unrelated Prisma failures', async () => {
      const error = new Prisma.PrismaClientKnownRequestError('Transaction conflict', {
        code: 'P2034',
        clientVersion: '7.10.1',
      });
      prisma.trainerAthleteRelationship.update.mockRejectedValueOnce(error);

      await expect(repository.acceptPendingInvitation(command)).rejects.toBe(error);
    });
  });

  describe('closePendingInvitation', () => {
    const relationshipId = 'relationship-1';
    const timestamp = new Date('2026-11-01T10:00:00.000Z');

    beforeEach(() => {
      prisma.$queryRaw
        .mockResolvedValueOnce([
          { trainerId: 'trainer-1', athleteId: 'athlete-1', initiatedById: 'trainer-1' },
        ])
        .mockResolvedValueOnce([{ id: 'trainer-1' }]);
    });

    it('rejects an inactive actor before changing pending state', async () => {
      prisma.$queryRaw.mockReset();
      prisma.$queryRaw
        .mockResolvedValueOnce([
          { trainerId: 'trainer-1', athleteId: 'athlete-1', initiatedById: 'trainer-1' },
        ])
        .mockResolvedValueOnce([]);
      await expect(
        repository.closePendingInvitation({
          relationshipId,
          actorId: 'athlete-1',
          status: 'DECLINED',
          respondedAt: timestamp,
        }),
      ).rejects.toBeInstanceOf(PendingInvitationConflict);
      expect(prisma.trainerAthleteRelationship.update).not.toHaveBeenCalled();
      expect(publishRelationshipTransition).not.toHaveBeenCalled();
    });

    it('rejects a decline by the initiator under the relationship lock', async () => {
      await expect(
        repository.closePendingInvitation({
          relationshipId,
          actorId: 'trainer-1',
          status: 'DECLINED',
          respondedAt: timestamp,
        }),
      ).rejects.toBeInstanceOf(PendingInvitationConflict);
      expect(prisma.trainerAthleteRelationship.update).not.toHaveBeenCalled();
    });

    it('records a decline response on a pending invitation with the athlete projection', async () => {
      const declined = { id: relationshipId, status: 'DECLINED' };
      prisma.trainerAthleteRelationship.update.mockResolvedValueOnce(declined);

      await expect(
        repository.closePendingInvitation({
          relationshipId,
          status: 'DECLINED',
          respondedAt: timestamp,
          actorId: 'athlete-1',
        }),
      ).resolves.toBe(declined);
      expect(publishRelationshipTransition).toHaveBeenCalledExactlyOnceWith(prisma, declined);

      expect(prisma.trainerAthleteRelationship.update).toHaveBeenCalledExactlyOnceWith({
        where: { id: relationshipId, status: 'PENDING' },
        data: { status: 'DECLINED', respondedAt: timestamp },
        select: trainerAthleteSelect,
      });
    });

    it('records cancellation on a pending invitation with the restricted trainer projection', async () => {
      const cancelled = { id: relationshipId, status: 'CANCELLED' };
      prisma.trainerAthleteRelationship.update.mockResolvedValueOnce(cancelled);

      await expect(
        repository.closePendingInvitation({
          relationshipId,
          status: 'CANCELLED',
          endedAt: timestamp,
          actorId: 'trainer-1',
          endReason: 'Changed my plans',
        }),
      ).resolves.toBe(cancelled);
      expect(publishRelationshipTransition).toHaveBeenCalledExactlyOnceWith(prisma, cancelled);

      expect(prisma.trainerAthleteRelationship.update).toHaveBeenCalledExactlyOnceWith({
        where: { id: relationshipId, status: 'PENDING' },
        data: {
          status: 'CANCELLED',
          endedAt: timestamp,
          endedBy: { connect: { id: 'trainer-1' } },
          endReason: 'Changed my plans',
        },
        select: trainerAthleteHistoricalSelect,
      });
    });
  });

  describe('findActiveTrainerIdsForAthlete', () => {
    it('should return IDs of active trainers', async () => {
      prisma.trainerAthleteRelationship.findMany.mockResolvedValue([
        { trainerId: 'trainer-1' },
        { trainerId: 'trainer-2' },
      ]);

      const result = await repository.findActiveTrainerIdsForAthlete('athlete-1');

      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenCalledWith({
        where: {
          athleteId: 'athlete-1',
          status: 'ACTIVE',
          athlete: { is: { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } } },
        },
        select: {
          trainerId: true,
        },
      });

      expect(result).toEqual(['trainer-1', 'trainer-2']);
    });

    it('should return an empty array when no active trainers exist', async () => {
      prisma.trainerAthleteRelationship.findMany.mockResolvedValue([]);

      const result = await repository.findActiveTrainerIdsForAthlete('athlete-1');

      expect(result).toEqual([]);
    });
  });

  describe('findActiveAthleteIdsForTrainer', () => {
    it('should return IDs of active athletes', async () => {
      prisma.trainerAthleteRelationship.findMany.mockResolvedValue([
        { athleteId: 'athlete-1' },
        { athleteId: 'athlete-2' },
      ]);

      const result = await repository.findActiveAthleteIdsForTrainer('trainer-1');

      expect(prisma.trainerAthleteRelationship.findMany).toHaveBeenCalledWith({
        where: {
          trainerId: 'trainer-1',
          status: 'ACTIVE',
          trainer: {
            is: {
              deletedAt: null,
              status: 'ACTIVE',
              role: { not: 'ADMIN' },
              OR: [
                { trainerProfile: { is: { isActive: true } } },
                { role: 'TRAINER', trainerProfile: { is: null } },
              ],
            },
          },
        },
        select: {
          athleteId: true,
        },
      });

      expect(result).toEqual(['athlete-1', 'athlete-2']);
    });

    it('should return an empty array when no active athletes exist', async () => {
      prisma.trainerAthleteRelationship.findMany.mockResolvedValue([]);

      const result = await repository.findActiveAthleteIdsForTrainer('trainer-1');

      expect(result).toEqual([]);
    });
  });
});
