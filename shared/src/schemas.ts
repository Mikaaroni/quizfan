import { z } from 'zod';

const normalizedEmail = z
  .string()
  .trim()
  .email()
  .transform((v) => v.toLowerCase());

export const registerSchema = z.object({
  email: normalizedEmail,
  password: z.string().min(6).max(100),
  displayName: z.string().trim().min(2).max(50),
});

export const loginSchema = z.object({
  email: normalizedEmail,
  password: z.string().min(1),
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

export const gameModeSchema = z.enum(['CLASSIC', 'TEAM', 'PRACTICE', 'HOST_CONTROLLED']);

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
  teamCount: z.number().int().min(2).max(4).optional().default(2),
});

export const createSessionSchema = z.object({
  quizId: z.string().min(1),
  settings: gameSettingsSchema.optional(),
});

export const joinSessionSchema = z.object({
  gamePin: z.string().trim().min(4).max(10),
  nickname: z.string().trim().min(1).max(30),
  avatar: z.string().min(1).max(10),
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
