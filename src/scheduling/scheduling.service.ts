import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateLiveClassSessionDto } from './dto/create-live-class-session.dto.js';
import { RecordAttendanceDto } from './dto/record-attendance.dto.js';
import { SetAvailabilityDto } from './dto/set-availability.dto.js';
import { UpdateLiveClassSessionDto } from './dto/update-live-class-session.dto.js';

export function hasTimeOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return (
    aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime()
  );
}

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async assertNoInstructorConflict(
    instructorId: number,
    startsAt: Date,
    endsAt: Date,
    exclude?: { sessionId?: number; discussionId?: number },
  ): Promise<void> {
    const instructorClasses = await this.prisma.orm.public.LiveClass.where({
      instructorId,
    })
      .include('sessions')
      .all();

    for (const lc of instructorClasses) {
      if (lc.status === 'cancelled') continue;
      for (const s of lc.sessions) {
        if (s.id === exclude?.sessionId) continue;
        if (s.status === 'cancelled') continue;
        if (hasTimeOverlap(startsAt, endsAt, s.startsAt, s.endsAt)) {
          throw new ConflictException(
            `تداخل زمانی با جلسه «${s.title}» از کلاس «${lc.title}» وجود دارد.`,
          );
        }
      }
    }

    const discussions = await this.prisma.orm.public.FreeDiscussion.where({
      instructorId,
      status: 'scheduled',
    }).all();

    for (const d of discussions) {
      if (d.id === exclude?.discussionId) continue;
      const dEnd = new Date(d.startAt.getTime() + d.durationMinutes * 60_000);
      if (hasTimeOverlap(startsAt, endsAt, d.startAt, dEnd)) {
        throw new ConflictException(
          `تداخل زمانی با جلسه مکالمه آزاد «${d.topic}» وجود دارد.`,
        );
      }
    }
  }

  async assertNoStudentConflict(
    userId: number,
    startsAt: Date,
    endsAt: Date,
    exclude?: { discussionId?: number },
  ): Promise<void> {
    const bookings = await this.prisma.orm.public.DiscussionBooking.where({
      userId,
      status: 'reserved',
    })
      .include('discussion')
      .all();

    for (const b of bookings) {
      const d = b.discussion;
      if (!d || d.status !== 'scheduled' || d.id === exclude?.discussionId) {
        continue;
      }
      const dEnd = new Date(d.startAt.getTime() + d.durationMinutes * 60_000);
      if (hasTimeOverlap(startsAt, endsAt, d.startAt, dEnd)) {
        throw new ConflictException(
          `شما در این بازه زمانی جلسه مکالمه آزاد «${d.topic}» را رزرو کرده‌اید.`,
        );
      }
    }

    const enrollments = await this.prisma.orm.public.LiveClassEnrollment.where({
      userId,
      status: 'active',
    })
      .include('liveClass', (lc) => lc.include('sessions'))
      .all();

    for (const e of enrollments) {
      const lc = e.liveClass;
      if (!lc || lc.status === 'cancelled') continue;
      for (const s of lc.sessions) {
        if (s.status === 'cancelled') continue;
        if (hasTimeOverlap(startsAt, endsAt, s.startsAt, s.endsAt)) {
          throw new ConflictException(
            `شما در این بازه زمانی جلسه کلاس «${lc.title}» (${s.title}) را دارید.`,
          );
        }
      }
    }
  }

  private async ensureLiveClassOwnerOrAdmin(
    liveClassId: number,
    user: JwtPayload,
  ) {
    const liveClass = await this.prisma.orm.public.LiveClass.where({
      id: liveClassId,
    })
      .include('instructor')
      .first();

    if (!liveClass) {
      throw new NotFoundException('Live class not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isOwner = liveClass.instructor?.userId === user.sub;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to manage sessions for this live class',
      );
    }

    return liveClass;
  }

  async createSession(
    liveClassId: number,
    user: JwtPayload,
    dto: CreateLiveClassSessionDto,
  ) {
    const liveClass = await this.ensureLiveClassOwnerOrAdmin(liveClassId, user);

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: { endsAt: ['endsAt must be after startsAt'] },
      });
    }

    await this.assertNoInstructorConflict(
      liveClass.instructorId,
      startsAt,
      endsAt,
    );

    const existingSessions = await this.prisma.orm.public.LiveClassSession.where(
      { liveClassId },
    ).all();

    const sessionNumber = dto.sessionNumber ?? existingSessions.length + 1;

    return this.prisma.orm.public.LiveClassSession.create({
      liveClassId,
      sessionNumber,
      title: dto.title.trim(),
      startsAt,
      endsAt,
      meetingUrl: dto.meetingUrl ?? null,
      status: 'scheduled',
    });
  }

  async listSessionsForLiveClass(
    liveClassId: number,
    currentUser?: JwtPayload,
  ) {
    const liveClass = await this.prisma.orm.public.LiveClass.where({
      id: liveClassId,
    })
      .include('instructor')
      .include('enrollments', (e) => e.where({ status: 'active' }))
      .include('sessions', (s) => s.orderBy((item) => item.startsAt.asc()))
      .first();

    if (!liveClass) {
      throw new NotFoundException('Live class not found');
    }

    const isAdmin = currentUser?.roles.includes('admin') ?? false;
    const isOwner =
      currentUser !== undefined &&
      liveClass.instructor?.userId === currentUser.sub;
    const isEnrolled = currentUser
      ? liveClass.enrollments.some((e) => e.userId === currentUser.sub)
      : false;
    const canSeeMeetingUrl = isAdmin || isOwner || isEnrolled;

    return liveClass.sessions.map((s) => ({
      ...s,
      meetingUrl: canSeeMeetingUrl ? (s.meetingUrl ?? liveClass.meetingUrl) : null,
    }));
  }

  async updateSession(
    sessionId: number,
    user: JwtPayload,
    dto: UpdateLiveClassSessionDto,
  ) {
    const session = await this.prisma.orm.public.LiveClassSession.where({
      id: sessionId,
    })
      .include('liveClass', (lc) => lc.include('instructor'))
      .first();

    if (!session || !session.liveClass) {
      throw new NotFoundException('Live class session not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isOwner = session.liveClass.instructor?.userId === user.sub;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to update this session',
      );
    }

    const nextStartsAt = dto.startsAt ? new Date(dto.startsAt) : session.startsAt;
    const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : session.endsAt;

    if (nextEndsAt.getTime() <= nextStartsAt.getTime()) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: { endsAt: ['endsAt must be after startsAt'] },
      });
    }

    const isTimeChanged =
      dto.startsAt !== undefined || dto.endsAt !== undefined;
    const nextStatus =
      dto.status ?? (isTimeChanged ? 'rescheduled' : session.status);

    if (isTimeChanged && nextStatus !== 'cancelled') {
      await this.assertNoInstructorConflict(
        session.liveClass.instructorId,
        nextStartsAt,
        nextEndsAt,
        { sessionId },
      );
    }

    const updated = await this.prisma.orm.public.LiveClassSession.where({
      id: sessionId,
    }).updateFirst({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
      ...(dto.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
      ...(dto.meetingUrl !== undefined ? { meetingUrl: dto.meetingUrl } : {}),
      ...(dto.cancelReason !== undefined
        ? { cancelReason: dto.cancelReason.trim() }
        : {}),
      ...(isTimeChanged ? { rescheduledFrom: session.startsAt } : {}),
      status: nextStatus,
    });

    await this.auditService.log({
      actorId: user.sub,
      action:
        nextStatus === 'cancelled'
          ? 'live_class_session.cancelled'
          : isTimeChanged
            ? 'live_class_session.rescheduled'
            : 'live_class_session.updated',
      targetEntity: 'LiveClassSession',
      targetId: sessionId,
      metadata: {
        liveClassId: session.liveClassId,
        previousStatus: session.status,
        nextStatus,
        previousStartsAt: session.startsAt.toISOString(),
        nextStartsAt: nextStartsAt.toISOString(),
      },
    });

    return updated;
  }

  async recordAttendance(
    sessionId: number,
    user: JwtPayload,
    dto: RecordAttendanceDto,
  ) {
    const session = await this.prisma.orm.public.LiveClassSession.where({
      id: sessionId,
    })
      .include('liveClass', (lc) =>
        lc
          .include('instructor')
          .include('enrollments', (e) => e.where({ status: 'active' })),
      )
      .first();

    if (!session || !session.liveClass) {
      throw new NotFoundException('Live class session not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isOwner = session.liveClass.instructor?.userId === user.sub;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to record attendance for this session',
      );
    }

    const enrolledUserIds = new Set(
      session.liveClass.enrollments.map((e) => e.userId),
    );

    const results = [];
    for (const entry of dto.entries) {
      if (!enrolledUserIds.has(entry.userId)) {
        throw new BadRequestException(
          `کاربر #${entry.userId} در این کلاس ثبت‌نام فعال ندارد.`,
        );
      }

      const existing = await this.prisma.orm.public.SessionAttendance.where({
        sessionId,
        userId: entry.userId,
      }).first();

      if (existing) {
        const updated = await this.prisma.orm.public.SessionAttendance.where({
          id: existing.id,
        }).updateFirst({
          status: entry.status,
          note: entry.note?.trim() ?? null,
          recordedById: user.sub,
          recordedAt: new Date(),
        });
        results.push(updated);
      } else {
        const created = await this.prisma.orm.public.SessionAttendance.create({
          sessionId,
          userId: entry.userId,
          status: entry.status,
          note: entry.note?.trim() ?? null,
          recordedById: user.sub,
        });
        results.push(created);
      }
    }

    return results;
  }

  async getSessionAttendance(sessionId: number, user: JwtPayload) {
    const session = await this.prisma.orm.public.LiveClassSession.where({
      id: sessionId,
    })
      .include('liveClass', (lc) =>
        lc
          .include('instructor')
          .include('enrollments', (e) =>
            e
              .where({ status: 'active' })
              .include('user', (u) => u.select('id', 'fullName', 'phone')),
          ),
      )
      .include('attendances')
      .first();

    if (!session || !session.liveClass) {
      throw new NotFoundException('Live class session not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isOwner = session.liveClass.instructor?.userId === user.sub;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to view attendance for this session',
      );
    }

    const attendanceByUser = new Map(
      session.attendances.map((a) => [a.userId, a]),
    );

    return session.liveClass.enrollments.map((enrollment) => {
      const record = attendanceByUser.get(enrollment.userId);
      return {
        userId: enrollment.userId,
        student: enrollment.user,
        status: record?.status ?? null,
        note: record?.note ?? null,
        recordedAt: record?.recordedAt ?? null,
      };
    });
  }

  async getMyCalendar(userId: number) {
    const [enrollments, bookings] = await Promise.all([
      this.prisma.orm.public.LiveClassEnrollment.where({
        userId,
        status: 'active',
      })
        .include('liveClass', (lc) =>
          lc.include('sessions', (s) => s.orderBy((item) => item.startsAt.asc())),
        )
        .all(),
      this.prisma.orm.public.DiscussionBooking.where({
        userId,
        status: 'reserved',
      })
        .include('discussion')
        .all(),
    ]);

    const items: {
      type: 'live_class_session' | 'free_discussion';
      id: number;
      title: string;
      parentTitle?: string;
      startsAt: Date;
      endsAt: Date;
      status: string;
      meetingUrl: string | null;
    }[] = [];

    for (const e of enrollments) {
      const lc = e.liveClass;
      if (!lc) continue;
      for (const s of lc.sessions) {
        items.push({
          type: 'live_class_session',
          id: s.id,
          title: s.title,
          parentTitle: lc.title,
          startsAt: s.startsAt,
          endsAt: s.endsAt,
          status: s.status,
          meetingUrl: s.status === 'cancelled' ? null : (s.meetingUrl ?? lc.meetingUrl),
        });
      }
    }

    for (const b of bookings) {
      const d = b.discussion;
      if (!d) continue;
      items.push({
        type: 'free_discussion',
        id: d.id,
        title: d.topic,
        startsAt: d.startAt,
        endsAt: new Date(d.startAt.getTime() + d.durationMinutes * 60_000),
        status: d.status,
        meetingUrl: d.status === 'cancelled' ? null : d.meetingUrl,
      });
    }

    items.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    return items;
  }

  async getInstructorAvailability(instructorId: number) {
    return this.prisma.orm.public.InstructorAvailability.where({
      instructorId,
      isActive: true,
    })
      .orderBy((a) => a.dayOfWeek.asc())
      .all();
  }

  async setInstructorAvailability(user: JwtPayload, dto: SetAvailabilityDto) {
    const profile = await this.prisma.orm.public.InstructorProfile.where({
      userId: user.sub,
    }).first();

    if (!profile || !profile.isVerified) {
      throw new ForbiddenException(
        'Only verified instructors can manage availability schedules',
      );
    }

    // Validate slot ranges & no overlap within same day
    const byDay = new Map<number, { start: number; end: number }[]>();
    for (const slot of dto.slots) {
      if (slot.endMinute <= slot.startMinute) {
        throw new BadRequestException(
          'endMinute must be strictly greater than startMinute',
        );
      }
      const list = byDay.get(slot.dayOfWeek) ?? [];
      for (const existing of list) {
        if (slot.startMinute < existing.end && existing.start < slot.endMinute) {
          throw new BadRequestException(
            `Overlapping availability slots on day ${slot.dayOfWeek}`,
          );
        }
      }
      list.push({ start: slot.startMinute, end: slot.endMinute });
      byDay.set(slot.dayOfWeek, list);
    }

    return this.prisma.client.transaction(async (tx) => {
      await tx.orm.public.InstructorAvailability.where({
        instructorId: profile.id,
      }).deleteAll();

      const created = [];
      for (const slot of dto.slots) {
        const row = await tx.orm.public.InstructorAvailability.create({
          instructorId: profile.id,
          dayOfWeek: slot.dayOfWeek,
          startMinute: slot.startMinute,
          endMinute: slot.endMinute,
          timezone: slot.timezone ?? 'Asia/Tehran',
          isActive: true,
        });
        created.push(row);
      }

      return created;
    });
  }
}
