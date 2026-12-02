import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';

function computePricing(price: number, discountPrice: number | null) {
  const hasValidDiscount =
    discountPrice !== null && discountPrice >= 0 && discountPrice < price;
  const finalPrice = hasValidDiscount ? discountPrice : price;
  const savingsAmount = price - finalPrice;
  const discountPercent =
    price > 0 && savingsAmount > 0
      ? Math.round((savingsAmount / price) * 100)
      : 0;

  return { finalPrice, savingsAmount, discountPercent };
}

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  private formatCourse<T extends { price: number; discountPrice: number | null }>(
    course: T,
  ) {
    return {
      ...course,
      ...computePricing(course.price, course.discountPrice),
    };
  }

  private validateDiscountPrice(
    price: number,
    discountPrice: number | null | undefined,
  ): void {
    if (discountPrice !== undefined && discountPrice !== null) {
      if (discountPrice >= price) {
        throw new BadRequestException({
          message: 'Validation failed',
          errors: {
            discountPrice: ['discountPrice must be strictly less than price'],
          },
        });
      }
    }
  }

  private async ensureCourseOwnerOrAdmin(courseId: number, user: JwtPayload) {
    const course = await this.prisma.orm.public.Course.where({ id: courseId })
      .include('instructor')
      .first();

    if (!course) {
      throw new NotFoundException('Course not found');
    }

    const isAdmin = user.roles.includes('admin');
    const isOwner = course.instructor?.userId === user.sub;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('You do not have permission to manage this course');
    }

    return course;
  }

  async findAllPublished(filters: { language?: string; level?: string }) {
    const courses = await this.prisma.orm.public.Course.where({
      status: 'published',
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
    })
      .include('instructor', (inst) =>
        inst
          .select('id', 'slug', 'headline')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('lessons', (lessons) => lessons.count())
      .orderBy((c) => c.createdAt.desc())
      .all();

    return courses.map((course) => this.formatCourse(course));
  }

  async findBySlug(slug: string, currentUser?: JwtPayload) {
    const course = await this.prisma.orm.public.Course.where({ slug })
      .include('instructor', (inst) =>
        inst
          .select('id', 'userId', 'slug', 'headline', 'bio')
          .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
      )
      .include('lessons', (l) => l.orderBy((item) => item.sortOrder.asc()))
      .first();

    if (!course) {
      throw new NotFoundException('Course not found');
    }

    const isAdmin = currentUser?.roles.includes('admin') ?? false;
    const isOwner =
      currentUser !== undefined && course.instructor?.userId === currentUser.sub;

    if (course.status !== 'published' && !isAdmin && !isOwner) {
      throw new NotFoundException('Course not found');
    }

    let isEnrolled = false;
    if (currentUser) {
      const enrollment = await this.prisma.orm.public.Enrollment.where({
        courseId: course.id,
        userId: currentUser.sub,
        status: 'active',
      }).first();
      isEnrolled = Boolean(enrollment);
    }

    const hasFullAccess = isEnrolled || isOwner || isAdmin;

    const lessons = course.lessons.map((lesson) => {
      const isLocked = !lesson.isFreePreview && !hasFullAccess;
      return {
        ...lesson,
        videoUrl: isLocked ? null : lesson.videoUrl,
        attachmentUrl: isLocked ? null : lesson.attachmentUrl,
        isLocked,
      };
    });

    return {
      ...this.formatCourse(course),
      isEnrolled,
      lessons,
    };
  }

  async getMyEnrolledCourses(userId: number) {
    const enrollments = await this.prisma.orm.public.Enrollment.where({
      userId,
      status: 'active',
    })
      .include('course', (c) =>
        c.include('instructor', (inst) =>
          inst
            .select('id', 'slug', 'headline')
            .include('user', (u) => u.select('id', 'fullName', 'avatarUrl')),
        ),
      )
      .orderBy((e) => e.enrolledAt.desc())
      .all();

    return enrollments
      .filter((e) => e.course !== null)
      .map((e) => ({
        enrollmentId: e.id,
        enrolledAt: e.enrolledAt,
        status: e.status,
        course: this.formatCourse(e.course!),
      }));
  }

  async createCourse(user: JwtPayload, dto: CreateCourseDto) {
    const instructorProfile =
      await this.prisma.orm.public.InstructorProfile.where({
        userId: user.sub,
      }).first();

    if (!instructorProfile || !instructorProfile.isVerified) {
      throw new ForbiddenException(
        'Only verified instructors can create courses',
      );
    }

    this.validateDiscountPrice(dto.price, dto.discountPrice);

    const existingSlug = await this.prisma.orm.public.Course.where({
      slug: dto.slug,
    }).first();
    if (existingSlug) {
      throw new ConflictException('A course with this slug already exists');
    }

    const created = await this.prisma.orm.public.Course.create({
      instructorId: instructorProfile.id,
      title: dto.title.trim(),
      slug: dto.slug,
      description: dto.description.trim(),
      thumbnailUrl: dto.thumbnailUrl,
      language: dto.language,
      level: dto.level,
      price: dto.price,
      discountPrice: dto.discountPrice ?? null,
      freeDiscussionBonus: dto.freeDiscussionBonus ?? 0,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
      status: dto.status ?? 'draft',
    });

    return this.formatCourse(created);
  }

  async updateCourse(courseId: number, user: JwtPayload, dto: UpdateCourseDto) {
    const course = await this.ensureCourseOwnerOrAdmin(courseId, user);

    const nextPrice = dto.price ?? course.price;
    const nextDiscount =
      dto.discountPrice !== undefined ? dto.discountPrice : course.discountPrice;
    this.validateDiscountPrice(nextPrice, nextDiscount);

    if (dto.slug && dto.slug !== course.slug) {
      const slugTaken = await this.prisma.orm.public.Course.where({
        slug: dto.slug,
      }).first();
      if (slugTaken) {
        throw new ConflictException('A course with this slug already exists');
      }
    }

    const updated = await this.prisma.orm.public.Course.where({
      id: courseId,
    }).update({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description.trim() }
        : {}),
      ...(dto.thumbnailUrl !== undefined
        ? { thumbnailUrl: dto.thumbnailUrl }
        : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.price !== undefined ? { price: dto.price } : {}),
      ...(dto.discountPrice !== undefined
        ? { discountPrice: dto.discountPrice }
        : {}),
      ...(dto.freeDiscussionBonus !== undefined
        ? { freeDiscussionBonus: dto.freeDiscussionBonus }
        : {}),
      ...(dto.metaTitle !== undefined
        ? { metaTitle: dto.metaTitle?.trim() ?? null }
        : {}),
      ...(dto.metaDescription !== undefined
        ? { metaDescription: dto.metaDescription?.trim() ?? null }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    });

    if (!updated) {
      throw new NotFoundException('Course not found');
    }

    return this.formatCourse(updated);
  }

  async addLesson(courseId: number, user: JwtPayload, dto: CreateLessonDto) {
    await this.ensureCourseOwnerOrAdmin(courseId, user);

    const existingLessonSlug = await this.prisma.orm.public.CourseLesson.where({
      courseId,
      slug: dto.slug,
    }).first();
    if (existingLessonSlug) {
      throw new ConflictException(
        'A lesson with this slug already exists in this course',
      );
    }

    return this.prisma.orm.public.CourseLesson.create({
      courseId,
      title: dto.title.trim(),
      slug: dto.slug,
      description: dto.description?.trim() ?? null,
      videoUrl: dto.videoUrl,
      isFreePreview: dto.isFreePreview ?? false,
      attachmentUrl: dto.attachmentUrl ?? null,
      sortOrder: dto.sortOrder,
      durationMinutes: dto.durationMinutes,
    });
  }

  async updateLesson(
    lessonId: number,
    user: JwtPayload,
    dto: UpdateLessonDto,
  ) {
    const lesson = await this.prisma.orm.public.CourseLesson.where({
      id: lessonId,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Lesson not found');
    }

    await this.ensureCourseOwnerOrAdmin(lesson.courseId, user);

    if (dto.slug && dto.slug !== lesson.slug) {
      const slugTaken = await this.prisma.orm.public.CourseLesson.where({
        courseId: lesson.courseId,
        slug: dto.slug,
      }).first();
      if (slugTaken) {
        throw new ConflictException(
          'A lesson with this slug already exists in this course',
        );
      }
    }

    return this.prisma.orm.public.CourseLesson.where({ id: lessonId }).update({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() ?? null }
        : {}),
      ...(dto.videoUrl !== undefined ? { videoUrl: dto.videoUrl } : {}),
      ...(dto.isFreePreview !== undefined
        ? { isFreePreview: dto.isFreePreview }
        : {}),
      ...(dto.attachmentUrl !== undefined
        ? { attachmentUrl: dto.attachmentUrl }
        : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.durationMinutes !== undefined
        ? { durationMinutes: dto.durationMinutes }
        : {}),
    });
  }

  async deleteLesson(lessonId: number, user: JwtPayload) {
    const lesson = await this.prisma.orm.public.CourseLesson.where({
      id: lessonId,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Lesson not found');
    }

    await this.ensureCourseOwnerOrAdmin(lesson.courseId, user);
    await this.prisma.orm.public.CourseLesson.where({ id: lessonId }).delete();

    return { deleted: true, id: lessonId };
  }
}
