import { Module } from '@nestjs/common';

import { AuthenticationModule } from '#core/authentication/authentication.module';
import { PasswordResetController } from './controllers/password-reset.controller.js';
import { TokensController } from './controllers/tokens.controller.js';
import { EmailVerificationController } from './controllers/email-verification.controller.js';
import { AuthController } from './controllers/auth.controller.js';
import { SignOutController } from './controllers/sign-out.controller.js';

@Module({
  imports: [AuthenticationModule],
  controllers: [
    PasswordResetController,
    TokensController,
    EmailVerificationController,
    AuthController,
    SignOutController,
  ],
})
export class PublicAuthenticationApiModule {}
