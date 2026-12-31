import crypto from 'node:crypto';
import {
  calculateScore,
  gameSettingsSchema,
  type AnswerStatsDTO,
  type ApprovalStatus,
  type ConnectionStatus,
  type FastestCorrectDTO,
  type GamePhase,
  type GameSettingsDTO,
  type GameStateSyncPayload,
  type LeaderboardEntryDTO,
  type OptionDistributionDTO,
  type ParticipantDTO,
  type PlayerQuestionDTO,
  type PlayerSelfResultDTO,
  type PowerUpKind,
  type QuestionDTO,
  type RivalAheadDTO,
  type SessionReportDTO,
  type SessionReportPlayerDTO,
  type SessionReportQuestionDTO,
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
  phase_ends_at: string | null;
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
  current_question_index: number;
  correct_count: number;
  answered_count: number;
  prev_rank: number;
  powerups: PowerUpKind[] | string | null;
  active_powerup: PowerUpKind | null;
  redemption_used: boolean;
  finished_at: string | null;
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
  allAnswers: DbAnswerRow[];
}

const ALL_POWERUPS: readonly PowerUpKind[] = ['DOUBLE_POINTS', 'FIFTY_FIFTY', 'STREAK_SHIELD'];
const AUTOPLAY_REVEAL_MS = 5500;
const AUTOPLAY_LEADERBOARD_MS = 4500;

function createHttpError(message: string, status = 400): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

function normalizeSettings(raw: Partial<GameSettingsDTO> | null | undefined): GameSettingsDTO {
  return gameSettingsSchema.parse(raw ?? {});
}

function isSelfPacedMode(settings: GameSettingsDTO): boolean {
  return settings.mode === 'SELF_PACED' || settings.mode === 'PRACTICE';
}

