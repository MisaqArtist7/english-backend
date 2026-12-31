import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import {
  EmailChannelProvider,
  IranianSmsChannelProvider,
} from './providers/notification-channel.interface.js';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    IranianSmsChannelProvider,
    EmailChannelProvider,
    NotificationsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
