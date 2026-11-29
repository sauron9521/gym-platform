import { Module } from '@nestjs/common';
import { AuthModule } from '#src/core/auth/auth.module';
import { AdminAuthController } from './controllers/admin-auth.controller.js';
import { AdminSessionsController } from './controllers/admin-sessions.controller.js';

@Module({ imports: [AuthModule], controllers: [AdminAuthController, AdminSessionsController] })
export class AdminAuthApiModule {}
