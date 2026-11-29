import { Module } from '@nestjs/common';

import { TrainingProgramsModule } from '#src/modules/training-programs/training-programs.module';
import { AthleteTrainingProgramAssignmentsController } from './controllers/athlete-training-program-assignments.controller.js';

@Module({
  imports: [TrainingProgramsModule],
  controllers: [AthleteTrainingProgramAssignmentsController],
})
export class AthleteTrainingProgramsApiModule {}
