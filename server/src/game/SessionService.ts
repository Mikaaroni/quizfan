import crypto from 'node:crypto';
import {
  calculateScore,
  gameSettingsSchema,
  type AnswerStatsDTO,
  type ApprovalStatus,
  type ConnectionStatus,
  type GamePhase,
  type GameSettingsDTO,
  type GameStateSyncPayload,
  type LeaderboardEntryDTO,
  type OptionDistributionDTO,
  type ParticipantDTO,
  type PlayerQuestionDTO,
  type QuestionDTO,
  type SessionStatus,
  type TeamDTO,
  type TimerStateDTO,
} from '@quiz-platform/shared';
import { broadcastSessionEvent, getSupabase } from '../lib/supabase.js';
import { mapQuestionToDTO, type DbQuestionRow } from '../lib/mappers.js';
import { signParticipantToken } from '../lib/auth.js';

export interface DbSessionRow {
  id: string;
  game_pin: string;
  quiz_id: string;
  host_id: string;
  status: SessionStatus;
  phase: GamePhase;
  current_question_index: number;
  is_lobby_locked: boolean;
  is_review_mode: boolean;
  settings: Partial<GameSettingsDTO> | null;
  question_order: string[] | null;
  option_order_map: Record<string, string[]> | null;
  timer_enabled: boolean;
  timer_duration_ms: number;
  timer_remaining_ms: number;
  timer_is_running: boolean;
  timer_is_paused: boolean;
  timer_started_at: string | null;
  timer_ends_at: string | null;
  countdown_ends_at: string | null;
  history: Record<string, unknown> | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
}

interface DbTeamRow {
  id: string;
  session_id: string;
  name: string;
  color: string;
  total_score: number;
}

interface DbParticipantRow {
  id: string;
  session_id: string;
  team_id: string | null;
  nickname: string;
  avatar: string;
  reconnect_token: string;
  approval_status: ApprovalStatus;
  connection_status: ConnectionStatus;
  is_blocked: boolean;
  is_muted: boolean;
  is_disqualified: boolean;
  score: number;
  streak: number;
  last_delta: number;
  joined_at: string;
}

interface DbAnswerRow {
  id: string;
  session_id: string;
  participant_id: string;
  question_id: string;
  selected_option_ids: string[] | string;
  text_answer: string | null;
  is_correct: boolean;
  points_awarded: number;
  response_time_ms: number;
  submitted_at: string;
}

interface LoadedContext {
  session: DbSessionRow;
  quizTitle: string;
  settings: GameSettingsDTO;
  questions: QuestionDTO[];
  teams: DbTeamRow[];
  participants: DbParticipantRow[];
  currentAnswers: DbAnswerRow[];
}

function createHttpError(message: string, status = 400): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

function normalizeSettings(raw: Partial<GameSettingsDTO> | null | undefined): GameSettingsDTO {
  return gameSettingsSchema.parse(raw ?? {});
}

function parseSelectedOptionIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function orderQuestions(questions: QuestionDTO[], questionOrder: string[] | null): QuestionDTO[] {
  if (!questionOrder || questionOrder.length === 0) return questions;
  const byId = new Map(questions.map((q) => [q.id, q]));
  const ordered: QuestionDTO[] = [];
  for (const id of questionOrder) {
    const found = byId.get(id);
    if (found) {
      ordered.push(found);
      byId.delete(id);
    }
  }
  for (const leftover of byId.values()) {
    ordered.push(leftover);
  }
  return ordered;
}

function getOrderedOptions(
  q: QuestionDTO,
  settings: GameSettingsDTO,
  optionOrderMap: Record<string, string[]> | null
) {
  if (!settings.randomizeOptions || !optionOrderMap?.[q.id]) return q.options;
  const order = optionOrderMap[q.id];
  const byId = new Map(q.options.map((o) => [o.id, o]));
  const ordered = order.map((id) => byId.get(id)).filter((o): o is NonNullable<typeof o> => Boolean(o));
  for (const opt of q.options) {
    if (!order.includes(opt.id)) ordered.push(opt);
  }
  return ordered;
}

function toPlayerQuestion(
  q: QuestionDTO,
  settings: GameSettingsDTO,
  optionOrderMap: Record<string, string[]> | null
): PlayerQuestionDTO {
  return {
    id: q.id,
    orderIndex: q.orderIndex,
    type: q.type,
    title: q.title,
    mediaUrl: q.mediaUrl,
    mediaType: q.mediaType,
    timeLimitSec: q.timeLimitSec,
    points: q.points,
    options: getOrderedOptions(q, settings, optionOrderMap).map((o) => ({
      id: o.id,
      orderIndex: o.orderIndex,
      text: o.text,
      color: o.color,
    })),
  };
}

function buildTimerState(session: DbSessionRow): TimerStateDTO {
  const now = Date.now();
  const endsAtMs = session.timer_ends_at ? Date.parse(session.timer_ends_at) : null;
  const countdownEndsAtMs = session.countdown_ends_at
    ? Date.parse(session.countdown_ends_at)
    : null;

  const remainingMs =
    session.timer_is_running && !session.timer_is_paused && endsAtMs !== null
      ? Math.max(0, endsAtMs - now)
      : Math.max(0, session.timer_remaining_ms);

  return {
    enabled: session.timer_enabled,
    isRunning: session.timer_is_running,
    isPaused: session.timer_is_paused,
    durationMs: session.timer_duration_ms,
    remainingMs,
    endsAt: endsAtMs,
    countdownEndsAt: countdownEndsAtMs,
    serverNow: now,
  };
}

/**
 * Authoritatively advances COUNTDOWN -> QUESTION_ACTIVE and
 * QUESTION_ACTIVE -> QUESTION_ENDED / ANSWER_REVEALED based on server wall clock.
 */
async function reconcileSessionPhase(session: DbSessionRow): Promise<{
  session: DbSessionRow;
  transitioned: boolean;
}> {
  const supabase = getSupabase();
  const settings = normalizeSettings(session.settings);
  const now = Date.now();
  let current = session;
  let transitioned = false;

  // 1. COUNTDOWN -> QUESTION_ACTIVE
  if (current.phase === 'COUNTDOWN' && current.countdown_ends_at) {
    const countdownEndMs = Date.parse(current.countdown_ends_at);
    if (now >= countdownEndMs) {
      const startedAtIso = new Date(countdownEndMs).toISOString();
      const endsAtIso =
        current.timer_enabled && current.timer_duration_ms > 0
          ? new Date(countdownEndMs + current.timer_duration_ms).toISOString()
          : null;

      const patch = {
        phase: 'QUESTION_ACTIVE' as GamePhase,
        countdown_ends_at: null,
        timer_started_at: startedAtIso,
        timer_ends_at: endsAtIso,
        timer_is_running: current.timer_enabled && current.timer_duration_ms > 0,
        timer_is_paused: false,
        timer_remaining_ms: current.timer_enabled ? current.timer_duration_ms : 0,
      };

      const { data: updated, error } = await supabase
        .from('game_sessions')
        .update(patch)
        .eq('id', current.id)
        .eq('phase', 'COUNTDOWN')
        .select('*')
        .maybeSingle();

      if (!error && updated) {
        current = updated as DbSessionRow;
        transitioned = true;
      } else {
        const { data: fresh } = await supabase
          .from('game_sessions')
          .select('*')
          .eq('id', current.id)
          .single();
        if (fresh) current = fresh as DbSessionRow;
      }
    }
  }

  // 2. QUESTION_ACTIVE -> QUESTION_ENDED (or ANSWER_REVEALED if autoAdvance)
  if (
    current.phase === 'QUESTION_ACTIVE' &&
    current.timer_enabled &&
    current.timer_is_running &&
    !current.timer_is_paused &&
    current.timer_ends_at
  ) {
    const endsAtMs = Date.parse(current.timer_ends_at);
    if (now >= endsAtMs) {
      const nextPhase: GamePhase =
        settings.autoAdvance && settings.mode !== 'HOST_CONTROLLED'
          ? 'ANSWER_REVEALED'
          : 'QUESTION_ENDED';

      const { data: updated, error } = await supabase
        .from('game_sessions')
        .update({
          phase: nextPhase,
          timer_is_running: false,
          timer_is_paused: false,
          timer_remaining_ms: 0,
          timer_ends_at: null,
        })
        .eq('id', current.id)
        .eq('phase', 'QUESTION_ACTIVE')
        .select('*')
        .maybeSingle();

      if (!error && updated) {
        current = updated as DbSessionRow;
        transitioned = true;
      }
    }
  }

  if (transitioned) {
    await broadcastSessionEvent(current.id, { type: 'state_changed', version: Date.now() });
  }

  return { session: current, transitioned };
}

