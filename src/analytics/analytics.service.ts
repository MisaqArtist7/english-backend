import { Injectable } from '@nestjs/common';
import { MONETARY_UNIT } from '../orders/orders.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [
      attempts,
      skillResults,
      requests,
      orders,
      courseEnrollments,
      liveClassEnrollments,
      users,
      instructors,
    ] = await Promise.all([
      this.prisma.orm.public.PlacementAttempt.all(),
      this.prisma.orm.public.PlacementSkillResult.all(),
      this.prisma.orm.public.PlacementRequest.include(
        'assignedInstructor',
        (inst) =>
          inst
            .select('id', 'headline')
            .include('user', (u) => u.select('id', 'fullName')),
      ).all(),
      this.prisma.orm.public.Order.all(),
      this.prisma.orm.public.Enrollment.where({ status: 'active' }).all(),
      this.prisma.orm.public.LiveClassEnrollment.where({
        status: 'active',
      }).all(),
      this.prisma.orm.public.User.all(),
      this.prisma.orm.public.InstructorProfile.where({
        isVerified: true,
      }).all(),
    ]);

    // Placement metrics
    const totalAttempts = attempts.length;
    const cefrDistribution: Record<string, number> = {
      A1: 0,
      A2: 0,
      B1: 0,
      B2: 0,
      C1: 0,
      C2: 0,
    };

    let percentageSum = 0;
    for (const a of attempts) {
      if (a.determinedLevel in cefrDistribution) {
        cefrDistribution[a.determinedLevel]++;
      }
      if (a.maxScore > 0) {
        percentageSum += (a.score / a.maxScore) * 100;
      }
    }
    const averageScorePercentage =
      totalAttempts > 0 ? Math.round(percentageSum / totalAttempts) : 0;

    // Skill weaknesses (lowest average percentage first)
    const skillMap = new Map<string, { sumPct: number; count: number }>();
    for (const sr of skillResults) {
      const entry = skillMap.get(sr.skill) ?? { sumPct: 0, count: 0 };
      entry.sumPct += sr.percentage;
      entry.count += 1;
      skillMap.set(sr.skill, entry);
    }
    const skillWeaknesses = Array.from(skillMap.entries())
      .map(([skill, stats]) => ({
        skill,
        averagePercentage: Math.round(stats.sumPct / stats.count),
        sampleSize: stats.count,
      }))
      .sort((a, b) => a.averagePercentage - b.averagePercentage);

    // Placement requests by status & instructor workload
    const requestsByStatus: Record<string, number> = {};
    const workloadMap = new Map<
      number,
      {
        instructorId: number;
        instructorName: string;
        activeCount: number;
        completedCount: number;
      }
    >();

    for (const req of requests) {
      requestsByStatus[req.status] = (requestsByStatus[req.status] ?? 0) + 1;
      if (req.assignedInstructorId) {
        const current = workloadMap.get(req.assignedInstructorId) ?? {
          instructorId: req.assignedInstructorId,
          instructorName:
            req.assignedInstructor?.user?.fullName ??
            `Instructor #${req.assignedInstructorId}`,
          activeCount: 0,
          completedCount: 0,
        };
        if (req.status === 'completed') {
          current.completedCount++;
        } else if (req.status !== 'cancelled' && req.status !== 'rejected') {
          current.activeCount++;
        }
        workloadMap.set(req.assignedInstructorId, current);
      }
    }

    // Sales & conversion metrics
    const totalOrders = orders.length;
    const paidOrders = orders.filter((o) => o.status === 'paid');
    const totalRevenue = paidOrders.reduce((acc, o) => acc + o.finalAmount, 0);
    const orderConversionRate =
      totalOrders > 0 ? Math.round((paidOrders.length / totalOrders) * 100) : 0;

    const activeUsersCount = users.filter(
      (u) => !u.isBanned && u.deletedAt === null,
    ).length;

    return {
      placements: {
        totalAttempts,
        averageScorePercentage,
        cefrDistribution,
        skillWeaknesses,
        totalRequests: requests.length,
        requestsByStatus,
        instructorWorkload: Array.from(workloadMap.values()),
      },
      salesAndEnrollments: {
        totalOrders,
        paidOrdersCount: paidOrders.length,
        orderConversionRate,
        totalRevenue,
        currencyUnit: MONETARY_UNIT,
        activeCourseEnrollments: courseEnrollments.length,
        activeLiveClassEnrollments: liveClassEnrollments.length,
      },
      users: {
        totalUsers: users.length,
        activeUsersCount,
        verifiedInstructorsCount: instructors.length,
      },
    };
  }
}
