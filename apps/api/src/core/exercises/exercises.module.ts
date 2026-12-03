import { Module } from '@nestjs/common';

import { ExercisesRepository } from './repositories/exercises.repository.js';
import { ExerciseTrainerAccessRepository } from './repositories/exercise-trainer-access.repository.js';
import { ExercisesService } from './services/exercises.service.js';
import { ExerciseTrainerAccessService } from './services/exercise-trainer-access.service.js';
import { TrainerAthleteRelationshipsModule } from '#core/trainer-athlete-relationships/trainer-athlete-relationships.module';
import { AccountsModule } from '#core/accounts/accounts.module';
import { WORKOUT_EXERCISE_READER } from './types/workout-exercise-reader.contract.js';
import { TRAINING_PROGRAM_EXERCISE_READER } from './types/training-program-exercise-reader.contract.js';

@Module({
  imports: [TrainerAthleteRelationshipsModule, AccountsModule],
  controllers: [],
  providers: [
    ExercisesRepository,
    ExercisesService,
    { provide: WORKOUT_EXERCISE_READER, useExisting: ExercisesService },
    { provide: TRAINING_PROGRAM_EXERCISE_READER, useExisting: ExercisesService },
    ExerciseTrainerAccessRepository,
    ExerciseTrainerAccessService,
  ],
  exports: [
    ExercisesService,
    ExerciseTrainerAccessService,
    WORKOUT_EXERCISE_READER,
    TRAINING_PROGRAM_EXERCISE_READER,
  ],
})
export class ExercisesModule {}