async function loadSessionContext(sessionId: string): Promise<LoadedContext | null> {
  const supabase = getSupabase();
  const { data: rawSession, error: sErr } = await supabase
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle();

  if (sErr) throw new Error(sErr.message);
  if (!rawSession) return null;

  const { session, transitioned } = await reconcileSessionPhase(rawSession as DbSessionRow);
  const settings = normalizeSettings(session.settings);

  const [quizRes, questionsRes, teamsRes, participantsRes] = await Promise.all([
    supabase.from('quizzes').select('id, title').eq('id', session.quiz_id).maybeSingle(),
    supabase
      .from('questions')
      .select('*, answer_options(*)')
      .eq('quiz_id', session.quiz_id)
      .order('order_index', { ascending: true }),
    supabase.from('teams').select('*').eq('session_id', session.id),
    supabase.from('participants').select('*').eq('session_id', session.id),
  ]);

  if (quizRes.error) throw new Error(quizRes.error.message);
  if (questionsRes.error) throw new Error(questionsRes.error.message);
  if (teamsRes.error) throw new Error(teamsRes.error.message);
  if (participantsRes.error) throw new Error(participantsRes.error.message);

  const mappedQuestions = (questionsRes.data ?? []).map((row) =>
    mapQuestionToDTO(row as DbQuestionRow)
  );
  const orderedQuestions = orderQuestions(mappedQuestions, session.question_order);
  const currentQ = orderedQuestions[session.current_question_index] ?? null;

  let currentAnswers: DbAnswerRow[] = [];
  if (currentQ) {
    const { data: ansRows, error: ansErr } = await supabase
      .from('participant_answers')
      .select('*')
      .eq('session_id', session.id)
      .eq('question_id', currentQ.id);
    if (ansErr) throw new Error(ansErr.message);
    currentAnswers = (ansRows ?? []) as DbAnswerRow[];
  }

  let participants = (participantsRes.data ?? []) as DbParticipantRow[];
  if (transitioned && session.phase === 'ANSWER_REVEALED' && currentQ) {
    await resetStreaksForUnanswered(session.id, participants, currentAnswers);
    const answeredIds = new Set(currentAnswers.map((a) => a.participant_id));
    participants = participants.map((p) =>
      p.approval_status === 'APPROVED' && !p.is_blocked && !p.is_disqualified && !answeredIds.has(p.id)
        ? { ...p, streak: 0, last_delta: 0 }
        : p
    );
  }

  return {
    session,
    quizTitle: quizRes.data?.title ?? 'Quiz',
    settings,
    questions: orderedQuestions,
    teams: (teamsRes.data ?? []) as DbTeamRow[],
    participants,
    currentAnswers,
  };
}

function buildRankedParticipants(
  participants: DbParticipantRow[],
  currentAnswers: DbAnswerRow[]
): ParticipantDTO[] {
  const answerByPid = new Map(currentAnswers.map((a) => [a.participant_id, a]));
  const approved = participants.filter(
    (p) => p.approval_status === 'APPROVED' && !p.is_blocked
  );
  approved.sort((a, b) => b.score - a.score || a.joined_at.localeCompare(b.joined_at));

  return approved.map((p, idx) => {
    const ans = answerByPid.get(p.id);
    return {
      id: p.id,
      sessionId: p.session_id,
      teamId: p.team_id,
      nickname: p.nickname,
      avatar: p.avatar,
      approvalStatus: p.approval_status,
      connectionStatus: p.connection_status,
      isBlocked: p.is_blocked,
      isMuted: p.is_muted,
      isDisqualified: p.is_disqualified,
      score: p.score,
      streak: p.streak,
      rank: idx + 1,
      hasAnsweredCurrent: Boolean(ans),
      lastAnswerCorrect: ans ? ans.is_correct : null,
      lastPointsAwarded: ans ? ans.points_awarded : 0,
      joinedAt: p.joined_at,
    };
  });
}

function buildAllParticipantsForHost(
  participants: DbParticipantRow[],
  currentAnswers: DbAnswerRow[]
): ParticipantDTO[] {
  const ranked = buildRankedParticipants(participants, currentAnswers);
  const rankById = new Map(ranked.map((r) => [r.id, r.rank]));
  const answerByPid = new Map(currentAnswers.map((a) => [a.participant_id, a]));

  return [...participants]
    .sort((a, b) => b.score - a.score || a.joined_at.localeCompare(b.joined_at))
    .map((p) => {
      const ans = answerByPid.get(p.id);
      return {
        id: p.id,
        sessionId: p.session_id,
        teamId: p.team_id,
        nickname: p.nickname,
        avatar: p.avatar,
        approvalStatus: p.approval_status,
        connectionStatus: p.connection_status,
        isBlocked: p.is_blocked,
        isMuted: p.is_muted,
        isDisqualified: p.is_disqualified,
        score: p.score,
        streak: p.streak,
        rank: rankById.get(p.id) ?? 0,
        hasAnsweredCurrent: Boolean(ans),
        lastAnswerCorrect: ans ? ans.is_correct : null,
        lastPointsAwarded: ans ? ans.points_awarded : 0,
        joinedAt: p.joined_at,
      };
    });
}

function buildLeaderboard(
  participants: DbParticipantRow[],
  currentAnswers: DbAnswerRow[],
  settings: GameSettingsDTO
): LeaderboardEntryDTO[] {
  const deltaByPid = new Map(participants.map((p) => [p.id, p.last_delta]));
  return buildRankedParticipants(participants, currentAnswers)
    .filter((p) => !p.isDisqualified)
    .map((p) => ({
      participantId: p.id,
      nickname: settings.showNicknames ? p.nickname : `Player #${p.rank}`,
      avatar: p.avatar,
      teamId: p.teamId,
      score: p.score,
      rank: p.rank,
      streak: p.streak,
      delta: deltaByPid.get(p.id) ?? 0,
    }));
}

