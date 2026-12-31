import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateLiveClassDto } from './dto/create-live-class.dto.js';
import { UpdateLiveClassDto } from './dto/update-live-class.dto.js';

function computePricing(price: number, discountPrice: number | null) {
  const hasValidDiscount =
    discountPrice !== null && discountPrice >= 0 && discountPrice < price;
  const finalPrice = hasValidDiscount ? discountPrice : price;
  const savingsAmount = price - finalPrice;
  const discountPercent =
    price > 0 && savingsAmount > 0
      ? Math.round((savingsAmount / price) * 100)
      : 0;

  return { finalPrice, savingsAmount, discountPercent };
}

@Injectable()
export class LiveClassesService {
  constructor(private readonly prisma: PrismaService) {}

  private validatePricingAndDates(
    price: number,
    discountPrice: number | null | undefined,
    startsAt: Date,
    endsAt: Date,
  ) {
    if (discountPrice !== undefined && discountPrice !== null && discountPrice >= price) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: {
          discountPrice: ['discountPrice must be strictly less than price'],
        },
      });
    }

    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: {
          endsAt: ['endsAt must be after startsAt'],
        },
      });
    }
  }

  async findAll(
    filters: { language?: string; level?: string; classType?: string },
    currentUser?: JwtPayload,
  ) {
    const classes = await this.prisma.orm.public.LiveClass.where({
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.classType ? { classType: filters.classType.toLowerCase() } : {}),
    })
      .include('instructor', (inst) =>
        inst
          .select('id', 'userId', 'slug', 'headline')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('enrollments', (e) => e.where({ status: 'active' }))
      .orderBy((c) => c.startsAt.asc())
      .all();

    const isAdmin = currentUser?.roles.includes('admin') ?? false;

    return classes
      .filter((c) => c.status !== 'cancelled' || isAdmin)
      .map((liveClass) => {
        const enrolledCount = liveClass.enrollments.length;
        const isEnrolled = currentUser
          ? liveClass.enrollments.some((e) => e.userId === currentUser.sub)
          : false;
        const isOwner =
          currentUser !== undefined &&
          liveClass.instructor?.userId === currentUser.sub;
        const canSeeMeetingUrl = isEnrolled || isOwner || isAdmin;

        const { enrollments: _enrollments, ...rest } = liveClass;
        return {
          ...rest,
          ...computePricing(liveClass.price, liveClass.discountPrice),
          meetingUrl: canSeeMeetingUrl ? liveClass.meetingUrl : null,
          enrolledCount,
          remainingCapacity: Math.max(0, liveClass.maxCapacity - enrolledCount),
          isEnrolled,
        };
      });
  }

  async findBySlug(slug: string, currentUser?: JwtPayload) {
    const liveClass = await this.prisma.orm.public.LiveClass.where({ slug })
      .include('instructor', (inst) =>
        inst
          .select('id', 'userId', 'slug', 'headline', 'bio')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('enrollments', (e) => e.where({ status: 'active' }))
      .first();

    if (!liveClass) {
      throw new NotFoundException('Live class not found');
    }

    const isAdmin = currentUser?.roles.includes('admin') ?? false;
    const isEnrolled = currentUser
      ? liveClass.enrollments.some((e) => e.userId === currentUser.sub)
      : false;
    const isOwner =
      currentUser !== undefined &&
      liveClass.instructor?.userId === currentUser.sub;
    const canSeeMeetingUrl = isEnrolled || isOwner || isAdmin;

    const enrolledCount = liveClass.enrollments.length;
    const { enrollments: _enrollments, ...rest } = liveClass;

    return {
      ...rest,
      ...computePricing(liveClass.price, liveClass.discountPrice),
      meetingUrl: canSeeMeetingUrl ? liveClass.meetingUrl : null,
      enrolledCount,
      remainingCapacity: Math.max(0, liveClass.maxCapacity - enrolledCount),
      isEnrolled,
    };
  }

  async getMyEnrollments(userId: number) {
    const enrollments = await this.prisma.orm.public.LiveClassEnrollment.where({
      userId,
      status: 'active',
    })
      .include('liveClass', (lc) =>
        lc.include('instructor', (inst) =>
          inst
            .select('id', 'slug', 'headline')
            .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
        ),
      )
      .orderBy((e) => e.enrolledAt.desc())
      .all();

    return enrollments
      .filter((e) => e.liveClass !== null)
      .map((e) => ({
        enrollmentId: e.id,
        enrolledAt: e.enrolledAt,
        status: e.status,
        liveClass: {
          ...e.liveClass!,
          ...computePricing(e.liveClass!.price, e.liveClass!.discountPrice),
        },
      }));
  }

  async create(user: JwtPayload, dto: CreateLiveClassDto) {
    const instructorProfile =
      await this.prisma.orm.public.InstructorProfile.where({
        userId: user.sub,
      }).first();

    if (!instructorProfile || !instructorProfile.isVerified) {
      throw new ForbiddenException(
        'Only verified instructors can create live classes',
      );
    }

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    this.validatePricingAndDates(dto.price, dto.discountPrice, startsAt, endsAt);

    const existingSlug = await this.prisma.orm.public.LiveClass.where({
      slug: dto.slug,
    }).first();
    if (existingSlug) {
      throw new ConflictException('A live class with this slug already exists');
    }

    const created = await this.prisma.orm.public.LiveClass.create({
      instructorId: instructorProfile.id,
      title: dto.title.trim(),
      slug: dto.slug,
      description: dto.description?.trim() ?? null,
      classType: dto.classType,
      language: dto.language,
      level: dto.level,
      maxCapacity: dto.maxCapacity,
      totalSessions: dto.totalSessions,
      scheduleDescription: dto.scheduleDescription.trim(),
      startsAt,
      endsAt,
      meetingUrl: dto.meetingUrl,
      price: dto.price,
      discountPrice: dto.discountPrice ?? null,
      freeDiscussionBonus: dto.freeDiscussionBonus ?? 0,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
      status: dto.status ?? 'open',
    });

    return {
      ...created,
      ...computePricing(created.price, created.discountPrice),
    };
  }

  async update(id: number, user: JwtPayload, dto: UpdateLiveClassDto) {
    const liveClass = await this.prisma.orm.public.LiveClass.where({ id })
      .include('instructor')
      .first();

    if (!liveClass) {
      throw new NotFoundException('Live class not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isOwner = liveClass.instructor?.userId === user.sub;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to manage this live class',
      );
    }

    const nextPrice = dto.price ?? liveClass.price;
    const nextDiscount =
      dto.discountPrice !== undefined
        ? dto.discountPrice
        : liveClass.discountPrice;
    const nextStartsAt = dto.startsAt
      ? new Date(dto.startsAt)
      : liveClass.startsAt;
    const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : liveClass.endsAt;

    this.validatePricingAndDates(
      nextPrice,
      nextDiscount,
      nextStartsAt,
      nextEndsAt,
    );

    if (dto.slug && dto.slug !== liveClass.slug) {
      const slugTaken = await this.prisma.orm.public.LiveClass.where({
        slug: dto.slug,
      }).first();
      if (slugTaken) {
        throw new ConflictException('A live class with this slug already exists');
      }
    }

    const updated = await this.prisma.orm.public.LiveClass.where({ id }).updateFirst({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() ?? null }
        : {}),
      ...(dto.classType !== undefined ? { classType: dto.classType } : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.maxCapacity !== undefined ? { maxCapacity: dto.maxCapacity } : {}),
      ...(dto.totalSessions !== undefined
        ? { totalSessions: dto.totalSessions }
        : {}),
      ...(dto.scheduleDescription !== undefined
        ? { scheduleDescription: dto.scheduleDescription.trim() }
        : {}),
      ...(dto.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
      ...(dto.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
      ...(dto.meetingUrl !== undefined ? { meetingUrl: dto.meetingUrl } : {}),
      ...(dto.price !== undefined ? { price: dto.price } : {}),
      ...(dto.discountPrice !== undefined
        ? { discountPrice: dto.discountPrice }
        : {}),
      ...(dto.freeDiscussionBonus !== undefined
        ? { freeDiscussionBonus: dto.freeDiscussionBonus }
        : {}),
      ...(dto.metaTitle !== undefined
        ? { metaTitle: dto.metaTitle?.trim() ?? null }
        : {}),
      ...(dto.metaDescription !== undefined
        ? { metaDescription: dto.metaDescription?.trim() ?? null }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    });

    if (!updated) {
      throw new NotFoundException('Live class not found');
    }

    return {
      ...updated,
      ...computePricing(updated.price, updated.discountPrice),
    };
  }
}
