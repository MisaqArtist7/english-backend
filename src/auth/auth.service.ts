import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { JwtPayload } from './interfaces/jwt-payload.interface.js';
import { SmsService } from './sms.service.js';

export const OTP_EXPIRY_MS = 2 * 60 * 1000; // 2 minutes
export const OTP_COOLDOWN_MS = 60 * 1000; // 60 seconds between requests
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const OTP_MAX_REQUESTS_PER_WINDOW = 5;
const OTP_CLEANUP_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

@Injectable()
export class AuthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthService.name);
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly smsService: SmsService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit(): void {
    this.cleanupTimer = setInterval(() => {
      void this.cleanupExpiredOtps();
    }, OTP_CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  private getOtpHashSecret(): string {
    return (
      this.configService.get<string>('OTP_HASH_SECRET') ||
      this.configService.getOrThrow<string>('JWT_SECRET')
    );
  }

  hashOtpCode(phone: string, code: string): string {
    return createHmac('sha256', this.getOtpHashSecret())
      .update(`${phone}:${code}`)
      .digest('hex');
  }

  verifyOtpHash(phone: string, code: string, storedHash: string): boolean {
    const computed = this.hashOtpCode(phone, code);
    const a = Buffer.from(computed, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    if (a.length !== b.length) {
      return false;
    }
    return timingSafeEqual(a, b);
  }

  async cleanupExpiredOtps(): Promise<number> {
    try {
      const cutoff = new Date(Date.now() - OTP_WINDOW_MS);
      const expired = await this.prisma.orm.public.Otp.where((o) =>
        o.expiresAt.lt(cutoff),
      ).all();

      let deletedCount = 0;
      for (const row of expired) {
        await this.prisma.orm.public.Otp.where({ id: row.id }).deleteFirst();
        deletedCount++;
      }
      return deletedCount;
    } catch (error) {
      this.logger.warn(
        `Expired OTP cleanup failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return 0;
    }
  }

  async requestOtp(dto: RequestOtpDto) {
    const now = Date.now();
    const windowStart = new Date(now - OTP_WINDOW_MS);

    const recentOtps = await this.prisma.orm.public.Otp.where({
      phone: dto.phone,
    })
      .orderBy((o) => o.createdAt.desc())
      .all();

    const otpsInWindow = recentOtps.filter(
      (o) => o.createdAt.getTime() >= windowStart.getTime(),
    );

    if (otpsInWindow.length >= OTP_MAX_REQUESTS_PER_WINDOW) {
      throw new HttpException(
        'Too many OTP requests. Please try again in 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const latestUnused = recentOtps.find((o) => !o.isUsed);
    if (latestUnused) {
      const elapsedMs = now - latestUnused.createdAt.getTime();
      if (elapsedMs < OTP_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil(
          (OTP_COOLDOWN_MS - elapsedMs) / 1000,
        );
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
    const codeHash = this.hashOtpCode(dto.phone, code);
    const expiresAt = new Date(now + OTP_EXPIRY_MS);

    await this.prisma.orm.public.Otp.create({
      phone: dto.phone,
      otpCode: codeHash,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt,
    });

    await this.smsService.sendOtp(dto.phone, code);

    const nodeEnv = this.configService.get<string>('NODE_ENV');
    const isProduction = nodeEnv === 'production';
    const exposeDevCode =
      !isProduction &&
      (nodeEnv === 'development' ||
        this.configService.get<string>('OTP_EXPOSE_DEV_CODE') === 'true');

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

    if (!otpRecord) {
      throw new UnauthorizedException('Invalid or expired OTP code');
    }

    if (otpRecord.expiresAt.getTime() < Date.now()) {
      await this.prisma.orm.public.Otp.where({ id: otpRecord.id }).updateFirst({
        isUsed: true,
      });
      throw new UnauthorizedException('Invalid or expired OTP code');
    }

    if (otpRecord.attempts >= otpRecord.maxAttempts) {
      await this.prisma.orm.public.Otp.where({ id: otpRecord.id }).updateFirst({
        isUsed: true,
      });
      throw new HttpException(
        'Too many failed verification attempts. Please request a new OTP.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const isMatch = this.verifyOtpHash(dto.phone, dto.code, otpRecord.otpCode);
    if (!isMatch) {
      const nextAttempts = otpRecord.attempts + 1;
      const exhausted = nextAttempts >= otpRecord.maxAttempts;

      await this.prisma.orm.public.Otp.where({ id: otpRecord.id }).updateFirst({
        attempts: nextAttempts,
        ...(exhausted ? { isUsed: true } : {}),
      });

      if (exhausted) {
        throw new HttpException(
          'Too many failed verification attempts. Please request a new OTP.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      throw new UnauthorizedException('Invalid or expired OTP code');
    }

    const existingUser = await this.prisma.orm.public.User.where({
      phone: dto.phone,
    })
      .include('userRoles', (ur) => ur.include('role'))
      .first();

    if (existingUser && existingUser.deletedAt !== null) {
      throw new ForbiddenException('This account has been deactivated');
    }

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
    await this.prisma.orm.public.Otp.where({ id: otpRecord.id }).updateFirst({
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

      await this.auditService.log({
        actorId: createdUser.id,
        action: 'user.registered',
        targetEntity: 'User',
        targetId: createdUser.id,
        metadata: {
          roles,
        },
      });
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

    if (!user || user.deletedAt !== null) {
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
