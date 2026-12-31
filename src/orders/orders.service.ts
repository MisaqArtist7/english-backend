import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCouponDto } from './dto/create-coupon.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ReviewOrderDto } from './dto/review-order.dto.js';
import { SubmitReceiptDto } from './dto/submit-receipt.dto.js';

export const MONETARY_UNIT = 'toman' as const;

type TransactionOrm = PrismaService['orm'];

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createCoupon(dto: CreateCouponDto) {
    if (dto.discountType === 'percentage' && dto.discountValue > 100) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: {
          discountValue: ['Percentage discount cannot exceed 100'],
        },
      });
    }

    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.orm.public.Coupon.where({
      code: normalizedCode,
    }).first();

    if (existing) {
      throw new ConflictException('A coupon with this code already exists');
    }

    return this.prisma.orm.public.Coupon.create({
      code: normalizedCode,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      maxUses: dto.maxUses ?? null,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      isActive: dto.isActive ?? true,
    });
  }

  async listCoupons() {
    return this.prisma.orm.public.Coupon.orderBy((c) => c.createdAt.desc()).all();
  }

  private async resolveOrderable(orderableType: string, orderableId: number) {
    if (orderableType === 'course') {
      const course = await this.prisma.orm.public.Course.where({
        id: orderableId,
      }).first();
      if (!course || course.status !== 'published') {
        throw new NotFoundException('Published course not found');
      }
      const effectivePrice =
        course.discountPrice !== null && course.discountPrice < course.price
          ? course.discountPrice
          : course.price;
      return {
        originalAmount: effectivePrice,
        freeDiscussionBonus: course.freeDiscussionBonus,
      };
    }

    const liveClass = await this.prisma.orm.public.LiveClass.where({
      id: orderableId,
    })
      .include('enrollments', (e) => e.where({ status: 'active' }))
      .first();

    if (!liveClass || liveClass.status !== 'open') {
      throw new NotFoundException('Open live class not found');
    }

    if (liveClass.enrollments.length >= liveClass.maxCapacity) {
      throw new BadRequestException('This live class is already full');
    }

    const effectivePrice =
      liveClass.discountPrice !== null &&
      liveClass.discountPrice < liveClass.price
        ? liveClass.discountPrice
        : liveClass.price;

    return {
      originalAmount: effectivePrice,
      freeDiscussionBonus: liveClass.freeDiscussionBonus,
    };
  }

  private async ensureNotAlreadyEnrolled(
    userId: number,
    orderableType: string,
    orderableId: number,
  ) {
    if (orderableType === 'course') {
      const existing = await this.prisma.orm.public.Enrollment.where({
        userId,
        courseId: orderableId,
        status: 'active',
      }).first();
      if (existing) {
        throw new ConflictException('You are already enrolled in this course');
      }
      return;
    }

    const existing = await this.prisma.orm.public.LiveClassEnrollment.where({
      userId,
      liveClassId: orderableId,
      status: 'active',
    }).first();
    if (existing) {
      throw new ConflictException(
        'You are already enrolled in this live class',
      );
    }
  }

  async createOrder(userId: number, dto: CreateOrderDto) {
    await this.ensureNotAlreadyEnrolled(
      userId,
      dto.orderableType,
      dto.orderableId,
    );

    const item = await this.resolveOrderable(
      dto.orderableType,
      dto.orderableId,
    );

    let couponId: number | null = null;
    let discountAmount = 0;

    if (dto.couponCode) {
      const coupon = await this.prisma.orm.public.Coupon.where({
        code: dto.couponCode.trim().toUpperCase(),
      }).first();

      if (!coupon || !coupon.isActive) {
        throw new BadRequestException('Invalid or inactive coupon code');
      }

      if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
        throw new BadRequestException('This coupon has expired');
      }

      if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
        throw new BadRequestException('This coupon has reached its usage limit');
      }

      couponId = coupon.id;
      discountAmount =
        coupon.discountType === 'percentage'
          ? Math.round((item.originalAmount * coupon.discountValue) / 100)
          : Math.min(item.originalAmount, coupon.discountValue);
    }

    const finalAmount = Math.max(0, item.originalAmount - discountAmount);

    return this.prisma.client.transaction(async (tx) => {
      const order = await tx.orm.public.Order.create({
        userId,
        orderableId: dto.orderableId,
        orderableType: dto.orderableType,
        couponId,
        currencyUnit: MONETARY_UNIT,
        originalAmount: item.originalAmount,
        discountAmount,
        finalAmount,
        paymentMethod: dto.paymentMethod ?? 'card_to_card',
        status: finalAmount === 0 ? 'paid' : 'pending',
        paidAt: finalAmount === 0 ? new Date() : null,
      });

      if (finalAmount === 0) {
        await this.fulfillOrderInTx(tx.orm, order);
      }

      return order;
    });
  }

  async submitReceipt(orderId: number, userId: number, dto: SubmitReceiptDto) {
    const order = await this.prisma.orm.public.Order.where({
      id: orderId,
    }).first();

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.userId !== userId) {
      throw new ForbiddenException('You can only update your own orders');
    }

    if (order.status !== 'pending' && order.status !== 'rejected') {
      throw new BadRequestException(
        `Cannot submit receipt for an order with status "${order.status}"`,
      );
    }

    return this.prisma.orm.public.Order.where({ id: orderId }).updateFirst({
      receiptImageUrl: dto.receiptImageUrl,
      status: 'pending_approval',
    });
  }

  async reviewOrder(
    orderId: number,
    dto: ReviewOrderDto,
    actingAdminId?: number,
  ) {
    const order = await this.prisma.orm.public.Order.where({
      id: orderId,
    }).first();

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status === 'paid') {
      throw new ConflictException('Order is already marked as paid');
    }

    if (dto.decision === 'rejected') {
      const rejected = await this.prisma.orm.public.Order.where({
        id: orderId,
      }).updateFirst({
        status: 'rejected',
        adminNote: dto.adminNote?.trim() ?? null,
      });

      await this.auditService.log({
        actorId: actingAdminId ?? null,
        action: 'order.rejected',
        targetEntity: 'Order',
        targetId: orderId,
        metadata: {
          userId: order.userId,
          previousStatus: order.status,
          nextStatus: 'rejected',
          adminNote: dto.adminNote?.trim() ?? null,
        },
      });

      return rejected;
    }

    const updated = await this.prisma.client.transaction(async (tx) => {
      const freshOrder = await tx.orm.public.Order.where({
        id: orderId,
      }).first();

      if (!freshOrder) {
        throw new NotFoundException('Order not found');
      }

      if (freshOrder.status === 'paid') {
        throw new ConflictException('Order is already marked as paid');
      }

      const paidAt = new Date();
      const paidOrder = await tx.orm.public.Order.where({
        id: orderId,
      }).updateFirst({
        status: 'paid',
        adminNote: dto.adminNote?.trim() ?? null,
        paidAt,
      });

      await tx.orm.public.Payment.create({
        orderId: freshOrder.id,
        provider: 'card_to_card',
        amount: freshOrder.finalAmount,
        currencyUnit: freshOrder.currencyUnit || MONETARY_UNIT,
        status: 'verified',
        verifiedAt: paidAt,
        metadata: {
          approvedByAdminId: actingAdminId ?? null,
          receiptImageUrl: freshOrder.receiptImageUrl,
        },
      });

      await this.fulfillOrderInTx(tx.orm, freshOrder);

      return paidOrder;
    });

    await this.auditService.log({
      actorId: actingAdminId ?? null,
      action: 'order.approved',
      targetEntity: 'Order',
      targetId: orderId,
      metadata: {
        userId: order.userId,
        previousStatus: order.status,
        nextStatus: 'paid',
        finalAmount: order.finalAmount,
        currencyUnit: order.currencyUnit,
        orderableType: order.orderableType,
        orderableId: order.orderableId,
      },
    });

    return updated;
  }

  /**
   * Transactional fulfillment helper executed inside an active DB transaction
   * whenever an order transitions to 'paid' (either via card-to-card approval,
   * 100% coupon, or verified Iranian online gateway callback).
   */
  async fulfillOrderInTx(
    txOrm: TransactionOrm,
    order: {
      id: number;
      userId: number;
      couponId: number | null;
      orderableType: string;
      orderableId: number;
    },
  ): Promise<void> {
    if (order.couponId) {
      const coupon = await txOrm.public.Coupon.where({
        id: order.couponId,
      }).first();
      if (coupon) {
        await txOrm.public.Coupon.where({ id: coupon.id }).updateFirst({
          usedCount: coupon.usedCount + 1,
        });
      }
    }

    let bonusCredits = 0;

    if (order.orderableType === 'course') {
      const existing = await txOrm.public.Enrollment.where({
        userId: order.userId,
        courseId: order.orderableId,
      }).first();

      if (!existing) {
        await txOrm.public.Enrollment.create({
          userId: order.userId,
          courseId: order.orderableId,
          status: 'active',
        });
      }

      const course = await txOrm.public.Course.where({
        id: order.orderableId,
      }).first();
      bonusCredits = course?.freeDiscussionBonus ?? 0;
    } else if (order.orderableType === 'live_class') {
      const existing = await txOrm.public.LiveClassEnrollment.where({
        userId: order.userId,
        liveClassId: order.orderableId,
      }).first();

      if (!existing) {
        await txOrm.public.LiveClassEnrollment.create({
          userId: order.userId,
          liveClassId: order.orderableId,
          status: 'active',
        });
      }

      const liveClass = await txOrm.public.LiveClass.where({
        id: order.orderableId,
      }).first();
      bonusCredits = liveClass?.freeDiscussionBonus ?? 0;
    }

    if (bonusCredits > 0) {
      const user = await txOrm.public.User.where({
        id: order.userId,
      }).first();
      if (user) {
        await txOrm.public.User.where({ id: user.id }).updateFirst({
          freeDiscussionCredits: user.freeDiscussionCredits + bonusCredits,
        });
      }
    }
  }

  async getMyOrders(userId: number) {
    return this.prisma.orm.public.Order.where({ userId })
      .include('coupon', (c) =>
        c.select('id', 'code', 'discountType', 'discountValue'),
      )
      .include('payments', (p) => p.orderBy((item) => item.createdAt.desc()))
      .orderBy((o) => o.createdAt.desc())
      .all();
  }

  async listAllOrders(status?: string) {
    const whereClause = status ? { status } : {};
    return this.prisma.orm.public.Order.where(whereClause)
      .include('user', (u) => u.select('id', 'fullName', 'phone'))
      .include('coupon', (c) => c.select('id', 'code'))
      .include('payments', (p) => p.orderBy((item) => item.createdAt.desc()))
      .orderBy((o) => o.createdAt.desc())
      .all();
  }
}
