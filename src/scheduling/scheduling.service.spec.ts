import { BadRequestException, ConflictException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { hasTimeOverlap, SchedulingService } from './scheduling.service.js';

describe('SchedulingService', () => {
  it('detects time overlaps accurately and allows back-to-back sessions', () => {
    const t1 = new Date('2027-01-10T10:00:00Z');
    const t2 = new Date('2027-01-10T11:00:00Z');
    const t3 = new Date('2027-01-10T12:00:00Z');
    const tMid = new Date('2027-01-10T10:30:00Z');

    expect(hasTimeOverlap(t1, t2, t2, t3)).toBe(false); // back-to-back OK
    expect(hasTimeOverlap(t1, t2, tMid, t3)).toBe(true); // overlapping
  });

  it('rejects instructor conflict against an existing scheduled live class session', async () => {
    const prisma = {
      orm: {
        public: {
          LiveClass: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                all: jest.fn(async () => [
                  {
                    id: 1,
                    title: 'IELTS Intensive',
                    status: 'open',
                    sessions: [
                      {
                        id: 10,
                        title: 'Session 1',
                        status: 'scheduled',
                        startsAt: new Date('2027-01-10T15:00:00Z'),
                        endsAt: new Date('2027-01-10T16:30:00Z'),
                      },
                    ],
                  },
                ]),
              })),
            })),
          },
          FreeDiscussion: {
            where: jest.fn(() => ({
              all: jest.fn(async () => []),
            })),
          },
        },
      },
    };

    const service = new SchedulingService(
      prisma as never,
      { log: jest.fn() } as never,
    );

    await expect(
      service.assertNoInstructorConflict(
        2,
        new Date('2027-01-10T16:00:00Z'),
        new Date('2027-01-10T17:00:00Z'),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects student conflict against an existing reserved discussion', async () => {
    const prisma = {
      orm: {
        public: {
          DiscussionBooking: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                all: jest.fn(async () => [
                  {
                    id: 1,
                    discussion: {
                      id: 9,
                      topic: 'Travel English',
                      status: 'scheduled',
                      startAt: new Date('2027-01-10T15:00:00Z'),
                      durationMinutes: 60,
                    },
                  },
                ]),
              })),
            })),
          },
          LiveClassEnrollment: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                all: jest.fn(async () => []),
              })),
            })),
          },
        },
      },
    };

    const service = new SchedulingService(
      prisma as never,
      { log: jest.fn() } as never,
    );

    await expect(
      service.assertNoStudentConflict(
        5,
        new Date('2027-01-10T15:30:00Z'),
        new Date('2027-01-10T16:30:00Z'),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects overlapping instructor availability slots on the same day', async () => {
    const prisma = {
      orm: {
        public: {
          InstructorProfile: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({ id: 3, isVerified: true })),
            })),
          },
        },
      },
    };

    const service = new SchedulingService(
      prisma as never,
      { log: jest.fn() } as never,
    );

    await expect(
      service.setInstructorAvailability(
        { sub: 10, phone: '09120000000', roles: ['instructor'] },
        {
          slots: [
            { dayOfWeek: 6, startMinute: 600, endMinute: 720 },
            { dayOfWeek: 6, startMinute: 690, endMinute: 780 },
          ],
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