function isDoubleFinaleQuestion(
  questionIndex: number,
  totalQuestions: number,
  settings: GameSettingsDTO
): boolean {
  return (
    settings.doubleFinaleEnabled &&
    settings.mode !== 'PRACTICE' &&
    totalQuestions >= 2 &&
    questionIndex === totalQuestions - 1
  );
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

function parsePowerUps(raw: unknown): PowerUpKind[] {
  const valid = new Set<string>(ALL_POWERUPS);
  if (Array.isArray(raw)) {
    return raw.filter((v): v is PowerUpKind => typeof v === 'string' && valid.has(v));
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw || '[]');
      if (Array.isArray(parsed)) {
        return parsed.filter((v): v is PowerUpKind => typeof v === 'string' && valid.has(v));
      }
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
  const ordered = order
    .map((id) => byId.get(id))
    .filter((o): o is NonNullable<typeof o> => Boolean(o));
  for (const opt of q.options) {
    if (!order.includes(opt.id)) ordered.push(opt);
  }
  return ordered;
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

/**
 * Deterministically picks up to 2 incorrect option IDs for a participant's 50-50 Power-Up.
 */
function computeEliminatedOptions(q: QuestionDTO | null, participantId: string): string[] {
  if (!q || q.type === 'SHORT_ANSWER' || q.options.length < 3) return [];
  const wrongOptions = q.options.filter((o) => !o.isCorrect);
  if (wrongOptions.length === 0) return [];
  const maxRemove = Math.min(2, wrongOptions.length, q.options.length - 2);
  if (maxRemove <= 0) return [];

  const sorted = [...wrongOptions].sort((a, b) => {
    const ha = crypto.createHash('sha256').update(`${participantId}:${q.id}:${a.id}`).digest('hex');
    const hb = crypto.createHash('sha256').update(`${participantId}:${q.id}:${b.id}`).digest('hex');
    return ha.localeCompare(hb);
  });
  return sorted.slice(0, maxRemove).map((o) => o.id);
}

function buildTimerState(session: DbSessionRow): TimerStateDTO {
  const now = Date.now();
  const endsAtMs = session.timer_ends_at ? Date.parse(session.timer_ends_at) : null;
  const countdownEndsAtMs = session.countdown_ends_at
    ? Date.parse(session.countdown_ends_at)
    : null;
  const phaseEndsAtMs = session.phase_ends_at ? Date.parse(session.phase_ends_at) : null;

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
    phaseEndsAt: phaseEndsAtMs,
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
  if (isSelfPacedMode(settings)) {
    return { session, transitioned: false };
  }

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
        phase_ends_at: null,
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
      const auto = settings.autoAdvance && settings.mode !== 'HOST_CONTROLLED';
      const nextPhase: GamePhase = auto ? 'ANSWER_REVEALED' : 'QUESTION_ENDED';
      const phaseEndsAtIso = auto ? new Date(now + AUTOPLAY_REVEAL_MS).toISOString() : null;

      const { data: updated, error } = await supabase
        .from('game_sessions')
        .update({
          phase: nextPhase,
          timer_is_running: false,
          timer_is_paused: false,
          timer_remaining_ms: 0,
          timer_ends_at: null,
          phase_ends_at: phaseEndsAtIso,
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

async function loadSessionContext(
  sessionId: string,
  options: { skipAutoplayAdvance?: boolean } = {}
): Promise<LoadedContext | null> {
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

  const [quizRes, questionsRes, teamsRes, participantsRes, allAnswersRes] = await Promise.all([
    supabase.from('quizzes').select('id, title').eq('id', session.quiz_id).maybeSingle(),
    supabase
      .from('questions')
      .select('*, answer_options(*)')
      .eq('quiz_id', session.quiz_id)
      .order('order_index', { ascending: true }),
    supabase.from('teams').select('*').eq('session_id', session.id),
    supabase.from('participants').select('*').eq('session_id', session.id),
    supabase.from('participant_answers').select('*').eq('session_id', session.id),
  ]);

  if (quizRes.error) throw new Error(quizRes.error.message);
  if (questionsRes.error) throw new Error(questionsRes.error.message);
  if (teamsRes.error) throw new Error(teamsRes.error.message);
  if (participantsRes.error) throw new Error(participantsRes.error.message);
  if (allAnswersRes.error) throw new Error(allAnswersRes.error.message);

  const mappedQuestions = (questionsRes.data ?? []).map((row) =>
    mapQuestionToDTO(row as DbQuestionRow)
  );
  const orderedQuestions = orderQuestions(mappedQuestions, session.question_order);
  const currentQ = orderedQuestions[session.current_question_index] ?? null;
  const allAnswers = (allAnswersRes.data ?? []) as DbAnswerRow[];
  const currentAnswers = currentQ ? allAnswers.filter((a) => a.question_id === currentQ.id) : [];

  let participants = (participantsRes.data ?? []) as DbParticipantRow[];
  if (transitioned && session.phase === 'ANSWER_REVEALED' && currentQ) {
    await resetStreaksForUnanswered(session.id, participants, currentAnswers);
    const answeredIds = new Set(currentAnswers.map((a) => a.participant_id));
    participants = participants.map((p) => {
      if (
        p.approval_status === 'APPROVED' &&
        !p.is_blocked &&
        !p.is_disqualified &&
        !answeredIds.has(p.id)
      ) {
        const savedByShield = p.active_powerup === 'STREAK_SHIELD';
        return {
          ...p,
          streak: savedByShield ? p.streak : 0,
          active_powerup: null,
          last_delta: 0,
        };
      }
      return p;
    });
  }

  const ctx: LoadedContext = {
    session,
    quizTitle: quizRes.data?.title ?? 'Quiz',
    settings,
    questions: orderedQuestions,
    teams: (teamsRes.data ?? []) as DbTeamRow[],
    participants,
    currentAnswers,
    allAnswers,
  };

  // Full Hands-Free Autoplay loop (ANSWER_REVEALED -> LEADERBOARD -> next question / FINISHED)
  if (
    !options.skipAutoplayAdvance &&
    settings.autoAdvance &&
    settings.mode !== 'HOST_CONTROLLED' &&
    !isSelfPacedMode(settings) &&
    session.phase_ends_at &&
    (session.phase === 'ANSWER_REVEALED' || session.phase === 'LEADERBOARD')
  ) {
    const phaseEndMs = Date.parse(session.phase_ends_at);
    if (Date.now() >= phaseEndMs) {
      const hasNextQ = session.current_question_index + 1 < orderedQuestions.length;
      if (
        session.phase === 'ANSWER_REVEALED' &&
        settings.showLeaderboardEachQ &&
        settings.mode !== 'PRACTICE' &&
        hasNextQ
      ) {
        const { data: updated } = await supabase
          .from('game_sessions')
          .update({
            phase: 'LEADERBOARD',
            phase_ends_at: new Date(Date.now() + AUTOPLAY_LEADERBOARD_MS).toISOString(),
          })
          .eq('id', session.id)
          .eq('phase', 'ANSWER_REVEALED')
          .select('*')
          .maybeSingle();
        if (updated) {
          await broadcastSessionEvent(session.id, { type: 'state_changed', version: Date.now() });
          return loadSessionContext(session.id, { skipAutoplayAdvance: true });
        }
      } else if (hasNextQ) {
        // Optimistic claim so concurrent requests don't double-advance
        const { data: claimed } = await supabase
          .from('game_sessions')
          .update({ phase_ends_at: null })
          .eq('id', session.id)
          .eq('phase', session.phase)
          .eq('phase_ends_at', session.phase_ends_at)
          .select('id')
          .maybeSingle();
        if (claimed) {
          await beginQuestion(ctx, session.current_question_index + 1);
          return loadSessionContext(session.id, { skipAutoplayAdvance: true });
        }
      } else {
        const { data: claimed } = await supabase
          .from('game_sessions')
          .update({ phase_ends_at: null })
          .eq('id', session.id)
          .eq('phase', session.phase)
          .eq('phase_ends_at', session.phase_ends_at)
          .select('id')
          .maybeSingle();
        if (claimed) {
          await finalizeGameSession(ctx);
          return loadSessionContext(session.id, { skipAutoplayAdvance: true });
        }
      }
    }
  }

  return ctx;
}

function mapParticipantToDTO(
  p: DbParticipantRow,
  rank: number,
  currentAns: DbAnswerRow | undefined
): ParticipantDTO {
  const answeredCount = p.answered_count ?? 0;
  const correctCount = p.correct_count ?? 0;
  const accuracyPct = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const prevRank = p.prev_rank ?? 0;
  const rankDelta = prevRank > 0 && rank > 0 ? prevRank - rank : 0;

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
    rank,
    prevRank,
    rankDelta,
    correctCount,
    answeredCount,
    accuracyPct,
    currentQuestionIndex: p.current_question_index ?? 0,
    powerUps: parsePowerUps(p.powerups),
    activePowerUp: p.active_powerup ?? null,
    redemptionUsed: Boolean(p.redemption_used),
    isFinished: Boolean(p.finished_at),
    hasAnsweredCurrent: Boolean(currentAns),
    lastAnswerCorrect: currentAns ? currentAns.is_correct : null,
    lastPointsAwarded: currentAns ? currentAns.points_awarded : 0,
    joinedAt: p.joined_at,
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

  return approved.map((p, idx) => mapParticipantToDTO(p, idx + 1, answerByPid.get(p.id)));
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
    .map((p) => mapParticipantToDTO(p, rankById.get(p.id) ?? 0, answerByPid.get(p.id)));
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
      prevRank: p.prevRank,
      rankDelta: p.rankDelta,
      streak: p.streak,
      delta: deltaByPid.get(p.id) ?? 0,
      accuracyPct: p.accuracyPct,
      correctCount: p.correctCount,
      answeredCount: p.answeredCount,
    }));
}

function buildRivalAhead(
  leaderboard: LeaderboardEntryDTO[],
  participantId: string
): RivalAheadDTO | null {
  const idx = leaderboard.findIndex((e) => e.participantId === participantId);
  if (idx <= 0) return null;
  const self = leaderboard[idx];
  const ahead = leaderboard[idx - 1];
  return {
    nickname: ahead.nickname,
    pointsBehind: Math.max(1, ahead.score - self.score),
    rank: ahead.rank,
  };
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
  currentAnswers: DbAnswerRow[],
  settings: GameSettingsDTO
): AnswerStatsDTO | null {
  if (!q) return null;
  const activePlayers = participants.filter(
    (p) => p.approval_status === 'APPROVED' && !p.is_blocked && !p.is_disqualified
  );
  const participantMap = new Map(participants.map((p) => [p.id, p]));
  const totalParticipants = activePlayers.length;
  const answeredCount = currentAnswers.length;
  const unansweredCount = Math.max(0, totalParticipants - answeredCount);
  const correctAnswers = currentAnswers.filter((a) => a.is_correct);
  const correctCount = correctAnswers.length;
  const incorrectCount = answeredCount - correctCount;

  // Fastest Finger Spotlight: fastest correct answer on this question
  let fastestCorrect: FastestCorrectDTO | null = null;
  if (correctAnswers.length > 0) {
    const fastest = [...correctAnswers].sort((a, b) => a.response_time_ms - b.response_time_ms)[0];
    const fp = participantMap.get(fastest.participant_id);
    if (fp) {
      fastestCorrect = {
        participantId: fp.id,
        nickname: settings.showNicknames ? fp.nickname : 'Top Buzzer',
        avatar: fp.avatar,
        responseTimeMs: fastest.response_time_ms,
      };
    }
  }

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
    fastestCorrect,
    distribution,
    shortAnswers,
  };
}

function buildHostStatePayload(ctx: LoadedContext): GameStateSyncPayload {
  const rawQ = ctx.questions[ctx.session.current_question_index] ?? null;
  const q = withOrderedOptions(rawQ, ctx.settings, ctx.session.option_order_map);
  const teamLeaderboard = buildTeamLeaderboard(ctx.teams, ctx.participants);
  const selfPaced = isSelfPacedMode(ctx.settings);
  const isDoubleFinale =
    !selfPaced &&
    isDoubleFinaleQuestion(ctx.session.current_question_index, ctx.questions.length, ctx.settings);

  return {
    sessionId: ctx.session.id,
    gamePin: ctx.session.game_pin,
    quizTitle: ctx.quizTitle,
    phase: ctx.session.phase,
    status: ctx.session.status,
    isLobbyLocked: ctx.session.is_lobby_locked,
    isReviewMode: ctx.session.is_review_mode,
    isSelfPaced: selfPaced,
    isDoubleFinale,
    currentQuestionIndex: ctx.session.current_question_index,
    totalQuestions: ctx.questions.length,
    settings: ctx.settings,
    timer: buildTimerState(ctx.session),
    teams: teamLeaderboard,
    hostQuestion: q,
    participants: buildAllParticipantsForHost(ctx.participants, ctx.currentAnswers),
    answerStats: buildAnswerStats(q, ctx.participants, ctx.currentAnswers, ctx.settings),
    leaderboard: buildLeaderboard(ctx.participants, ctx.currentAnswers, ctx.settings),
    teamLeaderboard,
  };
}

function buildPlayerStatePayload(
  ctx: LoadedContext,
  participantId: string,
  transientResultMeta?: {
    shieldSavedStreak?: boolean;
    powerUpEarned?: PowerUpKind | null;
    wasDoubleFinale?: boolean;
    wasDoubleBoost?: boolean;
  }
): GameStateSyncPayload {
  const selfRaw = ctx.participants.find((p) => p.id === participantId) ?? null;
  const selfPaced = isSelfPacedMode(ctx.settings);
  const activeQIndex =
    selfPaced && selfRaw
      ? Math.min(selfRaw.current_question_index ?? 0, Math.max(0, ctx.questions.length - 1))
      : ctx.session.current_question_index;

  const selfAllAnswers = ctx.allAnswers.filter((a) => a.participant_id === participantId);
  const missedAnswers = selfAllAnswers.filter((a) => !a.is_correct);
  const hasCompletedAllQuestions =
    selfPaced && selfRaw ? (selfRaw.current_question_index ?? 0) >= ctx.questions.length : false;
  const canRedeem = Boolean(
    selfPaced &&
      ctx.session.phase === 'QUESTION_ACTIVE' &&
      ctx.settings.redemptionEnabled &&
      selfRaw &&
      !selfRaw.redemption_used &&
      !selfRaw.finished_at &&
      hasCompletedAllQuestions &&
      missedAnswers.length > 0
  );

  let rawQ = ctx.questions[activeQIndex] ?? null;
  let isRedemptionActive = false;
  if (canRedeem) {
    const firstMissed = missedAnswers[0];
    const missedQ = ctx.questions.find((item) => item.id === firstMissed.question_id) ?? null;
    if (missedQ) {
      rawQ = missedQ;
      isRedemptionActive = true;
    }
  }

  const q = withOrderedOptions(rawQ, ctx.settings, ctx.session.option_order_map);
  const qAnswers = q ? ctx.allAnswers.filter((a) => a.question_id === q.id) : ctx.currentAnswers;
  const ranked = buildRankedParticipants(ctx.participants, qAnswers);
  const ans = isRedemptionActive
    ? undefined
    : qAnswers.find((a) => a.participant_id === participantId);

  const self: ParticipantDTO | null =
    ranked.find((r) => r.id === participantId) ??
    (selfRaw ? mapParticipantToDTO(selfRaw, 0, ans) : null);

  const leaderboardAll = buildLeaderboard(ctx.participants, qAnswers, ctx.settings);
  const rivalAhead =
    ctx.settings.mode !== 'PRACTICE' ? buildRivalAhead(leaderboardAll, participantId) : null;

  const isDoubleFinale =
    !isRedemptionActive &&
    isDoubleFinaleQuestion(activeQIndex, ctx.questions.length, ctx.settings);

  const canReveal = selfPaced
    ? Boolean(ans) || ctx.session.phase === 'FINISHED'
    : ctx.session.phase === 'ANSWER_REVEALED' ||
      ctx.session.phase === 'LEADERBOARD' ||
      ctx.session.phase === 'FINISHED' ||
      (ctx.session.is_review_mode && ctx.settings.allowAnswerReview);

  const selfResult: PlayerSelfResultDTO | null =
    canReveal && q && !isRedemptionActive
      ? {
          isCorrect: ans?.is_correct ?? false,
          pointsAwarded: ans?.points_awarded ?? 0,
          explanation: ctx.settings.allowAnswerReview ? q.explanation : null,
          correctOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id),
          acceptedAnswers: q.acceptedAnswers,
          accuracyPct: self?.accuracyPct ?? 0,
          rankDelta: self?.rankDelta ?? 0,
          rivalAhead,
          shieldSavedStreak: transientResultMeta?.shieldSavedStreak,
          powerUpEarned: transientResultMeta?.powerUpEarned ?? null,
          wasDoubleFinale: transientResultMeta?.wasDoubleFinale ?? isDoubleFinale,
          wasDoubleBoost: transientResultMeta?.wasDoubleBoost,
        }
      : null;

  const showBoard =
    ctx.session.phase === 'ANSWER_REVEALED' ||
    ctx.session.phase === 'LEADERBOARD' ||
    ctx.session.phase === 'FINISHED' ||
    (selfPaced && (Boolean(ans) || Boolean(selfRaw?.finished_at)));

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

  const eliminatedOptionIds =
    selfRaw?.active_powerup === 'FIFTY_FIFTY' && q && !ans
      ? computeEliminatedOptions(q, participantId)
      : undefined;

  const showAnswerStats =
    ctx.session.phase === 'ANSWER_REVEALED' || (selfPaced && Boolean(ans));

  return {
    sessionId: ctx.session.id,
    gamePin: ctx.session.game_pin,
    quizTitle: ctx.quizTitle,
    phase: ctx.session.phase,
    status: ctx.session.status,
    isLobbyLocked: ctx.session.is_lobby_locked,
    isReviewMode: ctx.session.is_review_mode,
    isSelfPaced: selfPaced,
    isDoubleFinale,
    currentQuestionIndex: activeQIndex,
    totalQuestions: ctx.questions.length,
    settings: ctx.settings,
    timer: buildTimerState(ctx.session),
    teams: teamLeaderboard,
    playerQuestion:
      q && ctx.session.phase !== 'LOBBY' && ctx.session.phase !== 'FINISHED' && !selfRaw?.finished_at
        ? toPlayerQuestion(q, ctx.settings, ctx.session.option_order_map)
        : null,
    revealedQuestion: canReveal ? q : null,
    self,
    selfAnswered: Boolean(ans),
    selfResult,
    eliminatedOptionIds,
    canRedeem,
    isRedemptionActive,
    answerStats: showAnswerStats
      ? buildAnswerStats(q, ctx.participants, qAnswers, ctx.settings)
      : undefined,
    lobbyPlayers,
    leaderboard: showBoard && ctx.settings.mode !== 'PRACTICE' ? leaderboardAll : undefined,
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

async function recomputeParticipantStats(
  sessionId: string,
  participantId: string
): Promise<{ streak: number; correctCount: number; answeredCount: number }> {
  const supabase = getSupabase();
  const { data: answers } = await supabase
    .from('participant_answers')
    .select('is_correct, submitted_at')
    .eq('session_id', sessionId)
    .eq('participant_id', participantId)
    .order('submitted_at', { ascending: true });

  let streak = 0;
  let correctCount = 0;
  const rows = answers ?? [];
  for (const ans of rows) {
    if (ans.is_correct) {
      streak += 1;
      correctCount += 1;
    } else {
      streak = 0;
    }
  }
  return { streak, correctCount, answeredCount: rows.length };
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
    deductedByPid.set(
      r.participant_id,
      (deductedByPid.get(r.participant_id) ?? 0) + r.points_awarded
    );
  }

  await Promise.all(
    (pRows ?? []).map(async (p) => {
      const nextScore = Math.max(0, p.score - (deductedByPid.get(p.id) ?? 0));
      const stats = await recomputeParticipantStats(sessionId, p.id);
      await supabase
        .from('participants')
        .update({
          score: nextScore,
          streak: stats.streak,
          correct_count: stats.correctCount,
          answered_count: stats.answeredCount,
          active_powerup: null,
          last_delta: 0,
        })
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
  const unanswered = participants.filter(
    (p) =>
      p.approval_status === 'APPROVED' &&
      !p.is_blocked &&
      !p.is_disqualified &&
      !answeredIds.has(p.id)
  );
  if (unanswered.length === 0) return;

  const supabase = getSupabase();
  const shieldedIds = unanswered
    .filter((p) => p.active_powerup === 'STREAK_SHIELD')
    .map((p) => p.id);
  const resetIds = unanswered
    .filter(
      (p) =>
        p.active_powerup !== 'STREAK_SHIELD' &&
        (p.streak > 0 || p.last_delta !== 0 || p.active_powerup !== null)
    )
    .map((p) => p.id);

  await Promise.all([
    shieldedIds.length > 0
      ? supabase
          .from('participants')
          .update({ active_powerup: null, last_delta: 0 })
          .eq('session_id', sessionId)
          .in('id', shieldedIds)
      : Promise.resolve(),
    resetIds.length > 0
      ? supabase
          .from('participants')
          .update({ streak: 0, active_powerup: null, last_delta: 0 })
          .eq('session_id', sessionId)
          .in('id', resetIds)
      : Promise.resolve(),
  ]);
}

async function snapshotPrevRanks(
  sessionId: string,
  participants: DbParticipantRow[]
): Promise<void> {
  const approved = participants
    .filter((p) => p.approval_status === 'APPROVED' && !p.is_blocked && !p.is_disqualified)
    .sort((a, b) => b.score - a.score || a.joined_at.localeCompare(b.joined_at));
  if (approved.length === 0) return;

  const supabase = getSupabase();
  await Promise.all(
    approved.map((p, idx) =>
      supabase
        .from('participants')
        .update({ prev_rank: idx + 1, last_delta: 0, active_powerup: null })
        .eq('id', p.id)
        .eq('session_id', sessionId)
    )
  );
}

async function beginQuestion(
  ctx: LoadedContext,
  index: number,
  options: {
    rerun?: boolean;
    questionOrder?: string[];
    optionOrderMap?: Record<string, string[]>;
    status?: SessionStatus;
    startedAt?: string;
  } = {}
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
    phase_ends_at: null,
  };
  if (options.status) patch.status = options.status;
  if (options.startedAt) patch.started_at = options.startedAt;
  if (options.questionOrder) patch.question_order = options.questionOrder;
  if (options.optionOrderMap) patch.option_order_map = options.optionOrderMap;

  const { error } = await supabase.from('game_sessions').update(patch).eq('id', ctx.session.id);
  if (error) throw new Error(error.message);

  // Snapshot ranks before each new question so players get accurate "Up N spots!" callouts
  await snapshotPrevRanks(ctx.session.id, ctx.participants);

  await broadcastSessionEvent(ctx.session.id, { type: 'state_changed', version: Date.now() });
  const fresh = await loadSessionContext(ctx.session.id, { skipAutoplayAdvance: true });
  return buildHostStatePayload(fresh!);
}

async function finalizeGameSession(ctx: LoadedContext): Promise<void> {
  const supabase = getSupabase();
  const leaderboard = buildLeaderboard(ctx.participants, ctx.currentAnswers, ctx.settings);
  const teamLeaderboard = buildTeamLeaderboard(ctx.teams, ctx.participants);

  const totalAns = ctx.allAnswers.length;
  const correctTotal = ctx.allAnswers.filter((a) => a.is_correct).length;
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
        phase_ends_at: null,
        history: {
          totalParticipants: leaderboard.length,
          totalQuestions: ctx.questions.length,
          averageAccuracy: avgAccuracy,
          finalStandings: leaderboard,
          completedAt,
        },
      })
      .eq('id', ctx.session.id),
    ...teamLeaderboard.map((t) =>
      supabase.from('teams').update({ total_score: t.totalScore }).eq('id', t.id)
    ),
  ]);

  await broadcastSessionEvent(ctx.session.id, { type: 'state_changed', version: Date.now() });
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
      current_question_index: 0,
      correct_count: 0,
      answered_count: 0,
      prev_rank: 0,
      powerups: [],
      active_powerup: null,
      redemption_used: false,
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

