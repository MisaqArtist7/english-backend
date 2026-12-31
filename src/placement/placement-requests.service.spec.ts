import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { jest } from '@jest/globals';
import { PlacementRequestsService } from './placement-requests.service.js';

describe('PlacementRequestsService (Path B - Instructor-Assisted Placement)', () => {
  const createDeps = () => {
    const reqCreate = jest.fn(async (data: Record<string, unknown>) => ({
      id: 50,
      ...data,
    }));
    const reqUpdateFirst = jest.fn(async (data: Record<string, unknown>) => ({
      id: 50,
      ...data,
    }));
    const reqAll = jest.fn<() => Promise<unknown[]>>(async () => []);
    const reqFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const instructorFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const reviewCreate = jest.fn(async (data: Record<string, unknown>) => ({
      id: 77,
      ...data,
    }));
    const historyFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const historyCreate = jest.fn(async (data: unknown) => data);
    const auditLog = jest.fn(async () => undefined);

    const prisma = {
      orm: {
        public: {
          PlacementRequest: {
            where: jest.fn(() => ({
              all: reqAll,
              first: reqFirst,
              include: jest.fn(() => ({ first: reqFirst })),
              updateFirst: reqUpdateFirst,
            })),
            create: reqCreate,
          },
          InstructorProfile: {
            where: jest.fn(() => ({ first: instructorFirst })),
          },
          PlacementReview: {
            create: reviewCreate,
          },
          PlacementLevelHistory: {
            where: jest.fn(() => ({
              orderBy: jest.fn(() => ({ first: historyFirst })),
            })),
            create: historyCreate,
          },
        },
      },
    };

    const configService = {
      get: jest.fn((key: string) =>
        key === 'VOCALIN_BALE_LINK' ? 'https://ble.ir/vocalin_test' : undefined,
      ),
    };

    const service = new PlacementRequestsService(
      prisma as never,
      configService as never,
      { log: auditLog } as never,
      { notify: jest.fn(async () => ({ sent: true, deduplicated: false })) } as never,
    );

    return {
      service,
      reqCreate,
      reqUpdateFirst,
      reqAll,
      reqFirst,
      instructorFirst,
      reviewCreate,
      historyCreate,
      auditLog,
    };
  };

  it('creates a Bale placement request with external link & instructions', async () => {
    const { service, reqCreate, auditLog } = createDeps();

    const created = await service.createRequest(10, {
      language: 'english',
      preferredPlatform: 'bale',
      studentContactHandle: '@ali_en',
    });

    expect(created.preferredPlatform).toBe('bale');
    expect(created.communicationLink).toBe('https://ble.ir/vocalin_test');
    expect(created.status).toBe('pending');
    expect(reqCreate).toHaveBeenCalledTimes(1);
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'placement_request.created' }),
    );
  });

  it('prevents duplicate active placement request for the same language', async () => {
    const { service, reqAll } = createDeps();
    reqAll.mockResolvedValueOnce([{ id: 1, status: 'pending' }]);

    await expect(
      service.createRequest(10, {
        language: 'english',
        preferredPlatform: 'eitaa',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents a student from cancelling another student request', async () => {
    const { service, reqFirst } = createDeps();
    reqFirst.mockResolvedValueOnce({ id: 50, studentId: 99, status: 'pending' });

    await expect(service.cancelMyRequest(50, 10)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('assigns verified instructor and transitions pending -> assigned', async () => {
    const { service, reqFirst, instructorFirst, reqUpdateFirst, auditLog } =
      createDeps();
    reqFirst.mockResolvedValueOnce({
      id: 50,
      status: 'pending',
      assignedInstructorId: null,
    });
    instructorFirst.mockResolvedValueOnce({ id: 3, isVerified: true });

    await service.assignInstructor(50, { instructorId: 3 }, 1);

    expect(reqUpdateFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        assignedInstructorId: 3,
        status: 'assigned',
      }),
    );
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'placement_request.instructor_assigned' }),
    );
  });

  it('blocks invalid status transitions via backend state machine', async () => {
    const { service, reqFirst } = createDeps();
    reqFirst.mockResolvedValueOnce({
      id: 50,
      status: 'completed',
      assignedInstructor: { userId: 20 },
    });

    await expect(
      service.updateStatus(
        50,
        { sub: 20, phone: '09120000000', roles: ['instructor'] },
        { status: 'in_progress' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks non-assigned instructor from reviewing another instructor request', async () => {
    const { service, reqFirst } = createDeps();
    reqFirst.mockResolvedValueOnce({
      id: 50,
      status: 'assigned',
      assignedInstructorId: 3,
      assignedInstructor: { userId: 20 },
    });

    await expect(
      service.submitReview(
        50,
        { sub: 999, phone: '09120000001', roles: ['instructor'] },
        { overallCefrLevel: 'B2' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('completes request, writes PlacementLevelHistory and AuditLog on instructor review', async () => {
    const {
      service,
      reqFirst,
      reviewCreate,
      reqUpdateFirst,
      historyCreate,
      auditLog,
    } = createDeps();

    reqFirst.mockResolvedValueOnce({
      id: 50,
      studentId: 10,
      language: 'english',
      status: 'in_progress',
      assignedInstructorId: 3,
      assignedInstructor: { userId: 20 },
    });

    await service.submitReview(
      50,
      { sub: 20, phone: '09120000000', roles: ['instructor'] },
      {
        overallCefrLevel: 'B2',
        speakingLevel: 'B1',
        grammarLevel: 'B2',
        recommendations: 'Start B2 speaking course',
      },
    );

    expect(reviewCreate).toHaveBeenCalledTimes(1);
    expect(reqUpdateFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'completed',
        finalCefrLevel: 'B2',
      }),
    );
    expect(historyCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 10,
        newLevel: 'B2',
        source: 'instructor_assessment',
        requestId: 50,
      }),
    );
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'placement.level_confirmed' }),
    );
  });
});
