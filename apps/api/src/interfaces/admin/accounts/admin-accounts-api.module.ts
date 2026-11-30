import { Module } from '@nestjs/common';

import { AdminAuditModule } from '#common/audit/admin-audit.module';
import { AdminOriginGuard } from '#common/auth/admin-origin.guard';
import { AdminSessionPurposeGuard } from '#common/auth/admin-session-purpose.guard';
import { AccountsModule } from '#core/accounts/accounts.module';

import { AdminUsersController } from './controllers/admin-users.controller.js';
import { AdminUsersReadGuard } from './controllers/admin-users-read.guard.js';

@Module({
  imports: [AccountsModule, AdminAuditModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersReadGuard, AdminOriginGuard, AdminSessionPurposeGuard],
})
export class AdminAccountsApiModule {}
