import { Module } from '@nestjs/common';

import { AccountsModule } from '#src/core/accounts/accounts.module';

import { WorkoutAnalyticsRepository } from './repositories/workout-analytics.repository.js';
import { WorkoutAnalyticsService } from './services/workout-analytics.service.js';

@Module({
  imports: [AccountsModule],
  controllers: [],
  providers: [WorkoutAnalyticsRepository, WorkoutAnalyticsService],
  exports: [WorkoutAnalyticsService],
})
export class WorkoutAnalyticsModule {}
