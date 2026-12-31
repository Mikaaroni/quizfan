import { Router } from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import {
  createSessionSchema,
  DEFAULT_TEAMS,
  gameSettingsSchema,
  joinSessionSchema,
  powerUpKindSchema,
  submitAnswerSchema,
} from '@quiz-platform/shared';
import { getSupabase } from '../lib/supabase.js';
import {
  requireAuth,
  requireParticipant,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import {
  activatePlayerPowerUp,
  advanceSelfPacedQuestion,
  finishSelfPacedPlayer,
  getHostState,
  getPlayerState,
  getSessionReport,
  joinPlayer,
  runHostAction,
  selectPlayerTeam,
  submitPlayerAnswer,
  submitRedemptionAnswer,
  updatePlayerAvatar,
} from '../game/SessionService.js';

export const sessionsRouter = Router();

const publicSessionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

async function generateUniquePin(): Promise<string> {
  const supabase = getSupabase();
  for (let attempt = 0; attempt < 20; attempt++) {
    const pin = String(crypto.randomInt(100000, 999999));
    const { data } = await supabase
      .from('game_sessions')
      .select('id')
      .eq('game_pin', pin)
      .maybeSingle();
    if (!data) return pin;
  }
  throw new Error('Failed to generate unique Game PIN');
}

// ============================================================================
// PUBLIC & PARTICIPANT ENDPOINTS
// ============================================================================

// Rate-limited public PIN lookup
sessionsRouter.get(
  '/pin/:pin',
  publicSessionLimiter,
  asyncHandler(async (req, res) => {
    const supabase = getSupabase();
    const { data: session, error } = await supabase
      .from('game_sessions')
      .select('id, game_pin, status, is_lobby_locked, quiz_id, settings')
      .eq('game_pin', String(req.params.pin).trim())
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!session || session.status === 'FINISHED' || session.status === 'CANCELLED') {
      res.status(404).json({ error: 'Game session not found or already ended' });
      return;
    }

    const [quizRes, teamsRes, participantsRes] = await Promise.all([
      supabase.from('quizzes').select('title').eq('id', session.quiz_id).maybeSingle(),
      supabase.from('teams').select('id, name, color, total_score').eq('session_id', session.id),
      supabase
        .from('participants')
        .select('id', { count: 'exact', head: true })
        .eq('session_id', session.id)
        .eq('is_blocked', false),
    ]);

    const settings = (session.settings ?? {}) as Record<string, unknown>;

    res.json({
      session: {
        id: session.id,
        gamePin: session.game_pin,
        status: session.status,
        isLobbyLocked: session.is_lobby_locked,
        quizTitle: quizRes.data?.title ?? 'Quiz',
        mode: (settings.mode as string) ?? 'CLASSIC',
        allowLateJoin: settings.allowLateJoin ?? true,
        requireApproval: settings.requireApproval ?? false,
        teams: (teamsRes.data ?? []).map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color,
          totalScore: t.total_score,
          memberCount: 0,
        })),
        participantCount: participantsRes.count ?? 0,
      },
    });
  })
);

// Rate-limited player join
sessionsRouter.post(
  '/join',
  publicSessionLimiter,
  asyncHandler(async (req, res) => {
    const parsed = joinSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid join details', details: parsed.error.flatten() });
      return;
    }

    const result = await joinPlayer(parsed.data);
    res.status(201).json(result);
  })
);

// Participant rejoin / live state fetch
sessionsRouter.get(
  '/player/state',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const state = await getPlayerState(
      req.participant!.sessionId,
      req.participant!.participantId
    );
    res.json({ state });
  })
);

// Participant switch team in lobby
sessionsRouter.post(
  '/player/select-team',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const teamId = String(req.body?.teamId || '');
    if (!teamId) {
      res.status(400).json({ error: 'teamId is required' });
      return;
    }
    const state = await selectPlayerTeam(
      req.participant!.sessionId,
      req.participant!.participantId,
      teamId
    );
    res.json({ state });
  })
);

// Participant change character avatar in lobby
sessionsRouter.post(
  '/player/avatar',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const avatar = String(req.body?.avatar || '');
    if (!avatar) {
      res.status(400).json({ error: 'avatar is required' });
      return;
    }
    const state = await updatePlayerAvatar(
      req.participant!.sessionId,
      req.participant!.participantId,
      avatar
    );
    res.json({ state });
  })
);

