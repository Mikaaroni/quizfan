import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import {
  calculateScore,
  type AnswerStatsDTO,
  type ApprovalStatus,
  type ClientToServerEvents,
  type ConnectionStatus,
  type GamePhase,
  type GameSettingsDTO,
  type GameStateSyncPayload,
  type LeaderboardEntryDTO,
  type OptionDistributionDTO,
  type ParticipantDTO,
  type PlayerQuestionDTO,
  type QuestionDTO,
  type ServerToClientEvents,
  type SessionStatus,
  type TeamDTO,
  type TimerStateDTO,
} from '@quiz-platform/shared';
import { COLLECTIONS, getDb } from '../lib/firebase.js';
import { signParticipantToken } from '../lib/auth.js';

export interface RoomParticipant {
  id: string;
  sessionId: string;
  teamId: string | null;
  nickname: string;
  avatar: string;
  reconnectToken: string;
  approvalStatus: ApprovalStatus;
  connectionStatus: ConnectionStatus;
  isBlocked: boolean;
  isMuted: boolean;
  isDisqualified: boolean;
  score: number;
  streak: number;
  lastDelta: number;
  hasAnsweredCurrent: boolean;
  lastAnswerCorrect: boolean | null;
  lastPointsAwarded: number;
  joinedAt: string;
  socketId: string | null;
}

interface StoredAnswer {
  participantId: string;
  questionId: string;
  selectedOptionIds: string[];
  textAnswer: string | null;
  isCorrect: boolean;
  pointsAwarded: number;
  responseTimeMs: number;
}

export class GameRoom {
  public readonly sessionId: string;
  public readonly gamePin: string;
  public readonly hostId: string;
  public readonly quizTitle: string;
  public settings: GameSettingsDTO;
  public questions: QuestionDTO[];
  public teams: TeamDTO[];

  public phase: GamePhase = 'LOBBY';
  public status: SessionStatus = 'LOBBY';
  public currentQuestionIndex = 0;
  public isLobbyLocked = false;
  public isReviewMode = false;

  public participants = new Map<string, RoomParticipant>();
  private currentAnswers = new Map<string, StoredAnswer>();
  private optionOrderMap = new Map<string, string[]>(); // questionId -> shuffled optionIds

  // Authoritative timer state
  private timerEnabled = true;
  private durationMs = 20000;
  private remainingMs = 20000;
  private endsAt: number | null = null;
  private isTimerRunning = false;
  private isTimerPaused = false;
  private questionStartedAt: number | null = null;
  private timeoutHandle: NodeJS.Timeout | null = null;
  private syncInterval: NodeJS.Timeout | null = null;
  private countdownHandle: NodeJS.Timeout | null = null;

  private hostSocketIds = new Set<string>();
  private io: Server<ClientToServerEvents, ServerToClientEvents>;

  constructor(params: {
    io: Server<ClientToServerEvents, ServerToClientEvents>;
    sessionId: string;
    gamePin: string;
    hostId: string;
    quizTitle: string;
    settings: GameSettingsDTO;
    questions: QuestionDTO[];
    teams: TeamDTO[];
    status: SessionStatus;
    currentQuestionIndex: number;
    isLobbyLocked: boolean;
    participants: RoomParticipant[];
  }) {
    this.io = params.io;
    this.sessionId = params.sessionId;
    this.gamePin = params.gamePin;
    this.hostId = params.hostId;
    this.quizTitle = params.quizTitle;
    this.settings = params.settings;
    this.questions = params.questions;
    this.teams = params.teams;
    this.status = params.status;
    this.currentQuestionIndex = params.currentQuestionIndex;
    this.isLobbyLocked = params.isLobbyLocked;

    if (this.status === 'ACTIVE') this.phase = 'QUESTION_ACTIVE';
    else if (this.status === 'PAUSED') this.phase = 'PAUSED';
    else if (this.status === 'FINISHED') this.phase = 'FINISHED';

    for (const p of params.participants) {
      this.participants.set(p.id, p);
    }
  }

  public get hostRoom(): string {
    return `session:${this.sessionId}:host`;
  }

  public get playersRoom(): string {
    return `session:${this.sessionId}:players`;
  }

  public get waitingRoom(): string {
    return `session:${this.sessionId}:waiting`;
  }

  public registerHostSocket(socketId: string) {
    this.hostSocketIds.add(socketId);
  }

  public unregisterSocket(socketId: string) {
    this.hostSocketIds.delete(socketId);
    for (const p of this.participants.values()) {
      if (p.socketId === socketId) {
        p.socketId = null;
        p.connectionStatus = 'DISCONNECTED';
        getDb()
          .collection(COLLECTIONS.sessions)
          .doc(this.sessionId)
          .collection(COLLECTIONS.participants)
          .doc(p.id)
          .update({ connectionStatus: 'DISCONNECTED' })
          .catch(() => {});
        this.emitHostParticipants();
        break;
      }
    }
  }

  public getCurrentQuestion(): QuestionDTO | null {
    return this.questions[this.currentQuestionIndex] ?? null;
  }

