import { Module } from '@nestjs/common';
import { ExercisesModule } from '#src/core/exercises/exercises.module';
import { ExerciseTrainerAccessController } from './controllers/exercise-trainer-access.controller.js';

@Module({ imports: [ExercisesModule], controllers: [ExerciseTrainerAccessController] })
export class AthleteExercisesApiModule {}
