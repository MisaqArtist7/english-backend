export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const PLACEMENT_SKILLS = [
  'grammar',
  'vocabulary',
  'reading',
  'listening',
] as const;
export type PlacementSkill = (typeof PLACEMENT_SKILLS)[number];

export const PLACEMENT_QUESTION_TYPES = [
  'multiple_choice',
  'fill_blank',
  'reading_comprehension',
] as const;
export type PlacementQuestionType = (typeof PLACEMENT_QUESTION_TYPES)[number];

export const PLACEMENT_PLATFORMS = ['bale', 'eitaa'] as const;
export type PlacementPlatform = (typeof PLACEMENT_PLATFORMS)[number];

export const PLACEMENT_REQUEST_STATUSES = [
  'pending',
  'assigned',
  'waiting_for_student',
  'in_progress',
  'waiting_for_instructor',
  'completed',
  'rejected',
  'cancelled',
] as const;
export type PlacementRequestStatus =
  (typeof PLACEMENT_REQUEST_STATUSES)[number];

export const ACTIVE_PLACEMENT_REQUEST_STATUSES: readonly PlacementRequestStatus[] =
  [
    'pending',
    'assigned',
    'waiting_for_student',
    'in_progress',
    'waiting_for_instructor',
  ];

export const ALLOWED_REQUEST_TRANSITIONS: Record<
  PlacementRequestStatus,
  readonly PlacementRequestStatus[]
> = {
  pending: ['assigned', 'cancelled', 'rejected'],
  assigned: [
    'waiting_for_student',
    'in_progress',
    'waiting_for_instructor',
    'cancelled',
    'rejected',
  ],
  waiting_for_student: [
    'in_progress',
    'waiting_for_instructor',
    'completed',
    'cancelled',
    'rejected',
  ],
  in_progress: [
    'waiting_for_student',
    'waiting_for_instructor',
    'completed',
    'rejected',
    'cancelled',
  ],
  waiting_for_instructor: [
    'in_progress',
    'waiting_for_student',
    'completed',
    'rejected',
  ],
  completed: [],
  rejected: [],
  cancelled: [],
};

export function isValidStatusTransition(
  from: string,
  to: PlacementRequestStatus,
): boolean {
  const allowed =
    ALLOWED_REQUEST_TRANSITIONS[from as PlacementRequestStatus] ?? [];
  return allowed.includes(to);
}

export function determineCefrLevel(score: number, maxScore: number): CefrLevel {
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

export const ESTIMATED_RESULT_LABEL_FA = 'سطح تخمینی زبان انگلیسی';
export const ESTIMATED_RESULT_DISCLAIMER_FA =
  'این نتیجه صرفاً یک تخمین اولیه بر اساس مهارت‌های ارزیابی‌شده در آزمون آنلاین است و جایگزین ارزیابی کامل مکالمه (Speaking) توسط استاد نمی‌شود.';

export function buildExternalCommunicationGuide(
  platform: PlacementPlatform,
  configuredLink?: string | null,
): { link: string; instructions: string } {
  if (platform === 'bale') {
    const link = configuredLink?.trim() || 'https://ble.ir/vocalin_placement';
    return {
      link,
      instructions:
        'لطفاً از طریق لینک پیام‌رسان بله وارد گفت‌وگو با بخش تعیین سطح وکالین شوید و شماره درخواست خود را ارسال کنید. استاد ارزیاب سوالات مکالمه را برای شما ارسال می‌کند و شما با پیام صوتی (ویس) پاسخ می‌دهید. پس از بررسی استاد، نتیجه نهایی در داشبورد وکالین شما ثبت می‌شود.',
    };
  }

  const link = configuredLink?.trim() || 'https://eitaa.com/vocalin_placement';
  return {
    link,
    instructions:
      'لطفاً از طریق لینک پیام‌رسان ایتا وارد گفت‌وگو با بخش تعیین سطح وکالین شوید و شماره درخواست خود را ارسال کنید. استاد ارزیاب سوالات مکالمه را برای شما ارسال می‌کند و شما با پیام صوتی (ویس) پاسخ می‌دهید. پس از بررسی استاد، نتیجه نهایی در داشبورد وکالین شما ثبت می‌شود.',
  };
}
