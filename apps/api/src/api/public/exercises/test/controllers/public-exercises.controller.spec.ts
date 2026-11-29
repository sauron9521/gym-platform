import { Test, TestingModule } from '@nestjs/testing';

import { PublicExercisesController } from '../../controllers/public-exercises.controller.js';
import { TrainerAthletesService } from '#src/modules/trainer-athletes/public-api';
import {
  ExercisesService,
  type ExerciseAccessContext,
  type ExerciseActor,
  type QueryExercisesDto,
} from '#src/modules/exercises/public-api';

describe('PublicExercisesController', () => {
  let controller: PublicExercisesController;

  const exercisesService = {
    listMuscleGroups: vi.fn(),
    listEquipment: vi.fn(),
    findMany: vi.fn(),
    findOne: vi.fn(),
  };

  const trainerAthletesService = {
    getExerciseAccessContext: vi.fn(),
  };

  const athlete: ExerciseActor = {
    id: 'athlete-1',
    role: 'ATHLETE',
  };

  const access: ExerciseAccessContext = {
    activeTrainerIds: [],
    activeAthleteIds: [],
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    trainerAthletesService.getExerciseAccessContext.mockResolvedValue(access);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PublicExercisesController],
      providers: [
        {
          provide: ExercisesService,
          useValue: exercisesService,
        },
        {
          provide: TrainerAthletesService,
          useValue: trainerAthletesService,
        },
      ],
    }).compile();

    controller = module.get<PublicExercisesController>(PublicExercisesController);
  });

  describe('taxonomy', () => {
    it('returns public muscle groups without exercise access lookups', async () => {
      const items = [{ id: 'muscle-1', slug: 'chest', name: 'Chest' }];
      exercisesService.listMuscleGroups.mockResolvedValue(items);

      await expect(controller.listMuscleGroups()).resolves.toEqual(items);
      expect(exercisesService.listMuscleGroups).toHaveBeenCalledOnce();
      expect(trainerAthletesService.getExerciseAccessContext).not.toHaveBeenCalled();
    });

    it('returns public equipment without exercise access lookups', async () => {
      const items = [{ id: 'equipment-1', slug: 'barbell', name: 'Barbell' }];
      exercisesService.listEquipment.mockResolvedValue(items);

      await expect(controller.listEquipment()).resolves.toEqual(items);
      expect(exercisesService.listEquipment).toHaveBeenCalledOnce();
      expect(trainerAthletesService.getExerciseAccessContext).not.toHaveBeenCalled();
    });
  });

  describe('findMany', () => {
    it('should return exercises with query and access context', async () => {
      const query: QueryExercisesDto = {
        page: 1,
        limit: 20,
        search: 'bench',
      };

      const exercises = {
        data: [{ id: 'exercise-1', name: 'Bench Press' }],
        meta: {
          total: 1,
          skip: 0,
          take: 20,
          totalPages: 1,
        },
      };

      exercisesService.findMany.mockResolvedValue(exercises);

      const result = await controller.findMany(athlete, query);

      expect(exercisesService.findMany).toHaveBeenCalledWith(athlete, query, access);

      expect(result).toEqual(exercises);
      expect(trainerAthletesService.getExerciseAccessContext).toHaveBeenCalledWith(athlete);
    });

    it('should support guest requests', async () => {
      exercisesService.findMany.mockResolvedValue({
        data: [],
        meta: {},
      });

      await controller.findMany(null, {
        page: 1,
        limit: 20,
      });

      expect(exercisesService.findMany).toHaveBeenCalledWith(null, { page: 1, limit: 20 }, access);
      expect(trainerAthletesService.getExerciseAccessContext).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return an exercise by ID', async () => {
      const exercise = {
        id: 'exercise-1',
        name: 'Bench Press',
      };

      exercisesService.findOne.mockResolvedValue(exercise);

      const result = await controller.findOne('exercise-1', athlete);

      expect(exercisesService.findOne).toHaveBeenCalledWith('exercise-1', athlete, access);

      expect(result).toEqual(exercise);
    });

    it('should support guest requests', async () => {
      exercisesService.findOne.mockResolvedValue({
        id: 'exercise-1',
      });

      await controller.findOne('exercise-1', null);

      expect(exercisesService.findOne).toHaveBeenCalledWith('exercise-1', null, access);
      expect(trainerAthletesService.getExerciseAccessContext).not.toHaveBeenCalled();
    });
  });
});
