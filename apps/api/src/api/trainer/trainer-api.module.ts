import { Module } from '@nestjs/common';
import { TrainerTrainerAthletesApiModule } from './trainer-athletes/trainer-trainer-athletes-api.module.js';

import { TrainerTrainingProgramsApiModule } from './training-programs/trainer-training-programs-api.module.js';

@Module({ imports: [TrainerTrainerAthletesApiModule, TrainerTrainingProgramsApiModule] })
export class TrainerApiModule {}