  private getOrderedOptions(q: QuestionDTO) {
    if (!this.settings.randomizeOptions) return q.options;
    let order = this.optionOrderMap.get(q.id);
    if (!order) {
      order = [...q.options.map((o) => o.id)].sort(() => Math.random() - 0.5);
      this.optionOrderMap.set(q.id, order);
    }
    const byId = new Map(q.options.map((o) => [o.id, o]));
    return order.map((id) => byId.get(id)!).filter(Boolean);
  }

  private toPlayerQuestion(q: QuestionDTO): PlayerQuestionDTO {
    return {
      id: q.id,
      orderIndex: q.orderIndex,
      type: q.type,
      title: q.title,
      mediaUrl: q.mediaUrl,
      mediaType: q.mediaType,
      timeLimitSec: q.timeLimitSec,
      points: q.points,
      options: this.getOrderedOptions(q).map((o) => ({
        id: o.id,
        orderIndex: o.orderIndex,
        text: o.text,
        color: o.color,
      })),
    };
  }

  public getTimerState(): TimerStateDTO {
    const now = Date.now();
    const remaining =
      this.isTimerRunning && !this.isTimerPaused && this.endsAt
        ? Math.max(0, this.endsAt - now)
        : this.remainingMs;

    return {
      enabled: this.timerEnabled,
      isRunning: this.isTimerRunning,
      isPaused: this.isTimerPaused,
      durationMs: this.durationMs,
      remainingMs: remaining,
      endsAt: this.endsAt,
      serverNow: now,
    };
  }

  private getRankedParticipants(): ParticipantDTO[] {
    const list = Array.from(this.participants.values()).filter(
      (p) => p.approvalStatus === 'APPROVED' && !p.isBlocked
    );
    list.sort((a, b) => b.score - a.score || a.joinedAt.localeCompare(b.joinedAt));
    return list.map((p, idx) => ({
      id: p.id,
      sessionId: p.sessionId,
      teamId: p.teamId,
      nickname: p.nickname,
      avatar: p.avatar,
      approvalStatus: p.approvalStatus,
      connectionStatus: p.connectionStatus,
      isBlocked: p.isBlocked,
      isMuted: p.isMuted,
      isDisqualified: p.isDisqualified,
      score: p.score,
      streak: p.streak,
      rank: idx + 1,
      hasAnsweredCurrent: p.hasAnsweredCurrent,
      lastAnswerCorrect: p.lastAnswerCorrect,
      lastPointsAwarded: p.lastPointsAwarded,
      joinedAt: p.joinedAt,
    }));
  }

  private getAllParticipantsForHost(): ParticipantDTO[] {
    const ranked = this.getRankedParticipants();
    const rankById = new Map(ranked.map((r) => [r.id, r.rank]));
    return Array.from(this.participants.values())
      .sort((a, b) => b.score - a.score || a.joinedAt.localeCompare(b.joinedAt))
      .map((p) => ({
        id: p.id,
        sessionId: p.sessionId,
        teamId: p.teamId,
        nickname: p.nickname,
        avatar: p.avatar,
        approvalStatus: p.approvalStatus,
        connectionStatus: p.connectionStatus,
        isBlocked: p.isBlocked,
        isMuted: p.isMuted,
        isDisqualified: p.isDisqualified,
        score: p.score,
        streak: p.streak,
        rank: rankById.get(p.id) ?? 0,
        hasAnsweredCurrent: p.hasAnsweredCurrent,
        lastAnswerCorrect: p.lastAnswerCorrect,
        lastPointsAwarded: p.lastPointsAwarded,
        joinedAt: p.joinedAt,
      }));
  }

  public getLeaderboard(): LeaderboardEntryDTO[] {
    return this.getRankedParticipants()
      .filter((p) => !p.isDisqualified)
      .map((p) => {
        const raw = this.participants.get(p.id);
        return {
          participantId: p.id,
          nickname: this.settings.showNicknames ? p.nickname : `Player #${p.rank}`,
          avatar: p.avatar,
          teamId: p.teamId,
          score: p.score,
          rank: p.rank,
          streak: p.streak,
          delta: raw?.lastDelta ?? 0,
        };
      });
  }