export async function activatePlayerPowerUp(
  sessionId: string,
  participantId: string,
  kind: PowerUpKind
): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(sessionId);
  if (!ctx) throw createHttpError('Session not found', 404);
  if (!ctx.settings.powerUpsEnabled) {
    throw createHttpError('Power-Ups are disabled in this session', 400);
  }
  if (ctx.session.phase !== 'QUESTION_ACTIVE') {
    throw createHttpError('Power-Ups can only be activated during an active question', 400);
  }

  const p = ctx.participants.find((item) => item.id === participantId);
  if (!p) throw createHttpError('Participant not found', 404);
  if (p.approval_status !== 'APPROVED' || p.is_blocked || p.is_disqualified) {
    throw createHttpError('Not authorized', 403);
  }
  if (p.active_powerup) {
    throw createHttpError('A Power-Up is already active on this question', 400);
  }

  const inventory = parsePowerUps(p.powerups);
  const idx = inventory.indexOf(kind);
  if (idx === -1) {
    throw createHttpError('You do not have that Power-Up in your inventory', 400);
  }

  const selfPaced = isSelfPacedMode(ctx.settings);
  const qIdx = selfPaced ? p.current_question_index ?? 0 : ctx.session.current_question_index;
  const q = ctx.questions[qIdx] ?? null;
  if (!q) throw createHttpError('No active question found', 400);

  if (ctx.allAnswers.some((a) => a.participant_id === p.id && a.question_id === q.id)) {
    throw createHttpError('You already answered this question', 400);
  }

  if (kind === 'FIFTY_FIFTY' && (q.type === 'SHORT_ANSWER' || q.options.length < 3)) {
    throw createHttpError('50-50 requires a choice question with at least 3 options', 400);
  }

  const remaining = [...inventory];
  remaining.splice(idx, 1);

  const supabase = getSupabase();
  const { error } = await supabase
    .from('participants')
    .update({
      powerups: remaining,
      active_powerup: kind,
    })
    .eq('id', p.id)
    .eq('session_id', sessionId);
  if (error) throw new Error(error.message);

  const fresh = await loadSessionContext(sessionId);
  return buildPlayerStatePayload(fresh!, p.id);
}

