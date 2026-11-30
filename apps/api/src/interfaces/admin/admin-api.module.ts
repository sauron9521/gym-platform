import { Module } from '@nestjs/common';

import { AdminAuthenticationApiModule } from './authentication/admin-authentication-api.module.js';
import { AdminTrainerOnboardingApiModule } from './trainer-onboarding/admin-trainer-onboarding-api.module.js';
import { AdminUsersApiModule } from './users/admin-users-api.module.js';

import { AdminNotificationsApiModule } from './notifications/admin-notifications-api.module.js';

@Module({
  imports: [
    AdminUsersApiModule,
    AdminAuthenticationApiModule,
    AdminTrainerOnboardingApiModule,
    AdminNotificationsApiModule,
  ],
})
export class AdminApiModule {}
