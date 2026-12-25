import type { Server, Socket } from 'socket.io';
import {
  joinSessionSchema,
  submitAnswerSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@quiz-platform/shared';
import { verifyAuthToken, verifyParticipantToken, type AuthTokenPayload } from '../lib/auth.js';
import { GameManager } from '../game/GameManager.js';
import type { GameRoom } from '../game/GameRoom.js';

interface SocketData {
  user?: AuthTokenPayload;
  hostSessionId?: string;
  participantId?: string;
  participantSessionId?: string;
  lastActionAt?: number;
}

export function registerSocketHandlers(io: Server<ClientToServerEvents, ServerToClientEvents>) {
  const manager = new GameManager(io);

  io.on('connection', (socket: Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (token) {
      try {
        socket.data.user = verifyAuthToken(token);
      } catch {
        // Invalid JWT; socket remains unauthenticated (can still act as player)
      }
    }

    const requireHostRoom = async (): Promise<GameRoom> => {
      if (!socket.data.user || !socket.data.hostSessionId) {
        throw new Error('Unauthorized: Host session required');
      }
      const room = await manager.getOrLoadRoom(socket.data.hostSessionId);
      if (!room) throw new Error('Session not found');
      if (room.hostId !== socket.data.user.userId && socket.data.user.role !== 'ADMIN') {
        throw new Error('Forbidden: Not the Host of this session');
      }
      return room;
    };

    const runHostAction = async (
      fn: (room: GameRoom) => Promise<void> | void,
      cb?: (ack: { ok: boolean; error?: string }) => void
    ) => {
      try {
        const room = await requireHostRoom();
        await fn(room);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err instanceof Error ? err.message : 'Host action failed' });
      }
    };

    // --- HOST EVENTS ---

    socket.on('host:join', async ({ sessionId }, cb) => {
      try {
        if (!socket.data.user) {
          cb?.({ ok: false, error: 'Host authentication required' });
          return;
        }
        const room = await manager.getOrLoadRoom(sessionId);
        if (!room) {
          cb?.({ ok: false, error: 'Game session not found' });
          return;
        }
        if (room.hostId !== socket.data.user.userId && socket.data.user.role !== 'ADMIN') {
          cb?.({ ok: false, error: 'Forbidden' });
          return;
        }

        socket.data.hostSessionId = sessionId;
        socket.join(room.hostRoom);
        room.registerHostSocket(socket.id);

        const state = room.buildHostState();
        cb?.({ ok: true, data: state });
      } catch (err) {
        cb?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to join as Host' });
      }
    });

    socket.on('host:start_game', (cb) => runHostAction((r) => r.startGame(), cb));
    socket.on('host:pause_game', (cb) => runHostAction((r) => r.pauseGame(), cb));
    socket.on('host:resume_game', (cb) => runHostAction((r) => r.resumeGame(), cb));
    socket.on('host:end_game', (cb) => runHostAction((r) => r.endGame(), cb));
    socket.on('host:next_question', (cb) => runHostAction((r) => r.nextQuestion(), cb));
    socket.on('host:prev_question', (payload, cb) =>
      runHostAction((r) => r.prevQuestion(payload?.rerun), cb)
    );
    socket.on('host:skip_question', (cb) => runHostAction((r) => r.skipQuestion(), cb));
    socket.on('host:restart_question', (cb) => runHostAction((r) => r.restartQuestion(), cb));
    socket.on('host:reveal_answer', (cb) => runHostAction((r) => r.revealAnswer(), cb));
    socket.on('host:show_leaderboard', (cb) => runHostAction((r) => r.showLeaderboard(), cb));

    // Timer controls
    socket.on('host:timer_pause', (cb) => runHostAction((r) => r.pauseTimer(), cb));
    socket.on('host:timer_resume', (cb) => runHostAction((r) => r.resumeTimer(), cb));
    socket.on('host:timer_add', ({ seconds }, cb) => runHostAction((r) => r.addTime(seconds), cb));
    socket.on('host:timer_reduce', ({ seconds }, cb) => runHostAction((r) => r.reduceTime(seconds), cb));
    socket.on('host:timer_set', ({ seconds }, cb) => runHostAction((r) => r.setTimer(seconds), cb));
    socket.on('host:timer_end_now', (cb) => runHostAction((r) => r.endTimerNow(), cb));
    socket.on('host:timer_disable', (cb) => runHostAction((r) => r.disableTimer(), cb));

    // Participant moderation & scoring
    socket.on('host:toggle_lobby_lock', ({ locked }, cb) =>
      runHostAction((r) => r.toggleLobbyLock(locked), cb)
    );
    socket.on('host:approve_participant', ({ participantId, approved }, cb) =>
      runHostAction((r) => r.approveParticipant(participantId, approved), cb)
    );
    socket.on('host:remove_participant', ({ participantId, block }, cb) =>
      runHostAction((r) => r.removeParticipant(participantId, block), cb)
    );
    socket.on('host:mute_participant', ({ participantId, muted }, cb) =>
      runHostAction((r) => r.muteParticipant(participantId, muted), cb)
    );
    socket.on('host:disqualify_participant', ({ participantId, disqualified }, cb) =>
      runHostAction((r) => r.disqualifyParticipant(participantId, disqualified), cb)
    );
    socket.on('host:adjust_score', ({ participantId, delta }, cb) =>
      runHostAction((r) => r.adjustScore(participantId, delta), cb)
    );
    socket.on('host:reset_score', ({ participantId }, cb) =>
      runHostAction((r) => r.resetScore(participantId), cb)
    );
    socket.on('host:override_answer', ({ participantId, questionId, isCorrect }, cb) =>
      runHostAction((r) => r.overrideAnswer(participantId, questionId, isCorrect), cb)
    );
    socket.on('host:assign_team', ({ participantId, teamId }, cb) =>
      runHostAction((r) => r.assignTeam(participantId, teamId), cb)
    );
    socket.on('host:update_audio', (payload, cb) =>
      runHostAction((r) => r.updateAudio(payload), cb)
    );

    // --- PARTICIPANT EVENTS ---

    socket.on('player:join', async (payload, cb) => {
      try {
        const now = Date.now();
        if (socket.data.lastActionAt && now - socket.data.lastActionAt < 250) {
          cb?.({ ok: false, error: 'Too many requests, please slow down' });
          return;
        }
        socket.data.lastActionAt = now;

        const parsed = joinSessionSchema.safeParse(payload);
        if (!parsed.success) {
          cb?.({ ok: false, error: 'Invalid join details' });
          return;
        }

        const room = await manager.getRoomByPin(parsed.data.gamePin);
        if (!room) {
          cb?.({ ok: false, error: 'Invalid Game PIN' });
          return;
        }

        const { participant, participantToken } = await room.joinPlayer({
          nickname: parsed.data.nickname,
          avatar: parsed.data.avatar,
          teamId: parsed.data.teamId,
          socketId: socket.id,
        });

        socket.data.participantId = participant.id;
        socket.data.participantSessionId = room.sessionId;

        if (participant.approvalStatus === 'APPROVED') {
          socket.join(room.playersRoom);
        } else {
          socket.join(room.waitingRoom);
        }

        cb?.({
          ok: true,
          data: {
            participantToken,
            state: room.buildPlayerState(participant.id),
          },
        });
      } catch (err) {
        cb?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to join session' });
      }
    });

    socket.on('player:rejoin', async ({ participantToken }, cb) => {
      try {
        const decoded = verifyParticipantToken(participantToken);
        const room = await manager.getOrLoadRoom(decoded.sessionId);
        if (!room) {
          cb?.({ ok: false, error: 'Session no longer exists' });
          return;
        }

        const participant = await room.rejoinPlayer(decoded.participantId, socket.id);
        socket.data.participantId = participant.id;
        socket.data.participantSessionId = room.sessionId;

        if (participant.approvalStatus === 'APPROVED') {
          socket.join(room.playersRoom);
        } else {
          socket.join(room.waitingRoom);
        }

        cb?.({ ok: true, data: room.buildPlayerState(participant.id) });
      } catch (err) {
        cb?.({ ok: false, error: err instanceof Error ? err.message : 'Reconnection failed' });
      }
    });

    socket.on('player:select_team', async ({ teamId }, cb) => {
      try {
        if (!socket.data.participantId || !socket.data.participantSessionId) {
          cb?.({ ok: false, error: 'Not joined to a session' });
          return;
        }
        const room = await manager.getOrLoadRoom(socket.data.participantSessionId);
        if (!room) {
          cb?.({ ok: false, error: 'Session not found' });
          return;
        }
        await room.assignTeam(socket.data.participantId, teamId);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to switch team' });
      }
    });

    socket.on('player:submit_answer', async (payload, cb) => {
      try {
        if (!socket.data.participantId || !socket.data.participantSessionId) {
          cb?.({ ok: false, error: 'Not joined to a session' });
          return;
        }

        const parsed = submitAnswerSchema.safeParse(payload);
        if (!parsed.success) {
          cb?.({ ok: false, error: 'Invalid answer payload' });
          return;
        }

        const room = await manager.getOrLoadRoom(socket.data.participantSessionId);
        if (!room) {
          cb?.({ ok: false, error: 'Session not found' });
          return;
        }

        await room.submitAnswer({
          participantId: socket.data.participantId,
          questionId: parsed.data.questionId,
          selectedOptionIds: parsed.data.selectedOptionIds,
          textAnswer: parsed.data.textAnswer,
        });

        cb?.({ ok: true, data: { accepted: true } });
      } catch (err) {
        cb?.({ ok: false, error: err instanceof Error ? err.message : 'Answer rejected' });
      }
    });

    socket.on('disconnect', () => {
      manager.handleDisconnect(socket.id);
    });
  });

  return manager;
}
