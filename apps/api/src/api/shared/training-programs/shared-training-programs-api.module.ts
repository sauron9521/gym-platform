import { Module } from '@nestjs/common';

import { TrainingProgramsModule } from '#src/modules/training-programs/training-programs.module';
import { SharedTrainingProgramAssignmentsController } from './controllers/shared-training-program-assignments.controller.js';

@Module({
  imports: [TrainingProgramsModule],
  controllers: [SharedTrainingProgramAssignmentsController],
})
export class SharedTrainingProgramsApiModule {}
