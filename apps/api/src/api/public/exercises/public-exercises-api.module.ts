import { Module } from '@nestjs/common';
import { ExercisesModule } from '#src/modules/exercises/exercises.module';
import { TrainerAthletesModule } from '#src/modules/trainer-athletes/trainer-athletes.module';
import { PublicExercisesController } from './controllers/public-exercises.controller.js';

@Module({
  imports: [ExercisesModule, TrainerAthletesModule],
  controllers: [PublicExercisesController],
})
export class PublicExercisesApiModule {}
