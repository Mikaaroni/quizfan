export type UserRole = 'HOST' | 'ADMIN';

export type QuestionType =
  | 'MCQ_SINGLE'
  | 'MCQ_MULTI'
  | 'TRUE_FALSE'
  | 'SHORT_ANSWER'
  | 'IMAGE'
  | 'VIDEO';

export type MediaType = 'NONE' | 'IMAGE' | 'VIDEO';

export type GameMode = 'CLASSIC' | 'SELF_PACED' | 'TEAM' | 'PRACTICE' | 'HOST_CONTROLLED';

export type PowerUpKind = 'DOUBLE_POINTS' | 'FIFTY_FIFTY' | 'STREAK_SHIELD';

export type SessionStatus = 'LOBBY' | 'ACTIVE' | 'PAUSED' | 'FINISHED' | 'CANCELLED';

export type GamePhase =
  | 'LOBBY'
  | 'COUNTDOWN'
  | 'QUESTION_ACTIVE'
  | 'PAUSED'
  | 'QUESTION_ENDED'
  | 'ANSWER_REVEALED'
  | 'LEADERBOARD'
  | 'FINISHED';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type ConnectionStatus = 'CONNECTED' | 'DISCONNECTED';

export interface AnswerOptionDTO {
  id: string;
  orderIndex: number;
  text: string;
  color: string;
  isCorrect: boolean;
}

export interface PlayerAnswerOptionDTO {
  id: string;
  orderIndex: number;
  text: string;
  color: string;
}

export interface QuestionDTO {
  id: string;
  orderIndex: number;
  type: QuestionType;
  title: string;
  mediaUrl: string | null;
  mediaType: MediaType;
  timeLimitSec: number | null;
  points: number;
  explanation: string | null;
  acceptedAnswers: string[];
  options: AnswerOptionDTO[];
}

export interface PlayerQuestionDTO {
  id: string;
  orderIndex: number;
  type: QuestionType;
  title: string;
  mediaUrl: string | null;
  mediaType: MediaType;
  timeLimitSec: number | null;
  points: number;
  options: PlayerAnswerOptionDTO[];
}

export interface GameSettingsDTO {
  mode: GameMode;
  maxParticipants: number;
  defaultDurationSec: number;
  defaultPoints: number;
  speedScoring: boolean;
  randomizeQuestions: boolean;
  randomizeOptions: boolean;
  showLeaderboardEachQ: boolean;
  allowLateJoin: boolean;
  requireApproval: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  showNicknames: boolean;
  autoAdvance: boolean;
  allowAnswerReview: boolean;
  powerUpsEnabled: boolean;
  redemptionEnabled: boolean;
  doubleFinaleEnabled: boolean;
  teamCount?: number;
}

export interface TeamDTO {
  id: string;
  name: string;
  color: string;
  totalScore: number;
  memberCount: number;
}

export interface ParticipantDTO {
  id: string;
  sessionId: string;
  teamId: string | null;
  nickname: string;
  avatar: string;
  approvalStatus: ApprovalStatus;
  connectionStatus: ConnectionStatus;
  isBlocked: boolean;
  isMuted: boolean;
  isDisqualified: boolean;
  score: number;
  streak: number;
  rank: number;
  prevRank: number;
  rankDelta: number;
  correctCount: number;
  answeredCount: number;
  accuracyPct: number;
  currentQuestionIndex: number;
  powerUps: PowerUpKind[];
  activePowerUp: PowerUpKind | null;
  redemptionUsed: boolean;
  isFinished: boolean;
  hasAnsweredCurrent: boolean;
  lastAnswerCorrect: boolean | null;
  lastPointsAwarded: number;
  joinedAt: string;
}

export interface OptionDistributionDTO {
  optionId: string;
  text: string;
  color: string;
  count: number;
  percentage: number;
  isCorrect: boolean;
}

export interface FastestCorrectDTO {
  participantId: string;
  nickname: string;
  avatar: string;
  responseTimeMs: number;
}

