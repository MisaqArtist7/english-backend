import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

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

  async findAll(search?: string, roleFilter?: string) {
    const users = await this.prisma.orm.public.User.include('userRoles', (ur) =>
      ur.include('role'),
    )
      .include('instructorProfile')
      .orderBy((u) => u.createdAt.desc())
      .all();

    const normalizedSearch = search?.trim().toLowerCase();
    const normalizedRole = roleFilter?.trim().toLowerCase();

    return users
      .map((user) => ({
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        freeDiscussionCredits: user.freeDiscussionCredits,
        isBanned: user.isBanned,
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

    if (!user) {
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

    // Replace existing user_roles with the single selected role
    let alreadyHasTargetRole = false;
    for (const existingUserRole of user.userRoles) {
      if (existingUserRole.roleId === targetRole.id) {
        alreadyHasTargetRole = true;
      } else {
        await this.prisma.orm.public.UserRole.where({
          id: existingUserRole.id,
        }).delete();
      }
    }

    if (!alreadyHasTargetRole) {
      await this.prisma.orm.public.UserRole.create({
        userId: user.id,
        roleId: targetRole.id,
      });
    }

    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      freeDiscussionCredits: user.freeDiscussionCredits,
      isBanned: user.isBanned,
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
}
