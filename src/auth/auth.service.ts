import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { JwtPayload } from './interfaces/jwt-payload.interface.js';
import { SmsService } from './sms.service.js';

const OTP_EXPIRY_MS = 2 * 60 * 1000; // 2 minutes
const OTP_COOLDOWN_MS = 60 * 1000; // 60 seconds between requests

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly smsService: SmsService,
  ) {}

  async requestOtp(dto: RequestOtpDto) {
    const latestOtp = await this.prisma.orm.public.Otp.where({
      phone: dto.phone,
      isUsed: false,
    })
      .orderBy((o) => o.createdAt.desc())
      .first();

    if (latestOtp) {
      const elapsedMs = Date.now() - latestOtp.createdAt.getTime();
      if (elapsedMs < OTP_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000);
        throw new HttpException(
          `Please wait ${retryAfterSeconds} seconds before requesting a new OTP`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      // Invalidate previous unused OTPs for this phone number
      await this.prisma.orm.public.Otp.where({
        phone: dto.phone,
        isUsed: false,
      }).updateAll({ isUsed: true });
    }

    const code = randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    await this.prisma.orm.public.Otp.create({
      phone: dto.phone,
      otpCode: code,
      expiresAt,
    });

    await this.smsService.sendOtp(dto.phone, code);

    const exposeDevCode =
      this.configService.get<string>('NODE_ENV') === 'development' ||
      this.configService.get<string>('OTP_EXPOSE_DEV_CODE') === 'true';

    return {
      message: 'OTP sent successfully',
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
      ...(exposeDevCode ? { devCode: code } : {}),
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const otpRecord = await this.prisma.orm.public.Otp.where({
      phone: dto.phone,
      isUsed: false,
    })
      .orderBy((o) => o.createdAt.desc())
      .first();

    if (
      !otpRecord ||
      otpRecord.otpCode !== dto.code ||
      otpRecord.expiresAt.getTime() < Date.now()
    ) {
      throw new UnauthorizedException('Invalid or expired OTP code');
    }

    const existingUser = await this.prisma.orm.public.User.where({
      phone: dto.phone,
    })
      .include('userRoles', (ur) => ur.include('role'))
      .first();

    if (existingUser && existingUser.isBanned) {
      throw new ForbiddenException('Your account has been suspended');
    }

    if (!existingUser && !dto.fullName?.trim()) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: {
          fullName: ['fullName is required for first-time registration'],
        },
      });
    }

    // Consume OTP only after all pre-checks succeed
    await this.prisma.orm.public.Otp.where({ id: otpRecord.id }).update({
      isUsed: true,
    });

    let user: {
      id: number;
      fullName: string;
      phone: string;
      avatarUrl: string | null;
      freeDiscussionCredits: number;
    };
    let roles: string[];
    let isNewUser = false;

    if (existingUser) {
      user = existingUser;
      roles = existingUser.userRoles.map((ur) => ur.role.name);
    } else {
      const studentRole = await this.prisma.orm.public.Role.where({
        name: 'student',
      }).first();

      if (!studentRole) {
        throw new InternalServerErrorException(
          'Default "student" role is missing. Run pnpm run db:seed first.',
        );
      }

      const createdUser = await this.prisma.orm.public.User.create({
        fullName: dto.fullName!.trim(),
        phone: dto.phone,
      });

      await this.prisma.orm.public.UserRole.create({
        userId: createdUser.id,
        roleId: studentRole.id,
      });

      user = createdUser;
      roles = [studentRole.name];
      isNewUser = true;
    }

    const payload: JwtPayload = {
      sub: user.id,
      phone: user.phone,
      roles,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      isNewUser,
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        freeDiscussionCredits: user.freeDiscussionCredits,
        roles,
      },
    };
  }

  async getMe(userId: number) {
    const user = await this.prisma.orm.public.User.where({ id: userId })
      .include('userRoles', (ur) => ur.include('role'))
      .first();

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.isBanned) {
      throw new ForbiddenException('Your account has been suspended');
    }

    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      freeDiscussionCredits: user.freeDiscussionCredits,
      roles: user.userRoles.map((ur) => ur.role.name),
      createdAt: user.createdAt,
    };
  }
}
