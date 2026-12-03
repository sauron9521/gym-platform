import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { InvitationAlreadyExists } from '../application/create-invitation.js';
import { PendingInvitationConflict } from '../application/pending-invitation-transition.js';
import { TrainerAthletesRepository } from '../repositories/trainer-athletes.repository.js';
import {
  fullRelationshipReadWhere,
  participantRelationshipReadWhere,
  trainerRelationshipReadWhere,
} from '../policies/trainer-athlete-read.policy.js';
import { TrainerAthletesService } from '../services/trainer-athletes.service.js';
import { TrainerAthleteTerminationService } from '../services/trainer-athlete-termination.service.js';

import type { TrainerAthleteActor } from '../types/trainer-athlete.types.js';

describe('TrainerAthletesService', () => {
  let service: TrainerAthletesService;

  const repository = {
    acceptPendingInvitation: vi.fn(),
    createWithCurrentCapabilities: vi.fn(),
    findMany: vi.fn(),
    findManyForParticipant: vi.fn(),
    findById: vi.fn(),
    findRestrictedById: vi.fn(),
    findOpenByPair: vi.fn(),
    closePendingInvitation: vi.fn(),
    findActiveTrainerIdsForAthlete: vi.fn(),
    findActiveAthleteIdsForTrainer: vi.fn(),
  };

  const terminationService = {
    terminateWithExerciseCopies: vi.fn(),
  };

  const usersService = {
    getAccountCapabilities: vi.fn(),
  };

  const trainer: TrainerAthleteActor = {
    id: 'trainer-1',
    role: 'TRAINER',
  };

  const athlete: TrainerAthleteActor = {
    id: 'athlete-1',
    role: 'ATHLETE',
  };

  const admin: TrainerAthleteActor = {
    id: 'admin-1',
    role: 'ADMIN',
  };

  const pendingRelationship = {
    id: 'relationship-1',
    trainerId: trainer.id,
    athleteId: athlete.id,
    initiatedById: trainer.id,
    status: 'PENDING',
  };

  const activeRelationship = {
    ...pendingRelationship,
    status: 'ACTIVE',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    usersService.getAccountCapabilities.mockImplementation(async (id: string) => ({
      athlete: id !== admin.id,
      trainer: id.startsWith('trainer-'),
      admin: id === admin.id,
    }));
    repository.findActiveTrainerIdsForAthlete.mockResolvedValue([]);

    service = new TrainerAthletesService(
      repository as unknown as TrainerAthletesRepository,
      terminationService as unknown as TrainerAthleteTerminationService,
      usersService,
    );
  });

  describe('create', () => {
    it('rejects if trainer approval is revoked after the initial capability lookup', async () => {
      repository.findOpenByPair.mockResolvedValue(null);
      repository.createWithCurrentCapabilities.mockRejectedValue(
        new ConflictException('Relationship participants are no longer eligible'),
      );

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toThrow(
        ConflictException,
      );

      expect(usersService.getAccountCapabilities).toHaveBeenCalledTimes(2);
      expect(repository.createWithCurrentCapabilities).toHaveBeenCalledExactlyOnceWith({
        trainerId: trainer.id,
        athleteId: athlete.id,
        initiatedById: trainer.id,
      });
    });

    it('rejects if the target athlete loses eligibility during the invitation transaction', async () => {
      repository.findOpenByPair.mockResolvedValue(null);
      repository.createWithCurrentCapabilities.mockRejectedValue(
        new ConflictException('Relationship participants are no longer eligible'),
      );

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toThrow(
        ConflictException,
      );
      expect(repository.createWithCurrentCapabilities).toHaveBeenCalledOnce();
    });

    it('approved ATHLETE can invite an athlete without changing session role', async () => {
      usersService.getAccountCapabilities.mockImplementation(async (id: string) => ({
        athlete: true,
        trainer: id === athlete.id,
        admin: false,
      }));
      repository.findOpenByPair.mockResolvedValue(null);
      repository.createWithCurrentCapabilities.mockResolvedValue({
        ...pendingRelationship,
        trainerId: athlete.id,
        athleteId: 'athlete-2',
        initiatedById: athlete.id,
      });

      const result = await service.create(athlete, { userId: 'athlete-2' });

      expect(result).toMatchObject({ trainerId: athlete.id, athleteId: 'athlete-2' });
      expect(repository.findOpenByPair).toHaveBeenCalledExactlyOnceWith(athlete.id, 'athlete-2');
    });

    it('allows a regular athlete to invite a newly approved ATHLETE-role trainer', async () => {
      usersService.getAccountCapabilities.mockImplementation(async (id: string) => ({
        athlete: true,
        trainer: id === 'approved-1',
        admin: false,
      }));
      repository.findOpenByPair.mockResolvedValue(null);
      repository.createWithCurrentCapabilities.mockResolvedValue(pendingRelationship);

      await service.create(athlete, { userId: 'approved-1' });

      expect(repository.findOpenByPair).toHaveBeenCalledExactlyOnceWith('approved-1', athlete.id);
    });

    it('rejects a revoked TRAINER session trying to invite an athlete', async () => {
      usersService.getAccountCapabilities.mockImplementation(async () => ({
        athlete: true,
        trainer: false,
        admin: false,
      }));

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.findOpenByPair).not.toHaveBeenCalled();
      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('rejects an athlete inviting a trainer whose capability was revoked', async () => {
      usersService.getAccountCapabilities.mockImplementation(async () => ({
        athlete: true,
        trainer: false,
        admin: false,
      }));

      await expect(service.create(athlete, { userId: trainer.id })).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('rejects ambiguous dual-trainer invitations', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: true,
        admin: false,
      });

      await expect(service.create(trainer, { userId: 'another-trainer' })).rejects.toThrow(
        new BadRequestException('Invitation roles are ambiguous'),
      );
      expect(repository.findOpenByPair).not.toHaveBeenCalled();
    });

    it('does not permit a new invitation after an account capability lookup fails', async () => {
      usersService.getAccountCapabilities.mockRejectedValue(new Error('Database unavailable'));

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toThrow(
        'Database unavailable',
      );
      expect(repository.findOpenByPair).not.toHaveBeenCalled();
      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('does not permit an athlete to invite an admin target', async () => {
      usersService.getAccountCapabilities.mockImplementation(async (id: string) => ({
        athlete: id !== admin.id,
        trainer: false,
        admin: id === admin.id,
      }));

      await expect(service.create(athlete, { userId: admin.id })).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('should allow a trainer to invite an athlete', async () => {
      repository.findOpenByPair.mockResolvedValue(null);
      repository.createWithCurrentCapabilities.mockResolvedValue(pendingRelationship);

      const result = await service.create(trainer, {
        userId: athlete.id,
      });

      expect(result).toEqual(pendingRelationship);

      expect(repository.findOpenByPair).toHaveBeenCalledWith(trainer.id, athlete.id);

      expect(repository.createWithCurrentCapabilities).toHaveBeenCalledWith({
        trainerId: trainer.id,
        athleteId: athlete.id,
        initiatedById: trainer.id,
      });
    });

    it('should allow an athlete to invite a trainer', async () => {
      repository.findOpenByPair.mockResolvedValue(null);
      repository.createWithCurrentCapabilities.mockResolvedValue({
        ...pendingRelationship,
        initiatedById: athlete.id,
      });

      await service.create(athlete, {
        userId: trainer.id,
      });

      expect(repository.createWithCurrentCapabilities).toHaveBeenCalledWith({
        trainerId: trainer.id,
        athleteId: athlete.id,
        initiatedById: athlete.id,
      });
    });

    it('should reject creating a relationship with yourself', async () => {
      await expect(service.create(trainer, { userId: trainer.id })).rejects.toThrow(
        new BadRequestException('You cannot create a relationship with yourself'),
      );

      expect(usersService.getAccountCapabilities).not.toHaveBeenCalled();
      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('should reject a missing target user', async () => {
      usersService.getAccountCapabilities
        .mockResolvedValueOnce({ athlete: true, trainer: true, admin: false })
        .mockRejectedValueOnce(new NotFoundException('User not found'));

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toThrow(
        NotFoundException,
      );

      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('should reject a trainer inviting another trainer', async () => {
      await expect(service.create(trainer, { userId: trainer.id + '-2' })).rejects.toThrow(
        BadRequestException,
      );

      expect(repository.findOpenByPair).not.toHaveBeenCalled();
      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('should reject an athlete inviting another athlete', async () => {
      await expect(service.create(athlete, { userId: athlete.id + '-2' })).rejects.toThrow(
        new BadRequestException('An athlete and an active trainer are required'),
      );

      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('should reject users with unsupported roles', async () => {
      await expect(service.create(admin, { userId: athlete.id })).rejects.toThrow(
        new ForbiddenException('Only athletes and active trainers can invite participants'),
      );

      expect(usersService.getAccountCapabilities).toHaveBeenCalledExactlyOnceWith(admin.id);
      expect(repository.findOpenByPair).not.toHaveBeenCalled();
      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('should reject an existing pending or active relationship', async () => {
      repository.findOpenByPair.mockResolvedValue({
        id: 'relationship-existing',
        status: 'ACTIVE',
      });

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toThrow(
        ConflictException,
      );

      expect(repository.createWithCurrentCapabilities).not.toHaveBeenCalled();
    });

    it('should handle a concurrent duplicate request', async () => {
      repository.findOpenByPair.mockResolvedValue(null);

      repository.createWithCurrentCapabilities.mockRejectedValue(new InvitationAlreadyExists());

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toThrow(
        new ConflictException('An active or pending relationship already exists'),
      );
      expect(repository.createWithCurrentCapabilities).toHaveBeenCalledOnce();
    });

    it('preserves unrelated invitation write failures', async () => {
      repository.findOpenByPair.mockResolvedValue(null);
      const error = new Error('Unexpected invitation failure');
      repository.createWithCurrentCapabilities.mockRejectedValueOnce(error);

      await expect(service.create(trainer, { userId: athlete.id })).rejects.toBe(error);
    });
  });

  describe('findMany', () => {
    it('allows an approved ATHLETE-role trainer to list active collaborations', async () => {
      const approvedTrainer: TrainerAthleteActor = { id: trainer.id, role: 'ATHLETE' };
      repository.findManyForParticipant.mockResolvedValue({
        data: [activeRelationship],
        meta: { total: 1, skip: 0, take: 20, totalPages: 1 },
      });

      await service.findMany(approvedTrainer, { page: 1, limit: 20 });

      expect(repository.findManyForParticipant).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.any(Object) }),
        trainer.id,
        true,
      );
    });

    it('scopes Trainer dashboard pagination in PostgreSQL before counting', async () => {
      const response = {
        data: [activeRelationship],
        meta: { total: 1, skip: 8, take: 8, totalPages: 2 },
      };
      repository.findManyForParticipant.mockResolvedValue(response);
      const result = await service.findMany(trainer, {
        page: 2,
        limit: 8,
        status: 'ACTIVE',
        scope: 'trainer',
      });

      expect(result).toEqual(response);
      expect(repository.findManyForParticipant).toHaveBeenCalledWith(
        {
          where: { ...trainerRelationshipReadWhere(trainer.id, true), status: 'ACTIVE' },
          skip: 8,
          take: 8,
        },
        trainer.id,
        true,
      );
    });

    it('rejects trainer-scoped reads for athletes and revoked trainers before querying', async () => {
      for (const actor of [athlete, trainer]) {
        usersService.getAccountCapabilities.mockResolvedValueOnce({
          athlete: true,
          trainer: false,
          admin: false,
        });
        await expect(
          service.findMany(actor, { page: 1, limit: 8, scope: 'trainer' }),
        ).rejects.toThrow(ForbiddenException);
      }
      expect(repository.findManyForParticipant).not.toHaveBeenCalled();
    });

    it('keeps only redacted trainer-side reads after TrainerProfile revocation', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: false,
        admin: false,
      });
      repository.findManyForParticipant.mockResolvedValue({
        data: [],
        meta: { total: 0, skip: 0, take: 20, totalPages: 0 },
      });

      await service.findMany(trainer, { page: 1, limit: 20 });

      expect(repository.findManyForParticipant).toHaveBeenCalledWith(
        expect.any(Object),
        trainer.id,
        false,
      );
    });

    it('rejects reading relationships with an obsolete ATHLETE session after admin promotion', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: false,
        trainer: false,
        admin: true,
      });

      await expect(service.findMany(athlete, { page: 1, limit: 20 })).rejects.toThrow(
        ForbiddenException,
      );
      expect(repository.findManyForParticipant).not.toHaveBeenCalled();
    });

    it('fails closed when the current account is deleted or unavailable', async () => {
      usersService.getAccountCapabilities.mockRejectedValue(
        new NotFoundException('User not found'),
      );

      await expect(service.findMany(athlete, { page: 1, limit: 20 })).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.findManyForParticipant).not.toHaveBeenCalled();
    });

    it('should return relationships for the current trainer', async () => {
      const response = {
        data: [pendingRelationship],
        meta: {
          total: 1,
          skip: 0,
          take: 20,
          totalPages: 1,
        },
      };

      repository.findManyForParticipant.mockResolvedValue(response);

      const result = await service.findMany(trainer, {
        page: 1,
        limit: 20,
        status: 'PENDING',
      });

      expect(result).toEqual(response);

      expect(repository.findManyForParticipant).toHaveBeenCalledWith(
        {
          where: {
            ...participantRelationshipReadWhere(trainer.id),
            status: 'PENDING',
          },
          skip: 0,
          take: 20,
        },
        trainer.id,
        true,
      );
    });

    it('should reject invalid pagination', async () => {
      await expect(
        service.findMany(trainer, {
          page: 0,
          limit: 20,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repository.findManyForParticipant).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('returns redacted details for a revoked trainer with an ACTIVE relationship', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: false,
        admin: false,
      });
      const redacted = {
        id: activeRelationship.id,
        trainerId: trainer.id,
        athleteId: athlete.id,
        status: 'ACTIVE',
        athlete: { id: athlete.id, role: 'ATHLETE' },
      };
      repository.findById.mockResolvedValue(null);
      repository.findRestrictedById.mockResolvedValue(redacted);

      const result = await service.findOne(activeRelationship.id, trainer);

      expect(result).toEqual(redacted);
      expect(repository.findById).toHaveBeenCalledWith(
        activeRelationship.id,
        fullRelationshipReadWhere(trainer.id, false),
      );
      expect(repository.findRestrictedById).toHaveBeenCalledWith(
        activeRelationship.id,
        trainerRelationshipReadWhere(trainer.id),
      );
    });

    it('allows cleanup reads for revoked trainers with PENDING relationships', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: false,
        admin: false,
      });
      repository.findById.mockResolvedValue(null);
      repository.findRestrictedById.mockResolvedValue(pendingRelationship);

      await expect(service.findOne(pendingRelationship.id, trainer)).resolves.toMatchObject({
        status: 'PENDING',
      });
    });

    it('rejects detail reads for newly promoted admins even with an old TRAINER session', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: false,
        trainer: false,
        admin: true,
      });

      await expect(service.findOne(activeRelationship.id, trainer)).rejects.toThrow(
        ForbiddenException,
      );
      expect(repository.findById).not.toHaveBeenCalled();
      expect(repository.findRestrictedById).not.toHaveBeenCalled();
    });

    it('allows currently eligible participants even if their session had an ADMIN role', async () => {
      const oldAdminSession: TrainerAthleteActor = { id: athlete.id, role: 'ADMIN' };
      repository.findById.mockResolvedValue(pendingRelationship);

      await expect(service.findOne(pendingRelationship.id, oldAdminSession)).resolves.toEqual(
        pendingRelationship,
      );
      expect(repository.findById).toHaveBeenCalledWith(
        pendingRelationship.id,
        fullRelationshipReadWhere(athlete.id, false),
      );
    });

    it('redacts former trainer history even when the session role is ATHLETE', async () => {
      const approvedTrainer: TrainerAthleteActor = { id: trainer.id, role: 'ATHLETE' };
      const restricted = {
        id: 'relationship-1',
        trainerId: trainer.id,
        athleteId: athlete.id,
        status: 'TERMINATED',
        athlete: { id: athlete.id, role: 'ATHLETE' },
      };
      repository.findById.mockResolvedValue(null);
      repository.findRestrictedById.mockResolvedValue(restricted);

      await expect(service.findOne(restricted.id, approvedTrainer)).resolves.toEqual(restricted);
      expect(repository.findRestrictedById).toHaveBeenCalledWith(
        restricted.id,
        trainerRelationshipReadWhere(trainer.id),
      );
    });

    it('should return a relationship for its participant', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);

      const result = await service.findOne(pendingRelationship.id, trainer);

      expect(result).toEqual(pendingRelationship);

      expect(repository.findById).toHaveBeenCalledWith(
        pendingRelationship.id,
        fullRelationshipReadWhere(trainer.id, true),
      );

      expect(repository.findRestrictedById).not.toHaveBeenCalled();
    });

    it('should hide relationships from unrelated users', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(
        service.findOne('relationship-1', {
          id: 'another-user',
          role: 'ATHLETE',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should return historical relationship data for a former trainer', async () => {
      const historicalRelationship = {
        ...activeRelationship,
        status: 'TERMINATED',
        athlete: {
          id: athlete.id,
          role: 'ATHLETE',
        },
        trainer: {
          id: trainer.id,
          role: 'TRAINER',
        },
        initiatedBy: {
          id: trainer.id,
          role: 'TRAINER',
        },
        endedBy: null,
      };

      // No active or pending relationship exists.
      repository.findById.mockResolvedValue(null);

      // The repository returns a safe historical projection.
      repository.findRestrictedById.mockResolvedValue(historicalRelationship);

      const result = await service.findOne(historicalRelationship.id, trainer);

      expect(result).toEqual(historicalRelationship);

      expect(repository.findRestrictedById).toHaveBeenCalledWith(
        historicalRelationship.id,
        trainerRelationshipReadWhere(trainer.id),
      );

      expect(repository.findById).toHaveBeenCalledWith(
        historicalRelationship.id,
        fullRelationshipReadWhere(trainer.id, true),
      );
    });

    it('should preserve full historical relationship access for the athlete', async () => {
      const historicalRelationship = {
        ...activeRelationship,
        status: 'TERMINATED',
        athlete: {
          id: athlete.id,
          email: 'athlete@example.com',
          role: 'ATHLETE',
        },
        trainer: {
          id: trainer.id,
          email: 'trainer@example.com',
          role: 'TRAINER',
        },
      };

      repository.findById.mockResolvedValue(historicalRelationship);

      const result = await service.findOne(historicalRelationship.id, athlete);

      expect(result).toEqual(historicalRelationship);

      expect(repository.findById).toHaveBeenCalledWith(
        historicalRelationship.id,
        fullRelationshipReadWhere(athlete.id, false),
      );

      // The athlete must not use the restricted trainer path.
      expect(repository.findRestrictedById).not.toHaveBeenCalled();
    });
  });

  describe('accept', () => {
    it('rejects accepting when the trainer capability has been revoked', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      usersService.getAccountCapabilities.mockImplementation(async () => ({
        athlete: true,
        trainer: false,
        admin: false,
      }));

      await expect(service.accept(pendingRelationship.id, athlete)).rejects.toThrow(
        ConflictException,
      );
      expect(repository.acceptPendingInvitation).not.toHaveBeenCalled();
    });

    it('allows an approved ATHLETE-role trainer to accept an athlete invitation', async () => {
      repository.findById.mockResolvedValue({
        ...pendingRelationship,
        initiatedById: athlete.id,
      });
      repository.acceptPendingInvitation.mockResolvedValue(activeRelationship);
      const approvedTrainer: TrainerAthleteActor = { id: trainer.id, role: 'ATHLETE' };

      await expect(service.accept(pendingRelationship.id, approvedTrainer)).resolves.toEqual(
        activeRelationship,
      );
      expect(repository.acceptPendingInvitation).toHaveBeenCalledExactlyOnceWith({
        relationshipId: pendingRelationship.id,
        actorId: approvedTrainer.id,
        respondedAt: expect.any(Date),
      });
    });

    it('rejects activation after an actor is promoted to admin', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      usersService.getAccountCapabilities.mockImplementation(async (id: string) => ({
        athlete: id !== athlete.id ? true : false,
        trainer: false,
        admin: id === athlete.id,
      }));

      await expect(service.accept(pendingRelationship.id, athlete)).rejects.toThrow(
        ForbiddenException,
      );
      expect(repository.acceptPendingInvitation).not.toHaveBeenCalled();
    });

    it('rejects acceptance when the athlete account is not eligible', async () => {
      repository.findById.mockResolvedValue({
        ...pendingRelationship,
        initiatedById: athlete.id,
      });
      usersService.getAccountCapabilities.mockImplementation(async (id: string) => ({
        athlete: id !== athlete.id,
        trainer: id === trainer.id,
        admin: false,
      }));

      await expect(service.accept(pendingRelationship.id, trainer)).rejects.toThrow(
        ConflictException,
      );
      expect(repository.acceptPendingInvitation).not.toHaveBeenCalled();
    });

    it('does not activate a pending relationship when capability lookup fails', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      usersService.getAccountCapabilities.mockRejectedValue(new Error('Database unavailable'));

      await expect(service.accept(pendingRelationship.id, athlete)).rejects.toThrow(
        'Database unavailable',
      );
      expect(repository.acceptPendingInvitation).not.toHaveBeenCalled();
    });

    it('should allow the recipient to accept a request', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      repository.acceptPendingInvitation.mockResolvedValue(activeRelationship);

      const result = await service.accept(pendingRelationship.id, athlete);

      expect(result).toEqual(activeRelationship);

      expect(repository.acceptPendingInvitation).toHaveBeenCalledExactlyOnceWith({
        relationshipId: pendingRelationship.id,
        actorId: athlete.id,
        respondedAt: expect.any(Date),
      });
    });

    it('should reject acceptance by the initiator', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);

      await expect(service.accept(pendingRelationship.id, trainer)).rejects.toThrow(
        ForbiddenException,
      );

      expect(repository.acceptPendingInvitation).not.toHaveBeenCalled();
    });

    it('should reject accepting a non-pending relationship', async () => {
      repository.findById.mockResolvedValue(activeRelationship);

      await expect(service.accept(activeRelationship.id, athlete)).rejects.toThrow(
        ConflictException,
      );

      expect(repository.acceptPendingInvitation).not.toHaveBeenCalled();
    });

    it('preserves the HTTP conflict when the conditional acceptance loses', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      repository.acceptPendingInvitation.mockRejectedValue(new PendingInvitationConflict());

      await expect(service.accept(pendingRelationship.id, athlete)).rejects.toMatchObject({
        status: 409,
        message: 'Relationship state has changed. Reload and try again.',
      });
    });

    it('propagates unexpected acceptance errors', async () => {
      const error = new Error('Database unavailable');
      repository.findById.mockResolvedValue(pendingRelationship);
      repository.acceptPendingInvitation.mockRejectedValue(error);

      await expect(service.accept(pendingRelationship.id, athlete)).rejects.toBe(error);
    });
  });

  describe('decline', () => {
    it('still allows the revoked trainer recipient to decline a pending request', async () => {
      repository.findById.mockResolvedValue({
        ...pendingRelationship,
        initiatedById: athlete.id,
      });
      usersService.getAccountCapabilities.mockImplementation(async () => ({
        athlete: true,
        trainer: false,
        admin: false,
      }));
      repository.closePendingInvitation.mockResolvedValue({
        ...pendingRelationship,
        status: 'DECLINED',
      });

      await service.decline(pendingRelationship.id, trainer);

      expect(repository.closePendingInvitation).toHaveBeenCalledOnce();
    });

    it('denies a stale session when the participant becomes admin', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: false,
        trainer: false,
        admin: true,
      });

      await expect(service.decline(pendingRelationship.id, athlete)).rejects.toThrow(
        ForbiddenException,
      );
      expect(repository.closePendingInvitation).not.toHaveBeenCalled();
    });

    it('should allow the recipient to decline a request', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);

      repository.closePendingInvitation.mockResolvedValue({
        ...pendingRelationship,
        status: 'DECLINED',
      });

      const result = await service.decline(pendingRelationship.id, athlete);

      expect(result.status).toBe('DECLINED');

      expect(repository.closePendingInvitation).toHaveBeenCalledExactlyOnceWith({
        relationshipId: pendingRelationship.id,
        status: 'DECLINED',
        respondedAt: expect.any(Date),
        actorId: athlete.id,
      });
    });

    it('redacts decline responses for approved ATHLETE-role trainers', async () => {
      const approvedTrainer: TrainerAthleteActor = { id: trainer.id, role: 'ATHLETE' };
      repository.findById.mockResolvedValue({
        ...pendingRelationship,
        initiatedById: athlete.id,
      });
      repository.closePendingInvitation.mockResolvedValue({
        ...pendingRelationship,
        status: 'DECLINED',
      });

      await service.decline(pendingRelationship.id, approvedTrainer);

      expect(repository.closePendingInvitation).toHaveBeenCalledExactlyOnceWith({
        relationshipId: pendingRelationship.id,
        status: 'DECLINED',
        respondedAt: expect.any(Date),
        actorId: trainer.id,
      });
    });

    it('should reject decline by the initiator', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);

      await expect(service.decline(pendingRelationship.id, trainer)).rejects.toThrow(
        ForbiddenException,
      );

      expect(repository.closePendingInvitation).not.toHaveBeenCalled();
    });
  });

  describe('cancel', () => {
    it('allows revoked trainer initiator to cancel instead of being stuck pending', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: false,
        admin: false,
      });
      repository.closePendingInvitation.mockResolvedValue({
        ...pendingRelationship,
        status: 'CANCELLED',
      });

      await service.cancel(pendingRelationship.id, trainer);

      expect(repository.closePendingInvitation).toHaveBeenCalledOnce();
    });

    it('should allow the initiator to cancel a pending request', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);

      repository.closePendingInvitation.mockResolvedValue({
        ...pendingRelationship,
        status: 'CANCELLED',
      });

      const result = await service.cancel(pendingRelationship.id, trainer, {
        reason: 'Changed my plans',
      });

      expect(result.status).toBe('CANCELLED');

      expect(repository.closePendingInvitation).toHaveBeenCalledExactlyOnceWith({
        relationshipId: pendingRelationship.id,
        status: 'CANCELLED',
        endedAt: expect.any(Date),
        actorId: trainer.id,
        endReason: 'Changed my plans',
      });
    });

    it('redacts cancellation responses for approved ATHLETE-role trainers', async () => {
      const approvedTrainer: TrainerAthleteActor = { id: trainer.id, role: 'ATHLETE' };
      repository.findById.mockResolvedValue(pendingRelationship);
      repository.closePendingInvitation.mockResolvedValue({
        ...pendingRelationship,
        status: 'CANCELLED',
      });

      await service.cancel(pendingRelationship.id, approvedTrainer, {});

      expect(repository.closePendingInvitation).toHaveBeenCalledExactlyOnceWith({
        relationshipId: pendingRelationship.id,
        status: 'CANCELLED',
        endedAt: expect.any(Date),
        actorId: trainer.id,
        endReason: null,
      });
    });

    it('should reject cancellation by the recipient', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);

      await expect(service.cancel(pendingRelationship.id, athlete)).rejects.toThrow(
        ForbiddenException,
      );

      expect(repository.closePendingInvitation).not.toHaveBeenCalled();
    });
  });

  describe('terminate', () => {
    it('allows a revoked trainer to terminate an active relationship', async () => {
      repository.findById.mockResolvedValue(activeRelationship);
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: false,
        admin: false,
      });
      terminationService.terminateWithExerciseCopies.mockResolvedValue({
        status: 'TERMINATED',
        relationship: { ...activeRelationship, status: 'TERMINATED' },
      });

      await service.terminate(activeRelationship.id, trainer, {});

      expect(terminationService.terminateWithExerciseCopies).toHaveBeenCalledOnce();
    });

    it('denies termination when the current account is admin', async () => {
      repository.findById.mockResolvedValue(activeRelationship);
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: false,
        trainer: false,
        admin: true,
      });

      await expect(service.terminate(activeRelationship.id, trainer, {})).rejects.toThrow(
        ForbiddenException,
      );
      expect(terminationService.terminateWithExerciseCopies).not.toHaveBeenCalled();
    });

    it('should allow a trainer to terminate an active relationship', async () => {
      repository.findById.mockResolvedValue({
        id: 'relationship-1',
        trainerId: trainer.id,
        athleteId: 'athlete-1',
        initiatedById: trainer.id,
        status: 'ACTIVE',
      });

      terminationService.terminateWithExerciseCopies.mockResolvedValue({
        status: 'TERMINATED',
        relationship: { id: 'relationship-1', status: 'TERMINATED' },
      });

      const result = await service.terminate('relationship-1', trainer, {
        reason: 'Cooperation ended',
      });

      expect(result).toEqual({ id: 'relationship-1', status: 'TERMINATED' });

      expect(terminationService.terminateWithExerciseCopies).toHaveBeenCalledWith({
        id: 'relationship-1',
        actorId: trainer.id,
        reason: 'Cooperation ended',
        redactForTrainer: true,
      });
    });

    it('should allow an athlete to terminate an active relationship', async () => {
      repository.findById.mockResolvedValue({
        id: 'relationship-1',
        trainerId: trainer.id,
        athleteId: athlete.id,
        initiatedById: trainer.id,
        status: 'ACTIVE',
      });

      terminationService.terminateWithExerciseCopies.mockResolvedValue({
        status: 'TERMINATED',
        relationship: { id: 'relationship-1', status: 'TERMINATED' },
      });

      const result = await service.terminate('relationship-1', athlete, {
        reason: 'Cooperation ended by athlete',
      });

      expect(result).toEqual({ id: 'relationship-1', status: 'TERMINATED' });

      expect(terminationService.terminateWithExerciseCopies).toHaveBeenCalledWith({
        id: 'relationship-1',
        actorId: athlete.id,
        reason: 'Cooperation ended by athlete',
        redactForTrainer: false,
      });
    });

    it('redacts terminated relationship responses for approved ATHLETE-role trainers', async () => {
      const approvedTrainer: TrainerAthleteActor = { id: trainer.id, role: 'ATHLETE' };
      repository.findById.mockResolvedValue(activeRelationship);
      terminationService.terminateWithExerciseCopies.mockResolvedValue({
        status: 'TERMINATED',
        relationship: { ...activeRelationship, status: 'TERMINATED' },
      });

      await service.terminate(activeRelationship.id, approvedTrainer, {});

      expect(terminationService.terminateWithExerciseCopies).toHaveBeenCalledWith({
        id: activeRelationship.id,
        actorId: trainer.id,
        reason: undefined,
        redactForTrainer: true,
      });
    });

    it('should reject terminating a pending relationship', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);

      await expect(service.terminate(pendingRelationship.id, trainer, {})).rejects.toThrow(
        ConflictException,
      );

      expect(terminationService.terminateWithExerciseCopies).not.toHaveBeenCalled();
      expect(repository.closePendingInvitation).not.toHaveBeenCalled();
    });

    it('preserves the HTTP conflict when the termination transaction loses the claim', async () => {
      repository.findById.mockResolvedValue(activeRelationship);
      terminationService.terminateWithExerciseCopies.mockResolvedValue({ status: 'STATE_CHANGED' });

      await expect(service.terminate(activeRelationship.id, athlete, {})).rejects.toMatchObject({
        status: 409,
        message: 'Relationship state has changed. Reload and try again.',
      });
    });
  });

  describe('getExerciseAccessContext', () => {
    it('allows an approved ATHLETE to exercise both athlete and trainer access', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: true,
        admin: false,
      });
      repository.findActiveTrainerIdsForAthlete.mockResolvedValue(['own-trainer']);
      repository.findActiveAthleteIdsForTrainer.mockResolvedValue(['own-athlete']);

      const result = await service.getExerciseAccessContext(athlete);

      expect(result).toEqual({
        activeTrainerIds: ['own-trainer'],
        activeAthleteIds: ['own-athlete'],
      });
      expect(usersService.getAccountCapabilities).toHaveBeenCalledExactlyOnceWith(athlete.id);
    });

    it('revokes trainer-side access even with a stale TRAINER session role', async () => {
      usersService.getAccountCapabilities.mockResolvedValue({
        athlete: true,
        trainer: false,
        admin: false,
      });
      repository.findActiveTrainerIdsForAthlete.mockResolvedValue(['own-trainer']);

      const result = await service.getExerciseAccessContext(trainer);

      expect(result).toEqual({
        activeTrainerIds: ['own-trainer'],
        activeAthleteIds: [],
      });
      expect(repository.findActiveAthleteIdsForTrainer).not.toHaveBeenCalled();
    });

    it('refuses to query relationships when account capability lookup fails', async () => {
      usersService.getAccountCapabilities.mockRejectedValue(new Error('Database unavailable'));

      await expect(service.getExerciseAccessContext(trainer)).rejects.toThrow(
        'Database unavailable',
      );
      expect(repository.findActiveTrainerIdsForAthlete).not.toHaveBeenCalled();
      expect(repository.findActiveAthleteIdsForTrainer).not.toHaveBeenCalled();
    });

    it('should return active trainer IDs for an athlete', async () => {
      repository.findActiveTrainerIdsForAthlete.mockResolvedValue(['trainer-1', 'trainer-2']);

      const result = await service.getExerciseAccessContext(athlete);

      expect(result).toEqual({
        activeTrainerIds: ['trainer-1', 'trainer-2'],
        activeAthleteIds: [],
      });
    });

    it('should return active athlete IDs for a trainer', async () => {
      repository.findActiveAthleteIdsForTrainer.mockResolvedValue(['athlete-1', 'athlete-2']);

      const result = await service.getExerciseAccessContext(trainer);

      expect(result).toEqual({
        activeTrainerIds: [],
        activeAthleteIds: ['athlete-1', 'athlete-2'],
      });
    });

    it('should return an empty context for an admin', async () => {
      const result = await service.getExerciseAccessContext(admin);

      expect(result).toEqual({
        activeTrainerIds: [],
        activeAthleteIds: [],
      });

      expect(repository.findActiveTrainerIdsForAthlete).not.toHaveBeenCalled();

      expect(repository.findActiveAthleteIdsForTrainer).not.toHaveBeenCalled();
    });
  });

  describe('concurrent updates', () => {
    it('preserves the HTTP conflict when decline loses the conditional write', async () => {
      repository.findById.mockResolvedValue(pendingRelationship);
      repository.closePendingInvitation.mockRejectedValue(new PendingInvitationConflict());

      await expect(service.decline(pendingRelationship.id, athlete)).rejects.toMatchObject({
        status: 409,
        message: 'Relationship state has changed. Reload and try again.',
      });
    });

    it('propagates unexpected closure errors', async () => {
      const error = new Error('Database unavailable');
      repository.findById.mockResolvedValue(pendingRelationship);
      repository.closePendingInvitation.mockRejectedValue(error);

      await expect(service.cancel(pendingRelationship.id, trainer)).rejects.toBe(error);
    });
  });
});
