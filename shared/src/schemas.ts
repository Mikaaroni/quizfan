import { z } from 'zod';

const normalizedEmail = z
  .string()
  .trim()
  .email('Enter a valid email address')
  .max(254)
  .transform((v) => v.toLowerCase());

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  'password123!',
  '1234567890',
  'qwerty1234',
  'qwerty123!',
  'admin12345',
  'admin1234!',
  'welcome123!',
  'letmein123!',
  'quizfan123!',
]);

export interface PasswordCheckResult {
  score: 0 | 1 | 2 | 3 | 4;
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  notCommon: boolean;
  notContainsEmail: boolean;
  isValid: boolean;
}

export function evaluatePasswordStrength(password: string, email = ''): PasswordCheckResult {
  const minLength = password.length >= 10 && password.length <= 128;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const lower = password.toLowerCase();
  const notCommon = !COMMON_WEAK_PASSWORDS.has(lower);
  const localPart = email.trim().toLowerCase().split('@')[0] || '';
  const notContainsEmail = localPart.length < 3 || !lower.includes(localPart);

  const checksPassed = [minLength, hasUpper, hasLower, hasNumber, hasSymbol].filter(Boolean).length;
  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (password.length === 0) score = 0;
  else if (checksPassed <= 2 || !notCommon) score = 1;
  else if (checksPassed === 3) score = 2;
  else if (checksPassed === 4) score = 3;
  else score = 4;

  const isValid =
    minLength && hasUpper && hasLower && hasNumber && hasSymbol && notCommon && notContainsEmail;

  return {
    score,
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSymbol,
    notCommon,
    notContainsEmail,
    isValid,
  };
}

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((val) => /[A-Z]/.test(val), 'Include at least one uppercase letter')
  .refine((val) => /[a-z]/.test(val), 'Include at least one lowercase letter')
  .refine((val) => /\d/.test(val), 'Include at least one number')
  .refine((val) => /[^A-Za-z0-9]/.test(val), 'Include at least one special symbol')
  .refine((val) => !COMMON_WEAK_PASSWORDS.has(val.toLowerCase()), 'Choose a less common password');

export const registerSchema = z
  .object({
    email: normalizedEmail,
    password: strongPasswordSchema,
    displayName: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters')
      .max(50, 'Display name must be at most 50 characters'),
    inviteCode: z.string().trim().max(100).optional(),
    website: z.string().max(200).optional(), // Bot honeypot
  })
  .superRefine((data, ctx) => {
    const localPart = data.email.split('@')[0] || '';
    if (localPart.length >= 3 && data.password.toLowerCase().includes(localPart)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Password cannot contain your email username',
        path: ['password'],
      });
    }
  });

export const loginSchema = z.object({
  email: normalizedEmail,
  password: z.string().min(1, 'Password is required').max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: strongPasswordSchema,
});

export const questionTypeSchema = z.enum([
  'MCQ_SINGLE',
  'MCQ_MULTI',
  'TRUE_FALSE',
  'SHORT_ANSWER',
  'IMAGE',
  'VIDEO',
]);

export const mediaTypeSchema = z.enum(['NONE', 'IMAGE', 'VIDEO']);

export const answerOptionInputSchema = z.object({
  id: z.string().optional(),
  orderIndex: z.number().int().min(0),
  text: z.string().trim().min(1, 'Option text cannot be empty').max(300),
  color: z.string().min(4).max(20),
  isCorrect: z.boolean(),
});

export const questionInputSchema = z
  .object({
    type: questionTypeSchema,
    title: z.string().trim().min(1, 'Question title is required').max(500),
    mediaUrl: z.string().trim().max(1000).nullable().optional(),
    mediaType: mediaTypeSchema.default('NONE'),
    timeLimitSec: z.number().int().min(0).max(600).nullable().optional(),
    points: z.number().int().min(0).max(10000).default(1000),
    explanation: z.string().max(1000).nullable().optional(),
    acceptedAnswers: z.array(z.string().trim().min(1).max(200)).default([]),
    options: z.array(answerOptionInputSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'SHORT_ANSWER') {
      if (data.acceptedAnswers.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Short answer questions require at least one accepted answer',
          path: ['acceptedAnswers'],
        });
      }
    } else {
      if (data.options.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Choice questions require at least 2 options',
          path: ['options'],
        });
      }
      if (!data.options.some((o) => o.isCorrect)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Mark at least one answer option as correct',
          path: ['options'],
        });
      }
    }
  });

export const createQuizSchema = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().max(1000).optional().default(''),
  category: z.string().trim().min(1).max(80).default('General Knowledge'),
  coverImageUrl: z.string().max(1000).nullable().optional(),
  isPublished: z.boolean().optional().default(true),
});

export const updateQuizSchema = createQuizSchema.partial();

export const reorderQuestionsSchema = z.object({
  questionIds: z.array(z.string().min(1)).min(1),
});

export const gameModeSchema = z.enum([
  'CLASSIC',
  'SELF_PACED',
  'TEAM',
  'PRACTICE',
  'HOST_CONTROLLED',
]);

export const powerUpKindSchema = z.enum(['DOUBLE_POINTS', 'FIFTY_FIFTY', 'STREAK_SHIELD']);

export const gameSettingsSchema = z.object({
  mode: gameModeSchema.default('CLASSIC'),
  maxParticipants: z.number().int().min(2).max(500).default(50),
  defaultDurationSec: z.number().int().min(0).max(600).default(20),
  defaultPoints: z.number().int().min(0).max(10000).default(1000),
  speedScoring: z.boolean().default(true),
  randomizeQuestions: z.boolean().default(false),
  randomizeOptions: z.boolean().default(false),
  showLeaderboardEachQ: z.boolean().default(true),
  allowLateJoin: z.boolean().default(true),
  requireApproval: z.boolean().default(false),
  musicEnabled: z.boolean().default(true),
  sfxEnabled: z.boolean().default(true),
  showNicknames: z.boolean().default(true),
  autoAdvance: z.boolean().default(false),
  allowAnswerReview: z.boolean().default(true),
  powerUpsEnabled: z.boolean().default(true),
  redemptionEnabled: z.boolean().default(true),
  doubleFinaleEnabled: z.boolean().default(true),
  teamCount: z.number().int().min(2).max(4).optional().default(2),
});

export const createSessionSchema = z.object({
  quizId: z.string().min(1),
  settings: gameSettingsSchema.optional(),
});

export const joinSessionSchema = z.object({
  gamePin: z.string().trim().min(4).max(10),
  nickname: z.string().trim().min(1).max(30),
  avatar: z.string().trim().min(1).max(32),
  teamId: z.string().optional(),
});

export const submitAnswerSchema = z.object({
  questionId: z.string().min(1),
  selectedOptionIds: z.array(z.string()).default([]),
  textAnswer: z.string().max(500).optional(),
});

export const adjustScoreSchema = z.object({
  participantId: z.string().min(1),
  delta: z.number().int().min(-100000).max(100000),
});
