export type UserRole = 'HOST' | 'ADMIN';

export type QuestionType =
  | 'MCQ_SINGLE'
  | 'MCQ_MULTI'
  | 'TRUE_FALSE'
  | 'SHORT_ANSWER'
  | 'IMAGE'
  | 'VIDEO';

export type MediaType = 'NONE' | 'IMAGE' | 'VIDEO';

export type GameMode = 'CLASSIC' | 'TEAM' | 'PRACTICE' | 'HOST_CONTROLLED';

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

export interface AnswerStatsDTO {
  questionId: string;
  totalParticipants: number;
  answeredCount: number;
  unansweredCount: number;
  correctCount: number;
  incorrectCount: number;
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
  streak: number;
  delta: number;
}

export interface TimerStateDTO {
  enabled: boolean;
  isRunning: boolean;
  isPaused: boolean;
  durationMs: number;
  remainingMs: number;
  endsAt: number | null;
  countdownEndsAt?: number | null;
  serverNow: number;
}

export interface LobbyPlayerDTO {
  id: string;
  nickname: string;
  avatar: string;
  teamId: string | null;
}

export interface GameStateSyncPayload {
  sessionId: string;
  gamePin: string;
  quizTitle: string;
  phase: GamePhase;
  status: SessionStatus;
  isLobbyLocked: boolean;
  isReviewMode: boolean;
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
  selfResult?: {
    isCorrect: boolean;
    pointsAwarded: number;
    explanation: string | null;
    correctOptionIds: string[];
    acceptedAnswers: string[];
  } | null;
  answerStats?: AnswerStatsDTO | null;
  lobbyPlayers?: LobbyPlayerDTO[];
  leaderboard?: LeaderboardEntryDTO[];
  teamLeaderboard?: TeamDTO[];
}