export interface AnswerStatsDTO {
  questionId: string;
  totalParticipants: number;
  answeredCount: number;
  unansweredCount: number;
  correctCount: number;
  incorrectCount: number;
  fastestCorrect: FastestCorrectDTO | null;
  distribution: OptionDistributionDTO[];
  shortAnswers: Array<{
    participantId: string;
    nickname: string;
    textAnswer: string;
    isCorrect: boolean;
  }>;
}

export interface LeaderboardEntryDTO {
  participantId: string;
  nickname: string;
  avatar: string;
  teamId: string | null;
  score: number;
  rank: number;
  prevRank: number;
  rankDelta: number;
  streak: number;
  delta: number;
  accuracyPct: number;
  correctCount: number;
  answeredCount: number;
}

export interface TimerStateDTO {
  enabled: boolean;
  isRunning: boolean;
  isPaused: boolean;
  durationMs: number;
  remainingMs: number;
  endsAt: number | null;
  countdownEndsAt?: number | null;
  phaseEndsAt?: number | null;
  serverNow: number;
}

export interface LobbyPlayerDTO {
  id: string;
  nickname: string;
  avatar: string;
  teamId: string | null;
}

export interface RivalAheadDTO {
  nickname: string;
  pointsBehind: number;
  rank: number;
}

export interface PlayerSelfResultDTO {
  isCorrect: boolean;
  pointsAwarded: number;
  explanation: string | null;
  correctOptionIds: string[];
  acceptedAnswers: string[];
  accuracyPct: number;
  rankDelta: number;
  rivalAhead: RivalAheadDTO | null;
  shieldSavedStreak?: boolean;
  powerUpEarned?: PowerUpKind | null;
  wasDoubleFinale?: boolean;
  wasDoubleBoost?: boolean;
}

export interface GameStateSyncPayload {
  sessionId: string;
  gamePin: string;
  quizTitle: string;
  phase: GamePhase;
  status: SessionStatus;
  isLobbyLocked: boolean;
  isReviewMode: boolean;
  isSelfPaced: boolean;
  isDoubleFinale: boolean;
  currentQuestionIndex: number;
  totalQuestions: number;
  settings: GameSettingsDTO;
  timer: TimerStateDTO;
  teams: TeamDTO[];
  // Role-specific fields
  hostQuestion?: QuestionDTO | null;
  playerQuestion?: PlayerQuestionDTO | null;
  revealedQuestion?: QuestionDTO | null;
  participants?: ParticipantDTO[];
  self?: ParticipantDTO | null;
  selfAnswered?: boolean;
  selfResult?: PlayerSelfResultDTO | null;
  eliminatedOptionIds?: string[];
  canRedeem?: boolean;
  isRedemptionActive?: boolean;
  answerStats?: AnswerStatsDTO | null;
  lobbyPlayers?: LobbyPlayerDTO[];
  leaderboard?: LeaderboardEntryDTO[];
  teamLeaderboard?: TeamDTO[];
}

export interface SessionReportQuestionDTO {
  questionId: string;
  orderIndex: number;
  title: string;
  type: QuestionType;
  points: number;
  totalAnswered: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPct: number;
  avgResponseTimeMs: number;
  distribution: OptionDistributionDTO[];
}

export interface SessionReportPlayerDTO {
  participantId: string;
  rank: number;
  nickname: string;
  avatar: string;
  teamName: string | null;
  score: number;
  correctCount: number;
  answeredCount: number;
  accuracyPct: number;
  streak: number;
  avgResponseTimeMs: number;
  answersByQuestionId: Record<string, { isCorrect: boolean; pointsAwarded: number; responseTimeMs: number }>;
}

export interface SessionReportDTO {
  sessionId: string;
  gamePin: string;
  quizId: string;
  quizTitle: string;
  mode: GameMode;
  status: SessionStatus;
  startedAt: string | null;
  endedAt: string | null;
  summary: {
    totalParticipants: number;
    totalQuestions: number;
    overallAccuracyPct: number;
    avgResponseTimeMs: number;
    completionRatePct: number;
    hardestQuestion: { index: number; title: string; accuracyPct: number } | null;
    easiestQuestion: { index: number; title: string; accuracyPct: number } | null;
  };
  questions: SessionReportQuestionDTO[];
  players: SessionReportPlayerDTO[];
}
