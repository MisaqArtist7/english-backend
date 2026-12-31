import { jest } from '@jest/globals';
import { AnalyticsService } from './analytics.service.js';

describe('AnalyticsService', () => {
  it('computes CEFR distribution, skill weaknesses, instructor workload, and sales metrics accurately', async () => {
    const prisma = {
      orm: {
        public: {
          PlacementAttempt: {
            all: jest.fn(async () => [
              { score: 8, maxScore: 10, determinedLevel: 'B2' },
              { score: 4, maxScore: 10, determinedLevel: 'B1' },
            ]),
          },
          PlacementSkillResult: {
            all: jest.fn(async () => [
              { skill: 'grammar', percentage: 80 },
              { skill: 'reading', percentage: 40 },
              { skill: 'reading', percentage: 60 },
            ]),
          },
          PlacementRequest: {
            include: jest.fn(() => ({
              all: jest.fn(async () => [
                {
                  status: 'completed',
                  assignedInstructorId: 1,
                  assignedInstructor: { user: { fullName: 'Sara' } },
                },
                {
                  status: 'in_progress',
                  assignedInstructorId: 1,
                  assignedInstructor: { user: { fullName: 'Sara' } },
                },
                { status: 'pending', assignedInstructorId: null },
              ]),
            })),
          },
          Order: {
            all: jest.fn(async () => [
              { status: 'paid', finalAmount: 1_500_000 },
              { status: 'pending', finalAmount: 500_000 },
            ]),
          },
          Enrollment: {
            where: jest.fn(() => ({ all: jest.fn(async () => [{ id: 1 }]) })),
          },
          LiveClassEnrollment: {
            where: jest.fn(() => ({
              all: jest.fn(async () => [{ id: 1 }, { id: 2 }]),
            })),
          },
          User: {
            all: jest.fn(async () => [
              { id: 1, isBanned: false, deletedAt: null },
              { id: 2, isBanned: true, deletedAt: null },
            ]),
          },
          InstructorProfile: {
            where: jest.fn(() => ({ all: jest.fn(async () => [{ id: 1 }]) })),
          },
        },
      },
    };

    const service = new AnalyticsService(prisma as never);
    const overview = await service.getOverview();

    expect(overview.placements.totalAttempts).toBe(2);
    expect(overview.placements.averageScorePercentage).toBe(60);
    expect(overview.placements.cefrDistribution.B2).toBe(1);
    expect(overview.placements.cefrDistribution.B1).toBe(1);
    // Weakest skill sorted first (reading 50% < grammar 80%)
    expect(overview.placements.skillWeaknesses[0]).toEqual({
      skill: 'reading',
      averagePercentage: 50,
      sampleSize: 2,
    });
    expect(overview.placements.instructorWorkload).toEqual([
      {
        instructorId: 1,
        instructorName: 'Sara',
        activeCount: 1,
        completedCount: 1,
      },
    ]);
    expect(overview.salesAndEnrollments.totalRevenue).toBe(1_500_000);
    expect(overview.salesAndEnrollments.currencyUnit).toBe('toman');
    expect(overview.salesAndEnrollments.orderConversionRate).toBe(50);
    expect(overview.users.activeUsersCount).toBe(1);
  });
});
