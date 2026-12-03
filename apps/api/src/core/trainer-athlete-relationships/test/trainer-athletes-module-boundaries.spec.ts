import { MODULE_METADATA } from '@nestjs/common/constants';
import { expectTypeOf } from 'vitest';
import { AccountsModule } from '#core/accounts/accounts.module';
import type { ExerciseAccessContext } from '#core/exercises/public-api';
import { TrainerAthleteRelationshipsModule } from '../trainer-athlete-relationships.module.js';
import * as publicApi from '../public-api.js';
import { TrainerAthletesRepository } from '../repositories/trainer-athletes.repository.js';
import { TrainerDashboardRepository } from '../repositories/trainer-dashboard.repository.js';
import { TrainerAthleteTerminationService } from '../services/trainer-athlete-termination.service.js';
import { TrainerAthleteExerciseCopyService } from '../services/trainer-athlete-exercise-copy.service.js';
import { TrainerAthletesService } from '../services/trainer-athletes.service.js';
import { TrainerDashboardService } from '../services/trainer-dashboard.service.js';
import type { TrainerAthleteActor } from '../types/trainer-athlete.types.js';
import { EXERCISE_ACCESS_READER } from '../types/exercise-access-reader.contract.js';
import { PROGRAM_RELATIONSHIP_READER } from '../types/program-relationship-reader.contract.js';
import { trainerAthleteIdSchema } from '../dto/trainer-athlete.schemas.js';
import { createTrainerAthleteSchema } from '../dto/create-trainer-athlete.dto.js';
import { queryTrainerAthletesSchema } from '../dto/query-trainer-athletes.dto.js';
import { terminateTrainerAthleteSchema } from '../dto/terminate-trainer-athlete.dto.js';
import {
  trainerDashboardOverviewResponse,
  trainerClientProgressResponse,
} from '../trainer-dashboard.responses.js';

describe('TrainerAthleteRelationshipsModule public boundary', () => {
  it('exports the services and narrow readers while preserving private providers', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, TrainerAthleteRelationshipsModule)).toEqual(
      [AccountsModule],
    );
    expect(
      Reflect.getMetadata(MODULE_METADATA.PROVIDERS, TrainerAthleteRelationshipsModule),
    ).toEqual([
      TrainerAthletesRepository,
      TrainerAthletesService,
      { provide: EXERCISE_ACCESS_READER, useExisting: TrainerAthletesService },
      { provide: PROGRAM_RELATIONSHIP_READER, useExisting: TrainerAthletesService },
      TrainerAthleteTerminationService,
      TrainerAthleteExerciseCopyService,
      TrainerDashboardRepository,
      TrainerDashboardService,
    ]);
    expect(Reflect.getMetadata(MODULE_METADATA.EXPORTS, TrainerAthleteRelationshipsModule)).toEqual(
      [
        TrainerAthletesService,
        TrainerDashboardService,
        EXERCISE_ACCESS_READER,
        PROGRAM_RELATIONSHIP_READER,
      ],
    );
  });

  it('exports exactly the existing service and schema identities', () => {
    const expected = {
      EXERCISE_ACCESS_READER,
      PROGRAM_RELATIONSHIP_READER,
      TrainerAthletesService,
      TrainerDashboardService,
      trainerAthleteIdSchema,
      createTrainerAthleteSchema,
      queryTrainerAthletesSchema,
      terminateTrainerAthleteSchema,
      trainerDashboardOverviewResponse,
      trainerClientProgressResponse,
    };
    expect(Object.keys(publicApi).sort()).toEqual(Object.keys(expected).sort());
    for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
      expect(publicApi[key]).toBe(expected[key]);
    }
    type Reader = publicApi.ExerciseAccessReader;
    expectTypeOf<keyof Reader>().toEqualTypeOf<'getExerciseAccessContext'>();
    expectTypeOf<TrainerAthletesService>().toExtend<Reader>();
    type ProgramReader = publicApi.ProgramRelationshipReader;
    expectTypeOf<keyof ProgramReader>().toEqualTypeOf<'findOne'>();
    expectTypeOf<TrainerAthletesService>().toExtend<ProgramReader>();
    expectTypeOf<publicApi.TrainerAthleteActor>().toEqualTypeOf<TrainerAthleteActor>();
    expectTypeOf<
      Awaited<ReturnType<TrainerAthletesService['getExerciseAccessContext']>>
    >().toEqualTypeOf<ExerciseAccessContext>();
  });

  it('keeps authenticated actor identity separate from the invitation target and other client inputs', () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    expect(publicApi.createTrainerAthleteSchema.parse({ userId })).toEqual({ userId });
    expect(
      publicApi.createTrainerAthleteSchema.safeParse({ userId, trainerId: userId }).success,
    ).toBe(false);
    expect(
      publicApi.createTrainerAthleteSchema.safeParse({ userId, initiatedById: userId }).success,
    ).toBe(false);
    expect(publicApi.queryTrainerAthletesSchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(publicApi.queryTrainerAthletesSchema.safeParse({ athleteId: userId }).success).toBe(
      false,
    );
    expect(publicApi.terminateTrainerAthleteSchema.safeParse({ endedById: userId }).success).toBe(
      false,
    );
  });
});
