import { jest } from '@jest/globals';
import { AuditService, sanitizeAuditMetadata } from './audit.service.js';

describe('AuditService', () => {
  it('recursively redacts sensitive fields from audit metadata', () => {
    const cleaned = sanitizeAuditMetadata({
      previousRoles: ['student'],
      nextRoles: ['instructor'],
      otpCode: '123456',
      password: 'secret-password',
      nested: {
        accessToken: 'eyJhbGciOi...',
        safeField: 'kept',
      },
    }) as Record<string, unknown>;

    expect(cleaned.previousRoles).toEqual(['student']);
    expect(cleaned.nextRoles).toEqual(['instructor']);
    expect(cleaned.otpCode).toBe('[REDACTED]');
    expect(cleaned.password).toBe('[REDACTED]');
    expect((cleaned.nested as Record<string, unknown>).accessToken).toBe('[REDACTED]');
    expect((cleaned.nested as Record<string, unknown>).safeField).toBe('kept');
  });

  it('writes sanitized audit log entry to Prisma', async () => {
    const createMock = jest.fn(async () => ({ id: 1 }));
    const prisma = {
      orm: {
        public: {
          AuditLog: {
            create: createMock,
          },
        },
      },
    };

    const service = new AuditService(prisma as never);
    await service.log({
      actorId: 1,
      action: 'user.role_updated',
      targetEntity: 'User',
      targetId: 42,
      metadata: { nextRoles: ['admin'], token: 'should-be-redacted' },
    });

    expect(createMock).toHaveBeenCalledWith({
      actorId: 1,
      action: 'user.role_updated',
      targetEntity: 'User',
      targetId: '42',
      metadata: { nextRoles: ['admin'], token: '[REDACTED]' },
      ipAddress: null,
    });
  });
});
