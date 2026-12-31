import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SchedulingService } from '../scheduling/scheduling.service.js';
import { CreateDiscussionDto } from './dto/create-discussion.dto.js';
import { UpdateDiscussionDto } from './dto/update-discussion.dto.js';

@Injectable()
export class DiscussionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedulingService: SchedulingService,
  ) {}

  private async ensureOwnerOrAdmin(discussionId: number, user: JwtPayload) {
    const discussion = await this.prisma.orm.public.FreeDiscussion.where({
      id: discussionId,
    })
      .include('instructor')
      .first();

    if (!discussion) {
      throw new NotFoundException('Discussion session not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isOwner = discussion.instructor?.userId === user.sub;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to manage this discussion session',
      );
    }

    return discussion;
  }

  async findAllUpcoming(
    filters: { language?: string; level?: string },
    currentUser?: JwtPayload,
  ) {
    const sessions = await this.prisma.orm.public.FreeDiscussion.where({
      status: 'scheduled',
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
    })
      .include('instructor', (inst) =>
        inst
          .select('id', 'userId', 'slug', 'headline')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('bookings', (b) => b.where({ status: 'reserved' }))
      .orderBy((d) => d.startAt.asc())
      .all();

    const isAdmin = currentUser?.roles.includes('admin') ?? false;

    return sessions.map((session) => {
      const bookedCount = session.bookings.length;
      const isBooked = currentUser
        ? session.bookings.some((b) => b.userId === currentUser.sub)
        : false;
      const isOwner =
        currentUser !== undefined &&
        session.instructor?.userId === currentUser.sub;
      const canSeeMeetingUrl = isBooked || isOwner || isAdmin;

      const { bookings: _bookings, ...rest } = session;
      return {
        ...rest,
        meetingUrl: canSeeMeetingUrl ? session.meetingUrl : null,
        bookedCount,
        remainingCapacity: Math.max(0, session.maxCapacity - bookedCount),
        isBooked,
      };
    });
  }

  async findOne(id: number, currentUser?: JwtPayload) {
    const session = await this.prisma.orm.public.FreeDiscussion.where({ id })
      .include('instructor', (inst) =>
        inst
          .select('id', 'userId', 'slug', 'headline')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('bookings', (b) => b.where({ status: 'reserved' }))
      .first();

    if (!session) {
      throw new NotFoundException('Discussion session not found');
    }

    const isAdmin = currentUser?.roles.includes('admin') ?? false;
    const isBooked = currentUser
      ? session.bookings.some((b) => b.userId === currentUser.sub)
      : false;
    const isOwner =
      currentUser !== undefined &&
      session.instructor?.userId === currentUser.sub;
    const canSeeMeetingUrl = isBooked || isOwner || isAdmin;

    const bookedCount = session.bookings.length;
    const { bookings: _bookings, ...rest } = session;

    return {
      ...rest,
      meetingUrl: canSeeMeetingUrl ? session.meetingUrl : null,
      bookedCount,
      remainingCapacity: Math.max(0, session.maxCapacity - bookedCount),
      isBooked,
    };
  }

  async getMyBookings(userId: number) {
    const bookings = await this.prisma.orm.public.DiscussionBooking.where({
      userId,
    })
      .include('discussion', (d) =>
        d.include('instructor', (inst) =>
          inst
            .select('id', 'slug', 'headline')
            .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
        ),
      )
      .orderBy((b) => b.createdAt.desc())
      .all();

    return bookings;
  }

  async createSession(user: JwtPayload, dto: CreateDiscussionDto) {
    const instructorProfile =
      await this.prisma.orm.public.InstructorProfile.where({
        userId: user.sub,
      }).first();

    if (!instructorProfile || !instructorProfile.isVerified) {
      throw new ForbiddenException(
        'Only verified instructors can schedule discussion sessions',
      );
    }

    const startAt = new Date(dto.startAt);
    if (startAt.getTime() <= Date.now()) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: {
          startAt: ['startAt must be in the future'],
        },
      });
    }

    const endAt = new Date(startAt.getTime() + dto.durationMinutes * 60_000);
    await this.schedulingService.assertNoInstructorConflict(
      instructorProfile.id,
      startAt,
      endAt,
    );

    return this.prisma.orm.public.FreeDiscussion.create({
      instructorId: instructorProfile.id,
      topic: dto.topic.trim(),
      questions: dto.questions ?? null,
      startAt,
      durationMinutes: dto.durationMinutes,
      maxCapacity: dto.maxCapacity,
      meetingUrl: dto.meetingUrl,
      language: dto.language,
      level: dto.level,
      status: 'scheduled',
    });
  }

  async updateSession(
    id: number,
    user: JwtPayload,
    dto: UpdateDiscussionDto,
  ) {
    await this.ensureOwnerOrAdmin(id, user);

    return this.prisma.orm.public.FreeDiscussion.where({ id }).updateFirst({
      ...(dto.topic !== undefined ? { topic: dto.topic.trim() } : {}),
      ...(dto.questions !== undefined ? { questions: dto.questions } : {}),
      ...(dto.startAt !== undefined ? { startAt: new Date(dto.startAt) } : {}),
      ...(dto.durationMinutes !== undefined
        ? { durationMinutes: dto.durationMinutes }
        : {}),
      ...(dto.maxCapacity !== undefined
        ? { maxCapacity: dto.maxCapacity }
        : {}),
      ...(dto.meetingUrl !== undefined ? { meetingUrl: dto.meetingUrl } : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    });
  }

  async bookSession(discussionId: number, userId: number) {
    const sessionPreview = await this.prisma.orm.public.FreeDiscussion.where({
      id: discussionId,
    }).first();

    if (!sessionPreview) {
      throw new NotFoundException('Discussion session not found');
    }

    const sessionEnd = new Date(
      sessionPreview.startAt.getTime() +
        sessionPreview.durationMinutes * 60_000,
    );
    await this.schedulingService.assertNoStudentConflict(
      userId,
      sessionPreview.startAt,
      sessionEnd,
      { discussionId },
    );

    return this.prisma.client.transaction(async (tx) => {
      const session = await tx.orm.public.FreeDiscussion.where({
        id: discussionId,
      })
        .include('bookings', (b) => b.where({ status: 'reserved' }))
        .first();

      if (!session) {
        throw new NotFoundException('Discussion session not found');
      }

      if (session.status !== 'scheduled') {
        throw new BadRequestException(
          'This discussion session is no longer open for booking',
        );
      }

      if (session.startAt.getTime() <= Date.now()) {
        throw new BadRequestException(
          'This discussion session has already started',
        );
      }

      const existingBooking = await tx.orm.public.DiscussionBooking.where({
        discussionId,
        userId,
      }).first();

      if (existingBooking && existingBooking.status === 'reserved') {
        throw new ConflictException(
          'You have already reserved a seat in this discussion session',
        );
      }

      if (session.bookings.length >= session.maxCapacity) {
        throw new BadRequestException('This discussion session is full');
      }

      const user = await tx.orm.public.User.where({ id: userId }).first();
      if (!user) {
        throw new NotFoundException('User not found');
      }

      if (user.freeDiscussionCredits <= 0) {
        throw new BadRequestException(
          'You do not have enough free discussion credits',
        );
      }

      // Deduct 1 credit atomically inside transaction
      const updatedUser = await tx.orm.public.User.where({
        id: userId,
      }).updateFirst({
        freeDiscussionCredits: user.freeDiscussionCredits - 1,
      });

      const booking = existingBooking
        ? await tx.orm.public.DiscussionBooking.where({
            id: existingBooking.id,
          }).updateFirst({
            status: 'reserved',
            accessType: 'free_credit',
          })
        : await tx.orm.public.DiscussionBooking.create({
            discussionId,
            userId,
            accessType: 'free_credit',
            status: 'reserved',
          });

      return {
        booking,
        meetingUrl: session.meetingUrl,
        remainingCredits:
          updatedUser?.freeDiscussionCredits ?? user.freeDiscussionCredits - 1,
      };
    });
  }

  async cancelBooking(discussionId: number, userId: number) {
    return this.prisma.client.transaction(async (tx) => {
      const booking = await tx.orm.public.DiscussionBooking.where({
        discussionId,
        userId,
      })
        .include('discussion')
        .first();

      if (!booking || booking.status !== 'reserved') {
        throw new NotFoundException(
          'Active booking not found for this session',
        );
      }

      if (
        booking.discussion &&
        booking.discussion.startAt.getTime() <= Date.now()
      ) {
        throw new BadRequestException(
          'Cannot cancel a booking after the session has started',
        );
      }

      await tx.orm.public.DiscussionBooking.where({
        id: booking.id,
      }).updateFirst({
        status: 'cancelled',
      });

      let refunded = false;
      let remainingCredits: number | undefined;

      if (booking.accessType === 'free_credit') {
        const user = await tx.orm.public.User.where({
          id: userId,
        }).first();
        if (user) {
          const updatedUser = await tx.orm.public.User.where({
            id: userId,
          }).updateFirst({
            freeDiscussionCredits: user.freeDiscussionCredits + 1,
          });
          refunded = true;
          remainingCredits =
            updatedUser?.freeDiscussionCredits ??
            user.freeDiscussionCredits + 1;
        }
      }

      return {
        cancelled: true,
        creditRefunded: refunded,
        remainingCredits,
      };
    });
  }
}
