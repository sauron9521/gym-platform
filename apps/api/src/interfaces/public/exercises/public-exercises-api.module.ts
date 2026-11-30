import { Module } from '@nestjs/common';
import { ExercisesModule } from '#core/exercises/exercises.module';
import { TrainerAthleteRelationshipsModule } from '#core/trainer-athlete-relationships/trainer-athlete-relationships.module';
import { PublicExercisesController } from './controllers/public-exercises.controller.js';

@Module({
  imports: [ExercisesModule, TrainerAthleteRelationshipsModule],
  controllers: [PublicExercisesController],
})
export class PublicExercisesApiModule {}
