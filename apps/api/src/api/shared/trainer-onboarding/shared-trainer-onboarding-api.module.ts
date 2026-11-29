import { Module } from '@nestjs/common';
import { TrainerOnboardingModule } from '#src/core/trainer-onboarding/trainer-onboarding.module';
import { TrainerApplicationsController } from './controllers/trainer-applications.controller.js';

@Module({ imports: [TrainerOnboardingModule], controllers: [TrainerApplicationsController] })
export class SharedTrainerOnboardingApiModule {}
