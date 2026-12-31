import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { sanitizeAuditMetadata } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  type NotificationEventType,
  renderNotificationTemplate,
} from './notification-templates.js';
import {
  EmailChannelProvider,
  IranianSmsChannelProvider,
} from './providers/notification-channel.interface.js';

export type NotificationChannel = 'in_app' | 'sms' | 'email';

export interface NotifyInput {
  userId: number;
  eventType: NotificationEventType;
  params?: Record<string, string | number | undefined>;
  channels?: NotificationChannel[];
  dedupKey?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly smsProvider: IranianSmsChannelProvider,
    private readonly emailProvider: EmailChannelProvider,
  ) {}

  async notify(input: NotifyInput): Promise<{ sent: boolean; deduplicated: boolean }> {
    const channels = input.channels ?? ['in_app'];
    const rendered = renderNotificationTemplate(input.eventType, input.params);

    if (input.dedupKey) {
      const existing = await this.prisma.orm.public.Notification.where({
        dedupKey: input.dedupKey,
      }).first();
      if (existing) {
        return { sent: false, deduplicated: true };
      }
    }

    try {
      if (channels.includes('in_app')) {
        await this.prisma.orm.public.Notification.create({
          userId: input.userId,
          channel: 'in_app',
          eventType: input.eventType,
          title: rendered.title,
          body: rendered.body,
          dedupKey: input.dedupKey ?? null,
          metadata: input.metadata
            ? sanitizeAuditMetadata(input.metadata)
            : null,
        });
      }

      if (channels.includes('sms')) {
        const user = await this.prisma.orm.public.User.where({
          id: input.userId,
        })
          .select('id', 'phone')
          .first();
        if (user?.phone) {
          await this.smsProvider.send({
            recipient: user.phone,
            title: rendered.title,
            body: rendered.body,
          });
        }
      }

      if (channels.includes('email')) {
        await this.emailProvider.send({
          recipient: `user-${input.userId}`,
          title: rendered.title,
          body: rendered.body,
        });
      }

      return { sent: true, deduplicated: false };
    } catch (error) {
      this.logger.error(
        `Notification dispatch failed (${input.eventType} for user ${input.userId}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return { sent: false, deduplicated: false };
    }
  }

  async getMyNotifications(userId: number) {
    const items = await this.prisma.orm.public.Notification.where({
      userId,
      channel: 'in_app',
    })
      .orderBy((n) => n.createdAt.desc())
      .all();

    const unreadCount = items.filter((n) => !n.isRead).length;
    return {
      items: items.slice(0, 50),
      unreadCount,
    };
  }

  async markAsRead(notificationId: number, userId: number) {
    const notification = await this.prisma.orm.public.Notification.where({
      id: notificationId,
    }).first();

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    if (notification.userId !== userId) {
      throw new ForbiddenException(
        'You can only mark your own notifications as read',
      );
    }

    if (notification.isRead) {
      return notification;
    }

    return this.prisma.orm.public.Notification.where({
      id: notificationId,
    }).updateFirst({
      isRead: true,
      readAt: new Date(),
    });
  }

  async markAllAsRead(userId: number) {
    await this.prisma.orm.public.Notification.where({
      userId,
      isRead: false,
    }).updateAll({
      isRead: true,
      readAt: new Date(),
    });

    return { markedAllRead: true };
  }
}
