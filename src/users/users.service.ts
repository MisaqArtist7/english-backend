import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles() {
    const roles = await this.prisma.orm.public.Role.orderBy((r) =>
      r.id.asc(),
    ).all();

    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      label: role.label,
      description: role.description,
    }));
  }

  async findAll(
    search?: string,
    roleFilter?: string,
    includeDeleted = false,
  ) {
    const users = await this.prisma.orm.public.User.include('userRoles', (ur) =>
      ur.include('role'),
    )
      .include('instructorProfile')
      .orderBy((u) => u.createdAt.desc())
      .all();

    const normalizedSearch = search?.trim().toLowerCase();
    const normalizedRole = roleFilter?.trim().toLowerCase();

    return users
      .filter((user) => includeDeleted || user.deletedAt === null)
      .map((user) => ({
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        freeDiscussionCredits: user.freeDiscussionCredits,
        isBanned: user.isBanned,
        deletedAt: user.deletedAt,
        createdAt: user.createdAt,
        roles: user.userRoles.map((ur) => ur.role.name),
        instructorProfile: user.instructorProfile
          ? {
              id: user.instructorProfile.id,
              headline: user.instructorProfile.headline,
              isVerified: user.instructorProfile.isVerified,
            }
          : null,
      }))
      .filter((user) => {
        if (normalizedRole && !user.roles.includes(normalizedRole)) {
          return false;
        }
        if (normalizedSearch) {
          const matchesName = user.fullName
            .toLowerCase()
            .includes(normalizedSearch);
          const matchesPhone = user.phone
            .toLowerCase()
            .includes(normalizedSearch);
          const matchesId = String(user.id) === normalizedSearch;
          return matchesName || matchesPhone || matchesId;
        }
        return true;
      });
  }

  async updateUserRole(
    targetUserId: number,
    dto: UpdateUserRoleDto,
    actingAdminId: number,
  ) {
    if (targetUserId === actingAdminId && dto.role !== 'admin') {
      throw new BadRequestException(
        'شما نمی‌توانید سطح دسترسی ادمین حساب کاربری خودتان را تغییر دهید.',
      );
    }

    const user = await this.prisma.orm.public.User.where({ id: targetUserId })
      .include('userRoles', (ur) => ur.include('role'))
      .include('instructorProfile')
      .first();

    if (!user || user.deletedAt !== null) {
      throw new NotFoundException('User not found');
    }

    const targetRole = await this.prisma.orm.public.Role.where({
      name: dto.role,
    }).first();

    if (!targetRole) {
      throw new InternalServerErrorException(
        `Role "${dto.role}" is missing in database. Run pnpm run db:seed first.`,
      );
    }

    const previousRoles = user.userRoles.map((ur) => ur.role.name);

    // Replace existing user_roles with the single selected role
    let alreadyHasTargetRole = false;
    for (const existingUserRole of user.userRoles) {
      if (existingUserRole.roleId === targetRole.id) {
        alreadyHasTargetRole = true;
      } else {
        await this.prisma.orm.public.UserRole.where({
          id: existingUserRole.id,
        }).deleteFirst();
      }
    }

    if (!alreadyHasTargetRole) {
      await this.prisma.orm.public.UserRole.create({
        userId: user.id,
        roleId: targetRole.id,
      });
    }

    await this.auditService.log({
      actorId: actingAdminId,
      action: 'user.role_updated',
      targetEntity: 'User',
      targetId: user.id,
      metadata: {
        previousRoles,
        nextRoles: [targetRole.name],
      },
    });

    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      freeDiscussionCredits: user.freeDiscussionCredits,
      isBanned: user.isBanned,
      deletedAt: user.deletedAt,
      createdAt: user.createdAt,
      roles: [targetRole.name],
      instructorProfile: user.instructorProfile
        ? {
            id: user.instructorProfile.id,
            headline: user.instructorProfile.headline,
            isVerified: user.instructorProfile.isVerified,
          }
        : null,
    };
  }

  async updateUserStatus(
    targetUserId: number,
    dto: UpdateUserStatusDto,
    actingAdminId: number,
  ) {
    if (targetUserId === actingAdminId) {
      throw new BadRequestException(
        'شما نمی‌توانید وضعیت حساب کاربری خودتان را مسدود کنید.',
      );
    }

    const user = await this.prisma.orm.public.User.where({
      id: targetUserId,
    }).first();

    if (!user || user.deletedAt !== null) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.orm.public.User.where({
      id: targetUserId,
    }).updateFirst({
      isBanned: dto.isBanned,
    });

    await this.auditService.log({
      actorId: actingAdminId,
      action: dto.isBanned ? 'user.banned' : 'user.unbanned',
      targetEntity: 'User',
      targetId: targetUserId,
      metadata: {
        previousIsBanned: user.isBanned,
        nextIsBanned: dto.isBanned,
        reason: dto.reason?.trim() ?? null,
      },
    });

    return {
      id: targetUserId,
      isBanned: updated?.isBanned ?? dto.isBanned,
    };
  }

  async softDeleteUser(targetUserId: number, actingAdminId: number) {
    if (targetUserId === actingAdminId) {
      throw new BadRequestException(
        'شما نمی‌توانید حساب کاربری خودتان را حذف کنید.',
      );
    }

    const user = await this.prisma.orm.public.User.where({
      id: targetUserId,
    }).first();

    if (!user || user.deletedAt !== null) {
      throw new NotFoundException('User not found');
    }

    const deletedAt = new Date();
    await this.prisma.orm.public.User.where({ id: targetUserId }).updateFirst({
      deletedAt,
      isBanned: true,
    });

    await this.auditService.log({
      actorId: actingAdminId,
      action: 'user.soft_deleted',
      targetEntity: 'User',
      targetId: targetUserId,
      metadata: {
        deletedAt: deletedAt.toISOString(),
        historyPreserved: true,
      },
    });

    return {
      id: targetUserId,
      deleted: true,
      deletedAt,
    };
  }
}