function buildTeamLeaderboard(teams: DbTeamRow[], participants: DbParticipantRow[]): TeamDTO[] {
  const totals = new Map<string, { score: number; count: number }>();
  for (const t of teams) {
    totals.set(t.id, { score: 0, count: 0 });
  }
  for (const p of participants) {
    if (p.approval_status === 'APPROVED' && !p.is_blocked && !p.is_disqualified && p.team_id) {
      const entry = totals.get(p.team_id);
      if (entry) {
        entry.score += p.score;
        entry.count += 1;
      }
    }
  }
  return teams
    .map((t) => {
      const entry = totals.get(t.id) ?? { score: 0, count: 0 };
      return {
        id: t.id,
        name: t.name,
        color: t.color,
        totalScore: entry.score,
        memberCount: entry.count,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore);
}

function buildAnswerStats(
  q: QuestionDTO | null,
  participants: DbParticipantRow[],
  currentAnswers: DbAnswerRow[]
): AnswerStatsDTO | null {
  if (!q) return null;
  const activePlayers = participants.filter(
    (p) => p.approval_status === 'APPROVED' && !p.is_blocked && !p.is_disqualified
  );
  const participantMap = new Map(participants.map((p) => [p.id, p]));
  const totalParticipants = activePlayers.length;
  const answeredCount = currentAnswers.length;
  const unansweredCount = Math.max(0, totalParticipants - answeredCount);
  const correctCount = currentAnswers.filter((a) => a.is_correct).length;
  const incorrectCount = answeredCount - correctCount;

  const distribution: OptionDistributionDTO[] = q.options.map((opt) => {
    const count = currentAnswers.filter((a) =>
      parseSelectedOptionIds(a.selected_option_ids).includes(opt.id)
    ).length;
    const percentage = answeredCount > 0 ? Math.round((count / answeredCount) * 100) : 0;
    return {
      optionId: opt.id,
      text: opt.text,
      color: opt.color,
      count,
      percentage,
      isCorrect: opt.isCorrect,
    };
  });

  const shortAnswers =
    q.type === 'SHORT_ANSWER'
      ? currentAnswers.map((a) => ({
          participantId: a.participant_id,
          nickname: participantMap.get(a.participant_id)?.nickname ?? 'Player',
          textAnswer: a.text_answer ?? '',
          isCorrect: a.is_correct,
        }))
      : [];

  return {
    questionId: q.id,
    totalParticipants,
    answeredCount,
    unansweredCount,
    correctCount,
    incorrectCount,
    distribution,
    shortAnswers,
  };
}

function withOrderedOptions(
  q: QuestionDTO | null,
  settings: GameSettingsDTO,
  optionOrderMap: Record<string, string[]> | null
): QuestionDTO | null {
  if (!q) return null;
  return {
    ...q,
    options: getOrderedOptions(q, settings, optionOrderMap),
  };
}

function buildHostStatePayload(ctx: LoadedContext): GameStateSyncPayload {
  const rawQ = ctx.questions[ctx.session.current_question_index] ?? null;
  const q = withOrderedOptions(rawQ, ctx.settings, ctx.session.option_order_map);
  const teamLeaderboard = buildTeamLeaderboard(ctx.teams, ctx.participants);
  return {
    sessionId: ctx.session.id,
    gamePin: ctx.session.game_pin,
    quizTitle: ctx.quizTitle,
    phase: ctx.session.phase,
    status: ctx.session.status,
    isLobbyLocked: ctx.session.is_lobby_locked,
    isReviewMode: ctx.session.is_review_mode,
    currentQuestionIndex: ctx.session.current_question_index,
    totalQuestions: ctx.questions.length,
    settings: ctx.settings,
    timer: buildTimerState(ctx.session),
    teams: teamLeaderboard,
    hostQuestion: q,
    participants: buildAllParticipantsForHost(ctx.participants, ctx.currentAnswers),
    answerStats: buildAnswerStats(q, ctx.participants, ctx.currentAnswers),
    leaderboard: buildLeaderboard(ctx.participants, ctx.currentAnswers, ctx.settings),
    teamLeaderboard,
  };
}

function buildPlayerStatePayload(
  ctx: LoadedContext,
  participantId: string
): GameStateSyncPayload {
  const rawQ = ctx.questions[ctx.session.current_question_index] ?? null;
  const q = withOrderedOptions(rawQ, ctx.settings, ctx.session.option_order_map);
  const selfRaw = ctx.participants.find((p) => p.id === participantId) ?? null;
  const ranked = buildRankedParticipants(ctx.participants, ctx.currentAnswers);
  const ans = ctx.currentAnswers.find((a) => a.participant_id === participantId);

  const self: ParticipantDTO | null =
    ranked.find((r) => r.id === participantId) ??
    (selfRaw
      ? {
          id: selfRaw.id,
          sessionId: selfRaw.session_id,
          teamId: selfRaw.team_id,
          nickname: selfRaw.nickname,
          avatar: selfRaw.avatar,
          approvalStatus: selfRaw.approval_status,
          connectionStatus: selfRaw.connection_status,
          isBlocked: selfRaw.is_blocked,
          isMuted: selfRaw.is_muted,
          isDisqualified: selfRaw.is_disqualified,
          score: selfRaw.score,
          streak: selfRaw.streak,
          rank: 0,
          hasAnsweredCurrent: Boolean(ans),
          lastAnswerCorrect: ans ? ans.is_correct : null,
          lastPointsAwarded: ans ? ans.points_awarded : 0,
          joinedAt: selfRaw.joined_at,
        }
      : null);

  const canReveal =
    ctx.session.phase === 'ANSWER_REVEALED' ||
    ctx.session.phase === 'LEADERBOARD' ||
    ctx.session.phase === 'FINISHED' ||
    (ctx.session.is_review_mode && ctx.settings.allowAnswerReview);

  const selfResult =
    canReveal && q
      ? {
          isCorrect: ans?.is_correct ?? false,
          pointsAwarded: ans?.points_awarded ?? 0,
          explanation: ctx.settings.allowAnswerReview ? q.explanation : null,
          correctOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id),
          acceptedAnswers: q.acceptedAnswers,
        }
      : null;

  const showBoard =
    ctx.session.phase === 'ANSWER_REVEALED' ||
    ctx.session.phase === 'LEADERBOARD' ||
    ctx.session.phase === 'FINISHED';
  const teamLeaderboard = buildTeamLeaderboard(ctx.teams, ctx.participants);

  const lobbyPlayers =
    ctx.session.phase === 'LOBBY'
      ? ctx.participants
          .filter((p) => p.approval_status === 'APPROVED' && !p.is_blocked)
          .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
          .map((p, idx) => ({
            id: p.id,
            nickname: ctx.settings.showNicknames ? p.nickname : `Player #${idx + 1}`,
            avatar: p.avatar,
            teamId: p.team_id,
          }))
      : undefined;

  return {
    sessionId: ctx.session.id,
    gamePin: ctx.session.game_pin,
    quizTitle: ctx.quizTitle,
    phase: ctx.session.phase,
    status: ctx.session.status,
    isLobbyLocked: ctx.session.is_lobby_locked,
    isReviewMode: ctx.session.is_review_mode,
    currentQuestionIndex: ctx.session.current_question_index,
    totalQuestions: ctx.questions.length,
    settings: ctx.settings,
    timer: buildTimerState(ctx.session),
    teams: teamLeaderboard,
    playerQuestion:
      q && ctx.session.phase !== 'LOBBY' && ctx.session.phase !== 'FINISHED'
        ? toPlayerQuestion(q, ctx.settings, ctx.session.option_order_map)
        : null,
    revealedQuestion: canReveal ? q : null,
    self,
    selfAnswered: Boolean(ans),
    selfResult,
    answerStats:
      ctx.session.phase === 'ANSWER_REVEALED'
        ? buildAnswerStats(q, ctx.participants, ctx.currentAnswers)
        : undefined,
    lobbyPlayers,
    leaderboard:
      showBoard && ctx.settings.mode !== 'PRACTICE'
        ? buildLeaderboard(ctx.participants, ctx.currentAnswers, ctx.settings)
        : undefined,
    teamLeaderboard: showBoard && ctx.settings.mode === 'TEAM' ? teamLeaderboard : undefined,
  };
}

function computeQuestionTimerConfig(q: QuestionDTO, settings: GameSettingsDTO) {
  const sec =
    q.timeLimitSec !== null && q.timeLimitSec !== undefined
      ? q.timeLimitSec
      : settings.defaultDurationSec;
  if (sec <= 0 || (settings.defaultDurationSec === 0 && q.timeLimitSec === null)) {
    return { enabled: false, durationMs: 0 };
  }
  return { enabled: true, durationMs: sec * 1000 };
}

async function recomputeParticipantStreak(sessionId: string, participantId: string): Promise<number> {
  const supabase = getSupabase();
  const { data: answers } = await supabase
    .from('participant_answers')
    .select('is_correct, submitted_at')
    .eq('session_id', sessionId)
    .eq('participant_id', participantId)
    .order('submitted_at', { ascending: true });

  let streak = 0;
  for (const ans of answers ?? []) {
    streak = ans.is_correct ? streak + 1 : 0;
  }
  return streak;
}

async function rollbackQuestionScores(sessionId: string, questionId: string): Promise<void> {
  const supabase = getSupabase();
  const { data: prevAnswers, error } = await supabase
    .from('participant_answers')
    .select('id, participant_id, points_awarded')
    .eq('session_id', sessionId)
    .eq('question_id', questionId);

  if (error) throw new Error(error.message);
  const rows = prevAnswers ?? [];
  if (rows.length === 0) return;

  const { error: delErr } = await supabase
    .from('participant_answers')
    .delete()
    .eq('session_id', sessionId)
    .eq('question_id', questionId);
  if (delErr) throw new Error(delErr.message);

  const affectedIds = [...new Set(rows.map((r) => r.participant_id))];
  const { data: pRows } = await supabase
    .from('participants')
    .select('id, score')
    .in('id', affectedIds);

  const deductedByPid = new Map<string, number>();
  for (const r of rows) {
    deductedByPid.set(r.participant_id, (deductedByPid.get(r.participant_id) ?? 0) + r.points_awarded);
  }

  await Promise.all(
    (pRows ?? []).map(async (p) => {
      const nextScore = Math.max(0, p.score - (deductedByPid.get(p.id) ?? 0));
      const nextStreak = await recomputeParticipantStreak(sessionId, p.id);
      await supabase
        .from('participants')
        .update({ score: nextScore, streak: nextStreak, last_delta: 0 })
        .eq('id', p.id);
    })
  );
}

async function resetStreaksForUnanswered(
  sessionId: string,
  participants: DbParticipantRow[],
  currentAnswers: DbAnswerRow[]
): Promise<void> {
  const answeredIds = new Set(currentAnswers.map((a) => a.participant_id));
  const missedIds = participants
    .filter(
      (p) =>
        p.approval_status === 'APPROVED' &&
        !p.is_blocked &&
        !p.is_disqualified &&
        !answeredIds.has(p.id) &&
        (p.streak > 0 || p.last_delta !== 0)
    )
    .map((p) => p.id);

  if (missedIds.length === 0) return;
  const supabase = getSupabase();
  await supabase
    .from('participants')
    .update({ streak: 0, last_delta: 0 })
    .eq('session_id', sessionId)
    .in('id', missedIds);
}

async function beginQuestion(
  ctx: LoadedContext,
  index: number,
  options: { rerun?: boolean; questionOrder?: string[]; optionOrderMap?: Record<string, string[]>; status?: SessionStatus; startedAt?: string } = {}
): Promise<GameStateSyncPayload> {
  const questions = options.questionOrder
    ? orderQuestions(ctx.questions, options.questionOrder)
    : ctx.questions;
  const q = questions[index];
  if (!q) throw createHttpError('Question index out of bounds', 400);

  const timerCfg = computeQuestionTimerConfig(q, ctx.settings);
  const countdownMs = options.rerun ? 500 : 1500;
  const countdownEndsAt = new Date(Date.now() + countdownMs).toISOString();

  const supabase = getSupabase();
  const patch: Record<string, unknown> = {
    phase: 'COUNTDOWN',
    current_question_index: index,
    is_review_mode: false,
    timer_enabled: timerCfg.enabled,
    timer_duration_ms: timerCfg.durationMs,
    timer_remaining_ms: timerCfg.durationMs,
    timer_is_running: false,
    timer_is_paused: false,
    timer_started_at: null,
    timer_ends_at: null,
    countdown_ends_at: countdownEndsAt,
  };
  if (options.status) patch.status = options.status;
  if (options.startedAt) patch.started_at = options.startedAt;
  if (options.questionOrder) patch.question_order = options.questionOrder;
  if (options.optionOrderMap) patch.option_order_map = options.optionOrderMap;

  const { error } = await supabase
    .from('game_sessions')
    .update(patch)
    .eq('id', ctx.session.id);

  if (error) throw new Error(error.message);

  // Reset per-question delta display
  await supabase.from('participants').update({ last_delta: 0 }).eq('session_id', ctx.session.id);

  await broadcastSessionEvent(ctx.session.id, { type: 'state_changed', version: Date.now() });
  const fresh = await loadSessionContext(ctx.session.id);
  return buildHostStatePayload(fresh!);
}

// ============================================================================
// PUBLIC SERVICE METHODS
// ============================================================================

export async function getHostState(
  sessionId: string,
  userId: string,
  role: string
): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(sessionId);
  if (!ctx) throw createHttpError('Game session not found', 404);
  if (ctx.session.host_id !== userId && role !== 'ADMIN') {
    throw createHttpError('Forbidden', 403);
  }
  return buildHostStatePayload(ctx);
}

