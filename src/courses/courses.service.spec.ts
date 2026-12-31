import { ForbiddenException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { CoursesService } from './courses.service.js';

describe('CoursesService (Paid Lesson Content Access Control)', () => {
  const createDeps = (opts: {
    isFreePreview: boolean;
    enrolled: boolean;
    ownerUserId?: number;
  }) => {
    const prisma = {
      orm: {
        public: {
          CourseLesson: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({
                first: jest.fn(async () => ({
                  id: 10,
                  courseId: 1,
                  isFreePreview: opts.isFreePreview,
                  videoUrl: 'https://cdn.vocalin.ir/private/lesson-10.mp4',
                  attachmentUrl: 'https://cdn.vocalin.ir/private/lesson-10.pdf',
                  course: {
                    id: 1,
                    status: 'published',
                    instructor: { userId: opts.ownerUserId ?? 50 },
                  },
                })),
              })),
            })),
          },
          Enrollment: {
            where: jest.fn(() => ({
              first: jest.fn(async () =>
                opts.enrolled ? { id: 1, status: 'active' } : null,
              ),
            })),
          },
        },
      },
    };

    return new CoursesService(prisma as never, {} as never);
  };

  it('allows guests to access free preview lessons', async () => {
    const service = createDeps({ isFreePreview: true, enrolled: false });
    const res = await service.getLessonMediaAccess(10);
    expect(res.videoUrl).toContain('lesson-10.mp4');
  });

  it('blocks non-enrolled students from accessing paid lessons', async () => {
    const service = createDeps({ isFreePreview: false, enrolled: false });
    await expect(
      service.getLessonMediaAccess(10, {
        sub: 7,
        phone: '09120000000',
        roles: ['student'],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows enrolled students to access paid lessons', async () => {
    const service = createDeps({ isFreePreview: false, enrolled: true });
    const res = await service.getLessonMediaAccess(10, {
      sub: 7,
      phone: '09120000000',
      roles: ['student'],
    });
    expect(res.videoUrl).toContain('lesson-10.mp4');
  });
});