export async function advanceSelfPacedQuestion(
  sessionId: string,
  participantId: string
): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(sessionId);
  if (!ctx) throw createHttpError('Session not found', 404);
  if (!isSelfPacedMode(ctx.settings)) {
    throw createHttpError('Session is host-paced', 400);
  }
  if (ctx.session.phase !== 'QUESTION_ACTIVE') {
    throw createHttpError('Session is not currently active', 400);
  }

  const p = ctx.participants.find((item) => item.id === participantId);
  if (!p) throw createHttpError('Participant not found', 404);
  if (p.finished_at) return buildPlayerStatePayload(ctx, p.id);

  const curIdx = p.current_question_index ?? 0;
  const curQ = ctx.questions[curIdx];
  if (curQ && !ctx.allAnswers.some((a) => a.participant_id === p.id && a.question_id === curQ.id)) {
    throw createHttpError('Answer the current question before moving on', 400);
  }

  const nextIdx = curIdx + 1;
  const selfMissed = ctx.allAnswers.some((a) => a.participant_id === p.id && !a.is_correct);
  const willOfferRedemption =
    nextIdx >= ctx.questions.length &&
    ctx.settings.redemptionEnabled &&
    !p.redemption_used &&
    selfMissed;

  const supabase = getSupabase();
  const updatePatch: Record<string, unknown> = {
    current_question_index: nextIdx,
    active_powerup: null,
  };
  if (nextIdx >= ctx.questions.length && !willOfferRedemption) {
    updatePatch.finished_at = new Date().toISOString();
  }

  await supabase
    .from('participants')
    .update(updatePatch)
    .eq('id', p.id)
    .eq('session_id', sessionId);

  await broadcastSessionEvent(sessionId, { type: 'participants_changed', version: Date.now() });
  const fresh = await loadSessionContext(sessionId);
  return buildPlayerStatePayload(fresh!, p.id);
}