// Participant answer submission
sessionsRouter.post(
  '/player/answer',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = submitAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid answer payload', details: parsed.error.flatten() });
      return;
    }

    const result = await submitPlayerAnswer({
      sessionId: req.participant!.sessionId,
      participantId: req.participant!.participantId,
      questionId: parsed.data.questionId,
      selectedOptionIds: parsed.data.selectedOptionIds,
      textAnswer: parsed.data.textAnswer,
    });
    res.json(result);
  })
);

// Participant activate earned Power-Up (DOUBLE_POINTS, FIFTY_FIFTY, STREAK_SHIELD)
sessionsRouter.post(
  '/player/powerup',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = powerUpKindSchema.safeParse(req.body?.kind);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid power-up kind' });
      return;
    }
    const state = await activatePlayerPowerUp(
      req.participant!.sessionId,
      req.participant!.participantId,
      parsed.data
    );
    res.json({ state });
  })
);

// Participant advance to next question (SELF_PACED / PRACTICE modes)
sessionsRouter.post(
  '/player/next',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const state = await advanceSelfPacedQuestion(
      req.participant!.sessionId,
      req.participant!.participantId
    );
    res.json({ state });
  })
);

// Participant submit Redemption Question retry (SELF_PACED mode)
sessionsRouter.post(
  '/player/redemption',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = submitAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid redemption payload', details: parsed.error.flatten() });
      return;
    }
    const result = await submitRedemptionAnswer({
      sessionId: req.participant!.sessionId,
      participantId: req.participant!.participantId,
      questionId: parsed.data.questionId,
      selectedOptionIds: parsed.data.selectedOptionIds,
      textAnswer: parsed.data.textAnswer,
    });
    res.json(result);
  })
);

// Participant finish Self-Paced session (skipping redemption if desired)
sessionsRouter.post(
  '/player/finish',
  requireParticipant,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const state = await finishSelfPacedPlayer(
      req.participant!.sessionId,
      req.participant!.participantId
    );
    res.json({ state });
  })
);

// ============================================================================
// HOST-AUTHENTICATED ENDPOINTS
// ============================================================================

sessionsRouter.use(requireAuth);

// List host's sessions
sessionsRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const supabase = getSupabase();
    let query = supabase
      .from('game_sessions')
      .select('id, game_pin, status, created_at, quiz_id, settings, history')
      .order('created_at', { ascending: false })
      .limit(50);

    if (req.user!.role !== 'ADMIN') {
      query = query.eq('host_id', req.user!.userId);
    }

    const { data: sessionRows, error } = await query;
    if (error) throw new Error(error.message);

    const rows = sessionRows ?? [];
    const sessionIds = rows.map((s) => s.id);
    const quizIds = [...new Set(rows.map((s) => s.quiz_id))];

    const [quizzesRes, participantsRes] = await Promise.all([
      quizIds.length > 0
        ? supabase.from('quizzes').select('id, title').in('id', quizIds)
        : Promise.resolve({ data: [], error: null }),
      sessionIds.length > 0
        ? supabase.from('participants').select('session_id').in('session_id', sessionIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (quizzesRes.error) throw new Error(quizzesRes.error.message);
    if (participantsRes.error) throw new Error(participantsRes.error.message);

    const quizTitleMap = new Map<string, { id: string; title: string }>();
    for (const q of quizzesRes.data ?? []) {
      quizTitleMap.set(q.id, { id: q.id, title: q.title });
    }

    const pCounts = new Map<string, number>();
    for (const p of participantsRes.data ?? []) {
      pCounts.set(p.session_id, (pCounts.get(p.session_id) ?? 0) + 1);
    }

    const sessions = rows.map((s) => ({
      id: s.id,
      gamePin: s.game_pin,
      status: s.status,
      createdAt: s.created_at,
      quiz: quizTitleMap.get(s.quiz_id) ?? { id: s.quiz_id, title: 'Quiz' },
      settings: s.settings ?? null,
      history: s.history ?? null,
      _count: { participants: pCounts.get(s.id) ?? 0 },
    }));

    res.json({ sessions });
  })
);

