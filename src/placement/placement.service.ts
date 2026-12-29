import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePlacementQuestionDto } from './dto/create-placement-question.dto.js';
import { CreatePlacementTestDto } from './dto/create-placement-test.dto.js';
import { SubmitPlacementAttemptDto } from './dto/submit-placement-attempt.dto.js';

function determineCefrLevel(score: number, maxScore: number): string {
  if (maxScore <= 0) {
    return 'A1';
  }
  const pct = (score / maxScore) * 100;
  if (pct < 20) return 'A1';
  if (pct < 40) return 'A2';
  if (pct < 60) return 'B1';
  if (pct < 75) return 'B2';
  if (pct < 90) return 'C1';
  return 'C2';
}

@Injectable()
export class PlacementService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllActive(language?: string) {
    return this.prisma.orm.public.PlacementTest.where({
      isActive: true,
      ...(language ? { language: language.toLowerCase() } : {}),
    })
      .include('questions', (q) => q.count())
      .orderBy((t) => t.createdAt.desc())
      .all();
  }

  async findBySlug(slug: string) {
    const test = await this.prisma.orm.public.PlacementTest.where({
      slug,
      isActive: true,
    })
      .include('questions', (q) =>
        q
          .select('id', 'questionText', 'options', 'points', 'sortOrder')
          .orderBy((item) => item.sortOrder.asc()),
      )
      .first();

    if (!test) {
      throw new NotFoundException('Placement test not found');
    }

    return test;
  }

  async createTest(dto: CreatePlacementTestDto) {
    const existing = await this.prisma.orm.public.PlacementTest.where({
      slug: dto.slug,
    }).first();
    if (existing) {
      throw new ConflictException(
        'A placement test with this slug already exists',
      );
    }

    return this.prisma.orm.public.PlacementTest.create({
      title: dto.title.trim(),
      slug: dto.slug,
      description: dto.description?.trim() ?? null,
      language: dto.language,
      durationMinutes: dto.durationMinutes ?? null,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
      isActive: dto.isActive ?? true,
    });
  }

  async addQuestion(testId: number, dto: CreatePlacementQuestionDto) {
    const test = await this.prisma.orm.public.PlacementTest.where({
      id: testId,
    }).first();
    if (!test) {
      throw new NotFoundException('Placement test not found');
    }

    if (dto.correctOptionIndex >= dto.options.length) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: {
          correctOptionIndex: [
            `correctOptionIndex must be less than options length (${dto.options.length})`,
          ],
        },
      });
    }

    return this.prisma.orm.public.PlacementQuestion.create({
      testId,
      questionText: dto.questionText.trim(),
      options: dto.options,
      correctOptionIndex: dto.correctOptionIndex,
      points: dto.points ?? 1,
      sortOrder: dto.sortOrder,
    });
  }

  async submitAttempt(
    testId: number,
    userId: number,
    dto: SubmitPlacementAttemptDto,
  ) {
    const test = await this.prisma.orm.public.PlacementTest.where({
      id: testId,
      isActive: true,
    })
      .include('questions')
      .first();

    if (!test) {
      throw new NotFoundException('Active placement test not found');
    }

    if (test.questions.length === 0) {
      throw new BadRequestException('This placement test has no questions yet');
    }

    const answerMap = new Map<number, number>();
    for (const item of dto.answers) {
      answerMap.set(item.questionId, item.selectedOptionIndex);
    }

    let score = 0;
    let maxScore = 0;

    for (const q of test.questions) {
      maxScore += q.points;
      const chosen = answerMap.get(q.id);
      if (chosen !== undefined && chosen === q.correctOptionIndex) {
        score += q.points;
      }
    }

    const determinedLevel = determineCefrLevel(score, maxScore);

    const attempt = await this.prisma.orm.public.PlacementAttempt.create({
      userId,
      testId,
      score,
      maxScore,
      determinedLevel,
    });

    return {
      attempt,
      percentage: maxScore > 0 ? Math.round((score / maxScore) * 100) : 0,
    };
  }

  async getMyAttempts(userId: number) {
    return this.prisma.orm.public.PlacementAttempt.where({ userId })
      .include('test', (t) => t.select('id', 'title', 'slug', 'language'))
      .orderBy((a) => a.completedAt.desc())
      .all();
  }
}
