import type { GameSettingsDTO, TimerStateDTO } from './types.js';

export type RealtimeEventType =
  | 'state_changed'
  | 'participants_changed'
  | 'answer_submitted'
  | 'timer_sync'
  | 'audio_state'
  | 'player_kicked'
  | 'player_approval'
  | 'lobby_reaction';

export interface RealtimeStateChangedPayload {
  type: 'state_changed';
  version: number;
}

export interface RealtimeParticipantsChangedPayload {
  type: 'participants_changed';
  version: number;
}

export interface RealtimeAnswerSubmittedPayload {
  type: 'answer_submitted';
  version: number;
}

export interface RealtimeTimerSyncPayload {
  type: 'timer_sync';
  timer: TimerStateDTO;
}

export interface RealtimeAudioStatePayload {
  type: 'audio_state';
  audio: Pick<GameSettingsDTO, 'musicEnabled' | 'sfxEnabled'>;
}

export interface RealtimePlayerKickedPayload {
  type: 'player_kicked';
  participantId: string;
  reason: string;
  blocked: boolean;
}

export interface RealtimePlayerApprovalPayload {
  type: 'player_approval';
  participantId: string;
  approved: boolean;
}

export type LobbyReactionKind = 'hype' | 'fire' | 'crown' | 'clap';

export interface RealtimeLobbyReactionPayload {
  type: 'lobby_reaction';
  id: string;
  participantId: string;
  nickname: string;
  reaction: LobbyReactionKind;
}

export type RealtimeSessionEvent =
  | RealtimeStateChangedPayload
  | RealtimeParticipantsChangedPayload
  | RealtimeAnswerSubmittedPayload
  | RealtimeTimerSyncPayload
  | RealtimeAudioStatePayload
  | RealtimePlayerKickedPayload
  | RealtimePlayerApprovalPayload
  | RealtimeLobbyReactionPayload;

export const REALTIME_CHANNEL_PREFIX = 'session:';
export const REALTIME_EVENT_NAME = 'session_event';
