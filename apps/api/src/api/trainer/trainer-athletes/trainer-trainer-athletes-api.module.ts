import { Module } from '@nestjs/common';
import { TrainerAthletesModule } from '#src/core/trainer-athletes/trainer-athletes.module';
import { TrainerDashboardController } from './controllers/trainer-dashboard.controller.js';

@Module({ imports: [TrainerAthletesModule], controllers: [TrainerDashboardController] })
export class TrainerTrainerAthletesApiModule {}