export async function finishSelfPacedPlayer(
  sessionId: string,
  participantId: string
): Promise<GameStateSyncPayload> {
  const ctx = await loadSessionContext(sessionId);
  if (!ctx) throw createHttpError('Session not found', 404);
  if (!isSelfPacedMode(ctx.settings)) {
    throw createHttpError('Session is not self-paced', 400);
  }

  const supabase = getSupabase();
  await supabase
    .from('participants')
    .update({ finished_at: new Date().toISOString(), active_powerup: null })
    .eq('id', participantId)
    .eq('session_id', sessionId);

  await broadcastSessionEvent(sessionId, { type: 'participants_changed', version: Date.now() });
  const fresh = await loadSessionContext(sessionId);
  return buildPlayerStatePayload(fresh!, participantId);
}

export async function submitRedemptionAnswer(params: {
  sessionId: string;
  participantId: string;
  questionId: string;
  selectedOptionIds: string[];
  textAnswer?: string;
}): Promise<{ accepted: boolean; isCorrect: boolean; pointsAwarded: number; state: GameStateSyncPayload }> {
  const ctx = await loadSessionContext(params.sessionId);
  if (!ctx) throw createHttpError('Session not found', 404);
  if (!isSelfPacedMode(ctx.settings) || !ctx.settings.redemptionEnabled) {
    throw createHttpError('Redemption is not enabled for this session', 400);
  }
  if (ctx.session.phase !== 'QUESTION_ACTIVE') {
    throw createHttpError('Session is not currently active', 400);
  }

  const p = ctx.participants.find((item) => item.id === params.participantId);
  if (!p) throw createHttpError('Participant not found', 404);
  if (p.redemption_used || p.finished_at) {
    throw createHttpError('Redemption has already been completed', 400);
  }

  const prevMissed = ctx.allAnswers.find(
    (a) => a.participant_id === p.id && a.question_id === params.questionId && !a.is_correct
  );
  if (!prevMissed) {
    throw createHttpError('Selected question is not eligible for redemption', 400);
  }

  const q = ctx.questions.find((item) => item.id === params.questionId);
  if (!q) throw createHttpError('Question not found', 404);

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
  const pointsAwarded = isCorrect ? Math.round(basePoints * 0.5) : 0;

  const supabase = getSupabase();
  if (isCorrect) {
    await supabase
      .from('participant_answers')
      .update({
        selected_option_ids: params.selectedOptionIds,
        text_answer: params.textAnswer?.trim() ?? null,
        is_correct: true,
        points_awarded: pointsAwarded,
      })
      .eq('id', prevMissed.id);
  }

  await supabase
    .from('participants')
    .update({
      score: p.score + pointsAwarded,
      correct_count: (p.correct_count ?? 0) + (isCorrect ? 1 : 0),
      last_delta: pointsAwarded,
      redemption_used: true,
      active_powerup: null,
      finished_at: new Date().toISOString(),
    })
    .eq('id', p.id);

  await broadcastSessionEvent(ctx.session.id, {
    type: 'participants_changed',
    version: Date.now(),
  });

  const fresh = await loadSessionContext(ctx.session.id);
  return {
    accepted: true,
    isCorrect,
    pointsAwarded,
    state: buildPlayerStatePayload(fresh!, p.id),
  };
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

  const selfPaced = isSelfPacedMode(ctx.settings);
  const activeIndex = selfPaced
    ? p.current_question_index ?? 0
    : ctx.session.current_question_index;
  const q = ctx.questions[activeIndex];
  if (!q || q.id !== params.questionId) {
    throw createHttpError('Question mismatch', 400);
  }

  const now = Date.now();
  if (!selfPaced && ctx.session.timer_enabled && ctx.session.timer_ends_at) {
    const endsAtMs = Date.parse(ctx.session.timer_ends_at);
    if (now > endsAtMs + 400) {
      throw createHttpError('Time has expired for this question', 400);
    }
  }

  const startedAtMs = ctx.session.timer_started_at ? Date.parse(ctx.session.timer_started_at) : now;
  const responseTimeMs =
    !selfPaced &&
    ctx.session.timer_enabled &&
    ctx.session.timer_ends_at &&
    ctx.session.timer_duration_ms > 0
      ? Math.max(
          0,
          ctx.session.timer_duration_ms - Math.max(0, Date.parse(ctx.session.timer_ends_at) - now)
        )
      : Math.max(0, Math.min(now - startedAtMs, 60000));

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
  const wasDoubleFinale = isDoubleFinaleQuestion(activeIndex, ctx.questions.length, ctx.settings);
  const wasDoubleBoost = p.active_powerup === 'DOUBLE_POINTS';
  let pointsAwarded = calculateScore({
    basePoints,
    isCorrect,
    speedScoring: selfPaced ? false : ctx.settings.speedScoring,
    timeLimitMs: !selfPaced && ctx.session.timer_enabled ? ctx.session.timer_duration_ms : null,
    responseTimeMs,
    streak: p.streak,
  });

  if (isCorrect) {
    if (wasDoubleFinale) pointsAwarded *= 2;
    if (wasDoubleBoost) pointsAwarded *= 2;
  }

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

  // Snapshot self's previous rank in self-paced mode before score update
  let prevRankForUpdate = p.prev_rank ?? 0;
  if (selfPaced) {
    const rankedBefore = buildRankedParticipants(ctx.participants, ctx.currentAnswers);
    prevRankForUpdate = rankedBefore.find((r) => r.id === p.id)?.rank ?? 0;
  }

  const shieldSavedStreak = !isCorrect && p.active_powerup === 'STREAK_SHIELD' && p.streak > 0;
  const nextStreak = isCorrect ? p.streak + 1 : shieldSavedStreak ? p.streak : 0;
  const nextScore = p.score + pointsAwarded;
  const nextCorrectCount = (p.correct_count ?? 0) + (isCorrect ? 1 : 0);
  const nextAnsweredCount = (p.answered_count ?? 0) + 1;

  // Earn a Power-Up on every 2-streak (2, 4, 6...) if enabled and inventory < 2
  const currentInventory = parsePowerUps(p.powerups);
  let powerUpEarned: PowerUpKind | null = null;
  const nextInventory = [...currentInventory];
  if (
    isCorrect &&
    ctx.settings.powerUpsEnabled &&
    ctx.settings.mode !== 'PRACTICE' &&
    nextStreak > 0 &&
    nextStreak % 2 === 0 &&
    nextInventory.length < 2
  ) {
    const candidates = ALL_POWERUPS.filter((k) => !nextInventory.includes(k));
    if (candidates.length > 0) {
      powerUpEarned = candidates[crypto.randomInt(0, candidates.length)];
      nextInventory.push(powerUpEarned);
    }
  }

  await supabase
    .from('participants')
    .update({
      score: nextScore,
      streak: nextStreak,
      correct_count: nextCorrectCount,
      answered_count: nextAnsweredCount,
      prev_rank: prevRankForUpdate,
      powerups: nextInventory,
      active_powerup: null,
      last_delta: pointsAwarded,
    })
    .eq('id', p.id);

  if (selfPaced) {
    await broadcastSessionEvent(ctx.session.id, {
      type: 'answer_submitted',
      version: Date.now(),
    });
  } else {
    // Check if all approved, active, non-disqualified participants have now answered
    const eligible = ctx.participants.filter(
      (item) =>
        item.approval_status === 'APPROVED' && !item.is_blocked && !item.is_disqualified
    );
    const answeredSet = new Set(ctx.currentAnswers.map((a) => a.participant_id));
    answeredSet.add(p.id);

    const allAnswered = eligible.length > 0 && eligible.every((item) => answeredSet.has(item.id));
    if (allAnswered) {
      const auto = ctx.settings.autoAdvance && ctx.settings.mode !== 'HOST_CONTROLLED';
      const nextPhase: GamePhase = auto ? 'ANSWER_REVEALED' : 'QUESTION_ENDED';
      const phaseEndsAtIso = auto ? new Date(Date.now() + AUTOPLAY_REVEAL_MS).toISOString() : null;

      await supabase
        .from('game_sessions')
        .update({
          phase: nextPhase,
          timer_is_running: false,
          timer_is_paused: false,
          timer_remaining_ms: 0,
          timer_ends_at: null,
          phase_ends_at: phaseEndsAtIso,
        })
        .eq('id', ctx.session.id);

      await broadcastSessionEvent(ctx.session.id, { type: 'state_changed', version: Date.now() });
    } else {
      await broadcastSessionEvent(ctx.session.id, { type: 'answer_submitted', version: Date.now() });
    }
  }

  const fresh = await loadSessionContext(ctx.session.id, { skipAutoplayAdvance: true });
  return {
    accepted: true,
    state: buildPlayerStatePayload(fresh!, p.id, {
      shieldSavedStreak,
      powerUpEarned,
      wasDoubleFinale,
      wasDoubleBoost,
    }),
  };
}

