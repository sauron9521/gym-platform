import { Module } from '@nestjs/common';
import { TrainerAthleteRelationshipsModule } from '#core/trainer-athlete-relationships/trainer-athlete-relationships.module';
import { TrainerDashboardController } from './controllers/trainer-dashboard.controller.js';

@Module({ imports: [TrainerAthleteRelationshipsModule], controllers: [TrainerDashboardController] })
export class TrainerTrainerAthleteRelationshipsApiModule {}
