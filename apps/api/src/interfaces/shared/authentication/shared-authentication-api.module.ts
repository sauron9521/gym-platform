import { Module } from '@nestjs/common';
import { AuthenticationModule } from '#core/authentication/authentication.module';
import { EmailVerificationResendController } from './controllers/email-verification-resend.controller.js';
import { SessionsController } from './controllers/sessions.controller.js';

@Module({
  imports: [AuthenticationModule],
  controllers: [EmailVerificationResendController, SessionsController],
})
export class SharedAuthenticationApiModule {}
