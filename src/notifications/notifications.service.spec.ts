import { ForbiddenException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService', () => {
  it('skips duplicate notifications when dedupKey already exists', async () => {
    const createMock = jest.fn();
    const smsSend = jest.fn();

    const prisma = {
      orm: {
        public: {
          Notification: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({ id: 1, dedupKey: 'order_paid:5' })),
            })),
            create: createMock,
          },
        },
      },
    };

    const service = new NotificationsService(
      prisma as never,
      { send: smsSend } as never,
      { send: jest.fn() } as never,
    );

    const res = await service.notify({
      userId: 7,
      eventType: 'order_paid',
      params: { orderId: 5 },
      dedupKey: 'order_paid:5',
      channels: ['in_app', 'sms'],
    });

    expect(res).toEqual({ sent: false, deduplicated: true });
    expect(createMock).not.toHaveBeenCalled();
    expect(smsSend).not.toHaveBeenCalled();
  });

  it('prevents marking another user notification as read', async () => {
    const prisma = {
      orm: {
        public: {
          Notification: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({
                id: 12,
                userId: 99,
                isRead: false,
              })),
            })),
          },
        },
      },
    };

    const service = new NotificationsService(
      prisma as never,
      { send: jest.fn() } as never,
      { send: jest.fn() } as never,
    );

    await expect(service.markAsRead(12, 7)).rejects.toThrow(ForbiddenException);
  });
});
