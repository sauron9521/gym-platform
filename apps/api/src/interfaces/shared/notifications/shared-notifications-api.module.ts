import { Module } from '@nestjs/common';
import { AccountsModule } from '#core/accounts/accounts.module';
import { NotificationsModule } from '#core/notifications/notifications.module';
import { NotificationSettingsController } from './controllers/notification-settings.controller.js';

import { NotificationInboxController } from './controllers/notification-inbox.controller.js';

@Module({
  imports: [NotificationsModule, AccountsModule],
  controllers: [NotificationSettingsController, NotificationInboxController],
})
export class SharedNotificationsApiModule {}
