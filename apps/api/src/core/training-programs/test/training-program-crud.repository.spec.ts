import { TrainingProgramCrudRepository } from '../repositories/training-program-crud.repository.js';
import { trainingProgramSelect } from '../selects/training-program.select.js';

describe('TrainingProgramCrudRepository', () => {
  const models = {
    $transaction: vi.fn(),

    trainingProgram: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  const capability = { assertTrainerCapabilityForWrite: vi.fn() };
  let repository: TrainingProgramCrudRepository;

  beforeEach(() => {
    vi.resetAllMocks();

    repository = new TrainingProgramCrudRepository(models as never, capability);
    models.$transaction.mockImplementation(async (callback) => callback(models));
  });

  describe('programs', () => {
    it('should return programs with pagination metadata', async () => {
      const data = [{ id: 'program-1' }];

      models.$transaction.mockResolvedValue([data, 1]);

      const result = await repository.findMany({
        where: { trainerId: 'trainer-1' },
        skip: 0,
        take: 10,
      });

      expect(models.trainingProgram.findMany).toHaveBeenCalledWith({
        where: { trainerId: 'trainer-1' },
        skip: 0,
        take: 10,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        select: trainingProgramSelect,
      });

      expect(models.trainingProgram.count).toHaveBeenCalledWith({
        where: { trainerId: 'trainer-1' },
      });

      expect(result).toEqual({
        data,
        meta: {
          total: 1,
          skip: 0,
          take: 10,
          totalPages: 1,
        },
      });
    });

    it('should find a program by ID and additional conditions', async () => {
      const program = { id: 'program-1' };

      models.trainingProgram.findFirst.mockResolvedValue(program);

      const result = await repository.findProgramById('program-1', {
        trainerId: 'trainer-1',
      });

      expect(models.trainingProgram.findFirst).toHaveBeenCalledWith({
        where: {
          AND: [{ id: 'program-1' }, { trainerId: 'trainer-1' }],
        },
        select: trainingProgramSelect,
      });

      expect(result).toEqual(program);
    });

    it('creates the first draft under the current Trainer capability lock', async () => {
      const data = { id: 'program-1' };
      models.trainingProgram.create.mockResolvedValue(data);
      await expect(
        repository.createProgramWithDraft({ trainerId: 'trainer-1', title: 'Push' }),
      ).resolves.toBe(data);
      expect(capability.assertTrainerCapabilityForWrite).toHaveBeenCalledExactlyOnceWith(
        models,
        'trainer-1',
      );
      expect(models.trainingProgram.create).toHaveBeenCalledExactlyOnceWith({
        data: {
          trainer: { connect: { id: 'trainer-1' } },
          versions: {
            create: {
              version: 1,
              title: 'Push',
              description: null,
              durationWeeks: null,
              status: 'DRAFT',
            },
          },
        },
        select: trainingProgramSelect,
      });
    });

    it('archives only the owned non-archived program under the Trainer capability lock', async () => {
      const updated = { id: 'program-1', status: 'ARCHIVED' };
      models.trainingProgram.update.mockResolvedValue(updated);
      await expect(repository.archiveProgram('program-1', 'trainer-1')).resolves.toBe(updated);
      expect(capability.assertTrainerCapabilityForWrite).toHaveBeenCalledExactlyOnceWith(
        models,
        'trainer-1',
      );
      expect(models.trainingProgram.update).toHaveBeenCalledExactlyOnceWith({
        where: { id: 'program-1', trainerId: 'trainer-1', status: { not: 'ARCHIVED' } },
        data: { status: 'ARCHIVED' },
        select: trainingProgramSelect,
      });
    });

    it.each(['create', 'archive'] as const)(
      'rejects %s before any write when capability is revoked',
      async (action) => {
        capability.assertTrainerCapabilityForWrite.mockRejectedValueOnce(new Error('REVOKED'));
        const call =
          action === 'create'
            ? repository.createProgramWithDraft({ trainerId: 'trainer-1', title: 'Denied' })
            : repository.archiveProgram('program-1', 'trainer-1');
        await expect(call).rejects.toThrow('REVOKED');
        expect(capability.assertTrainerCapabilityForWrite).toHaveBeenCalledExactlyOnceWith(
          models,
          'trainer-1',
        );
        expect(models.trainingProgram.create).not.toHaveBeenCalled();
        expect(models.trainingProgram.update).not.toHaveBeenCalled();
      },
    );
  });
});
