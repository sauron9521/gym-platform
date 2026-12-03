import { publishRelationshipTransition } from '../repositories/publish-relationship-transition.js';
import { PrismaService } from '#infra/database/index';

import {
  trainerAthleteHistoricalSelect,
  trainerAthleteSelect,
} from '../selects/trainer-athlete.select.js';
import { TrainerAthleteTerminationService } from '../services/trainer-athlete-termination.service.js';
import { TrainerAthleteExerciseCopyService } from '../services/trainer-athlete-exercise-copy.service.js';

vi.mock('../repositories/publish-relationship-transition.js', () => ({
  publishRelationshipTransition: vi.fn(),
}));

describe('TrainerAthleteTerminationService', () => {
  const tx = {
    $queryRaw: vi.fn(),
    trainerAthleteRelationship: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      findUnique: vi.fn(),
    },
    trainingProgramAssignment: {
      findMany: vi.fn(),
      updateManyAndReturn: vi.fn(),
    },
    exerciseAthleteAssignment: { updateMany: vi.fn() },
    exerciseTrainerAccess: { updateMany: vi.fn() },
  };

  const prisma = { $transaction: vi.fn() };
  const exerciseCopyService = { copyRelevantExercises: vi.fn() };
  let service: TrainerAthleteTerminationService;

  const relationship = {
    id: 'relationship-1',
    trainerId: 'trainer-1',
    athleteId: 'athlete-1',
    createdAt: new Date('2026-10-01T10:00:00.000Z'),
    respondedAt: new Date('2026-10-02T10:00:00.000Z'),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (cb: (client: typeof tx) => Promise<unknown>) =>
      cb(tx),
    );
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: relationship.id }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: relationship.trainerId }]);
    tx.trainerAthleteRelationship.findFirst.mockResolvedValue(relationship);
    tx.trainerAthleteRelationship.updateMany.mockResolvedValue({ count: 1 });
    tx.trainerAthleteRelationship.findUnique.mockResolvedValue({
      ...relationship,
      status: 'TERMINATED',
    });
    tx.trainingProgramAssignment.findMany.mockResolvedValue([]);
    tx.trainingProgramAssignment.updateManyAndReturn.mockResolvedValue([]);
    tx.exerciseAthleteAssignment.updateMany.mockResolvedValue({ count: 0 });
    tx.exerciseTrainerAccess.updateMany.mockResolvedValue({ count: 0 });

    service = new TrainerAthleteTerminationService(
      prisma as unknown as PrismaService,
      exerciseCopyService as unknown as TrainerAthleteExerciseCopyService,
    );
  });

  it('terminates program assignments and revokes access in one transaction', async () => {
    tx.trainingProgramAssignment.findMany.mockResolvedValue([
      {
        version: {
          workouts: [
            { exercises: [{ exerciseId: 'exercise-1' }, { exerciseId: 'exercise-1' }] },
            { exercises: [{ exerciseId: 'exercise-2' }] },
          ],
        },
      },
    ]);

    const result = await service.terminateWithExerciseCopies({
      id: relationship.id,
      actorId: relationship.trainerId,
      reason: 'Cooperation ended',
      redactForTrainer: true,
    });

    expect(result).toMatchObject({
      status: 'TERMINATED',
      relationship: { id: relationship.id, status: 'TERMINATED' },
    });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(publishRelationshipTransition).toHaveBeenCalledExactlyOnceWith(
      tx,
      expect.objectContaining({ status: 'TERMINATED' }),
    );
    expect(exerciseCopyService.copyRelevantExercises).toHaveBeenCalledWith(
      tx,
      relationship,
      relationship.respondedAt,
      ['exercise-1', 'exercise-2'],
    );
    expect(tx.trainingProgramAssignment.updateManyAndReturn).toHaveBeenCalledWith({
      where: { trainerAthleteId: relationship.id, status: 'ACTIVE' },
      data: {
        status: 'TERMINATED',
        endedAt: expect.any(Date),
        endedById: relationship.trainerId,
        endReason: 'Cooperation ended',
      },
      select: {
        id: true,
        status: true,
        athleteId: true,
        assignedById: true,
        assignedAt: true,
        completedAt: true,
        endedAt: true,
        endedById: true,
      },
    });
    expect(tx.exerciseAthleteAssignment.updateMany).toHaveBeenCalledOnce();
    expect(tx.exerciseTrainerAccess.updateMany).toHaveBeenCalledOnce();
    expect(tx.trainerAthleteRelationship.findUnique).toHaveBeenCalledWith({
      where: { id: relationship.id },
      select: trainerAthleteHistoricalSelect,
    });
  });

  it('reports a changed state without side effects when the relationship is no longer active', async () => {
    tx.trainerAthleteRelationship.findFirst.mockResolvedValue(null);
    const result = await service.terminateWithExerciseCopies({
      id: relationship.id,
      actorId: relationship.athleteId,
      redactForTrainer: false,
    });
    expect(result).toEqual({ status: 'STATE_CHANGED' });
    expect(tx.trainerAthleteRelationship.updateMany).not.toHaveBeenCalled();
    expect(exerciseCopyService.copyRelevantExercises).not.toHaveBeenCalled();
  });

  it('denies an inactive actor before changing the relationship or assignments', async () => {
    tx.$queryRaw.mockReset();
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: relationship.id }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    await expect(
      service.terminateWithExerciseCopies({
        id: relationship.id,
        actorId: relationship.trainerId,
        redactForTrainer: true,
      }),
    ).resolves.toEqual({ status: 'STATE_CHANGED' });
    expect(tx.trainerAthleteRelationship.updateMany).not.toHaveBeenCalled();
    expect(tx.trainingProgramAssignment.updateManyAndReturn).not.toHaveBeenCalled();
    expect(exerciseCopyService.copyRelevantExercises).not.toHaveBeenCalled();
    expect(publishRelationshipTransition).not.toHaveBeenCalled();
  });

  it('does not copy exercises or revoke access when the transition was lost', async () => {
    tx.trainerAthleteRelationship.updateMany.mockResolvedValue({ count: 0 });
    expect(
      await service.terminateWithExerciseCopies({
        id: relationship.id,
        actorId: relationship.athleteId,
        redactForTrainer: false,
      }),
    ).toEqual({ status: 'STATE_CHANGED' });
    expect(tx.trainingProgramAssignment.updateManyAndReturn).not.toHaveBeenCalled();
    expect(exerciseCopyService.copyRelevantExercises).not.toHaveBeenCalled();
  });

  it('propagates exercise-copy failures so the surrounding transaction rolls back', async () => {
    const dbError = new Error('Exercise copy failed');
    exerciseCopyService.copyRelevantExercises.mockRejectedValue(dbError);
    await expect(
      service.terminateWithExerciseCopies({
        id: relationship.id,
        actorId: relationship.athleteId,
        redactForTrainer: false,
      }),
    ).rejects.toBe(dbError);
    expect(tx.exerciseTrainerAccess.updateMany).not.toHaveBeenCalled();
    expect(publishRelationshipTransition).not.toHaveBeenCalled();
  });

  it('uses full response only for an athlete and falls back to relationship creation date', async () => {
    tx.trainerAthleteRelationship.findFirst.mockResolvedValue({
      ...relationship,
      respondedAt: null,
    });
    await service.terminateWithExerciseCopies({
      id: relationship.id,
      actorId: relationship.athleteId,
      redactForTrainer: false,
    });
    expect(exerciseCopyService.copyRelevantExercises).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ id: relationship.id }),
      relationship.createdAt,
      [],
    );
    expect(tx.trainerAthleteRelationship.findUnique).toHaveBeenCalledWith({
      where: { id: relationship.id },
      select: trainerAthleteSelect,
    });
  });
});
