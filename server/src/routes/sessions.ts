import { Router } from 'express';
import crypto from 'node:crypto';
import {
  createSessionSchema,
  DEFAULT_TEAMS,
  gameSettingsSchema,
} from '@quiz-platform/shared';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const sessionsRouter = Router();

async function generateUniquePin(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const pin = String(crypto.randomInt(100000, 999999));
    const existing = await prisma.gameSession.findUnique({ where: { gamePin: pin } });
    if (!existing) return pin;
  }
  throw new Error('Failed to generate unique Game PIN');
}

// Public endpoint: check PIN before joining
sessionsRouter.get('/pin/:pin', async (req, res) => {
  const session = await prisma.gameSession.findUnique({
    where: { gamePin: req.params.pin.trim() },
    include: {
      quiz: { select: { title: true, category: true } },
      settings: true,
      teams: true,
      _count: { select: { participants: true } },
    },
  });

  if (!session || session.status === 'FINISHED' || session.status === 'CANCELLED') {
    res.status(404).json({ error: 'Game session not found or already ended' });
    return;
  }

  res.json({
    session: {
      id: session.id,
      gamePin: session.gamePin,
      status: session.status,
      isLobbyLocked: session.isLobbyLocked,
      quizTitle: session.quiz.title,
      mode: session.settings?.mode ?? 'CLASSIC',
      allowLateJoin: session.settings?.allowLateJoin ?? true,
      requireApproval: session.settings?.requireApproval ?? false,
      teams: session.teams,
      participantCount: session._count.participants,
    },
  });
});

sessionsRouter.use(requireAuth);

// List host's sessions
sessionsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const where = req.user!.role === 'ADMIN' ? {} : { hostId: req.user!.userId };
  const sessions = await prisma.gameSession.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      quiz: { select: { id: true, title: true } },
      settings: true,
      history: true,
      _count: { select: { participants: true } },
    },
  });
  res.json({ sessions });
});

// Create a new game session
sessionsRouter.post('/', async (req: AuthenticatedRequest, res) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const quiz = await prisma.quiz.findUnique({
    where: { id: parsed.data.quizId },
    include: { _count: { select: { questions: true } } },
  });

  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (quiz._count.questions === 0) {
    res.status(400).json({ error: 'Quiz must have at least one question before starting a session' });
    return;
  }

  const settings = gameSettingsSchema.parse(parsed.data.settings ?? {});
  const gamePin = await generateUniquePin();

  const teamCreates =
    settings.mode === 'TEAM'
      ? DEFAULT_TEAMS.slice(0, settings.teamCount ?? 2).map((t) => ({
          name: t.name,
          color: t.color,
        }))
      : [];

  const session = await prisma.gameSession.create({
    data: {
      gamePin,
      quizId: quiz.id,
      hostId: req.user!.userId,
      status: 'LOBBY',
      settings: {
        create: {
          mode: settings.mode,
          maxParticipants: settings.maxParticipants,
          defaultDurationSec: settings.defaultDurationSec,
          defaultPoints: settings.defaultPoints,
          speedScoring: settings.speedScoring,
          randomizeQuestions: settings.randomizeQuestions,
          randomizeOptions: settings.randomizeOptions,
          showLeaderboardEachQ: settings.showLeaderboardEachQ,
          allowLateJoin: settings.allowLateJoin,
          requireApproval: settings.requireApproval,
          musicEnabled: settings.musicEnabled,
          sfxEnabled: settings.sfxEnabled,
          showNicknames: settings.showNicknames,
          autoAdvance: settings.autoAdvance,
          allowAnswerReview: settings.allowAnswerReview,
          teamCount: settings.teamCount ?? 2,
        },
      },
      teams: teamCreates.length > 0 ? { create: teamCreates } : undefined,
    },
    include: {
      settings: true,
      teams: true,
      quiz: { select: { id: true, title: true } },
    },
  });

  res.status(201).json({ session });
});

// Get session details + history
sessionsRouter.get('/:id', async (req: AuthenticatedRequest, res) => {
  const session = await prisma.gameSession.findUnique({
    where: { id: String(req.params.id) },
    include: {
      quiz: { select: { id: true, title: true } },
      settings: true,
      teams: true,
      history: true,
      participants: { orderBy: { score: 'desc' } },
    },
  });

  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  if (session.hostId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  res.json({ session });
});