// ============================================================================
// POST-GAME ANALYTICS REPORT
// ============================================================================

export async function getSessionReport(
  sessionId: string,
  userId: string,
  role: string
): Promise<SessionReportDTO> {
  const ctx = await loadSessionContext(sessionId, { skipAutoplayAdvance: true });
  if (!ctx) throw createHttpError('Game session not found', 404);
  if (ctx.session.host_id !== userId && role !== 'ADMIN') {
    throw createHttpError('Forbidden', 403);
  }

  const teamNameById = new Map(ctx.teams.map((t) => [t.id, t.name]));
  const approvedPlayers = ctx.participants
    .filter((p) => p.approval_status === 'APPROVED' && !p.is_blocked)
    .sort((a, b) => b.score - a.score || a.joined_at.localeCompare(b.joined_at));

  const questions: SessionReportQuestionDTO[] = ctx.questions.map((rawQ, idx) => {
    const q = withOrderedOptions(rawQ, ctx.settings, ctx.session.option_order_map)!;
    const qAnswers = ctx.allAnswers.filter((a) => a.question_id === q.id);
    const correctCount = qAnswers.filter((a) => a.is_correct).length;
    const incorrectCount = qAnswers.length - correctCount;
    const accuracyPct = qAnswers.length > 0 ? Math.round((correctCount / qAnswers.length) * 100) : 0;
    const avgResponseTimeMs =
      qAnswers.length > 0
        ? Math.round(qAnswers.reduce((sum, a) => sum + a.response_time_ms, 0) / qAnswers.length)
        : 0;

    const distribution: OptionDistributionDTO[] = q.options.map((opt) => {
      const count = qAnswers.filter((a) =>
        parseSelectedOptionIds(a.selected_option_ids).includes(opt.id)
      ).length;
      const percentage = qAnswers.length > 0 ? Math.round((count / qAnswers.length) * 100) : 0;
      return {
        optionId: opt.id,
        text: opt.text,
        color: opt.color,
        count,
        percentage,
        isCorrect: opt.isCorrect,
      };
    });

    return {
      questionId: q.id,
      orderIndex: idx,
      title: q.title,
      type: q.type,
      points: q.points,
      totalAnswered: qAnswers.length,
      correctCount,
      incorrectCount,
      accuracyPct,
      avgResponseTimeMs,
      distribution,
    };
  });

  const players: SessionReportPlayerDTO[] = approvedPlayers.map((p, idx) => {
    const pAnswers = ctx.allAnswers.filter((a) => a.participant_id === p.id);
    const correctCount = pAnswers.filter((a) => a.is_correct).length;
    const answeredCount = pAnswers.length;
    const accuracyPct = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    const avgResponseTimeMs =
      answeredCount > 0
        ? Math.round(pAnswers.reduce((sum, a) => sum + a.response_time_ms, 0) / answeredCount)
        : 0;

    const answersByQuestionId: SessionReportPlayerDTO['answersByQuestionId'] = {};
    for (const a of pAnswers) {
      answersByQuestionId[a.question_id] = {
        isCorrect: a.is_correct,
        pointsAwarded: a.points_awarded,
        responseTimeMs: a.response_time_ms,
      };
    }

    return {
      participantId: p.id,
      rank: idx + 1,
      nickname: p.nickname,
      avatar: p.avatar,
      teamName: p.team_id ? teamNameById.get(p.team_id) ?? null : null,
      score: p.score,
      correctCount,
      answeredCount,
      accuracyPct,
      streak: p.streak,
      avgResponseTimeMs,
      answersByQuestionId,
    };
  });

  const totalAnswers = ctx.allAnswers.length;
  const totalCorrect = ctx.allAnswers.filter((a) => a.is_correct).length;
  const overallAccuracyPct =
    totalAnswers > 0 ? Math.round((totalCorrect / totalAnswers) * 100) : 0;
  const avgResponseTimeMs =
    totalAnswers > 0
      ? Math.round(ctx.allAnswers.reduce((sum, a) => sum + a.response_time_ms, 0) / totalAnswers)
      : 0;
  const maxPossibleAnswers = approvedPlayers.length * ctx.questions.length;
  const completionRatePct =
    maxPossibleAnswers > 0 ? Math.min(100, Math.round((totalAnswers / maxPossibleAnswers) * 100)) : 0;

  const answeredQuestions = questions.filter((q) => q.totalAnswered > 0);
  const hardest =
    answeredQuestions.length > 0
      ? [...answeredQuestions].sort((a, b) => a.accuracyPct - b.accuracyPct)[0]
      : null;
  const easiest =
    answeredQuestions.length > 0
      ? [...answeredQuestions].sort((a, b) => b.accuracyPct - a.accuracyPct)[0]
      : null;

  return {
    sessionId: ctx.session.id,
    gamePin: ctx.session.game_pin,
    quizId: ctx.session.quiz_id,
    quizTitle: ctx.quizTitle,
    mode: ctx.settings.mode,
    status: ctx.session.status,
    startedAt: ctx.session.started_at,
    endedAt: ctx.session.ended_at,
    summary: {
      totalParticipants: approvedPlayers.length,
      totalQuestions: ctx.questions.length,
      overallAccuracyPct,
      avgResponseTimeMs,
      completionRatePct,
      hardestQuestion: hardest
        ? { index: hardest.orderIndex + 1, title: hardest.title, accuracyPct: hardest.accuracyPct }
        : null,
      easiestQuestion: easiest
        ? { index: easiest.orderIndex + 1, title: easiest.title, accuracyPct: easiest.accuracyPct }
        : null,
    },
    questions,
    players,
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
  const ctx = await loadSessionContext(params.sessionId, { skipAutoplayAdvance: true });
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
    const fresh = await loadSessionContext(session.id, { skipAutoplayAdvance: true });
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

      if (isSelfPacedMode(settings)) {
        const startedAt = new Date().toISOString();
        await supabase
          .from('game_sessions')
          .update({
            status: 'ACTIVE',
            phase: 'QUESTION_ACTIVE',
            started_at: startedAt,
            current_question_index: 0,
            question_order: orderedIds,
            option_order_map: optionOrderMap,
            timer_enabled: false,
            timer_is_running: false,
            timer_is_paused: false,
            timer_started_at: startedAt,
            timer_ends_at: null,
            countdown_ends_at: null,
            phase_ends_at: null,
          })
          .eq('id', session.id);

        await supabase
          .from('participants')
          .update({
            current_question_index: 0,
            prev_rank: 0,
            last_delta: 0,
            active_powerup: null,
            finished_at: null,
          })
          .eq('session_id', session.id);

        return reloadAndReturn(true);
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
          phase_ends_at: null,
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
        const auto = settings.autoAdvance && settings.mode !== 'HOST_CONTROLLED';
        await supabase
          .from('game_sessions')
          .update({
            phase: 'LEADERBOARD',
            timer_is_running: false,
            timer_is_paused: false,
            timer_ends_at: null,
            phase_ends_at: auto
              ? new Date(Date.now() + AUTOPLAY_LEADERBOARD_MS).toISOString()
              : null,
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
          phase_ends_at: null,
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
      const auto =
        settings.autoAdvance &&
        settings.mode !== 'HOST_CONTROLLED' &&
        !isSelfPacedMode(settings);
      await supabase
        .from('game_sessions')
        .update({
          phase: 'ANSWER_REVEALED',
          status: session.status === 'PAUSED' ? 'ACTIVE' : session.status,
          timer_is_running: false,
          timer_is_paused: false,
          timer_ends_at: null,
          countdown_ends_at: null,
          phase_ends_at: auto ? new Date(Date.now() + AUTOPLAY_REVEAL_MS).toISOString() : null,
        })
        .eq('id', session.id);
      return reloadAndReturn(true);
    }

    case 'show_leaderboard': {
      const auto =
        settings.autoAdvance &&
        settings.mode !== 'HOST_CONTROLLED' &&
        !isSelfPacedMode(settings);
      await supabase
        .from('game_sessions')
        .update({
          phase: 'LEADERBOARD',
          timer_is_running: false,
          timer_is_paused: false,
          timer_ends_at: null,
          countdown_ends_at: null,
          phase_ends_at: auto
            ? new Date(Date.now() + AUTOPLAY_LEADERBOARD_MS).toISOString()
            : null,
        })
        .eq('id', session.id);
      return reloadAndReturn(true);
    }

    case 'end_game': {
      await finalizeGameSession(ctx);
      const fresh = await loadSessionContext(session.id, { skipAutoplayAdvance: true });
      return buildHostStatePayload(fresh!);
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
      const auto = settings.autoAdvance && settings.mode !== 'HOST_CONTROLLED';
      const nextPhase: GamePhase = auto ? 'ANSWER_REVEALED' : 'QUESTION_ENDED';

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
          phase_ends_at: auto ? new Date(Date.now() + AUTOPLAY_REVEAL_MS).toISOString() : null,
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

      const stats = await recomputeParticipantStats(session.id, p.id);
      await supabase
        .from('participants')
        .update({
          score: Math.max(0, p.score + diff),
          streak: stats.streak,
          correct_count: stats.correctCount,
          answered_count: stats.answeredCount,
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
