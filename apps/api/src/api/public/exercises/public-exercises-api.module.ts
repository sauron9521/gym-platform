import { Module } from '@nestjs/common';
import { ExercisesModule } from '#src/core/exercises/exercises.module';
import { TrainerAthletesModule } from '#src/core/trainer-athletes/trainer-athletes.module';
import { PublicExercisesController } from './controllers/public-exercises.controller.js';

@Module({
  imports: [ExercisesModule, TrainerAthletesModule],
  controllers: [PublicExercisesController],
})
export class PublicExercisesApiModule {}
