import { Module } from '@nestjs/common';
import { AthleteBodyMeasurementsApiModule } from './body-measurements/athlete-body-measurements-api.module.js';

import { AthleteWorkoutAnalyticsApiModule } from './workout-analytics/athlete-workout-analytics-api.module.js';

import { AthleteExercisesApiModule } from './exercises/athlete-exercises-api.module.js';

import { AthleteTrainingProgramsApiModule } from './training-programs/athlete-training-programs-api.module.js';

import { AthleteWorkoutsApiModule } from './workouts/athlete-workouts-api.module.js';

@Module({
  imports: [
    AthleteBodyMeasurementsApiModule,
    AthleteWorkoutAnalyticsApiModule,
    AthleteExercisesApiModule,
    AthleteTrainingProgramsApiModule,
    AthleteWorkoutsApiModule,
  ],
})
export class AthleteApiModule {}
