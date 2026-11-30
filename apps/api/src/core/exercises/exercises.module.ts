import { Module } from '@nestjs/common';

import { ExercisesRepository } from './repositories/exercises.repository.js';
import { ExerciseTrainerAccessRepository } from './repositories/exercise-trainer-access.repository.js';
import { ExercisesService } from './services/exercises.service.js';
import { ExerciseTrainerAccessService } from './services/exercise-trainer-access.service.js';
import { TrainerAthleteRelationshipsModule } from '#src/core/trainer-athlete-relationships/trainer-athlete-relationships.module';
import { AccountsModule } from '#src/core/accounts/accounts.module';

@Module({
  imports: [TrainerAthleteRelationshipsModule, AccountsModule],
  controllers: [],
  providers: [
    ExercisesRepository,
    ExercisesService,
    ExerciseTrainerAccessRepository,
    ExerciseTrainerAccessService,
  ],
  exports: [ExercisesService, ExerciseTrainerAccessService],
})
export class ExercisesModule {}