// Create a new game session
sessionsRouter.post(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const supabase = getSupabase();
    const [quizRes, qCountRes] = await Promise.all([
      supabase
        .from('quizzes')
        .select('id, owner_id, title')
        .eq('id', parsed.data.quizId)
        .maybeSingle(),
      supabase
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('quiz_id', parsed.data.quizId),
    ]);

    if (quizRes.error) throw new Error(quizRes.error.message);
    if (!quizRes.data) {
      res.status(404).json({ error: 'Quiz not found' });
      return;
    }
    if (quizRes.data.owner_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if ((qCountRes.count ?? 0) === 0) {
      res.status(400).json({
        error: 'Quiz must have at least one question before starting a session',
      });
      return;
    }

    const settings = gameSettingsSchema.parse(parsed.data.settings ?? {});
    const gamePin = await generateUniquePin();

    const { data: sessionRow, error: insErr } = await supabase
      .from('game_sessions')
      .insert({
        game_pin: gamePin,
        quiz_id: quizRes.data.id,
        host_id: req.user!.userId,
        status: 'LOBBY',
        phase: 'LOBBY',
        current_question_index: 0,
        is_lobby_locked: false,
        is_review_mode: false,
        settings,
        timer_enabled: settings.defaultDurationSec > 0,
        timer_duration_ms: settings.defaultDurationSec * 1000,
        timer_remaining_ms: settings.defaultDurationSec * 1000,
      })
      .select('*')
      .single();

    if (insErr) throw new Error(insErr.message);

    let teams: Array<{ id: string; sessionId: string; name: string; color: string; totalScore: number }> = [];
    if (settings.mode === 'TEAM') {
      const { data: teamRows, error: tErr } = await supabase
        .from('teams')
        .insert(
          DEFAULT_TEAMS.slice(0, settings.teamCount ?? 2).map((t) => ({
            session_id: sessionRow.id,
            name: t.name,
            color: t.color,
            total_score: 0,
          }))
        )
        .select('*');
      if (tErr) throw new Error(tErr.message);

      teams = (teamRows ?? []).map((t) => ({
        id: t.id,
        sessionId: t.session_id,
        name: t.name,
        color: t.color,
        totalScore: t.total_score,
      }));
    }

    res.status(201).json({
      session: {
        id: sessionRow.id,
        gamePin: sessionRow.game_pin,
        quizId: sessionRow.quiz_id,
        hostId: sessionRow.host_id,
        status: sessionRow.status,
        currentQuestionIndex: sessionRow.current_question_index,
        isLobbyLocked: sessionRow.is_lobby_locked,
        settings: sessionRow.settings,
        teams,
        history: sessionRow.history,
        createdAt: sessionRow.created_at,
        quiz: { id: quizRes.data.id, title: quizRes.data.title },
      },
    });
  })
);

// Host live state fetch
sessionsRouter.get(
  '/:id/host-state',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const state = await getHostState(
      String(req.params.id),
      req.user!.userId,
      req.user!.role
    );
    res.json({ state });
  })
);

// Full Post-Game Analytics Report (for Report Page & CSV Export)
sessionsRouter.get(
  '/:id/report',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const report = await getSessionReport(
      String(req.params.id),
      req.user!.userId,
      req.user!.role
    );
    res.json({ report });
  })
);

// Host game / timer / moderation actions
sessionsRouter.post(
  '/:id/host/:action',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const state = await runHostAction({
      sessionId: String(req.params.id),
      userId: req.user!.userId,
      role: req.user!.role,
      action: String(req.params.action),
      body: (req.body ?? {}) as Record<string, unknown>,
    });
    res.json({ state });
  })
);

// Get session details + history
sessionsRouter.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const supabase = getSupabase();
    const { data: session, error } = await supabase
      .from('game_sessions')
      .select('*')
      .eq('id', String(req.params.id))
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    if (session.host_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const [quizRes, participantsRes, teamsRes] = await Promise.all([
      supabase.from('quizzes').select('id, title').eq('id', session.quiz_id).maybeSingle(),
      supabase
        .from('participants')
        .select('*')
        .eq('session_id', session.id)
        .order('score', { ascending: false }),
      supabase.from('teams').select('*').eq('session_id', session.id),
    ]);

    res.json({
      session: {
        id: session.id,
        gamePin: session.game_pin,
        quizId: session.quiz_id,
        hostId: session.host_id,
        status: session.status,
        phase: session.phase,
        settings: session.settings,
        history: session.history,
        createdAt: session.created_at,
        startedAt: session.started_at,
        endedAt: session.ended_at,
        quiz: {
          id: session.quiz_id,
          title: quizRes.data?.title ?? 'Quiz',
        },
        teams: teamsRes.data ?? [],
        participants: participantsRes.data ?? [],
      },
    });
  })
);