export async function getPlayerState(
  sessionId: string,
  participantId: string
): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(sessionId);
  if (!ctx) throw createHttpError('Session no longer exists', 404);

  const participant = ctx.participants.find((p) => p.id === participantId);
  if (!participant) throw createHttpError('Participant not found in session', 404);
  if (participant.is_blocked) throw createHttpError('You have been blocked from this session', 403);
  if (participant.approval_status === 'REJECTED') {
    throw createHttpError('Your join request was rejected', 403);
  }

  return buildPlayerStatePayload(ctx, participantId);
}

export async function joinPlayer(params: {
  gamePin: string;
  nickname: string;
  avatar: string;
  teamId?: string;
}): Promise<{ participantToken: string; sessionId: string; state: GameStateSyncPayload }> {
  const supabase = getSupabase();
  const { data: sessRow, error: sErr } = await supabase
    .from('game_sessions')
    .select('id')
    .eq('game_pin', params.gamePin.trim())
    .maybeSingle();

  if (sErr) throw new Error(sErr.message);
  if (!sessRow) throw createHttpError('Invalid Game PIN', 404);

  const ctx = await loadSessionContext(sessRow.id);
  if (!ctx) throw createHttpError('Invalid Game PIN', 404);

  if (ctx.session.is_lobby_locked) {
    throw createHttpError('Lobby is locked by the Host', 403);
  }
  if (ctx.session.status === 'FINISHED' || ctx.session.status === 'CANCELLED') {
    throw createHttpError('This game session has already ended', 400);
  }
  if (ctx.session.status !== 'LOBBY' && !ctx.settings.allowLateJoin) {
    throw createHttpError('Late joining is disabled for this session', 403);
  }

  const activeCount = ctx.participants.filter((p) => !p.is_blocked).length;
  if (activeCount >= ctx.settings.maxParticipants) {
    throw createHttpError('Session has reached maximum participant capacity', 400);
  }

  const normalized = params.nickname.trim().toLowerCase();
  for (const existing of ctx.participants) {
    if (existing.nickname.toLowerCase() === normalized) {
      if (existing.is_blocked) {
        throw createHttpError('You have been blocked from this session', 403);
      }
      throw createHttpError('Nickname is already taken in this session', 409);
    }
  }

  let assignedTeamId: string | null = null;
  if (ctx.settings.mode === 'TEAM' && ctx.teams.length > 0) {
    if (params.teamId && ctx.teams.some((t) => t.id === params.teamId)) {
      assignedTeamId = params.teamId;
    } else {
      const counts = new Map<string, number>(ctx.teams.map((t) => [t.id, 0]));
      for (const p of ctx.participants) {
        if (p.team_id && counts.has(p.team_id)) {
          counts.set(p.team_id, counts.get(p.team_id)! + 1);
        }
      }
      assignedTeamId = [...counts.entries()].sort((a, b) => a[1] - b[1])[0][0];
    }
  }

  const approvalStatus: ApprovalStatus = ctx.settings.requireApproval ? 'PENDING' : 'APPROVED';
  const reconnectToken = crypto.randomUUID();

  const { data: created, error: insErr } = await supabase
    .from('participants')
    .insert({
      session_id: ctx.session.id,
      team_id: assignedTeamId,
      nickname: params.nickname.trim(),
      avatar: params.avatar,
      reconnect_token: reconnectToken,
      approval_status: approvalStatus,
      connection_status: 'CONNECTED',
      is_blocked: false,
      is_muted: false,
      is_disqualified: false,
      score: 0,
      streak: 0,
      last_delta: 0,
    })
    .select('*')
    .single();

  if (insErr) {
    if (insErr.code === '23505') {
      throw createHttpError('Nickname is already taken in this session', 409);
    }
    throw new Error(insErr.message);
  }

  const participantToken = signParticipantToken({
    participantId: created.id,
    sessionId: ctx.session.id,
  });

  await broadcastSessionEvent(ctx.session.id, {
    type: 'participants_changed',
    version: Date.now(),
  });

  const fresh = await loadSessionContext(ctx.session.id);
  return {
    participantToken,
    sessionId: ctx.session.id,
    state: buildPlayerStatePayload(fresh!, created.id),
  };
}

