import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { jest } from '@jest/globals';
import { AuthService, OTP_MAX_ATTEMPTS } from './auth.service.js';

function createMockConfig(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string | undefined> = {
    JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars',
    OTP_HASH_SECRET: 'test-otp-hash-secret-key',
    NODE_ENV: 'test',
    ...overrides,
  };
  return {
    get: jest.fn((key: string, defaultVal?: string) => values[key] ?? defaultVal),
    getOrThrow: jest.fn((key: string) => {
      const val = values[key];
      if (!val) throw new Error(`Missing config ${key}`);
      return val;
    }),
  };
}

describe('AuthService (OTP & Auth Security)', () => {
  const createDeps = (configOverrides?: Record<string, string | undefined>) => {
    const otpCreate = jest.fn(async (data: unknown) => data);
    const otpUpdate = jest.fn(async () => ({}));
    const otpUpdateAll = jest.fn(async () => ({}));
    const otpAll = jest.fn<() => Promise<unknown[]>>(async () => []);
    const otpFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const userFirst = jest.fn<() => Promise<unknown>>(async () => null);

    const prisma = {
      orm: {
        public: {
          Otp: {
            where: jest.fn(() => ({
              orderBy: jest.fn(() => ({
                all: otpAll,
                first: otpFirst,
              })),
              updateFirst: otpUpdate,
              updateAll: otpUpdateAll,
              deleteFirst: jest.fn(async () => ({})),
              all: otpAll,
            })),
            create: otpCreate,
          },
          User: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                first: userFirst,
              })),
              first: userFirst,
            })),
            create: jest.fn(),
          },
          Role: {
            where: jest.fn(() => ({ first: jest.fn() })),
          },
          UserRole: {
            create: jest.fn(),
          },
        },
      },
    };

    const jwtService = {
      signAsync: jest.fn(async () => 'signed-jwt-token'),
    };
    const smsService = {
      sendOtp: jest.fn(async () => undefined),
    };
    const auditService = {
      log: jest.fn(async () => undefined),
    };
    const configService = createMockConfig(configOverrides);

    const service = new AuthService(
      prisma as never,
      jwtService as never,
      configService as never,
      smsService as never,
      auditService as never,
    );

    return {
      service,
      prisma,
      otpCreate,
      otpUpdate,
      otpAll,
      otpFirst,
      userFirst,
      smsService,
      auditService,
    };
  };

  it('hashes OTP codes with HMAC-SHA256 before storing in DB and never stores plaintext', async () => {
    const { service, otpCreate, smsService } = createDeps();

    await service.requestOtp({ phone: '09123456789' });

    expect(smsService.sendOtp).toHaveBeenCalledTimes(1);
    const sentCode = (smsService.sendOtp.mock.calls[0] as unknown[])[1] as string;
    expect(sentCode).toMatch(/^\d{6}$/);

    expect(otpCreate).toHaveBeenCalledTimes(1);
    const createdRecord = otpCreate.mock.calls[0][0] as { otpCode: string };
    expect(createdRecord.otpCode).not.toBe(sentCode);
    expect(createdRecord.otpCode).toHaveLength(64); // SHA-256 hex
    expect(service.verifyOtpHash('09123456789', sentCode, createdRecord.otpCode)).toBe(true);
    expect(service.verifyOtpHash('09120000000', sentCode, createdRecord.otpCode)).toBe(false);
  });

  it('never exposes devCode when NODE_ENV is production even if OTP_EXPOSE_DEV_CODE is true', async () => {
    const { service } = createDeps({
      NODE_ENV: 'production',
      OTP_EXPOSE_DEV_CODE: 'true',
    });

    const result = await service.requestOtp({ phone: '09123456789' });
    expect(result).not.toHaveProperty('devCode');
  });

  it('enforces 60-second cooldown between OTP requests', async () => {
    const { service, otpAll } = createDeps();
    otpAll.mockResolvedValueOnce([
      {
        id: 1,
        phone: '09123456789',
        isUsed: false,
        createdAt: new Date(Date.now() - 10_000),
      },
    ]);

    await expect(
      service.requestOtp({ phone: '09123456789' }),
    ).rejects.toThrow(HttpException);
  });

  it('enforces rolling 15-minute OTP request window limit', async () => {
    const { service, otpAll } = createDeps();
    const now = Date.now();
    otpAll.mockResolvedValueOnce([
      { id: 1, isUsed: true, createdAt: new Date(now - 2 * 60_000) },
      { id: 2, isUsed: true, createdAt: new Date(now - 4 * 60_000) },
      { id: 3, isUsed: true, createdAt: new Date(now - 6 * 60_000) },
      { id: 4, isUsed: true, createdAt: new Date(now - 8 * 60_000) },
      { id: 5, isUsed: true, createdAt: new Date(now - 10 * 60_000) },
    ]);

    try {
      await service.requestOtp({ phone: '09123456789' });
      throw new Error('Expected rate limit error');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it('rejects expired OTP and marks it as used', async () => {
    const { service, otpFirst, otpUpdate } = createDeps();
    const hash = service.hashOtpCode('09123456789', '123456');
    otpFirst.mockResolvedValueOnce({
      id: 10,
      phone: '09123456789',
      otpCode: hash,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      isUsed: false,
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(
      service.verifyOtp({ phone: '09123456789', code: '123456' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(otpUpdate).toHaveBeenCalledWith({ isUsed: true });
  });

  it('increments attempts on wrong OTP and locks out when maxAttempts is reached', async () => {
    const { service, otpFirst, otpUpdate } = createDeps();
    const hash = service.hashOtpCode('09123456789', '123456');
    otpFirst.mockResolvedValueOnce({
      id: 11,
      phone: '09123456789',
      otpCode: hash,
      attempts: OTP_MAX_ATTEMPTS - 1,
      maxAttempts: OTP_MAX_ATTEMPTS,
      isUsed: false,
      expiresAt: new Date(Date.now() + 60_000),
    });

    try {
      await service.verifyOtp({ phone: '09123456789', code: '000000' });
      throw new Error('Expected lockout');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
    expect(otpUpdate).toHaveBeenCalledWith({
      attempts: OTP_MAX_ATTEMPTS,
      isUsed: true,
    });
  });

  it('blocks banned or soft-deleted users during OTP verification', async () => {
    const { service, otpFirst, userFirst } = createDeps();
    const hash = service.hashOtpCode('09123456789', '654321');
    otpFirst.mockResolvedValueOnce({
      id: 12,
      phone: '09123456789',
      otpCode: hash,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      isUsed: false,
      expiresAt: new Date(Date.now() + 60_000),
    });
    userFirst.mockResolvedValueOnce({
      id: 1,
      phone: '09123456789',
      isBanned: false,
      deletedAt: new Date(),
      userRoles: [],
    });

    await expect(
      service.verifyOtp({ phone: '09123456789', code: '654321' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
