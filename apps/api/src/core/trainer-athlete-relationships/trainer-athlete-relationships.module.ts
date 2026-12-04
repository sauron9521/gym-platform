import { Module } from '@nestjs/common';

import { AccountsModule } from '#core/accounts/accounts.module';

import { TrainerAthletesRepository } from './repositories/trainer-athletes.repository.js';
import { TrainerAthletesService } from './services/trainer-athletes.service.js';
import { TrainerAthleteTerminationService } from './services/trainer-athlete-termination.service.js';
import { TrainerAthleteExerciseCopyService } from './services/trainer-athlete-exercise-copy.service.js';
import { TrainerDashboardRepository } from './repositories/trainer-dashboard.repository.js';
import { TrainerDashboardService } from './services/trainer-dashboard.service.js';
import { EXERCISE_ACCESS_READER } from './types/exercise-access-reader.contract.js';
import { PROGRAM_RELATIONSHIP_READER } from './types/program-relationship-reader.contract.js';

@Module({
  imports: [AccountsModule],
  controllers: [],
  providers: [
    TrainerAthletesRepository,
    TrainerAthletesService,
    { provide: EXERCISE_ACCESS_READER, useExisting: TrainerAthletesService },
    { provide: PROGRAM_RELATIONSHIP_READER, useExisting: TrainerAthletesService },
    TrainerAthleteTerminationService,
    TrainerAthleteExerciseCopyService,
    TrainerDashboardRepository,
    TrainerDashboardService,
  ],
  exports: [
    TrainerAthletesService,
    TrainerDashboardService,
    EXERCISE_ACCESS_READER,
    PROGRAM_RELATIONSHIP_READER,
  ],
})
export class TrainerAthleteRelationshipsModule {}
