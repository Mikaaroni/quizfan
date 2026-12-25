import type {
  AnswerStatsDTO,
  GameSettingsDTO,
  GameStateSyncPayload,
  ParticipantDTO,
  TimerStateDTO,
} from './types.js';

export interface SocketAck<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface ClientToServerEvents {
  // Host connection & game flow
  'host:join': (payload: { sessionId: string }, cb?: (ack: SocketAck<GameStateSyncPayload>) => void) => void;
  'host:start_game': (cb?: (ack: SocketAck) => void) => void;
  'host:pause_game': (cb?: (ack: SocketAck) => void) => void;
  'host:resume_game': (cb?: (ack: SocketAck) => void) => void;
  'host:end_game': (cb?: (ack: SocketAck) => void) => void;
  'host:next_question': (cb?: (ack: SocketAck) => void) => void;
  'host:prev_question': (payload?: { rerun?: boolean }, cb?: (ack: SocketAck) => void) => void;
  'host:skip_question': (cb?: (ack: SocketAck) => void) => void;
  'host:restart_question': (cb?: (ack: SocketAck) => void) => void;
  'host:reveal_answer': (cb?: (ack: SocketAck) => void) => void;
  'host:show_leaderboard': (cb?: (ack: SocketAck) => void) => void;

  // Host timer controls
  'host:timer_pause': (cb?: (ack: SocketAck) => void) => void;
  'host:timer_resume': (cb?: (ack: SocketAck) => void) => void;
  'host:timer_add': (payload: { seconds: number }, cb?: (ack: SocketAck) => void) => void;
  'host:timer_reduce': (payload: { seconds: number }, cb?: (ack: SocketAck) => void) => void;
  'host:timer_set': (payload: { seconds: number }, cb?: (ack: SocketAck) => void) => void;
  'host:timer_end_now': (cb?: (ack: SocketAck) => void) => void;
  'host:timer_disable': (cb?: (ack: SocketAck) => void) => void;

  // Host participant & session management
  'host:toggle_lobby_lock': (payload: { locked: boolean }, cb?: (ack: SocketAck) => void) => void;
  'host:approve_participant': (payload: { participantId: string; approved: boolean }, cb?: (ack: SocketAck) => void) => void;
  'host:remove_participant': (payload: { participantId: string; block?: boolean }, cb?: (ack: SocketAck) => void) => void;
  'host:mute_participant': (payload: { participantId: string; muted: boolean }, cb?: (ack: SocketAck) => void) => void;
  'host:disqualify_participant': (payload: { participantId: string; disqualified: boolean }, cb?: (ack: SocketAck) => void) => void;
  'host:adjust_score': (payload: { participantId: string; delta: number }, cb?: (ack: SocketAck) => void) => void;
  'host:reset_score': (payload: { participantId: string }, cb?: (ack: SocketAck) => void) => void;
  'host:override_answer': (payload: { participantId: string; questionId: string; isCorrect: boolean }, cb?: (ack: SocketAck) => void) => void;
  'host:assign_team': (payload: { participantId: string; teamId: string }, cb?: (ack: SocketAck) => void) => void;
  'host:update_audio': (payload: { musicEnabled?: boolean; sfxEnabled?: boolean }, cb?: (ack: SocketAck) => void) => void;

  // Participant events
  'player:join': (
    payload: { gamePin: string; nickname: string; avatar: string; teamId?: string },
    cb?: (ack: SocketAck<{ participantToken: string; state: GameStateSyncPayload }>) => void
  ) => void;
  'player:rejoin': (
    payload: { participantToken: string },
    cb?: (ack: SocketAck<GameStateSyncPayload>) => void
  ) => void;
  'player:select_team': (payload: { teamId: string }, cb?: (ack: SocketAck) => void) => void;
  'player:submit_answer': (
    payload: { questionId: string; selectedOptionIds: string[]; textAnswer?: string },
    cb?: (ack: SocketAck<{ accepted: boolean }>) => void
  ) => void;
}

export interface ServerToClientEvents {
  'game:state_sync': (state: GameStateSyncPayload) => void;
  'timer:sync': (timer: TimerStateDTO) => void;
  'host:participants_update': (participants: ParticipantDTO[]) => void;
  'host:answer_stats': (stats: AnswerStatsDTO) => void;
  'audio:state': (audio: Pick<GameSettingsDTO, 'musicEnabled' | 'sfxEnabled'>) => void;
  'player:kicked': (payload: { reason: string; blocked: boolean }) => void;
  'player:approval_result': (payload: { approved: boolean }) => void;
  'error:message': (payload: { message: string }) => void;
}
