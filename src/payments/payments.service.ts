import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService, sanitizeAuditMetadata } from '../audit/audit.service.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { MONETARY_UNIT, OrdersService } from '../orders/orders.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { InitiatePaymentDto } from './dto/initiate-payment.dto.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import type { PaymentGatewayProvider } from './providers/payment-gateway.interface.js';
import { ZarinpalGatewayProvider } from './providers/zarinpal.provider.js';

@Injectable()
export class PaymentsService {
  private readonly providers: Map<string, PaymentGatewayProvider>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly ordersService: OrdersService,
    private readonly auditService: AuditService,
    zarinpalProvider: ZarinpalGatewayProvider,
  ) {
    this.providers = new Map<string, PaymentGatewayProvider>([
      [zarinpalProvider.name, zarinpalProvider],
    ]);
  }

  private getProvider(name: string): PaymentGatewayProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new BadRequestException(`Unsupported payment provider: ${name}`);
    }
    return provider;
  }

  async initiatePayment(userId: number, dto: InitiatePaymentDto) {
    const order = await this.prisma.orm.public.Order.where({
      id: dto.orderId,
    })
      .include('user', (u) => u.select('id', 'phone'))
      .first();

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.userId !== userId) {
      throw new ForbiddenException('You can only pay for your own orders');
    }

    if (order.status === 'paid') {
      throw new ConflictException('This order has already been paid');
    }

    if (order.finalAmount <= 0) {
      throw new BadRequestException('Order amount must be greater than zero');
    }

    const providerName = dto.provider ?? 'zarinpal';
    const provider = this.getProvider(providerName);

    const callbackUrl =
      dto.callbackUrl ||
      this.configService.get<string>('PAYMENT_CALLBACK_URL') ||
      'http://localhost:3000/panel/student';

    const result = await provider.initiatePayment({
      orderId: order.id,
      amountToman: order.finalAmount,
      description: `پرداخت سفارش #${order.id} در پلتفرم وکالین`,
      callbackUrl,
      mobile: order.user?.phone,
    });

    const payment = await this.prisma.orm.public.Payment.create({
      orderId: order.id,
      provider: provider.name,
      amount: order.finalAmount,
      currencyUnit: order.currencyUnit || MONETARY_UNIT,
      authority: result.authority,
      status: 'initiated',
      metadata: {
        callbackUrl,
      },
    });

    await this.prisma.orm.public.PaymentAttempt.create({
      paymentId: payment.id,
      action: 'initiate',
      status: 'success',
      gatewayCode: result.gatewayCode ?? null,
      rawResponse: result.rawResponse
        ? sanitizeAuditMetadata(result.rawResponse)
        : null,
    });

    return {
      paymentId: payment.id,
      orderId: order.id,
      provider: provider.name,
      amount: payment.amount,
      currencyUnit: payment.currencyUnit,
      authority: result.authority,
      redirectUrl: result.redirectUrl,
    };
  }

  /**
   * Idempotent server-side gateway verification.
   * Never trusts frontend payment status flags; always verifies with the
   * payment provider and fulfills the order inside a single DB transaction.
   */
  async verifyPayment(dto: VerifyPaymentDto) {
    const payment = await this.prisma.orm.public.Payment.where({
      authority: dto.authority.trim(),
    })
      .include('order')
      .first();

    if (!payment || !payment.order) {
      throw new NotFoundException('Payment transaction not found');
    }

    // Idempotency: if already verified or order is already paid, never double-fulfill
    if (payment.status === 'verified' || payment.order.status === 'paid') {
      return {
        verified: true,
        alreadyVerified: true,
        paymentId: payment.id,
        orderId: payment.orderId,
        refId: payment.refId ?? payment.order.refId,
        amount: payment.amount,
        currencyUnit: payment.currencyUnit,
      };
    }

    // If gateway callback explicitly reports user cancellation (NOK), record failure without calling verify
    if (dto.status && dto.status.toUpperCase() === 'NOK') {
      await this.prisma.orm.public.Payment.where({
        id: payment.id,
      }).updateFirst({
        status: 'failed',
        failureReason: 'پرداخت توسط کاربر لغو شد',
      });

      await this.prisma.orm.public.PaymentAttempt.create({
        paymentId: payment.id,
        action: 'verify',
        status: 'cancelled_by_user',
        gatewayCode: 'NOK',
      });

      return {
        verified: false,
        alreadyVerified: false,
        paymentId: payment.id,
        orderId: payment.orderId,
        failureReason: 'پرداخت توسط کاربر لغو شد',
      };
    }

    const provider = this.getProvider(payment.provider);
    const verification = await provider.verifyPayment({
      authority: payment.authority!,
      amountToman: payment.amount,
    });

    await this.prisma.orm.public.PaymentAttempt.create({
      paymentId: payment.id,
      action: 'verify',
      status: verification.verified ? 'verified' : 'failed',
      gatewayCode: verification.gatewayCode ?? null,
      rawResponse: verification.rawResponse
        ? sanitizeAuditMetadata(verification.rawResponse)
        : null,
    });

    if (!verification.verified) {
      await this.prisma.orm.public.Payment.where({
        id: payment.id,
      }).updateFirst({
        status: 'failed',
        failureReason:
          verification.failureReason ?? 'تراکنش توسط درگاه تایید نشد',
      });

      return {
        verified: false,
        alreadyVerified: false,
        paymentId: payment.id,
        orderId: payment.orderId,
        failureReason:
          verification.failureReason ?? 'تراکنش توسط درگاه تایید نشد',
      };
    }

    const result = await this.prisma.client.transaction(async (tx) => {
      const freshPayment = await tx.orm.public.Payment.where({
        id: payment.id,
      }).first();
      const freshOrder = await tx.orm.public.Order.where({
        id: payment.orderId,
      }).first();

      if (!freshPayment || !freshOrder) {
        throw new NotFoundException('Order or payment not found');
      }

      // Double-check inside transaction for concurrent callback safety
      if (freshPayment.status === 'verified' || freshOrder.status === 'paid') {
        return {
          verified: true,
          alreadyVerified: true,
          paymentId: freshPayment.id,
          orderId: freshOrder.id,
          refId: freshPayment.refId ?? freshOrder.refId,
          amount: freshPayment.amount,
          currencyUnit: freshPayment.currencyUnit,
        };
      }

      const verifiedAt = new Date();
      await tx.orm.public.Payment.where({ id: freshPayment.id }).updateFirst({
        status: 'verified',
        refId: verification.refId ?? null,
        cardPan: verification.cardPan ?? null,
        verifiedAt,
        failureReason: null,
      });

      await tx.orm.public.Order.where({ id: freshOrder.id }).updateFirst({
        status: 'paid',
        paymentMethod: freshPayment.provider,
        refId: verification.refId ?? null,
        paidAt: verifiedAt,
      });

      await this.ordersService.fulfillOrderInTx(tx.orm, freshOrder);

      return {
        verified: true,
        alreadyVerified: false,
        paymentId: freshPayment.id,
        orderId: freshOrder.id,
        refId: verification.refId ?? null,
        amount: freshPayment.amount,
        currencyUnit: freshPayment.currencyUnit,
      };
    });

    if (!result.alreadyVerified) {
      await this.auditService.log({
        actorId: payment.order.userId,
        action: 'payment.verified',
        targetEntity: 'Payment',
        targetId: payment.id,
        metadata: {
          orderId: payment.orderId,
          provider: payment.provider,
          amount: payment.amount,
          currencyUnit: payment.currencyUnit,
          refId: result.refId,
        },
      });
    }

    return result;
  }

  async getOrderPayments(orderId: number, user: JwtPayload) {
    const order = await this.prisma.orm.public.Order.where({
      id: orderId,
    }).first();

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const isAdmin = user.roles.includes('admin');
    if (!isAdmin && order.userId !== user.sub) {
      throw new ForbiddenException(
        'You do not have permission to view payments for this order',
      );
    }

    return this.prisma.orm.public.Payment.where({ orderId })
      .include('attempts', (a) => a.orderBy((item) => item.createdAt.desc()))
      .orderBy((p) => p.createdAt.desc())
      .all();
  }
}
