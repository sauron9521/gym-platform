import { Module } from '@nestjs/common';
import { UsersModule } from '#core/users/users.module';
import { NotificationsModule } from '#core/notifications/notifications.module';
import { NotificationSettingsController } from './controllers/notification-settings.controller.js';

import { NotificationInboxController } from './controllers/notification-inbox.controller.js';

@Module({
  imports: [NotificationsModule, UsersModule],
  controllers: [NotificationSettingsController, NotificationInboxController],
})
export class SharedNotificationsApiModule {}
