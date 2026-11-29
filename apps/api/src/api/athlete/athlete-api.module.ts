import { Module } from '@nestjs/common';
import { AthleteBodyMeasurementsApiModule } from './body-measurements/athlete-body-measurements-api.module.js';

import { AthleteWorkoutAnalyticsApiModule } from './workout-analytics/athlete-workout-analytics-api.module.js';

import { AthleteExercisesApiModule } from './exercises/athlete-exercises-api.module.js';

@Module({
  imports: [
    AthleteBodyMeasurementsApiModule,
    AthleteWorkoutAnalyticsApiModule,
    AthleteExercisesApiModule,
  ],
})
export class AthleteApiModule {}
