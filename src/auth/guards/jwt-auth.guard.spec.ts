import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { jest } from '@jest/globals';
import { JwtAuthGuard } from './jwt-auth.guard.js';

function createContext(authHeader?: string) {
  const request: { headers: Record<string, string | undefined>; user?: unknown } = {
    headers: authHeader ? { authorization: authHeader } : {},
  };
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
  return { ctx, request };
}

describe('JwtAuthGuard', () => {
  it('rejects requests without Authorization header', async () => {
    const guard = new JwtAuthGuard({ verifyAsync: jest.fn() } as never, {} as never);
    const { ctx } = createContext();
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects banned users even with a valid JWT', async () => {
    const jwtService = {
      verifyAsync: jest.fn(async () => ({ sub: 5, phone: '09120000000', roles: ['student'] })),
    };
    const prisma = {
      orm: {
        public: {
          User: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                first: jest.fn(async () => ({
                  id: 5,
                  phone: '09120000000',
                  isBanned: true,
                  deletedAt: null,
                  userRoles: [{ role: { name: 'student' } }],
                })),
              })),
            })),
          },
        },
      },
    };

    const guard = new JwtAuthGuard(jwtService as never, prisma as never);
    const { ctx } = createContext('Bearer valid-token');
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('rejects soft-deleted users even with a valid JWT', async () => {
    const jwtService = {
      verifyAsync: jest.fn(async () => ({ sub: 6, phone: '09120000001', roles: ['student'] })),
    };
    const prisma = {
      orm: {
        public: {
          User: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                first: jest.fn(async () => ({
                  id: 6,
                  phone: '09120000001',
                  isBanned: false,
                  deletedAt: new Date(),
                  userRoles: [{ role: { name: 'student' } }],
                })),
              })),
            })),
          },
        },
      },
    };

    const guard = new JwtAuthGuard(jwtService as never, prisma as never);
    const { ctx } = createContext('Bearer valid-token');
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('attaches fresh DB roles for active users', async () => {
    const jwtService = {
      verifyAsync: jest.fn(async () => ({ sub: 7, phone: '09120000002', roles: ['student'] })),
    };
    const prisma = {
      orm: {
        public: {
          User: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                first: jest.fn(async () => ({
                  id: 7,
                  phone: '09120000002',
                  isBanned: false,
                  deletedAt: null,
                  userRoles: [{ role: { name: 'instructor' } }],
                })),
              })),
            })),
          },
        },
      },
    };

    const guard = new JwtAuthGuard(jwtService as never, prisma as never);
    const { ctx, request } = createContext('Bearer valid-token');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toEqual({
      sub: 7,
      phone: '09120000002',
      roles: ['instructor'],
    });
  });
});
