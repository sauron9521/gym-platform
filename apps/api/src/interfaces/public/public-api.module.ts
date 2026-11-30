import { Module } from '@nestjs/common';

import { PublicAuthApiModule } from './auth/public-auth-api.module.js';
import { PublicExercisesApiModule } from './exercises/public-exercises-api.module.js';
import { PublicUsersApiModule } from './users/public-users-api.module.js';

@Module({ imports: [PublicUsersApiModule, PublicAuthApiModule, PublicExercisesApiModule] })
export class PublicApiModule {}
