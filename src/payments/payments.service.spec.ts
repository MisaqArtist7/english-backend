import { ForbiddenException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { PaymentsService } from './payments.service.js';

describe('PaymentsService (Iranian Gateway Verification & Idempotency)', () => {
  const createDeps = () => {
    const verifyGateway = jest.fn(async () => ({
      verified: true,
      refId: '987654321',
      cardPan: '6037-99**-****-1234',
      gatewayCode: '100',
    }));
    const initiateGateway = jest.fn(async () => ({
      authority: 'A00000000000000000000000000012345678',
      redirectUrl: 'https://www.zarinpal.com/pg/StartPay/A00000000000000000000000000012345678',
      gatewayCode: '100',
    }));

    const paymentFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const paymentUpdateFirst = jest.fn(async () => ({}));
    const attemptCreate = jest.fn(async () => ({ id: 1 }));
    const orderUpdateFirst = jest.fn(async () => ({}));
    const fulfillOrderInTx = jest.fn(async () => undefined);
    const auditLog = jest.fn(async () => undefined);

    const txOrm = {
      public: {
        Payment: {
          where: jest.fn(() => ({
            first: jest.fn(async () => ({
              id: 5,
              orderId: 20,
              amount: 500_000,
              currencyUnit: 'toman',
              status: 'initiated',
              refId: null,
            })),
            updateFirst: paymentUpdateFirst,
          })),
        },
        Order: {
          where: jest.fn(() => ({
            first: jest.fn(async () => ({
              id: 20,
              userId: 7,
              status: 'pending',
              orderableType: 'course',
              orderableId: 1,
              couponId: null,
            })),
            updateFirst: orderUpdateFirst,
          })),
        },
      },
    };

    const prisma = {
      orm: {
        public: {
          Payment: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({ first: paymentFirst })),
              first: paymentFirst,
              updateFirst: paymentUpdateFirst,
            })),
            create: jest.fn(async (data: Record<string, unknown>) => ({
              id: 5,
              ...data,
            })),
          },
          PaymentAttempt: {
            create: attemptCreate,
          },
          Order: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                first: jest.fn(async () => ({
                  id: 20,
                  userId: 7,
                  status: 'pending',
                  finalAmount: 500_000,
                  currencyUnit: 'toman',
                  user: { id: 7, phone: '09123456789' },
                })),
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

    const service = new PaymentsService(
      prisma as never,
      { get: jest.fn(() => undefined) } as never,
      { fulfillOrderInTx } as never,
      { log: auditLog } as never,
      {
        name: 'zarinpal',
        initiatePayment: initiateGateway,
        verifyPayment: verifyGateway,
      } as never,
    );

    return {
      service,
      prisma,
      paymentFirst,
      verifyGateway,
      fulfillOrderInTx,
      auditLog,
      orderUpdateFirst,
    };
  };

  it('prevents paying for another user order', async () => {
    const { service } = createDeps();
    await expect(
      service.initiatePayment(999, { orderId: 20, provider: 'zarinpal' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('verifies payment with gateway on backend and fulfills order transactionally', async () => {
    const {
      service,
      paymentFirst,
      verifyGateway,
      fulfillOrderInTx,
      auditLog,
      orderUpdateFirst,
    } = createDeps();

    paymentFirst.mockResolvedValueOnce({
      id: 5,
      orderId: 20,
      provider: 'zarinpal',
      authority: 'AUTH-123',
      amount: 500_000,
      currencyUnit: 'toman',
      status: 'initiated',
      order: { id: 20, userId: 7, status: 'pending', refId: null },
    });

    const result = await service.verifyPayment({
      authority: 'AUTH-123',
      status: 'OK',
    });

    expect(verifyGateway).toHaveBeenCalledWith({
      authority: 'AUTH-123',
      amountToman: 500_000,
    });
    expect(result.verified).toBe(true);
    expect(result.alreadyVerified).toBe(false);
    expect(result.refId).toBe('987654321');
    expect(orderUpdateFirst).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'paid', refId: '987654321' }),
    );
    expect(fulfillOrderInTx).toHaveBeenCalledTimes(1);
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'payment.verified' }),
    );
  });

  it('handles duplicate payment callbacks idempotently without re-calling gateway or double-fulfilling', async () => {
    const { service, paymentFirst, verifyGateway, fulfillOrderInTx } =
      createDeps();

    paymentFirst.mockResolvedValueOnce({
      id: 5,
      orderId: 20,
      provider: 'zarinpal',
      authority: 'AUTH-123',
      amount: 500_000,
      currencyUnit: 'toman',
      status: 'verified',
      refId: '987654321',
      order: { id: 20, userId: 7, status: 'paid', refId: '987654321' },
    });

    const result = await service.verifyPayment({
      authority: 'AUTH-123',
      status: 'OK',
    });

    expect(result.verified).toBe(true);
    expect(result.alreadyVerified).toBe(true);
    expect(verifyGateway).not.toHaveBeenCalled();
    expect(fulfillOrderInTx).not.toHaveBeenCalled();
  });
});
