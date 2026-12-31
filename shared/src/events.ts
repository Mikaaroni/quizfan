import type { GameSettingsDTO, TimerStateDTO } from './types.js';

export type RealtimeEventType =
  | 'state_changed'
  | 'participants_changed'
  | 'answer_submitted'
  | 'timer_sync'
  | 'audio_state'
  | 'player_kicked'
  | 'player_approval'
  | 'lobby_reaction'
  | 'lobby_message'
  | 'lobby_action';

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

export type LobbyActionKind = 'durian' | 'fruit' | 'laser' | 'claw' | 'pie' | 'splash';

export interface RealtimeLobbyReactionPayload {
  type: 'lobby_reaction';
  id: string;
  participantId: string;
  nickname: string;
  reaction: LobbyReactionKind;
}

export interface RealtimeLobbyMessagePayload {
  type: 'lobby_message';
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'host' | 'player';
  avatar?: string;
  text: string;
  sentAt: number;
}

export interface RealtimeLobbyActionPayload {
  type: 'lobby_action';
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  action: LobbyActionKind;
}

export type RealtimeSessionEvent =
  | RealtimeStateChangedPayload
  | RealtimeParticipantsChangedPayload
  | RealtimeAnswerSubmittedPayload
  | RealtimeTimerSyncPayload
  | RealtimeAudioStatePayload
  | RealtimePlayerKickedPayload
  | RealtimePlayerApprovalPayload
  | RealtimeLobbyReactionPayload
  | RealtimeLobbyMessagePayload
  | RealtimeLobbyActionPayload;

export const REALTIME_CHANNEL_PREFIX = 'session:';
export const REALTIME_EVENT_NAME = 'session_event';