export async function selectPlayerTeam(
  sessionId: string,
  participantId: string,
  teamId: string
): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(sessionId);
  if (!ctx) throw createHttpError('Session not found', 404);
  if (ctx.session.status !== 'LOBBY') {
    throw createHttpError('Team switching is only available in the lobby', 400);
  }
  if (!ctx.teams.some((t) => t.id === teamId)) {
    throw createHttpError('Invalid team', 400);
  }

  const supabase = getSupabase();
  const { error } = await supabase
    .from('participants')
    .update({ team_id: teamId })
    .eq('id', participantId)
    .eq('session_id', sessionId);
  if (error) throw new Error(error.message);

  await broadcastSessionEvent(sessionId, { type: 'participants_changed', version: Date.now() });
  const fresh = await loadSessionContext(sessionId);
  return buildPlayerStatePayload(fresh!, participantId);
}

export async function updatePlayerAvatar(
  sessionId: string,
  participantId: string,
  avatar: string
): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(sessionId);
  if (!ctx) throw createHttpError('Session not found', 404);
  if (ctx.session.status !== 'LOBBY') {
    throw createHttpError('Avatar changes are only available in the lobby', 400);
  }
  const cleanAvatar = avatar.trim();
  if (!cleanAvatar || cleanAvatar.length > 32) {
    throw createHttpError('Invalid avatar', 400);
  }

  const supabase = getSupabase();
  const { error } = await supabase
    .from('participants')
    .update({ avatar: cleanAvatar })
    .eq('id', participantId)
    .eq('session_id', sessionId);
  if (error) throw new Error(error.message);

  await broadcastSessionEvent(sessionId, { type: 'participants_changed', version: Date.now() });
  const fresh = await loadSessionContext(sessionId);
  return buildPlayerStatePayload(fresh!, participantId);
}

export async function submitPlayerAnswer(params: {
  sessionId: string;
  participantId: string;
  questionId: string;
  selectedOptionIds: string[];
  textAnswer?: string;
}): Promise<{ accepted: boolean; state: GameStateSyncPayload }> {
  const ctx = await loadSessionContext(params.sessionId);
  if (!ctx) throw createHttpError('Session not found', 404);

  if (ctx.session.phase !== 'QUESTION_ACTIVE' || ctx.session.is_review_mode) {
    throw createHttpError('Question is not currently accepting answers', 400);
  }

  const p = ctx.participants.find((item) => item.id === params.participantId);
  if (!p) throw createHttpError('Participant not found', 404);
  if (p.approval_status !== 'APPROVED' || p.is_blocked) {
    throw createHttpError('Not authorized to answer', 403);
  }
  if (p.is_disqualified) {
    throw createHttpError('You have been disqualified', 403);
  }

  const q = ctx.questions[ctx.session.current_question_index];
  if (!q || q.id !== params.questionId) {
    throw createHttpError('Question mismatch', 400);
  }

  const now = Date.now();
  if (ctx.session.timer_enabled && ctx.session.timer_ends_at) {
    const endsAtMs = Date.parse(ctx.session.timer_ends_at);
    if (now > endsAtMs + 400) {
      throw createHttpError('Time has expired for this question', 400);
    }
  }

  const startedAtMs = ctx.session.timer_started_at ? Date.parse(ctx.session.timer_started_at) : now;
  const responseTimeMs =
    ctx.session.timer_enabled && ctx.session.timer_ends_at && ctx.session.timer_duration_ms > 0
      ? Math.max(
          0,
          ctx.session.timer_duration_ms - Math.max(0, Date.parse(ctx.session.timer_ends_at) - now)
        )
      : Math.max(0, now - startedAtMs);

  let isCorrect = false;
  if (q.type === 'SHORT_ANSWER') {
    const submitted = (params.textAnswer ?? '').trim().toLowerCase();
    isCorrect =
      submitted.length > 0 &&
      q.acceptedAnswers.some((ans) => ans.trim().toLowerCase() === submitted);
  } else if (q.type === 'MCQ_MULTI') {
    const correctIds = new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id));
    const selectedSet = new Set(params.selectedOptionIds);
    isCorrect =
      correctIds.size > 0 &&
      selectedSet.size === correctIds.size &&
      [...correctIds].every((id) => selectedSet.has(id));
  } else {
    const selectedId = params.selectedOptionIds[0];
    isCorrect = Boolean(selectedId && q.options.some((o) => o.id === selectedId && o.isCorrect));
  }

  const basePoints = q.points ?? ctx.settings.defaultPoints;
  const pointsAwarded = calculateScore({
    basePoints,
    isCorrect,
    speedScoring: ctx.settings.speedScoring,
    timeLimitMs: ctx.session.timer_enabled ? ctx.session.timer_duration_ms : null,
    responseTimeMs,
    streak: p.streak,
  });

  const supabase = getSupabase();
  const { error: insErr } = await supabase.from('participant_answers').insert({
    session_id: ctx.session.id,
    participant_id: p.id,
    question_id: q.id,
    selected_option_ids: params.selectedOptionIds,
    text_answer: params.textAnswer?.trim() ?? null,
    is_correct: isCorrect,
    points_awarded: pointsAwarded,
    response_time_ms: responseTimeMs,
  });

  if (insErr) {
    if (insErr.code === '23505') {
      throw createHttpError('Duplicate answer submission is not allowed', 409);
    }
    throw new Error(insErr.message);
  }

  const nextStreak = isCorrect ? p.streak + 1 : 0;
  const nextScore = p.score + pointsAwarded;

  await supabase
    .from('participants')
    .update({
      score: nextScore,
      streak: nextStreak,
      last_delta: pointsAwarded,
    })
    .eq('id', p.id);

  // Check if all approved, active, non-disqualified participants have now answered
  const eligible = ctx.participants.filter(
    (item) =>
      item.approval_status === 'APPROVED' && !item.is_blocked && !item.is_disqualified
  );
  const answeredSet = new Set(ctx.currentAnswers.map((a) => a.participant_id));
  answeredSet.add(p.id);

  const allAnswered = eligible.length > 0 && eligible.every((item) => answeredSet.has(item.id));
  if (allAnswered) {
    const nextPhase: GamePhase =
      ctx.settings.autoAdvance && ctx.settings.mode !== 'HOST_CONTROLLED'
        ? 'ANSWER_REVEALED'
        : 'QUESTION_ENDED';

    await supabase
      .from('game_sessions')
      .update({
        phase: nextPhase,
        timer_is_running: false,
        timer_is_paused: false,
        timer_remaining_ms: 0,
        timer_ends_at: null,
      })
      .eq('id', ctx.session.id);

    await broadcastSessionEvent(ctx.session.id, { type: 'state_changed', version: Date.now() });
  } else {
    await broadcastSessionEvent(ctx.session.id, { type: 'answer_submitted', version: Date.now() });
  }

  const fresh = await loadSessionContext(ctx.session.id);
  return {
    accepted: true,
    state: buildPlayerStatePayload(fresh!, p.id),
  };
}

