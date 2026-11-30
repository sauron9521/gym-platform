import { Module } from '@nestjs/common';

import { AccountsModule } from '#core/accounts/accounts.module';
import { AvatarPublicController } from './controllers/avatar-public.controller.js';

@Module({
  imports: [AccountsModule],
  controllers: [AvatarPublicController],
})
export class PublicAccountsApiModule {}
