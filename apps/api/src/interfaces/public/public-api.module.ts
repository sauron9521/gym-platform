import { Module } from '@nestjs/common';

import { PublicAuthenticationApiModule } from './authentication/public-authentication-api.module.js';
import { PublicExercisesApiModule } from './exercises/public-exercises-api.module.js';
import { PublicAccountsApiModule } from './accounts/public-accounts-api.module.js';

@Module({
  imports: [PublicAccountsApiModule, PublicAuthenticationApiModule, PublicExercisesApiModule],
})
export class PublicApiModule {}
