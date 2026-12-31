import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../audit/audit.service.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AssignPlacementInstructorDto } from './dto/assign-placement-instructor.dto.js';
import { CreatePlacementRequestDto } from './dto/create-placement-request.dto.js';
import { SubmitPlacementReviewDto } from './dto/submit-placement-review.dto.js';
import { UpdatePlacementRequestStatusDto } from './dto/update-placement-request-status.dto.js';
import {
  ACTIVE_PLACEMENT_REQUEST_STATUSES,
  buildExternalCommunicationGuide,
  isValidStatusTransition,
  type PlacementPlatform,
  type PlacementRequestStatus,
} from './placement.constants.js';

@Injectable()
export class PlacementRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private getPlatformGuide(platform: PlacementPlatform) {
    const envKey =
      platform === 'bale' ? 'VOCALIN_BALE_LINK' : 'VOCALIN_EITAA_LINK';
    const configured = this.configService.get<string>(envKey);
    return buildExternalCommunicationGuide(platform, configured);
  }

  async createRequest(studentId: number, dto: CreatePlacementRequestDto) {
    const language = dto.language ?? 'english';

    const existing = await this.prisma.orm.public.PlacementRequest.where({
      studentId,
      language,
    }).all();

    const activeRequest = existing.find((r) =>
      ACTIVE_PLACEMENT_REQUEST_STATUSES.includes(
        r.status as PlacementRequestStatus,
      ),
    );

    if (activeRequest) {
      throw new ConflictException(
        'شما در حال حاضر یک درخواست فعال تعیین سطح کامل برای این زبان دارید.',
      );
    }

    const guide = this.getPlatformGuide(dto.preferredPlatform);

    const request = await this.prisma.orm.public.PlacementRequest.create({
      studentId,
      language,
      assessmentType: 'complete_instructor',
      preferredPlatform: dto.preferredPlatform,
      studentContactHandle: dto.studentContactHandle?.trim() ?? null,
      studentNote: dto.studentNote?.trim() ?? null,
      communicationLink: guide.link,
      communicationInstructions: guide.instructions,
      status: 'pending',
    });

    await this.auditService.log({
      actorId: studentId,
      action: 'placement_request.created',
      targetEntity: 'PlacementRequest',
      targetId: request.id,
      metadata: {
        language,
        preferredPlatform: dto.preferredPlatform,
      },
    });

    await this.notificationsService.notify({
      userId: studentId,
      eventType: 'placement_request_created',
      params: { requestId: request.id, platform: dto.preferredPlatform },
      dedupKey: `placement_req_created:${request.id}`,
      channels: ['in_app'],
    });

    return request;
  }

  async getMyRequests(studentId: number) {
    const requests = await this.prisma.orm.public.PlacementRequest.where({
      studentId,
    })
      .include('assignedInstructor', (inst) =>
        inst
          .select('id', 'slug', 'headline')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('reviews', (r) =>
        r
          .select(
            'id',
            'speakingLevel',
            'listeningLevel',
            'grammarLevel',
            'vocabularyLevel',
            'readingLevel',
            'pronunciationScore',
            'fluencyScore',
            'overallCefrLevel',
            'strengths',
            'weaknesses',
            'recommendations',
            'createdAt',
          )
          .orderBy((item) => item.createdAt.desc()),
      )
      .orderBy((r) => r.createdAt.desc())
      .all();

    return requests;
  }

  async cancelMyRequest(requestId: number, studentId: number) {
    const request = await this.prisma.orm.public.PlacementRequest.where({
      id: requestId,
    }).first();

    if (!request) {
      throw new NotFoundException('Placement request not found');
    }

    if (request.studentId !== studentId) {
      throw new ForbiddenException('You can only cancel your own requests');
    }

    if (!isValidStatusTransition(request.status, 'cancelled')) {
      throw new BadRequestException(
        `امکان لغو درخواست در وضعیت "${request.status}" وجود ندارد.`,
      );
    }

    const updated = await this.prisma.orm.public.PlacementRequest.where({
      id: requestId,
    }).updateFirst({
      status: 'cancelled',
    });

    await this.auditService.log({
      actorId: studentId,
      action: 'placement_request.cancelled',
      targetEntity: 'PlacementRequest',
      targetId: requestId,
      metadata: {
        previousStatus: request.status,
      },
    });

    return updated;
  }

  async listAllForAdmin(status?: string) {
    const whereClause = status ? { status } : {};

    const requests = await this.prisma.orm.public.PlacementRequest.where(
      whereClause,
    )
      .include('student', (u) => u.select('id', 'fullName', 'phone'))
      .include('assignedInstructor', (inst) =>
        inst
          .select('id', 'slug', 'headline')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('reviews', (r) => r.orderBy((item) => item.createdAt.desc()))
      .orderBy((r) => r.createdAt.desc())
      .all();

    return requests;
  }

  async assignInstructor(
    requestId: number,
    dto: AssignPlacementInstructorDto,
    actingAdminId: number,
  ) {
    const request = await this.prisma.orm.public.PlacementRequest.where({
      id: requestId,
    }).first();

    if (!request) {
      throw new NotFoundException('Placement request not found');
    }

    if (
      request.status === 'completed' ||
      request.status === 'rejected' ||
      request.status === 'cancelled'
    ) {
      throw new BadRequestException(
        `Cannot assign instructor to a ${request.status} request`,
      );
    }

    const instructor = await this.prisma.orm.public.InstructorProfile.where({
      id: dto.instructorId,
      isVerified: true,
    }).first();

    if (!instructor) {
      throw new NotFoundException('Verified instructor profile not found');
    }

    const nextStatus =
      request.status === 'pending' ? 'assigned' : request.status;

    const updated = await this.prisma.orm.public.PlacementRequest.where({
      id: requestId,
    }).updateFirst({
      assignedInstructorId: instructor.id,
      status: nextStatus,
      ...(dto.communicationLink !== undefined
        ? { communicationLink: dto.communicationLink.trim() }
        : {}),
      ...(dto.communicationInstructions !== undefined
        ? { communicationInstructions: dto.communicationInstructions.trim() }
        : {}),
    });

    await this.auditService.log({
      actorId: actingAdminId,
      action:
        request.assignedInstructorId !== null
          ? 'placement_request.instructor_reassigned'
          : 'placement_request.instructor_assigned',
      targetEntity: 'PlacementRequest',
      targetId: requestId,
      metadata: {
        previousInstructorId: request.assignedInstructorId,
        nextInstructorId: instructor.id,
        previousStatus: request.status,
        nextStatus,
      },
    });

    await this.notificationsService.notify({
      userId: request.studentId,
      eventType: 'placement_instructor_assigned',
      params: { requestId },
      dedupKey: `placement_assigned:${requestId}:${instructor.id}`,
      channels: ['in_app', 'sms'],
    });

    return updated;
  }

  async listAssignedForInstructor(user: JwtPayload) {
    const profile = await this.prisma.orm.public.InstructorProfile.where({
      userId: user.sub,
    }).first();

    if (!profile) {
      return [];
    }

    const requests = await this.prisma.orm.public.PlacementRequest.where({
      assignedInstructorId: profile.id,
    })
      .include('student', (u) =>
        u
          .select('id', 'fullName', 'phone', 'avatarUrl')
          .include('placementAttempts', (a) =>
            a
              .include('skillResults')
              .orderBy((item) => item.completedAt.desc()),
          ),
      )
      .include('reviews', (r) => r.orderBy((item) => item.createdAt.desc()))
      .orderBy((r) => r.createdAt.desc())
      .all();

    return requests;
  }

  private async ensureAssignedInstructorOrAdmin(
    requestId: number,
    user: JwtPayload,
  ) {
    const request = await this.prisma.orm.public.PlacementRequest.where({
      id: requestId,
    })
      .include('assignedInstructor')
      .first();

    if (!request) {
      throw new NotFoundException('Placement request not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isAssignedInstructor =
      request.assignedInstructor?.userId === user.sub;

    if (!isAdmin && !isAssignedInstructor) {
      throw new ForbiddenException(
        'You are not assigned to evaluate this placement request',
      );
    }

    return request;
  }

  async updateStatus(
    requestId: number,
    user: JwtPayload,
    dto: UpdatePlacementRequestStatusDto,
  ) {
    const request = await this.ensureAssignedInstructorOrAdmin(requestId, user);

    if (dto.status === 'completed') {
      throw new BadRequestException(
        'برای تکمیل ارزیابی و ثبت سطح نهایی CEFR از مسیر ثبت ارزیابی (review) استفاده کنید.',
      );
    }

    if (
      dto.status !== request.status &&
      !isValidStatusTransition(request.status, dto.status)
    ) {
      throw new BadRequestException(
        `انتقال وضعیت از "${request.status}" به "${dto.status}" مجاز نیست.`,
      );
    }

    const updated = await this.prisma.orm.public.PlacementRequest.where({
      id: requestId,
    }).updateFirst({
      status: dto.status,
      ...(dto.instructorNotes !== undefined
        ? { instructorNotes: dto.instructorNotes.trim() }
        : {}),
      ...(dto.communicationLink !== undefined
        ? { communicationLink: dto.communicationLink.trim() }
        : {}),
    });

    await this.auditService.log({
      actorId: user.sub,
      action: 'placement_request.status_updated',
      targetEntity: 'PlacementRequest',
      targetId: requestId,
      metadata: {
        previousStatus: request.status,
        nextStatus: dto.status,
      },
    });

    return updated;
  }

  async submitReview(
    requestId: number,
    user: JwtPayload,
    dto: SubmitPlacementReviewDto,
  ) {
    const request = await this.ensureAssignedInstructorOrAdmin(requestId, user);

    if (request.status === 'cancelled' || request.status === 'rejected') {
      throw new BadRequestException(
        `Cannot submit evaluation for a ${request.status} placement request`,
      );
    }

    let instructorId = request.assignedInstructorId;
    if (!instructorId) {
      const profile = await this.prisma.orm.public.InstructorProfile.where({
        userId: user.sub,
      }).first();
      if (!profile) {
        throw new BadRequestException(
          'No instructor profile is assigned to this request',
        );
      }
      instructorId = profile.id;
    }

    const previousHistory =
      await this.prisma.orm.public.PlacementLevelHistory.where({
        userId: request.studentId,
        language: request.language,
      })
        .orderBy((h) => h.createdAt.desc())
        .first();

    const review = await this.prisma.orm.public.PlacementReview.create({
      requestId: request.id,
      instructorId,
      speakingLevel: dto.speakingLevel ?? null,
      listeningLevel: dto.listeningLevel ?? null,
      grammarLevel: dto.grammarLevel ?? null,
      vocabularyLevel: dto.vocabularyLevel ?? null,
      readingLevel: dto.readingLevel ?? null,
      pronunciationScore: dto.pronunciationScore ?? null,
      fluencyScore: dto.fluencyScore ?? null,
      overallCefrLevel: dto.overallCefrLevel,
      strengths: dto.strengths?.trim() ?? null,
      weaknesses: dto.weaknesses?.trim() ?? null,
      recommendations: dto.recommendations?.trim() ?? null,
      privateNotes: dto.privateNotes?.trim() ?? null,
    });

    const completedAt = new Date();
    const updatedRequest = await this.prisma.orm.public.PlacementRequest.where({
      id: request.id,
    }).updateFirst({
      assignedInstructorId: instructorId,
      status: 'completed',
      finalCefrLevel: dto.overallCefrLevel,
      completedAt,
      ...(dto.recommendations
        ? { instructorNotes: dto.recommendations.trim() }
        : {}),
    });

    await this.prisma.orm.public.PlacementLevelHistory.create({
      userId: request.studentId,
      language: request.language,
      previousLevel: previousHistory?.newLevel ?? null,
      newLevel: dto.overallCefrLevel,
      source: 'instructor_assessment',
      requestId: request.id,
      changedById: user.sub,
      note:
        dto.recommendations?.trim() ||
        'سطح تاییدشده توسط استاد در ارزیابی کامل',
    });

    await this.auditService.log({
      actorId: user.sub,
      action: 'placement.level_confirmed',
      targetEntity: 'PlacementRequest',
      targetId: request.id,
      metadata: {
        studentId: request.studentId,
        instructorId,
        previousLevel: previousHistory?.newLevel ?? null,
        finalCefrLevel: dto.overallCefrLevel,
      },
    });

    await this.notificationsService.notify({
      userId: request.studentId,
      eventType: 'placement_completed',
      params: { requestId: request.id, finalLevel: dto.overallCefrLevel },
      dedupKey: `placement_completed:${request.id}`,
      channels: ['in_app', 'sms'],
    });

    return {
      request: updatedRequest,
      review,
    };
  }
}
