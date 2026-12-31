import { ConflictException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { PlacementService } from './placement.service.js';

describe('PlacementService (Path A - Quick Online Placement)', () => {
  const createDeps = () => {
    const attemptCreate = jest.fn(async (data: Record<string, unknown>) => ({
      id: 100,
      completedAt: new Date(),
      ...data,
    }));
    const answerCreate = jest.fn(async (data: unknown) => data);
    const skillResultCreate = jest.fn(async (data: unknown) => data);
    const levelHistoryCreate = jest.fn(async (data: unknown) => data);
    const testUpdateFirst = jest.fn(async () => ({}));
    const questionCreate = jest.fn(async (data: unknown) => ({ id: 55, ...(data as object) }));

    const attemptByKeyFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const latestAttemptFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const testFirst = jest.fn<() => Promise<unknown>>(async () => null);
    const levelHistoryFirst = jest.fn<() => Promise<unknown>>(async () => null);

    const prisma = {
      orm: {
        public: {
          PlacementAttempt: {
            where: jest.fn((filter: Record<string, unknown>) => {
              if ('submissionKey' in filter) {
                return {
                  include: jest.fn(() => ({ first: attemptByKeyFirst })),
                };
              }
              return {
                orderBy: jest.fn(() => ({ first: latestAttemptFirst })),
              };
            }),
            create: attemptCreate,
          },
          PlacementTest: {
            where: jest.fn(() => ({
              include: jest.fn(() => ({ first: testFirst })),
              first: testFirst,
              updateFirst: testUpdateFirst,
            })),
          },
          PlacementQuestion: {
            create: questionCreate,
          },
          PlacementAnswer: {
            create: answerCreate,
          },
          PlacementSkillResult: {
            create: skillResultCreate,
          },
          PlacementLevelHistory: {
            where: jest.fn(() => ({
              orderBy: jest.fn(() => ({ first: levelHistoryFirst })),
            })),
            create: levelHistoryCreate,
          },
        },
      },
    };

    const service = new PlacementService(prisma as never);
    return {
      service,
      attemptCreate,
      answerCreate,
      skillResultCreate,
      levelHistoryCreate,
      testUpdateFirst,
      attemptByKeyFirst,
      latestAttemptFirst,
      testFirst,
    };
  };

  it('scores answers per skill, stores snapshots, and returns Estimated English Level', async () => {
    const {
      service,
      testFirst,
      answerCreate,
      skillResultCreate,
      levelHistoryCreate,
    } = createDeps();

    testFirst.mockResolvedValueOnce({
      id: 1,
      title: 'General English Quick Placement',
      language: 'english',
      version: 2,
      isActive: true,
      questions: [
        {
          id: 10,
          skill: 'grammar',
          questionText: 'Q1',
          correctOptionIndex: 1,
          points: 2,
        },
        {
          id: 11,
          skill: 'vocabulary',
          questionText: 'Q2',
          correctOptionIndex: 0,
          points: 2,
        },
        {
          id: 12,
          skill: 'reading',
          questionText: 'Q3',
          correctOptionIndex: 2,
          points: 2,
        },
      ],
    });

    const result = await service.submitAttempt(1, 7, {
      submissionKey: 'unique-key-1',
      answers: [
        { questionId: 10, selectedOptionIndex: 1 }, // correct (grammar 2/2 = 100%)
        { questionId: 11, selectedOptionIndex: 0 }, // correct (vocabulary 2/2 = 100%)
        { questionId: 12, selectedOptionIndex: 1 }, // wrong (reading 0/2 = 0%)
      ],
    });

    expect(result.resultType).toBe('estimated');
    expect(result.percentage).toBe(67);
    expect(result.attempt.determinedLevel).toBe('B2');
    expect(result.attempt.testVersion).toBe(2);
    expect(result.assessedSkills).toEqual(['grammar', 'vocabulary', 'reading']);
    expect(answerCreate).toHaveBeenCalledTimes(3);
    expect(skillResultCreate).toHaveBeenCalledTimes(3);
    expect(levelHistoryCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 7,
        newLevel: 'B2',
        source: 'quick_online',
      }),
    );
  });

  it('returns existing attempt idempotently when duplicate submissionKey is sent', async () => {
    const { service, attemptByKeyFirst, attemptCreate } = createDeps();

    attemptByKeyFirst.mockResolvedValueOnce({
      id: 42,
      userId: 7,
      testId: 1,
      score: 4,
      maxScore: 6,
      determinedLevel: 'B2',
      skillResults: [
        { skill: 'grammar', score: 4, maxScore: 6, percentage: 67, estimatedLevel: 'B2' },
      ],
    });

    const res = await service.submitAttempt(1, 7, {
      submissionKey: 'dup-key',
      answers: [{ questionId: 10, selectedOptionIndex: 1 }],
    });

    expect(res.deduplicated).toBe(true);
    expect(res.attempt.id).toBe(42);
    expect(attemptCreate).not.toHaveBeenCalled();
  });

  it('rejects rapid duplicate submission within cooldown window', async () => {
    const { service, latestAttemptFirst } = createDeps();
    latestAttemptFirst.mockResolvedValueOnce({
      id: 99,
      completedAt: new Date(Date.now() - 2000),
    });

    await expect(
      service.submitAttempt(1, 7, {
        answers: [{ questionId: 10, selectedOptionIndex: 1 }],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('increments test version when adding a question', async () => {
    const { service, testFirst, testUpdateFirst } = createDeps();
    testFirst.mockResolvedValueOnce({ id: 1, version: 3 });

    await service.addQuestion(1, {
      questionText: 'Choose the correct verb form.',
      options: ['is', 'are'],
      correctOptionIndex: 0,
      sortOrder: 1,
      skill: 'grammar',
    });

    expect(testUpdateFirst).toHaveBeenCalledWith({ version: 4 });
  });
});