  public getTeamLeaderboard(): TeamDTO[] {
    const totals = new Map<string, { score: number; count: number }>();
    for (const t of this.teams) {
      totals.set(t.id, { score: 0, count: 0 });
    }
    for (const p of this.participants.values()) {
      if (p.approvalStatus === 'APPROVED' && !p.isBlocked && !p.isDisqualified && p.teamId) {
        const entry = totals.get(p.teamId);
        if (entry) {
          entry.score += p.score;
          entry.count += 1;
        }
      }
    }
    return this.teams
      .map((t) => {
        const entry = totals.get(t.id) ?? { score: 0, count: 0 };
        return {
          ...t,
          totalScore: entry.score,
          memberCount: entry.count,
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore);
  }

  public getAnswerStats(): AnswerStatsDTO | null {
    const q = this.getCurrentQuestion();
    if (!q) return null;

    const activePlayers = Array.from(this.participants.values()).filter(
      (p) => p.approvalStatus === 'APPROVED' && !p.isBlocked && !p.isDisqualified
    );
    const totalParticipants = activePlayers.length;
    const answers = Array.from(this.currentAnswers.values()).filter((a) => a.questionId === q.id);
    const answeredCount = answers.length;
    const unansweredCount = Math.max(0, totalParticipants - answeredCount);
    const correctCount = answers.filter((a) => a.isCorrect).length;
    const incorrectCount = answeredCount - correctCount;

    const distribution: OptionDistributionDTO[] = q.options.map((opt) => {
      const count = answers.filter((a) => a.selectedOptionIds.includes(opt.id)).length;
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
        ? answers.map((a) => ({
            participantId: a.participantId,
            nickname: this.participants.get(a.participantId)?.nickname ?? 'Player',
            textAnswer: a.textAnswer ?? '',
            isCorrect: a.isCorrect,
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

  public buildHostState(): GameStateSyncPayload {
    const q = this.getCurrentQuestion();
    return {
      sessionId: this.sessionId,
      gamePin: this.gamePin,
      quizTitle: this.quizTitle,
      phase: this.phase,
      status: this.status,
      isLobbyLocked: this.isLobbyLocked,
      isReviewMode: this.isReviewMode,
      currentQuestionIndex: this.currentQuestionIndex,
      totalQuestions: this.questions.length,
      settings: this.settings,
      timer: this.getTimerState(),
      teams: this.getTeamLeaderboard(),
      hostQuestion: q,
      participants: this.getAllParticipantsForHost(),
      answerStats: this.getAnswerStats(),
      leaderboard: this.getLeaderboard(),
      teamLeaderboard: this.getTeamLeaderboard(),
    };
  }

  public buildPlayerState(participantId: string): GameStateSyncPayload {
    const q = this.getCurrentQuestion();
    const selfRaw = this.participants.get(participantId);
    const ranked = this.getRankedParticipants();
    const self = ranked.find((r) => r.id === participantId) ?? (selfRaw ? { ...selfRaw, rank: 0 } : null);

    const canReveal =
      this.phase === 'ANSWER_REVEALED' ||
      this.phase === 'LEADERBOARD' ||
      this.phase === 'FINISHED' ||
      (this.isReviewMode && this.settings.allowAnswerReview);

    const ans = q ? this.currentAnswers.get(participantId) : undefined;
    const selfResult =
      canReveal && q
        ? {
            isCorrect: ans?.isCorrect ?? false,
            pointsAwarded: ans?.pointsAwarded ?? 0,
            explanation: this.settings.allowAnswerReview ? q.explanation : null,
            correctOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id),
            acceptedAnswers: q.acceptedAnswers,
          }
        : null;

    const showBoard =
      this.phase === 'LEADERBOARD' ||
      this.phase === 'FINISHED';

    return {
      sessionId: this.sessionId,
      gamePin: this.gamePin,
      quizTitle: this.quizTitle,
      phase: this.phase,
      status: this.status,
      isLobbyLocked: this.isLobbyLocked,
      isReviewMode: this.isReviewMode,
      currentQuestionIndex: this.currentQuestionIndex,
      totalQuestions: this.questions.length,
      settings: this.settings,
      timer: this.getTimerState(),
      teams: this.getTeamLeaderboard(),
      playerQuestion: q && this.phase !== 'LOBBY' && this.phase !== 'FINISHED' ? this.toPlayerQuestion(q) : null,
      revealedQuestion: canReveal ? q : null,
      self,
      selfAnswered: Boolean(selfRaw?.hasAnsweredCurrent),
      selfResult,
      leaderboard: showBoard && this.settings.mode !== 'PRACTICE' ? this.getLeaderboard() : undefined,
      teamLeaderboard: showBoard && this.settings.mode === 'TEAM' ? this.getTeamLeaderboard() : undefined,
    };
  }

  public broadcastState() {
    this.io.to(this.hostRoom).emit('game:state_sync', this.buildHostState());
    for (const p of this.participants.values()) {
      if (p.socketId && p.connectionStatus === 'CONNECTED') {
        this.io.to(p.socketId).emit('game:state_sync', this.buildPlayerState(p.id));
      }
    }
  }

  private emitHostParticipants() {
    this.io.to(this.hostRoom).emit('host:participants_update', this.getAllParticipantsForHost());
  }

  private emitTimerSync() {
    const timer = this.getTimerState();
    this.io.to(this.hostRoom).emit('timer:sync', timer);
    this.io.to(this.playersRoom).emit('timer:sync', timer);
  }

  private clearTimerHandles() {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    if (this.countdownHandle) {
      clearTimeout(this.countdownHandle);
      this.countdownHandle = null;
    }
  }

  private startQuestionTimer(secondsOverride?: number) {
    this.clearTimerHandles();
    const q = this.getCurrentQuestion();
    if (!q) return;

    const sec =
      secondsOverride !== undefined
        ? secondsOverride
        : q.timeLimitSec !== null && q.timeLimitSec !== undefined
          ? q.timeLimitSec
          : this.settings.defaultDurationSec;

    if (sec <= 0 || this.settings.defaultDurationSec === 0 && q.timeLimitSec === null) {
      this.timerEnabled = false;
      this.durationMs = 0;
      this.remainingMs = 0;
      this.endsAt = null;
      this.isTimerRunning = false;
      this.isTimerPaused = false;
      this.questionStartedAt = Date.now();
      return;
    }

    this.timerEnabled = true;
    this.durationMs = sec * 1000;
    this.remainingMs = this.durationMs;
    this.questionStartedAt = Date.now();
    this.endsAt = this.questionStartedAt + this.durationMs;
    this.isTimerRunning = true;
    this.isTimerPaused = false;

    this.scheduleTimerExpiration(this.durationMs);
  }

  private scheduleTimerExpiration(ms: number) {
    if (this.timeoutHandle) clearTimeout(this.timeoutHandle);
    if (this.syncInterval) clearInterval(this.syncInterval);

    this.timeoutHandle = setTimeout(() => {
      this.onTimerExpired();
    }, Math.max(0, ms));

    this.syncInterval = setInterval(() => {
      if (this.isTimerRunning && !this.isTimerPaused) {
        this.emitTimerSync();
      }
    }, 1000);
  }

  private onTimerExpired() {
    this.clearTimerHandles();
    this.isTimerRunning = false;
    this.isTimerPaused = false;
    this.remainingMs = 0;
    this.endsAt = null;

    if (this.phase === 'QUESTION_ACTIVE') {
      this.phase = 'QUESTION_ENDED';
      this.broadcastState();

      if (this.settings.autoAdvance && this.settings.mode !== 'HOST_CONTROLLED') {
        setTimeout(() => {
          if (this.phase === 'QUESTION_ENDED') {
            this.revealAnswer();
          }
        }, 1200);
      }
    }
  }

  // --- HOST GAME CONTROLS ---

  public async startGame() {
    if (this.questions.length === 0) throw new Error('Quiz has no questions');
    if (this.settings.randomizeQuestions) {
      this.questions = [...this.questions].sort(() => Math.random() - 0.5);
    }

    this.status = 'ACTIVE';
    this.currentQuestionIndex = 0;
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .update({ status: 'ACTIVE', startedAt: new Date().toISOString(), currentQuestionIndex: 0 });

    this.beginQuestion(0);
  }

  private beginQuestion(index: number, rerun = false) {
    this.clearTimerHandles();
    this.currentQuestionIndex = index;
    this.isReviewMode = false;
    this.currentAnswers.clear();

    for (const p of this.participants.values()) {
      p.hasAnsweredCurrent = false;
      p.lastAnswerCorrect = null;
      p.lastPointsAwarded = 0;
      p.lastDelta = 0;
    }

    getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .update({ currentQuestionIndex: index })
      .catch(() => {});

    this.phase = 'COUNTDOWN';
    this.broadcastState();

    // Brief 2-second "Get Ready" countdown before activating question
    const countdownMs = rerun ? 500 : 1500;
    this.countdownHandle = setTimeout(() => {
      this.phase = 'QUESTION_ACTIVE';
      this.startQuestionTimer();
      this.broadcastState();
    }, countdownMs);
  }

  public async pauseGame() {
    if (this.phase !== 'QUESTION_ACTIVE') return;
    this.pauseTimer();
    this.phase = 'PAUSED';
    this.status = 'PAUSED';
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .update({ status: 'PAUSED' });
    this.broadcastState();
  }

  public async resumeGame() {
    if (this.phase !== 'PAUSED') return;
    this.phase = 'QUESTION_ACTIVE';
    this.status = 'ACTIVE';
    this.resumeTimer();
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .update({ status: 'ACTIVE' });
    this.broadcastState();
  }

  public async nextQuestion() {
    if (this.currentQuestionIndex + 1 >= this.questions.length) {
      await this.endGame();
      return;
    }
    this.beginQuestion(this.currentQuestionIndex + 1);
  }

  public async prevQuestion(rerun = false) {
    if (this.currentQuestionIndex <= 0) return;
    const prevIdx = this.currentQuestionIndex - 1;
    if (rerun) {
      const q = this.questions[prevIdx];
      if (q) {
        await this.rollbackQuestionScores(q.id);
      }
      this.beginQuestion(prevIdx, true);
    } else {
      // Review Mode: display previous question & revealed answer without changing scores
      this.clearTimerHandles();
      this.currentQuestionIndex = prevIdx;
      this.isReviewMode = true;
      this.isTimerRunning = false;
      this.isTimerPaused = false;
      this.phase = 'ANSWER_REVEALED';
      await this.loadAnswersForQuestion(this.questions[prevIdx].id);
      this.broadcastState();
    }
  }

  public async skipQuestion() {
    this.clearTimerHandles();
    this.isTimerRunning = false;
    this.isTimerPaused = false;
    await this.nextQuestion();
  }

  public async restartQuestion() {
    const q = this.getCurrentQuestion();
    if (!q) return;
    await this.rollbackQuestionScores(q.id);
    this.beginQuestion(this.currentQuestionIndex, true);
  }

  private async rollbackQuestionScores(questionId: string) {
    const db = getDb();
    const sessionRef = db.collection(COLLECTIONS.sessions).doc(this.sessionId);
    const prevAnswersSnap = await sessionRef
      .collection(COLLECTIONS.answers)
      .where('questionId', '==', questionId)
      .get();

    const batch = db.batch();
    for (const ansDoc of prevAnswersSnap.docs) {
      const ans = ansDoc.data();
      const p = this.participants.get(ans.participantId as string);
      if (p && (ans.pointsAwarded as number) > 0) {
        p.score = Math.max(0, p.score - (ans.pointsAwarded as number));
        batch.update(sessionRef.collection(COLLECTIONS.participants).doc(p.id), { score: p.score });
      }
      batch.delete(ansDoc.ref);
    }
    await batch.commit();
    this.currentAnswers.clear();
  }

  private async loadAnswersForQuestion(questionId: string) {
    this.currentAnswers.clear();
    const db = getDb();
    const snap = await db
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.answers)
      .where('questionId', '==', questionId)
      .get();

    for (const d of snap.docs) {
      const r = d.data();
      let selected: string[] = [];
      if (Array.isArray(r.selectedOptionIds)) {
        selected = r.selectedOptionIds;
      } else if (typeof r.selectedOptionIds === 'string') {
        try {
          selected = JSON.parse(r.selectedOptionIds || '[]');
        } catch {
          selected = [];
        }
      }
      this.currentAnswers.set(r.participantId as string, {
        participantId: r.participantId as string,
        questionId: r.questionId as string,
        selectedOptionIds: selected,
        textAnswer: (r.textAnswer as string | null) ?? null,
        isCorrect: Boolean(r.isCorrect),
        pointsAwarded: (r.pointsAwarded as number) ?? 0,
        responseTimeMs: (r.responseTimeMs as number) ?? 0,
      });
    }
  }

  public revealAnswer() {
    this.clearTimerHandles();
    this.isTimerRunning = false;
    this.isTimerPaused = false;
    this.phase = 'ANSWER_REVEALED';
    this.broadcastState();
  }

  public showLeaderboard() {
    this.clearTimerHandles();
    this.isTimerRunning = false;
    this.isTimerPaused = false;
    this.phase = 'LEADERBOARD';
    this.broadcastState();
  }

  public async endGame() {
    this.clearTimerHandles();
    this.isTimerRunning = false;
    this.isTimerPaused = false;
    this.phase = 'FINISHED';
    this.status = 'FINISHED';

    const leaderboard = this.getLeaderboard();
    const db = getDb();
    const sessionRef = db.collection(COLLECTIONS.sessions).doc(this.sessionId);
    const allAnswersSnap = await sessionRef.collection(COLLECTIONS.answers).get();
    const allAnswers = allAnswersSnap.docs.map((d) => d.data());
    const correctTotal = allAnswers.filter((a) => Boolean(a.isCorrect)).length;
    const avgAccuracy = allAnswers.length > 0 ? Math.round((correctTotal / allAnswers.length) * 100) : 0;

    const completedAt = new Date().toISOString();
    await sessionRef.update({
      status: 'FINISHED',
      endedAt: completedAt,
      history: {
        totalParticipants: leaderboard.length,
        totalQuestions: this.questions.length,
        averageAccuracy: avgAccuracy,
        finalStandings: leaderboard,
        completedAt,
      },
    });

    this.broadcastState();
  }

  // --- TIMER CONTROLS ---

  public pauseTimer() {
    if (!this.timerEnabled || !this.isTimerRunning || this.isTimerPaused) return;
    const now = Date.now();
    this.remainingMs = this.endsAt ? Math.max(0, this.endsAt - now) : this.remainingMs;
    this.endsAt = null;
    this.isTimerPaused = true;
    this.clearTimerHandles();
    this.emitTimerSync();
  }

  public resumeTimer() {
    if (!this.timerEnabled || !this.isTimerPaused) return;
    this.isTimerPaused = false;
    this.isTimerRunning = true;
    this.endsAt = Date.now() + this.remainingMs;
    this.scheduleTimerExpiration(this.remainingMs);
    this.emitTimerSync();
  }

  public addTime(seconds: number) {
    if (!this.timerEnabled || seconds <= 0) return;
    const addMs = seconds * 1000;
    this.durationMs += addMs;
    if (this.isTimerPaused || !this.isTimerRunning) {
      this.remainingMs += addMs;
    } else if (this.endsAt) {
      this.endsAt += addMs;
      this.remainingMs = Math.max(0, this.endsAt - Date.now());
      this.scheduleTimerExpiration(this.remainingMs);
    }
    this.emitTimerSync();
  }

  public reduceTime(seconds: number) {
    if (!this.timerEnabled || seconds <= 0) return;
    const subMs = seconds * 1000;
    if (this.isTimerPaused || !this.isTimerRunning) {
      this.remainingMs = Math.max(1000, this.remainingMs - subMs);
    } else if (this.endsAt) {
      this.remainingMs = Math.max(1000, this.endsAt - Date.now() - subMs);
      this.endsAt = Date.now() + this.remainingMs;
      this.scheduleTimerExpiration(this.remainingMs);
    }
    this.emitTimerSync();
  }

  public setTimer(seconds: number) {
    if (seconds <= 0) {
      this.disableTimer();
      return;
    }
    this.timerEnabled = true;
    this.durationMs = seconds * 1000;
    this.remainingMs = this.durationMs;
    if (this.phase === 'QUESTION_ACTIVE') {
      this.isTimerRunning = true;
      this.isTimerPaused = false;
      this.endsAt = Date.now() + this.durationMs;
      this.scheduleTimerExpiration(this.durationMs);
    }
    this.emitTimerSync();
  }

  public endTimerNow() {
    if (this.phase === 'QUESTION_ACTIVE' || this.phase === 'PAUSED') {
      this.onTimerExpired();
    }
  }

  public disableTimer() {
    this.clearTimerHandles();
    this.timerEnabled = false;
    this.isTimerRunning = false;
    this.isTimerPaused = false;
    this.durationMs = 0;
    this.remainingMs = 0;
    this.endsAt = null;
    this.emitTimerSync();
  }

  // --- PARTICIPANT MANAGEMENT ---

  public async joinPlayer(params: {
    nickname: string;
    avatar: string;
    teamId?: string;
    socketId: string;
  }): Promise<{ participant: RoomParticipant; participantToken: string }> {
    if (this.isLobbyLocked) {
      throw new Error('Lobby is locked by the Host');
    }
    if (this.status === 'FINISHED' || this.status === 'CANCELLED') {
      throw new Error('This game session has already ended');
    }
    if (this.status !== 'LOBBY' && !this.settings.allowLateJoin) {
      throw new Error('Late joining is disabled for this session');
    }

    const activeCount = Array.from(this.participants.values()).filter((p) => !p.isBlocked).length;
    if (activeCount >= this.settings.maxParticipants) {
      throw new Error('Session has reached maximum participant capacity');
    }

    // Check duplicate nickname (case-insensitive)
    const normalized = params.nickname.trim().toLowerCase();
    for (const existing of this.participants.values()) {
      if (existing.nickname.toLowerCase() === normalized) {
        if (existing.isBlocked) {
          throw new Error('You have been blocked from this session');
        }
        throw new Error('Nickname is already taken in this session');
      }
    }

    // Team assignment in TEAM mode
    let assignedTeamId: string | null = null;
    if (this.settings.mode === 'TEAM' && this.teams.length > 0) {
      if (params.teamId && this.teams.some((t) => t.id === params.teamId)) {
        assignedTeamId = params.teamId;
      } else {
        // Auto-balance to team with fewest members
        const counts = new Map<string, number>(this.teams.map((t) => [t.id, 0]));
        for (const p of this.participants.values()) {
          if (p.teamId && counts.has(p.teamId)) {
            counts.set(p.teamId, counts.get(p.teamId)! + 1);
          }
        }
        assignedTeamId = [...counts.entries()].sort((a, b) => a[1] - b[1])[0][0];
      }
    }

    const approvalStatus: ApprovalStatus = this.settings.requireApproval ? 'PENDING' : 'APPROVED';
    const reconnectToken = crypto.randomUUID();
    const participantId = crypto.randomUUID();
    const joinedAt = new Date().toISOString();

    const created = {
      id: participantId,
      sessionId: this.sessionId,
      teamId: assignedTeamId,
      nickname: params.nickname.trim(),
      avatar: params.avatar,
      reconnectToken,
      approvalStatus,
      connectionStatus: 'CONNECTED' as ConnectionStatus,
      isBlocked: false,
      isMuted: false,
      isDisqualified: false,
      score: 0,
      streak: 0,
      joinedAt,
    };

    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(participantId)
      .set(created);

    const participant: RoomParticipant = {
      id: created.id,
      sessionId: this.sessionId,
      teamId: created.teamId,
      nickname: created.nickname,
      avatar: created.avatar,
      reconnectToken: created.reconnectToken,
      approvalStatus,
      connectionStatus: 'CONNECTED',
      isBlocked: false,
      isMuted: false,
      isDisqualified: false,
      score: 0,
      streak: 0,
      lastDelta: 0,
      hasAnsweredCurrent: false,
      lastAnswerCorrect: null,
      lastPointsAwarded: 0,
      joinedAt,
      socketId: params.socketId,
    };

    this.participants.set(participant.id, participant);
    const participantToken = signParticipantToken({
      participantId: participant.id,
      sessionId: this.sessionId,
    });

    this.emitHostParticipants();
    return { participant, participantToken };
  }

  public async rejoinPlayer(participantId: string, socketId: string): Promise<RoomParticipant> {
    const p = this.participants.get(participantId);
    if (!p) throw new Error('Participant not found in session');
    if (p.isBlocked) throw new Error('You have been blocked from this session');
    if (p.approvalStatus === 'REJECTED') throw new Error('Your join request was rejected');

    p.socketId = socketId;
    p.connectionStatus = 'CONNECTED';
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(p.id)
      .update({ connectionStatus: 'CONNECTED' });
    this.emitHostParticipants();
    return p;
  }

  public async toggleLobbyLock(locked: boolean) {
    this.isLobbyLocked = locked;
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .update({ isLobbyLocked: locked });
    this.broadcastState();
  }

  public async approveParticipant(participantId: string, approved: boolean) {
    const p = this.participants.get(participantId);
    if (!p) return;

    p.approvalStatus = approved ? 'APPROVED' : 'REJECTED';
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(p.id)
      .update({ approvalStatus: p.approvalStatus });

    if (p.socketId) {
      const sock = this.io.sockets.sockets.get(p.socketId);
      if (sock) {
        sock.leave(this.waitingRoom);
        if (approved) {
          sock.join(this.playersRoom);
          sock.emit('player:approval_result', { approved: true });
          sock.emit('game:state_sync', this.buildPlayerState(p.id));
        } else {
          sock.emit('player:approval_result', { approved: false });
          sock.emit('player:kicked', { reason: 'Join request declined by Host', blocked: false });
        }
      }
    }
    this.emitHostParticipants();
  }

  public async removeParticipant(participantId: string, block = false) {
    const p = this.participants.get(participantId);
    if (!p) return;

    if (p.socketId) {
      this.io.to(p.socketId).emit('player:kicked', {
        reason: block ? 'You were blocked by the Host' : 'You were removed by the Host',
        blocked: block,
      });
      const sock = this.io.sockets.sockets.get(p.socketId);
      sock?.leave(this.playersRoom);
      sock?.leave(this.waitingRoom);
    }

    const participantRef = getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(participantId);

    if (block) {
      p.isBlocked = true;
      p.connectionStatus = 'DISCONNECTED';
      p.socketId = null;
      await participantRef.update({ isBlocked: true, connectionStatus: 'DISCONNECTED' });
    } else {
      this.participants.delete(participantId);
      await participantRef.delete().catch(() => {});
    }

    this.emitHostParticipants();
  }

  public async muteParticipant(participantId: string, muted: boolean) {
    const p = this.participants.get(participantId);
    if (!p) return;
    p.isMuted = muted;
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(p.id)
      .update({ isMuted: muted });
    this.broadcastState();
  }

  public async disqualifyParticipant(participantId: string, disqualified: boolean) {
    const p = this.participants.get(participantId);
    if (!p) return;
    p.isDisqualified = disqualified;
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(p.id)
      .update({ isDisqualified: disqualified });
    this.broadcastState();
  }

  public async adjustScore(participantId: string, delta: number) {
    const p = this.participants.get(participantId);
    if (!p) return;
    p.score = Math.max(0, p.score + delta);
    p.lastDelta = delta;
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(p.id)
      .update({ score: p.score });
    this.broadcastState();
  }

  public async resetScore(participantId: string) {
    const p = this.participants.get(participantId);
    if (!p) return;
    p.score = 0;
    p.streak = 0;
    p.lastDelta = 0;
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(p.id)
      .update({ score: 0, streak: 0 });
    this.broadcastState();
  }

  public async assignTeam(participantId: string, teamId: string) {
    const p = this.participants.get(participantId);
    if (!p || !this.teams.some((t) => t.id === teamId)) return;
    p.teamId = teamId;
    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .collection(COLLECTIONS.participants)
      .doc(p.id)
      .update({ teamId });
    this.broadcastState();
  }

  public async overrideAnswer(participantId: string, questionId: string, isCorrect: boolean) {
    const p = this.participants.get(participantId);
    const q = this.questions.find((item) => item.id === questionId);
    if (!p || !q) return;

    const existing = this.currentAnswers.get(participantId);
    const newPoints = isCorrect ? q.points || this.settings.defaultPoints : 0;
    const oldPoints = existing?.pointsAwarded ?? 0;
    const diff = newPoints - oldPoints;

    p.score = Math.max(0, p.score + diff);
    p.lastAnswerCorrect = isCorrect;
    p.lastPointsAwarded = newPoints;
    p.lastDelta = diff;

    if (existing) {
      existing.isCorrect = isCorrect;
      existing.pointsAwarded = newPoints;
    }

    const sessionRef = getDb().collection(COLLECTIONS.sessions).doc(this.sessionId);
    const answerDocId = `${participantId}_${questionId}`;
    await Promise.all([
      sessionRef
        .collection(COLLECTIONS.answers)
        .doc(answerDocId)
        .set({ isCorrect, pointsAwarded: newPoints }, { merge: true }),
      sessionRef.collection(COLLECTIONS.participants).doc(p.id).update({ score: p.score }),
    ]);

    this.broadcastState();
  }

  public async updateAudio(audio: { musicEnabled?: boolean; sfxEnabled?: boolean }) {
    if (audio.musicEnabled !== undefined) this.settings.musicEnabled = audio.musicEnabled;
    if (audio.sfxEnabled !== undefined) this.settings.sfxEnabled = audio.sfxEnabled;

    await getDb()
      .collection(COLLECTIONS.sessions)
      .doc(this.sessionId)
      .update({
        'settings.musicEnabled': this.settings.musicEnabled,
        'settings.sfxEnabled': this.settings.sfxEnabled,
      });

    const payload = {
      musicEnabled: this.settings.musicEnabled,
      sfxEnabled: this.settings.sfxEnabled,
    };
    this.io.to(this.hostRoom).emit('audio:state', payload);
    this.io.to(this.playersRoom).emit('audio:state', payload);
  }

  // --- ANSWER SUBMISSION & SERVER-AUTHORITATIVE SCORING ---

  public async submitAnswer(params: {
    participantId: string;
    questionId: string;
    selectedOptionIds: string[];
    textAnswer?: string;
  }) {
    if (this.phase !== 'QUESTION_ACTIVE' || this.isReviewMode) {
      throw new Error('Question is not currently accepting answers');
    }

    const p = this.participants.get(params.participantId);
    if (!p) throw new Error('Participant not found');
    if (p.approvalStatus !== 'APPROVED' || p.isBlocked) throw new Error('Not authorized to answer');
    if (p.isDisqualified) throw new Error('You have been disqualified');
    if (p.hasAnsweredCurrent || this.currentAnswers.has(p.id)) {
      throw new Error('Duplicate answer submission is not allowed');
    }

    const q = this.getCurrentQuestion();
    if (!q || q.id !== params.questionId) {
      throw new Error('Question mismatch');
    }

    const now = Date.now();
    if (this.timerEnabled && this.endsAt && now > this.endsAt + 400) {
      throw new Error('Time has expired for this question');
    }

    const responseTimeMs = this.questionStartedAt ? Math.max(0, now - this.questionStartedAt) : 0;

    // Evaluate correctness on the server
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
      // MCQ_SINGLE, TRUE_FALSE, IMAGE, VIDEO
      const selectedId = params.selectedOptionIds[0];
      isCorrect = Boolean(selectedId && q.options.some((o) => o.id === selectedId && o.isCorrect));
    }

    const basePoints = q.points ?? this.settings.defaultPoints;
    const pointsAwarded = calculateScore({
      basePoints,
      isCorrect,
      speedScoring: this.settings.speedScoring,
      timeLimitMs: this.timerEnabled ? this.durationMs : null,
      responseTimeMs,
      streak: p.streak,
    });

    p.hasAnsweredCurrent = true;
    p.lastAnswerCorrect = isCorrect;
    p.lastPointsAwarded = pointsAwarded;
    p.lastDelta = pointsAwarded;
    p.streak = isCorrect ? p.streak + 1 : 0;
    p.score += pointsAwarded;

    const stored: StoredAnswer = {
      participantId: p.id,
      questionId: q.id,
      selectedOptionIds: params.selectedOptionIds,
      textAnswer: params.textAnswer?.trim() ?? null,
      isCorrect,
      pointsAwarded,
      responseTimeMs,
    };
    this.currentAnswers.set(p.id, stored);

    // Persist to DB
    const sessionRef = getDb().collection(COLLECTIONS.sessions).doc(this.sessionId);
    const answerDocId = `${p.id}_${q.id}`;
    await Promise.all([
      sessionRef.collection(COLLECTIONS.answers).doc(answerDocId).set({
        id: answerDocId,
        sessionId: this.sessionId,
        participantId: p.id,
        questionId: q.id,
        selectedOptionIds: params.selectedOptionIds,
        textAnswer: stored.textAnswer,
        isCorrect,
        pointsAwarded,
        responseTimeMs,
        submittedAt: new Date().toISOString(),
      }),
      sessionRef.collection(COLLECTIONS.participants).doc(p.id).update({
        score: p.score,
        streak: p.streak,
      }),
    ]);

    // Notify Host in real time
    const stats = this.getAnswerStats();
    if (stats) {
      this.io.to(this.hostRoom).emit('host:answer_stats', stats);
    }
    this.emitHostParticipants();

    // Update the player's own state (without revealing correctness yet!)
    if (p.socketId) {
      this.io.to(p.socketId).emit('game:state_sync', this.buildPlayerState(p.id));
    }

    // If all connected approved non-disqualified players have answered, end timer early
    const eligible = Array.from(this.participants.values()).filter(
      (item) =>
        item.approvalStatus === 'APPROVED' &&
        !item.isBlocked &&
        !item.isDisqualified &&
        item.connectionStatus === 'CONNECTED'
    );
    if (eligible.length > 0 && eligible.every((item) => item.hasAnsweredCurrent)) {
      this.onTimerExpired();
    }
  }

  public cleanup() {
    this.clearTimerHandles();
  }
}
