import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCouponDto } from './dto/create-coupon.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ReviewOrderDto } from './dto/review-order.dto.js';
import { SubmitReceiptDto } from './dto/submit-receipt.dto.js';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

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
      liveClass.discountPrice !== null && liveClass.discountPrice < liveClass.price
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
      throw new ConflictException('You are already enrolled in this live class');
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

    const order = await this.prisma.orm.public.Order.create({
      userId,
      orderableId: dto.orderableId,
      orderableType: dto.orderableType,
      couponId,
      originalAmount: item.originalAmount,
      discountAmount,
      finalAmount,
      paymentMethod: dto.paymentMethod ?? 'card_to_card',
      status: finalAmount === 0 ? 'paid' : 'pending',
      paidAt: finalAmount === 0 ? new Date() : null,
    });

    if (finalAmount === 0) {
      await this.fulfillOrder(order.id);
    }

    return order;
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

    return this.prisma.orm.public.Order.where({ id: orderId }).update({
      receiptImageUrl: dto.receiptImageUrl,
      status: 'pending_approval',
    });
  }

  async reviewOrder(orderId: number, dto: ReviewOrderDto) {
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
      return this.prisma.orm.public.Order.where({ id: orderId }).update({
        status: 'rejected',
        adminNote: dto.adminNote?.trim() ?? null,
      });
    }

    const updated = await this.prisma.orm.public.Order.where({
      id: orderId,
    }).update({
      status: 'paid',
      adminNote: dto.adminNote?.trim() ?? null,
      paidAt: new Date(),
    });

    await this.fulfillOrder(orderId);

    return updated;
  }

  /**
   * Fulfillment hook executed whenever an order transitions to 'paid':
   * 1. Increments coupon.usedCount if a coupon was applied.
   * 2. Creates the corresponding Enrollment or LiveClassEnrollment.
   * 3. Gifts freeDiscussionBonus credits to the user's account.
   */
  private async fulfillOrder(orderId: number): Promise<void> {
    const order = await this.prisma.orm.public.Order.where({
      id: orderId,
    }).first();

    if (!order) {
      return;
    }

    if (order.couponId) {
      const coupon = await this.prisma.orm.public.Coupon.where({
        id: order.couponId,
      }).first();
      if (coupon) {
        await this.prisma.orm.public.Coupon.where({ id: coupon.id }).update({
          usedCount: coupon.usedCount + 1,
        });
      }
    }

    let bonusCredits = 0;

    if (order.orderableType === 'course') {
      const existing = await this.prisma.orm.public.Enrollment.where({
        userId: order.userId,
        courseId: order.orderableId,
      }).first();

      if (!existing) {
        await this.prisma.orm.public.Enrollment.create({
          userId: order.userId,
          courseId: order.orderableId,
          status: 'active',
        });
      }

      const course = await this.prisma.orm.public.Course.where({
        id: order.orderableId,
      }).first();
      bonusCredits = course?.freeDiscussionBonus ?? 0;
    } else if (order.orderableType === 'live_class') {
      const existing = await this.prisma.orm.public.LiveClassEnrollment.where({
        userId: order.userId,
        liveClassId: order.orderableId,
      }).first();

      if (!existing) {
        await this.prisma.orm.public.LiveClassEnrollment.create({
          userId: order.userId,
          liveClassId: order.orderableId,
          status: 'active',
        });
      }

      const liveClass = await this.prisma.orm.public.LiveClass.where({
        id: order.orderableId,
      }).first();
      bonusCredits = liveClass?.freeDiscussionBonus ?? 0;
    }

    if (bonusCredits > 0) {
      const user = await this.prisma.orm.public.User.where({
        id: order.userId,
      }).first();
      if (user) {
        await this.prisma.orm.public.User.where({ id: user.id }).update({
          freeDiscussionCredits: user.freeDiscussionCredits + bonusCredits,
        });
      }
    }
  }

  async getMyOrders(userId: number) {
    return this.prisma.orm.public.Order.where({ userId })
      .include('coupon', (c) => c.select('id', 'code', 'discountType', 'discountValue'))
      .orderBy((o) => o.createdAt.desc())
      .all();
  }

  async listAllOrders(status?: string) {
    return this.prisma.orm.public.Order.where({
      ...(status ? { status } : {}),
    })
      .include('user', (u) => u.select('id', 'fullName', 'phone'))
      .include('coupon', (c) => c.select('id', 'code'))
      .orderBy((o) => o.createdAt.desc())
      .all();
  }
}
