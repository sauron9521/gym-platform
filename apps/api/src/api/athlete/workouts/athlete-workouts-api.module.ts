import { Module } from '@nestjs/common';

import { WorkoutsModule } from '#src/modules/workouts/workouts.module';
import { WorkoutsController } from './controllers/workouts.controller.js';

@Module({
  imports: [WorkoutsModule],
  controllers: [WorkoutsController],
})
export class AthleteWorkoutsApiModule {}