// ============================================================================
// HOST ACTIONS DISPATCHER
// ============================================================================

export async function runHostAction(params: {
  sessionId: string;
  userId: string;
  role: string;
  action: string;
  body: Record<string, unknown>;
}): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(params.sessionId);
  if (!ctx) throw createHttpError('Game session not found', 404);
  if (ctx.session.host_id !== params.userId && params.role !== 'ADMIN') {
    throw createHttpError('Forbidden: Not the Host of this session', 403);
  }

  const supabase = getSupabase();
  const { session, settings } = ctx;
  const body = params.body ?? {};

  const reloadAndReturn = async (broadcastState = true): Promise<GameStateSyncPayload> => {
    if (broadcastState) {
      await broadcastSessionEvent(session.id, { type: 'state_changed', version: Date.now() });
    }
    const fresh = await loadSessionContext(session.id);
    return buildHostStatePayload(fresh!);
  };

  switch (params.action) {
    case 'start_game': {
      if (ctx.questions.length === 0) throw createHttpError('Quiz has no questions', 400);
      const orderedIds = settings.randomizeQuestions
        ? shuffleArray(ctx.questions.map((q) => q.id))
        : ctx.questions.map((q) => q.id);

      const optionOrderMap: Record<string, string[]> = {};
      if (settings.randomizeOptions) {
        for (const q of ctx.questions) {
          optionOrderMap[q.id] = shuffleArray(q.options.map((o) => o.id));
        }
      }

      return beginQuestion(ctx, 0, {
        status: 'ACTIVE',
        startedAt: new Date().toISOString(),
        questionOrder: orderedIds,
        optionOrderMap,
      });
    }

    case 'pause_game': {
      if (session.phase !== 'QUESTION_ACTIVE') return buildHostStatePayload(ctx);
      const remainingMs =
        session.timer_enabled && session.timer_ends_at
          ? Math.max(0, Date.parse(session.timer_ends_at) - Date.now())
          : session.timer_remaining_ms;

      await supabase
        .from('game_sessions')
        .update({
          phase: 'PAUSED',
          status: 'PAUSED',
          timer_is_paused: true,
          timer_remaining_ms: remainingMs,
          timer_ends_at: null,
        })
        .eq('id', session.id);

      return reloadAndReturn(true);
    }

    case 'resume_game': {
      if (session.phase !== 'PAUSED') return buildHostStatePayload(ctx);
      const endsAtIso =
        session.timer_enabled && session.timer_remaining_ms > 0
          ? new Date(Date.now() + session.timer_remaining_ms).toISOString()
          : null;

      await supabase
        .from('game_sessions')
        .update({
          phase: 'QUESTION_ACTIVE',
          status: 'ACTIVE',
          timer_is_paused: false,
          timer_is_running: session.timer_enabled && session.timer_remaining_ms > 0,
          timer_ends_at: endsAtIso,
        })
        .eq('id', session.id);

      return reloadAndReturn(true);
    }

    case 'next_question': {
      // Respect showLeaderboardEachQ when advancing from ANSWER_REVEALED
      if (
        session.phase === 'ANSWER_REVEALED' &&
        settings.showLeaderboardEachQ &&
        settings.mode !== 'PRACTICE' &&
        session.current_question_index + 1 < ctx.questions.length
      ) {
        await supabase
          .from('game_sessions')
          .update({
            phase: 'LEADERBOARD',
            timer_is_running: false,
            timer_is_paused: false,
            timer_ends_at: null,
          })
          .eq('id', session.id);
        return reloadAndReturn(true);
      }

      if (session.current_question_index + 1 >= ctx.questions.length) {
        return runHostAction({ ...params, action: 'end_game', body: {} });
      }
      return beginQuestion(ctx, session.current_question_index + 1);
    }

    case 'prev_question': {
      if (session.current_question_index <= 0) return buildHostStatePayload(ctx);
      const prevIdx = session.current_question_index - 1;
      const rerun = Boolean(body.rerun);
      if (rerun) {
        const prevQ = ctx.questions[prevIdx];
        if (prevQ) await rollbackQuestionScores(session.id, prevQ.id);
        return beginQuestion(ctx, prevIdx, { rerun: true });
      }

      await supabase
        .from('game_sessions')
        .update({
          current_question_index: prevIdx,
          is_review_mode: true,
          phase: 'ANSWER_REVEALED',
          timer_is_running: false,
          timer_is_paused: false,
          timer_ends_at: null,
          countdown_ends_at: null,
        })
        .eq('id', session.id);

      return reloadAndReturn(true);
    }

    case 'skip_question': {
      if (session.current_question_index + 1 >= ctx.questions.length) {
        return runHostAction({ ...params, action: 'end_game', body: {} });
      }
      return beginQuestion(ctx, session.current_question_index + 1);
    }

    case 'restart_question': {
      const currentQ = ctx.questions[session.current_question_index];
      if (!currentQ) return buildHostStatePayload(ctx);
      await rollbackQuestionScores(session.id, currentQ.id);
      return beginQuestion(ctx, session.current_question_index, { rerun: true });
    }

    case 'reveal_answer': {
      await resetStreaksForUnanswered(session.id, ctx.participants, ctx.currentAnswers);
      await supabase
        .from('game_sessions')
        .update({
          phase: 'ANSWER_REVEALED',
          status: session.status === 'PAUSED' ? 'ACTIVE' : session.status,
          timer_is_running: false,
          timer_is_paused: false,
          timer_ends_at: null,
          countdown_ends_at: null,
        })
        .eq('id', session.id);
      return reloadAndReturn(true);
    }

    case 'show_leaderboard': {
      await supabase
        .from('game_sessions')
        .update({
          phase: 'LEADERBOARD',
          timer_is_running: false,
          timer_is_paused: false,
          timer_ends_at: null,
          countdown_ends_at: null,
        })
        .eq('id', session.id);
      return reloadAndReturn(true);
    }

    case 'end_game': {
      const leaderboard = buildLeaderboard(ctx.participants, ctx.currentAnswers, settings);
      const teamLeaderboard = buildTeamLeaderboard(ctx.teams, ctx.participants);

      const { data: allAnswers } = await supabase
        .from('participant_answers')
        .select('is_correct')
        .eq('session_id', session.id);

      const totalAns = (allAnswers ?? []).length;
      const correctTotal = (allAnswers ?? []).filter((a) => a.is_correct).length;
      const avgAccuracy = totalAns > 0 ? Math.round((correctTotal / totalAns) * 100) : 0;
      const completedAt = new Date().toISOString();

      await Promise.all([
        supabase
          .from('game_sessions')
          .update({
            status: 'FINISHED',
            phase: 'FINISHED',
            ended_at: completedAt,
            timer_is_running: false,
            timer_is_paused: false,
            timer_ends_at: null,
            countdown_ends_at: null,
            history: {
              totalParticipants: leaderboard.length,
              totalQuestions: ctx.questions.length,
              averageAccuracy: avgAccuracy,
              finalStandings: leaderboard,
              completedAt,
            },
          })
          .eq('id', session.id),
        // Persist final team total_score values
        ...teamLeaderboard.map((t) =>
          supabase.from('teams').update({ total_score: t.totalScore }).eq('id', t.id)
        ),
      ]);

      return reloadAndReturn(true);
    }

    // --- TIMER CONTROLS ---
    case 'timer_pause': {
      if (!session.timer_enabled || !session.timer_is_running || session.timer_is_paused) {
        return buildHostStatePayload(ctx);
      }
      const remainingMs = session.timer_ends_at
        ? Math.max(0, Date.parse(session.timer_ends_at) - Date.now())
        : session.timer_remaining_ms;

      const { data: updated } = await supabase
        .from('game_sessions')
        .update({
          timer_is_paused: true,
          timer_remaining_ms: remainingMs,
          timer_ends_at: null,
        })
        .eq('id', session.id)
        .select('*')
        .single();

      if (updated) {
        await broadcastSessionEvent(session.id, {
          type: 'timer_sync',
          timer: buildTimerState(updated as DbSessionRow),
        });
      }
      return reloadAndReturn(false);
    }

    case 'timer_resume': {
      if (!session.timer_enabled || !session.timer_is_paused) return buildHostStatePayload(ctx);
      const endsAtIso = new Date(Date.now() + session.timer_remaining_ms).toISOString();

      const { data: updated } = await supabase
        .from('game_sessions')
        .update({
          timer_is_paused: false,
          timer_is_running: true,
          timer_ends_at: endsAtIso,
        })
        .eq('id', session.id)
        .select('*')
        .single();

      if (updated) {
        await broadcastSessionEvent(session.id, {
          type: 'timer_sync',
          timer: buildTimerState(updated as DbSessionRow),
        });
      }
      return reloadAndReturn(false);
    }

    case 'timer_add': {
      const seconds = Number(body.seconds ?? 0);
      if (!session.timer_enabled || seconds <= 0) return buildHostStatePayload(ctx);
      const addMs = Math.round(seconds * 1000);
      const nextDurationMs = session.timer_duration_ms + addMs;

      let nextRemaining = session.timer_remaining_ms + addMs;
      let nextEndsAt = session.timer_ends_at;

      if (session.timer_is_running && !session.timer_is_paused && session.timer_ends_at) {
        const endsMs = Date.parse(session.timer_ends_at) + addMs;
        nextEndsAt = new Date(endsMs).toISOString();
        nextRemaining = Math.max(0, endsMs - Date.now());
      }

      const { data: updated } = await supabase
        .from('game_sessions')
        .update({
          timer_duration_ms: nextDurationMs,
          timer_remaining_ms: nextRemaining,
          timer_ends_at: nextEndsAt,
        })
        .eq('id', session.id)
        .select('*')
        .single();

      if (updated) {
        await broadcastSessionEvent(session.id, {
          type: 'timer_sync',
          timer: buildTimerState(updated as DbSessionRow),
        });
      }
      return reloadAndReturn(false);
    }

    case 'timer_reduce': {
      const seconds = Number(body.seconds ?? 0);
      if (!session.timer_enabled || seconds <= 0) return buildHostStatePayload(ctx);
      const subMs = Math.round(seconds * 1000);

      let nextRemaining = Math.max(1000, session.timer_remaining_ms - subMs);
      let nextEndsAt = session.timer_ends_at;

      if (session.timer_is_running && !session.timer_is_paused && session.timer_ends_at) {
        nextRemaining = Math.max(1000, Date.parse(session.timer_ends_at) - Date.now() - subMs);
        nextEndsAt = new Date(Date.now() + nextRemaining).toISOString();
      }

      const { data: updated } = await supabase
        .from('game_sessions')
        .update({
          timer_remaining_ms: nextRemaining,
          timer_ends_at: nextEndsAt,
        })
        .eq('id', session.id)
        .select('*')
        .single();

      if (updated) {
        await broadcastSessionEvent(session.id, {
          type: 'timer_sync',
          timer: buildTimerState(updated as DbSessionRow),
        });
      }
      return reloadAndReturn(false);
    }

    case 'timer_set': {
      const seconds = Number(body.seconds ?? 0);
      if (seconds <= 0) {
        return runHostAction({ ...params, action: 'timer_disable', body: {} });
      }
      const durationMs = Math.round(seconds * 1000);
      const isRunning = session.phase === 'QUESTION_ACTIVE';
      const endsAtIso = isRunning ? new Date(Date.now() + durationMs).toISOString() : null;

      const { data: updated } = await supabase
        .from('game_sessions')
        .update({
          timer_enabled: true,
          timer_duration_ms: durationMs,
          timer_remaining_ms: durationMs,
          timer_is_running: isRunning,
          timer_is_paused: false,
          timer_ends_at: endsAtIso,
        })
        .eq('id', session.id)
        .select('*')
        .single();

      if (updated) {
        await broadcastSessionEvent(session.id, {
          type: 'timer_sync',
          timer: buildTimerState(updated as DbSessionRow),
        });
      }
      return reloadAndReturn(false);
    }

    case 'timer_end_now': {
      if (session.phase !== 'QUESTION_ACTIVE' && session.phase !== 'PAUSED') {
        return buildHostStatePayload(ctx);
      }
      const nextPhase: GamePhase =
        settings.autoAdvance && settings.mode !== 'HOST_CONTROLLED'
          ? 'ANSWER_REVEALED'
          : 'QUESTION_ENDED';

      if (nextPhase === 'ANSWER_REVEALED') {
        await resetStreaksForUnanswered(session.id, ctx.participants, ctx.currentAnswers);
      }
      await supabase
        .from('game_sessions')
        .update({
          phase: nextPhase,
          status: session.status === 'PAUSED' ? 'ACTIVE' : session.status,
          timer_is_running: false,
          timer_is_paused: false,
          timer_remaining_ms: 0,
          timer_ends_at: null,
        })
        .eq('id', session.id);

      return reloadAndReturn(true);
    }

    case 'timer_disable': {
      const { data: updated } = await supabase
        .from('game_sessions')
        .update({
          timer_enabled: false,
          timer_is_running: false,
          timer_is_paused: false,
          timer_duration_ms: 0,
          timer_remaining_ms: 0,
          timer_ends_at: null,
        })
        .eq('id', session.id)
        .select('*')
        .single();

      if (updated) {
        await broadcastSessionEvent(session.id, {
          type: 'timer_sync',
          timer: buildTimerState(updated as DbSessionRow),
        });
      }
      return reloadAndReturn(false);
    }

    // --- MODERATION & PARTICIPANT MANAGEMENT ---
    case 'toggle_lobby_lock': {
      const locked = Boolean(body.locked);
      await supabase
        .from('game_sessions')
        .update({ is_lobby_locked: locked })
        .eq('id', session.id);
      return reloadAndReturn(true);
    }

    case 'approve_participant': {
      const participantId = String(body.participantId || '');
      const approved = Boolean(body.approved);
      if (!participantId) throw createHttpError('participantId is required', 400);

      await supabase
        .from('participants')
        .update({ approval_status: approved ? 'APPROVED' : 'REJECTED' })
        .eq('id', participantId)
        .eq('session_id', session.id);

      await broadcastSessionEvent(session.id, {
        type: 'player_approval',
        participantId,
        approved,
      });
      if (!approved) {
        await broadcastSessionEvent(session.id, {
          type: 'player_kicked',
          participantId,
          reason: 'Join request declined by Host',
          blocked: false,
        });
      }
      return reloadAndReturn(true);
    }

    case 'remove_participant': {
      const participantId = String(body.participantId || '');
      const block = Boolean(body.block);
      if (!participantId) throw createHttpError('participantId is required', 400);

      if (block) {
        await supabase
          .from('participants')
          .update({ is_blocked: true, connection_status: 'DISCONNECTED' })
          .eq('id', participantId)
          .eq('session_id', session.id);
      } else {
        await supabase
          .from('participants')
          .delete()
          .eq('id', participantId)
          .eq('session_id', session.id);
      }

      await broadcastSessionEvent(session.id, {
        type: 'player_kicked',
        participantId,
        reason: block ? 'You were blocked by the Host' : 'You were removed by the Host',
        blocked: block,
      });
      return reloadAndReturn(true);
    }

    case 'mute_participant': {
      const participantId = String(body.participantId || '');
      const muted = Boolean(body.muted);
      if (!participantId) throw createHttpError('participantId is required', 400);

      await supabase
        .from('participants')
        .update({ is_muted: muted })
        .eq('id', participantId)
        .eq('session_id', session.id);
      return reloadAndReturn(true);
    }

    case 'disqualify_participant': {
      const participantId = String(body.participantId || '');
      const disqualified = Boolean(body.disqualified);
      if (!participantId) throw createHttpError('participantId is required', 400);

      await supabase
        .from('participants')
        .update({ is_disqualified: disqualified })
        .eq('id', participantId)
        .eq('session_id', session.id);
      return reloadAndReturn(true);
    }

    case 'adjust_score': {
      const participantId = String(body.participantId || '');
      const delta = Math.round(Number(body.delta ?? 0));
      const p = ctx.participants.find((item) => item.id === participantId);
      if (!p) throw createHttpError('Participant not found', 404);

      const nextScore = Math.max(0, p.score + delta);
      await supabase
        .from('participants')
        .update({ score: nextScore, last_delta: delta })
        .eq('id', p.id);
      return reloadAndReturn(true);
    }

    case 'reset_score': {
      const participantId = String(body.participantId || '');
      if (!participantId) throw createHttpError('participantId is required', 400);

      await supabase
        .from('participants')
        .update({ score: 0, streak: 0, last_delta: 0 })
        .eq('id', participantId)
        .eq('session_id', session.id);
      return reloadAndReturn(true);
    }

    case 'assign_team': {
      const participantId = String(body.participantId || '');
      const teamId = String(body.teamId || '');
      if (!participantId || !ctx.teams.some((t) => t.id === teamId)) {
        throw createHttpError('Invalid participant or team', 400);
      }

      await supabase
        .from('participants')
        .update({ team_id: teamId })
        .eq('id', participantId)
        .eq('session_id', session.id);
      return reloadAndReturn(true);
    }

    case 'override_answer': {
      const participantId = String(body.participantId || '');
      const questionId = String(body.questionId || '');
      const isCorrect = Boolean(body.isCorrect);

      const p = ctx.participants.find((item) => item.id === participantId);
      const q = ctx.questions.find((item) => item.id === questionId);
      if (!p || !q) throw createHttpError('Participant or question not found', 404);

      const { data: existingAns } = await supabase
        .from('participant_answers')
        .select('*')
        .eq('session_id', session.id)
        .eq('participant_id', p.id)
        .eq('question_id', q.id)
        .maybeSingle();

      const newPoints = isCorrect ? q.points || settings.defaultPoints : 0;
      const oldPoints = existingAns?.points_awarded ?? 0;
      const diff = newPoints - oldPoints;

      if (existingAns) {
        await supabase
          .from('participant_answers')
          .update({ is_correct: isCorrect, points_awarded: newPoints })
          .eq('id', existingAns.id);
      } else {
        await supabase.from('participant_answers').insert({
          session_id: session.id,
          participant_id: p.id,
          question_id: q.id,
          selected_option_ids: [],
          text_answer: null,
          is_correct: isCorrect,
          points_awarded: newPoints,
          response_time_ms: 0,
        });
      }

      const nextStreak = await recomputeParticipantStreak(session.id, p.id);
      await supabase
        .from('participants')
        .update({
          score: Math.max(0, p.score + diff),
          streak: nextStreak,
          last_delta: diff,
        })
        .eq('id', p.id);

      return reloadAndReturn(true);
    }

    case 'update_audio': {
      const nextSettings: GameSettingsDTO = {
        ...settings,
        musicEnabled:
          body.musicEnabled !== undefined ? Boolean(body.musicEnabled) : settings.musicEnabled,
        sfxEnabled:
          body.sfxEnabled !== undefined ? Boolean(body.sfxEnabled) : settings.sfxEnabled,
      };

      await supabase
        .from('game_sessions')
        .update({ settings: nextSettings })
        .eq('id', session.id);

      await broadcastSessionEvent(session.id, {
        type: 'audio_state',
        audio: {
          musicEnabled: nextSettings.musicEnabled,
          sfxEnabled: nextSettings.sfxEnabled,
        },
      });
      return reloadAndReturn(false);
    }

    default:
      throw createHttpError(`Unsupported host action: ${params.action}`, 400);
  }
}
