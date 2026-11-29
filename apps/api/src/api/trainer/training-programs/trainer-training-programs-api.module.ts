import { Module } from '@nestjs/common';

import { TrainingProgramsModule } from '#src/modules/training-programs/training-programs.module';
import { TrainerTrainingProgramAssignmentsController } from './controllers/training-program-assignments.controller.js';

@Module({
  imports: [TrainingProgramsModule],
  controllers: [TrainerTrainingProgramAssignmentsController],
})
export class TrainerTrainingProgramsApiModule {}
