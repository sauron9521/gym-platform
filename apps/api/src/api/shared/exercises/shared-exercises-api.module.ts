import { Module } from '@nestjs/common';
import { ExercisesModule } from '#src/core/exercises/exercises.module';
import { ExercisesController } from './controllers/exercises.controller.js';

@Module({ imports: [ExercisesModule], controllers: [ExercisesController] })
export class SharedExercisesApiModule {}
