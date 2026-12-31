import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApplyInstructorDto } from './dto/apply-instructor.dto.js';
import { UpdateInstructorProfileDto } from './dto/update-instructor-profile.dto.js';
import { VerifyInstructorDto } from './dto/verify-instructor.dto.js';

function calculateAge(birthDate: Date | null): number | null {
  if (!birthDate) {
    return null;
  }

  const today = new Date();
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - birthDate.getUTCMonth();

  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getUTCDate() < birthDate.getUTCDate())
  ) {
    age--;
  }

  return Math.max(0, age);
}

@Injectable()
export class InstructorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private formatProfile<T extends { birthDate: Date | null }>(profile: T) {
    return {
      ...profile,
      age: calculateAge(profile.birthDate),
    };
  }

  async apply(userId: number, dto: ApplyInstructorDto) {
    const existingForUser =
      await this.prisma.orm.public.InstructorProfile.where({ userId }).first();

    if (existingForUser) {
      throw new ConflictException('You already have an instructor profile');
    }

    const existingSlug = await this.prisma.orm.public.InstructorProfile.where({
      slug: dto.slug,
    }).first();

    if (existingSlug) {
      throw new ConflictException('This slug is already taken');
    }

    const created = await this.prisma.orm.public.InstructorProfile.create({
      userId,
      headline: dto.headline.trim(),
      slug: dto.slug,
      bio: dto.bio.trim(),
      birthDate: dto.birthDate ? new Date(dto.birthDate) : null,
      languages: dto.languages,
      certificates: dto.certificates ?? null,
      experienceYears: dto.experienceYears ?? 0,
      introVideoUrl: dto.introVideoUrl ?? null,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
    });

    return this.formatProfile(created);
  }

  async findAllVerified(language?: string) {
    const profiles = await this.prisma.orm.public.InstructorProfile.where({
      isVerified: true,
    })
      .include('user', (u) => u.select('id', 'fullName', 'avatarUrl'))
      .orderBy((p) => p.experienceYears.desc())
      .all();

    const filtered = language
      ? profiles.filter(
          (p) =>
            Array.isArray(p.languages) &&
            p.languages.includes(language.toLowerCase()),
        )
      : profiles;

    return filtered.map((profile) => this.formatProfile(profile));
  }

  async findBySlug(slug: string) {
    const profile = await this.prisma.orm.public.InstructorProfile.where({
      slug,
      isVerified: true,
    })
      .include('user', (u) => u.select('id', 'fullName', 'avatarUrl'))
      .first();

    if (!profile) {
      throw new NotFoundException('Instructor not found');
    }

    return this.formatProfile(profile);
  }

  async getMyProfile(userId: number) {
    const profile = await this.prisma.orm.public.InstructorProfile.where({
      userId,
    })
      .include('user', (u) => u.select('id', 'fullName', 'avatarUrl'))
      .first();

    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }

    return this.formatProfile(profile);
  }

  async updateMyProfile(userId: number, dto: UpdateInstructorProfileDto) {
    const profile = await this.prisma.orm.public.InstructorProfile.where({
      userId,
    }).first();

    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }

    if (dto.slug && dto.slug !== profile.slug) {
      const slugOwner = await this.prisma.orm.public.InstructorProfile.where({
        slug: dto.slug,
      }).first();
      if (slugOwner) {
        throw new ConflictException('This slug is already taken');
      }
    }

    const updated = await this.prisma.orm.public.InstructorProfile.where({
      id: profile.id,
    }).updateFirst({
      ...(dto.headline !== undefined ? { headline: dto.headline.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.bio !== undefined ? { bio: dto.bio.trim() } : {}),
      ...(dto.birthDate !== undefined
        ? { birthDate: new Date(dto.birthDate) }
        : {}),
      ...(dto.languages !== undefined ? { languages: dto.languages } : {}),
      ...(dto.certificates !== undefined
        ? { certificates: dto.certificates }
        : {}),
      ...(dto.experienceYears !== undefined
        ? { experienceYears: dto.experienceYears }
        : {}),
      ...(dto.introVideoUrl !== undefined
        ? { introVideoUrl: dto.introVideoUrl }
        : {}),
      ...(dto.metaTitle !== undefined
        ? { metaTitle: dto.metaTitle?.trim() ?? null }
        : {}),
      ...(dto.metaDescription !== undefined
        ? { metaDescription: dto.metaDescription?.trim() ?? null }
        : {}),
    });

    if (!updated) {
      throw new NotFoundException('Instructor profile not found');
    }

    return this.formatProfile(updated);
  }

  async setVerification(
    instructorId: number,
    dto: VerifyInstructorDto,
    actingAdminId?: number,
  ) {
    const profile = await this.prisma.orm.public.InstructorProfile.where({
      id: instructorId,
    }).first();

    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }

    const updated = await this.prisma.orm.public.InstructorProfile.where({
      id: instructorId,
    }).updateFirst({
      isVerified: dto.isVerified,
    });

    if (dto.isVerified) {
      const instructorRole = await this.prisma.orm.public.Role.where({
        name: 'instructor',
      }).first();

      if (instructorRole) {
        const existingLink = await this.prisma.orm.public.UserRole.where({
          userId: profile.userId,
          roleId: instructorRole.id,
        }).first();

        if (!existingLink) {
          await this.prisma.orm.public.UserRole.create({
            userId: profile.userId,
            roleId: instructorRole.id,
          });
        }
      }
    }

    await this.auditService.log({
      actorId: actingAdminId ?? null,
      action: dto.isVerified
        ? 'instructor.verified'
        : 'instructor.verification_revoked',
      targetEntity: 'InstructorProfile',
      targetId: instructorId,
      metadata: {
        userId: profile.userId,
        previousIsVerified: profile.isVerified,
        nextIsVerified: dto.isVerified,
      },
    });

    return this.formatProfile(updated ?? { ...profile, isVerified: dto.isVerified });
  }
}
