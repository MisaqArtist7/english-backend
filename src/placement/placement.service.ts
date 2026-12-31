import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePlacementQuestionDto } from './dto/create-placement-question.dto.js';
import { CreatePlacementSectionDto } from './dto/create-placement-section.dto.js';
import { CreatePlacementTestDto } from './dto/create-placement-test.dto.js';
import { SubmitPlacementAttemptDto } from './dto/submit-placement-attempt.dto.js';
import {
  determineCefrLevel,
  ESTIMATED_RESULT_DISCLAIMER_FA,
  ESTIMATED_RESULT_LABEL_FA,
} from './placement.constants.js';

const DUPLICATE_SUBMISSION_COOLDOWN_MS = 15_000;

@Injectable()
export class PlacementService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllActive(language?: string) {
    const whereClause = language
      ? { isActive: true, language: language.toLowerCase() }
      : { isActive: true };

    return this.prisma.orm.public.PlacementTest.where(whereClause)
      .include('sections', (s) => s.orderBy((item) => item.sortOrder.asc()))
      .include('questions', (q) => q.where({ isActive: true }).count())
      .orderBy((t) => t.createdAt.desc())
      .all();
  }

  async findBySlug(slug: string) {
    const test = await this.prisma.orm.public.PlacementTest.where({
      slug,
      isActive: true,
    })
      .include('sections', (s) => s.orderBy((item) => item.sortOrder.asc()))
      .include('questions', (q) =>
        q
          .where({ isActive: true })
          .select(
            'id',
            'sectionId',
            'skill',
            'questionType',
            'passage',
            'audioUrl',
            'questionText',
            'options',
            'points',
            'sortOrder',
          )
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
      version: 1,
      assessmentPath: 'quick_online',
      durationMinutes: dto.durationMinutes ?? null,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
      isActive: dto.isActive ?? true,
    });
  }

  async addSection(testId: number, dto: CreatePlacementSectionDto) {
    const test = await this.prisma.orm.public.PlacementTest.where({
      id: testId,
    }).first();
    if (!test) {
      throw new NotFoundException('Placement test not found');
    }

    return this.prisma.orm.public.PlacementSection.create({
      testId,
      skill: dto.skill,
      title: dto.title.trim(),
      description: dto.description?.trim() ?? null,
      sortOrder: dto.sortOrder,
    });
  }

  async addQuestion(testId: number, dto: CreatePlacementQuestionDto) {
    const test = await this.prisma.orm.public.PlacementTest.where({
      id: testId,
    }).first();
    if (!test) {
      throw new NotFoundException('Placement test not found');
    }

    let resolvedSkill = dto.skill ?? 'grammar';
    if (dto.sectionId !== undefined) {
      const section = await this.prisma.orm.public.PlacementSection.where({
        id: dto.sectionId,
        testId,
      }).first();
      if (!section) {
        throw new BadRequestException(
          'Placement section not found for this test',
        );
      }
      resolvedSkill = (dto.skill ?? section.skill) as typeof resolvedSkill;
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

    const question = await this.prisma.orm.public.PlacementQuestion.create({
      testId,
      sectionId: dto.sectionId ?? null,
      skill: resolvedSkill,
      questionType: dto.questionType ?? 'multiple_choice',
      passage: dto.passage?.trim() ?? null,
      audioUrl: dto.audioUrl ?? null,
      questionText: dto.questionText.trim(),
      options: dto.options,
      correctOptionIndex: dto.correctOptionIndex,
      points: dto.points ?? 1,
      sortOrder: dto.sortOrder,
      isActive: true,
    });

    // Increment test version so historical attempts remain bound to their original version
    await this.prisma.orm.public.PlacementTest.where({
      id: testId,
    }).updateFirst({
      version: test.version + 1,
    });

    return question;
  }

  async submitAttempt(
    testId: number,
    userId: number,
    dto: SubmitPlacementAttemptDto,
  ) {
    const trimmedKey = dto.submissionKey?.trim() || null;

    // Idempotent duplicate-submission prevention by submissionKey
    if (trimmedKey) {
      const existingByKey = await this.prisma.orm.public.PlacementAttempt.where({
        submissionKey: trimmedKey,
      })
        .include('skillResults')
        .first();

      if (existingByKey) {
        if (existingByKey.userId !== userId) {
          throw new ConflictException('Invalid submission key');
        }
        const pct =
          existingByKey.maxScore > 0
            ? Math.round((existingByKey.score / existingByKey.maxScore) * 100)
            : 0;
        return {
          attempt: existingByKey,
          percentage: pct,
          resultType: 'estimated' as const,
          resultLabel: ESTIMATED_RESULT_LABEL_FA,
          disclaimer: ESTIMATED_RESULT_DISCLAIMER_FA,
          assessedSkills: existingByKey.skillResults.map((s) => s.skill),
          skillResults: existingByKey.skillResults,
          deduplicated: true,
        };
      }
    }

    // Guard against accidental double-click submissions within 15s
    const latestAttempt = await this.prisma.orm.public.PlacementAttempt.where({
      userId,
      testId,
    })
      .orderBy((a) => a.completedAt.desc())
      .first();

    if (
      latestAttempt &&
      Date.now() - latestAttempt.completedAt.getTime() <
        DUPLICATE_SUBMISSION_COOLDOWN_MS
    ) {
      throw new ConflictException(
        'پاسخ شما چند لحظه پیش ثبت شده است. لطفاً کمی صبر کنید و از ارسال مجدد خودداری کنید.',
      );
    }

    const test = await this.prisma.orm.public.PlacementTest.where({
      id: testId,
      isActive: true,
    })
      .include('questions', (q) => q.where({ isActive: true }))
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

    const skillBuckets = new Map<
      string,
      { score: number; maxScore: number }
    >();
    const evaluatedAnswers: {
      questionId: number;
      selectedOptionIndex: number;
      isCorrect: boolean;
      earnedPoints: number;
      questionSnapshot: {
        questionText: string;
        skill: string;
        points: number;
        correctOptionIndex: number;
      };
    }[] = [];

    for (const q of test.questions) {
      const skill = q.skill || 'grammar';
      const bucket = skillBuckets.get(skill) ?? { score: 0, maxScore: 0 };
      bucket.maxScore += q.points;
      maxScore += q.points;

      const chosen = answerMap.get(q.id);
      const isCorrect =
        chosen !== undefined && chosen === q.correctOptionIndex;
      const earnedPoints = isCorrect ? q.points : 0;

      score += earnedPoints;
      bucket.score += earnedPoints;
      skillBuckets.set(skill, bucket);

      if (chosen !== undefined) {
        evaluatedAnswers.push({
          questionId: q.id,
          selectedOptionIndex: chosen,
          isCorrect,
          earnedPoints,
          questionSnapshot: {
            questionText: q.questionText,
            skill,
            points: q.points,
            correctOptionIndex: q.correctOptionIndex,
          },
        });
      }
    }

    const determinedLevel = determineCefrLevel(score, maxScore);

    // Find previous level for PlacementLevelHistory
    const previousHistory =
      await this.prisma.orm.public.PlacementLevelHistory.where({
        userId,
        language: test.language,
      })
        .orderBy((h) => h.createdAt.desc())
        .first();

    const attempt = await this.prisma.orm.public.PlacementAttempt.create({
      userId,
      testId,
      testVersion: test.version,
      submissionKey: trimmedKey,
      score,
      maxScore,
      determinedLevel,
      isEstimated: true,
    });

    for (const ans of evaluatedAnswers) {
      await this.prisma.orm.public.PlacementAnswer.create({
        attemptId: attempt.id,
        questionId: ans.questionId,
        selectedOptionIndex: ans.selectedOptionIndex,
        isCorrect: ans.isCorrect,
        earnedPoints: ans.earnedPoints,
        questionSnapshot: ans.questionSnapshot,
      });
    }

    const skillResults: {
      skill: string;
      score: number;
      maxScore: number;
      percentage: number;
      estimatedLevel: string;
    }[] = [];

    for (const [skill, bucket] of skillBuckets.entries()) {
      const percentage =
        bucket.maxScore > 0
          ? Math.round((bucket.score / bucket.maxScore) * 100)
          : 0;
      const estimatedLevel = determineCefrLevel(bucket.score, bucket.maxScore);

      await this.prisma.orm.public.PlacementSkillResult.create({
        attemptId: attempt.id,
        skill,
        score: bucket.score,
        maxScore: bucket.maxScore,
        percentage,
        estimatedLevel,
      });

      skillResults.push({
        skill,
        score: bucket.score,
        maxScore: bucket.maxScore,
        percentage,
        estimatedLevel,
      });
    }

    await this.prisma.orm.public.PlacementLevelHistory.create({
      userId,
      language: test.language,
      previousLevel: previousHistory?.newLevel ?? null,
      newLevel: determinedLevel,
      source: 'quick_online',
      attemptId: attempt.id,
      changedById: userId,
      note: `نتیجه تخمینی آزمون آنلاین: ${test.title} (نسخه ${test.version})`,
    });

    return {
      attempt,
      percentage: maxScore > 0 ? Math.round((score / maxScore) * 100) : 0,
      resultType: 'estimated' as const,
      resultLabel: ESTIMATED_RESULT_LABEL_FA,
      disclaimer: ESTIMATED_RESULT_DISCLAIMER_FA,
      assessedSkills: skillResults.map((s) => s.skill),
      skillResults,
      deduplicated: false,
    };
  }

  async getMyAttempts(userId: number) {
    return this.prisma.orm.public.PlacementAttempt.where({ userId })
      .include('test', (t) =>
        t.select('id', 'title', 'slug', 'language', 'version'),
      )
      .include('skillResults')
      .orderBy((a) => a.completedAt.desc())
      .all();
  }

  async getMyLevelHistory(userId: number) {
    return this.prisma.orm.public.PlacementLevelHistory.where({ userId })
      .orderBy((h) => h.createdAt.desc())
      .all();
  }
}
