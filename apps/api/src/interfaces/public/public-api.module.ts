import { Module } from '@nestjs/common';

import { PublicAuthenticationApiModule } from './authentication/public-authentication-api.module.js';
import { PublicExercisesApiModule } from './exercises/public-exercises-api.module.js';
import { PublicUsersApiModule } from './users/public-users-api.module.js';

@Module({
  imports: [PublicUsersApiModule, PublicAuthenticationApiModule, PublicExercisesApiModule],
})
export class PublicApiModule {}
