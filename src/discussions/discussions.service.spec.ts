import { BadRequestException, ConflictException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { DiscussionsService } from './discussions.service.js';

describe('DiscussionsService (Transactional Booking & Capacity)', () => {
  const futureStart = new Date(Date.now() + 3600_000);

  const createDeps = (opts?: {
    bookedCount?: number;
    existingBooking?: { id: number; status: string } | null;
    credits?: number;
  }) => {
    const bookedCount = opts?.bookedCount ?? 0;
    const credits = opts?.credits ?? 2;
    const userUpdateFirst = jest.fn(async () => ({
      freeDiscussionCredits: credits - 1,
    }));
    const bookingCreate = jest.fn(async (data: unknown) => ({
      id: 1,
      ...(data as object),
    }));

    const txOrm = {
      public: {
        FreeDiscussion: {
          where: jest.fn(() => ({
            include: jest.fn(() => ({
              first: jest.fn(async () => ({
                id: 10,
                status: 'scheduled',
                startAt: futureStart,
                durationMinutes: 60,
                maxCapacity: 2,
                meetingUrl: 'https://meet.google.com/abc-defg-hij',
                bookings: Array.from({ length: bookedCount }, (_, i) => ({
                  id: i + 1,
                  status: 'reserved',
                })),
              })),
            })),
          })),
        },
        DiscussionBooking: {
          where: jest.fn(() => ({
            first: jest.fn(async () => opts?.existingBooking ?? null),
            updateFirst: jest.fn(async () => ({ id: 1, status: 'reserved' })),
          })),
          create: bookingCreate,
        },
        User: {
          where: jest.fn(() => ({
            first: jest.fn(async () => ({
              id: 7,
              freeDiscussionCredits: credits,
            })),
            updateFirst: userUpdateFirst,
          })),
        },
      },
    };

    const prisma = {
      orm: {
        public: {
          FreeDiscussion: {
            where: jest.fn(() => ({
              first: jest.fn(async () => ({
                id: 10,
                startAt: futureStart,
                durationMinutes: 60,
              })),
            })),
          },
        },
      },
      client: {
        transaction: jest.fn(
          async (fn: (tx: { orm: typeof txOrm }) => Promise<unknown>) =>
            fn({ orm: txOrm }),
        ),
      },
    };

    const schedulingService = {
      assertNoStudentConflict: jest.fn(async () => undefined),
      assertNoInstructorConflict: jest.fn(async () => undefined),
    };

    const service = new DiscussionsService(
      prisma as never,
      schedulingService as never,
    );

    return { service, prisma, userUpdateFirst, bookingCreate, schedulingService };
  };

  it('books session inside a transaction and deducts 1 credit', async () => {
    const { service, prisma, userUpdateFirst, bookingCreate } = createDeps({
      bookedCount: 1,
      credits: 3,
    });

    const result = await service.bookSession(10, 7);

    expect(prisma.client.transaction).toHaveBeenCalledTimes(1);
    expect(userUpdateFirst).toHaveBeenCalledWith({ freeDiscussionCredits: 2 });
    expect(bookingCreate).toHaveBeenCalledTimes(1);
    expect(result.remainingCredits).toBe(2);
  });

  it('rejects booking when session is at max capacity', async () => {
    const { service } = createDeps({ bookedCount: 2, credits: 3 });
    await expect(service.bookSession(10, 7)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects duplicate booking by the same user', async () => {
    const { service } = createDeps({
      existingBooking: { id: 9, status: 'reserved' },
      credits: 3,
    });
    await expect(service.bookSession(10, 7)).rejects.toThrow(ConflictException);
  });

  it('rejects booking when user has zero credits', async () => {
    const { service } = createDeps({ bookedCount: 0, credits: 0 });
    await expect(service.bookSession(10, 7)).rejects.toThrow(
      BadRequestException,
    );
  });
});
