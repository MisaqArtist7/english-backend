import { BadRequestException, ConflictException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { OrdersService } from './orders.service.js';

describe('OrdersService (Order Creation, Coupons & Transactional Approval)', () => {
  it('validates expired coupon during order creation', async () => {
    const prisma = {
      orm: {
        public: {
          Enrollment: {
            where: jest.fn(() => ({ first: jest.fn(async () => null) })),
          },
          Course: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({
                id: 1,
                status: 'published',
                price: 500_000,
                discountPrice: null,
                freeDiscussionBonus: 1,
              })),
            })),
          },
          Coupon: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({
                id: 2,
                code: 'OLD20',
                isActive: true,
                discountType: 'percentage',
                discountValue: 20,
                maxUses: 10,
                usedCount: 1,
                expiresAt: new Date(Date.now() - 10_000),
              })),
            })),
          },
        },
      },
      client: { transaction: jest.fn() },
    };

    const service = new OrdersService(
      prisma as never,
      { log: jest.fn() } as never,
    );

    await expect(
      service.createOrder(7, {
        orderableType: 'course',
        orderableId: 1,
        couponCode: 'OLD20',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('approves card-to-card order inside a DB transaction, records Payment, fulfills enrollment, and logs AuditLog', async () => {
    const paymentCreate = jest.fn(async () => ({ id: 1 }));
    const enrollmentCreate = jest.fn(async () => ({ id: 1 }));
    const userUpdateFirst = jest.fn(async () => ({}));
    const auditLog = jest.fn(async () => undefined);

    const txOrm = {
      public: {
        Order: {
          where: jest.fn(() => ({
            first: jest.fn(async () => ({
              id: 20,
              userId: 7,
              orderableType: 'course',
              orderableId: 1,
              couponId: null,
              finalAmount: 400_000,
              currencyUnit: 'toman',
              status: 'pending_approval',
              receiptImageUrl: 'https://example.com/r.jpg',
            })),
            updateFirst: jest.fn(async () => ({ id: 20, status: 'paid' })),
          })),
        },
        Payment: { create: paymentCreate },
        Enrollment: {
          where: jest.fn(() => ({ first: jest.fn(async () => null) })),
          create: enrollmentCreate,
        },
        Course: {
          where: jest.fn(() => ({
            first: jest.fn(async () => ({ id: 1, freeDiscussionBonus: 2 })),
          })),
        },
        User: {
          where: jest.fn(() => ({
            first: jest.fn(async () => ({ id: 7, freeDiscussionCredits: 1 })),
            updateFirst: userUpdateFirst,
          })),
        },
      },
    };

    const prisma = {
      orm: {
        public: {
          Order: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({
                id: 20,
                userId: 7,
                orderableType: 'course',
                orderableId: 1,
                finalAmount: 400_000,
                currencyUnit: 'toman',
                status: 'pending_approval',
              })),
            })),
          },
        },
      },
      client: {
        transaction: jest.fn(
          async (fn: (tx: { orm: typeof txOrm }) => Promise<unknown>) =>
            fn({ orm: txOrm }),
        ),
      },
    };

    const service = new OrdersService(
      prisma as never,
      { log: auditLog } as never,
    );

    const res = await service.reviewOrder(20, { decision: 'paid' }, 1);
    expect(res?.status).toBe('paid');
    expect(prisma.client.transaction).toHaveBeenCalledTimes(1);
    expect(paymentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 20,
        provider: 'card_to_card',
        amount: 400_000,
        currencyUnit: 'toman',
        status: 'verified',
      }),
    );
    expect(enrollmentCreate).toHaveBeenCalledTimes(1);
    expect(userUpdateFirst).toHaveBeenCalledWith({ freeDiscussionCredits: 3 });
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'order.approved' }),
    );
  });

  it('prevents re-approving an already paid order', async () => {
    const prisma = {
      orm: {
        public: {
          Order: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({ id: 20, status: 'paid' })),
            })),
          },
        },
      },
      client: { transaction: jest.fn() },
    };

    const service = new OrdersService(
      prisma as never,
      { log: jest.fn() } as never,
    );

    await expect(
      service.reviewOrder(20, { decision: 'paid' }, 1),
    ).rejects.toThrow(ConflictException);
  });
});
