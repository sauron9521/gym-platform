import { Module } from '@nestjs/common';

import { AccountsModule } from '#core/accounts/accounts.module';
import { UsersController } from './controllers/users.controller.js';

@Module({
  imports: [AccountsModule],
  controllers: [UsersController],
})
export class SharedAccountsApiModule {}
