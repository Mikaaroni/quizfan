import { Router } from 'express';
import crypto from 'node:crypto';
import {
  createSessionSchema,
  DEFAULT_TEAMS,
  gameSettingsSchema,
} from '@quiz-platform/shared';
import { COLLECTIONS, getDb } from '../lib/firebase.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export const sessionsRouter = Router();

async function generateUniquePin(): Promise<string> {
  const db = getDb();
  for (let attempt = 0; attempt < 20; attempt++) {
    const pin = String(crypto.randomInt(100000, 999999));
    const existing = await db
      .collection(COLLECTIONS.sessions)
      .where('gamePin', '==', pin)
      .limit(1)
      .get();
    if (existing.empty) return pin;
  }
  throw new Error('Failed to generate unique Game PIN');
}

// Public endpoint: check PIN before joining
sessionsRouter.get('/pin/:pin', asyncHandler(async (req, res) => {
  const db = getDb();
  const snap = await db
    .collection(COLLECTIONS.sessions)
    .where('gamePin', '==', String(req.params.pin).trim())
    .limit(1)
    .get();

  if (snap.empty) {
    res.status(404).json({ error: 'Game session not found or already ended' });
    return;
  }

  const sessionDoc = snap.docs[0];
  const session = sessionDoc.data();

  if (session.status === 'FINISHED' || session.status === 'CANCELLED') {
    res.status(404).json({ error: 'Game session not found or already ended' });
    return;
  }

  const [quizSnap, participantsSnap] = await Promise.all([
    db.collection(COLLECTIONS.quizzes).doc(session.quizId).get(),
    sessionDoc.ref.collection(COLLECTIONS.participants).get(),
  ]);

  const quizTitle = quizSnap.exists ? (quizSnap.data()!.title as string) : 'Quiz';

  res.json({
    session: {
      id: session.id,
      gamePin: session.gamePin,
      status: session.status,
      isLobbyLocked: session.isLobbyLocked,
      quizTitle,
      mode: session.settings?.mode ?? 'CLASSIC',
      allowLateJoin: session.settings?.allowLateJoin ?? true,
      requireApproval: session.settings?.requireApproval ?? false,
      teams: session.teams ?? [],
      participantCount: participantsSnap.size,
    },
  });
}));

sessionsRouter.use(requireAuth);

// List host's sessions
sessionsRouter.get('/', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const query =
    req.user!.role === 'ADMIN'
      ? db.collection(COLLECTIONS.sessions)
      : db.collection(COLLECTIONS.sessions).where('hostId', '==', req.user!.userId);

  const [sessionsSnap, quizzesSnap] = await Promise.all([
    query.get(),
    db.collection(COLLECTIONS.quizzes).get(),
  ]);

  const quizTitleMap = new Map<string, { id: string; title: string }>();
  for (const d of quizzesSnap.docs) {
    const q = d.data();
    quizTitleMap.set(q.id, { id: q.id, title: q.title });
  }

  const sortedDocs = [...sessionsSnap.docs]
    .sort((a, b) => String(b.data().createdAt).localeCompare(String(a.data().createdAt)))
    .slice(0, 50);

  const sessions = await Promise.all(
    sortedDocs.map(async (d) => {
      const s = d.data();
      const pSnap = await d.ref.collection(COLLECTIONS.participants).get();
      return {
        id: s.id,
        gamePin: s.gamePin,
        status: s.status,
        createdAt: s.createdAt,
        quiz: quizTitleMap.get(s.quizId) ?? { id: s.quizId, title: 'Quiz' },
        settings: s.settings ?? null,
        history: s.history ?? null,
        _count: { participants: pSnap.size },
      };
    })
  );

  res.json({ sessions });
}));

// Create a new game session
sessionsRouter.post('/', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(parsed.data.quizId);
  const [quizSnap, questionsSnap] = await Promise.all([
    quizRef.get(),
    quizRef.collection(COLLECTIONS.questions).get(),
  ]);

  if (!quizSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }

  const quiz = quizSnap.data()!;
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (questionsSnap.empty) {
    res.status(400).json({ error: 'Quiz must have at least one question before starting a session' });
    return;
  }

  const settings = gameSettingsSchema.parse(parsed.data.settings ?? {});
  const gamePin = await generateUniquePin();
  const sessionId = crypto.randomUUID();
  const now = new Date().toISOString();

  const teams =
    settings.mode === 'TEAM'
      ? DEFAULT_TEAMS.slice(0, settings.teamCount ?? 2).map((t) => ({
          id: crypto.randomUUID(),
          sessionId,
          name: t.name,
          color: t.color,
          totalScore: 0,
        }))
      : [];

  const sessionDoc = {
    id: sessionId,
    gamePin,
    quizId: quiz.id,
    hostId: req.user!.userId,
    status: 'LOBBY',
    currentQuestionIndex: 0,
    isLobbyLocked: false,
    startedAt: null,
    endedAt: null,
    createdAt: now,
    updatedAt: now,
    settings: {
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
      teamCount: sessionId ? settings.teamCount ?? 2 : 2,
    },
    teams,
    history: null,
  };

  await db.collection(COLLECTIONS.sessions).doc(sessionId).set(sessionDoc);

  res.status(201).json({
    session: {
      ...sessionDoc,
      quiz: { id: quiz.id, title: quiz.title },
    },
  });
}));

// Get session details + history
sessionsRouter.get('/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const sessionRef = db.collection(COLLECTIONS.sessions).doc(String(req.params.id));
  const sessionSnap = await sessionRef.get();

  if (!sessionSnap.exists) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  const session = sessionSnap.data()!;
  if (session.hostId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const [quizSnap, participantsSnap] = await Promise.all([
    db.collection(COLLECTIONS.quizzes).doc(session.quizId).get(),
    sessionRef.collection(COLLECTIONS.participants).get(),
  ]);

  const participants = participantsSnap.docs
    .map((d) => d.data())
    .sort((a, b) => (b.score as number) - (a.score as number));

  res.json({
    session: {
      ...session,
      quiz: {
        id: session.quizId,
        title: quizSnap.exists ? quizSnap.data()!.title : 'Quiz',
      },
      participants,
    },
  });
}));
