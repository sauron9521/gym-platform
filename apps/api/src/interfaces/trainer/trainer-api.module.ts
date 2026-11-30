import { Module } from '@nestjs/common';
import { TrainerTrainerAthleteRelationshipsApiModule } from './trainer-athlete-relationships/trainer-trainer-athlete-relationships-api.module.js';

import { TrainerTrainingProgramsApiModule } from './training-programs/trainer-training-programs-api.module.js';

@Module({
  imports: [TrainerTrainerAthleteRelationshipsApiModule, TrainerTrainingProgramsApiModule],
})
export class TrainerApiModule {}
