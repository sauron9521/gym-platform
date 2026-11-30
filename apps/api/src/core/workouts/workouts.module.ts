import { Module } from '@nestjs/common';

import { ExercisesModule } from '#src/core/exercises/exercises.module';
import { TrainerAthleteRelationshipsModule } from '#src/core/trainer-athlete-relationships/trainer-athlete-relationships.module';
import { AccountsModule } from '#src/core/accounts/accounts.module';

import { WorkoutsRepository } from './repositories/workouts.repository.js';
import { WorkoutCreationRepository } from './repositories/workout-creation.repository.js';
import { WorkoutLifecycleRepository } from './repositories/workout-lifecycle.repository.js';
import { WorkoutSetsRepository } from './repositories/workout-sets.repository.js';
import { WorkoutsService } from './services/workouts.service.js';

@Module({
  imports: [ExercisesModule, TrainerAthleteRelationshipsModule, AccountsModule],
  providers: [
    WorkoutCreationRepository,
    WorkoutLifecycleRepository,
    WorkoutSetsRepository,
    WorkoutsRepository,
    WorkoutsService,
  ],
  controllers: [],
  exports: [WorkoutsService],
})
export class WorkoutsModule {}
