import type { Server } from 'socket.io';
import type {
  ApprovalStatus,
  ClientToServerEvents,
  ConnectionStatus,
  GameMode,
  GameSettingsDTO,
  ServerToClientEvents,
  SessionStatus,
} from '@quiz-platform/shared';
import { prisma } from '../lib/prisma.js';
import { mapQuestionToDTO } from '../lib/mappers.js';
import { GameRoom, type RoomParticipant } from './GameRoom.js';

export class GameManager {
  private rooms = new Map<string, GameRoom>();
  private pinToSessionId = new Map<string, string>();
  private io: Server<ClientToServerEvents, ServerToClientEvents>;

  constructor(io: Server<ClientToServerEvents, ServerToClientEvents>) {
    this.io = io;
  }

  public async getOrLoadRoom(sessionId: string): Promise<GameRoom | null> {
    const existing = this.rooms.get(sessionId);
    if (existing) return existing;

    const session = await prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: {
        quiz: {
          include: {
            questions: {
              orderBy: { orderIndex: 'asc' },
              include: { options: { orderBy: { orderIndex: 'asc' } } },
            },
          },
        },
        settings: true,
        teams: true,
        participants: true,
      },
    });

    if (!session) return null;

    const settings: GameSettingsDTO = {
      mode: (session.settings?.mode as GameMode) ?? 'CLASSIC',
      maxParticipants: session.settings?.maxParticipants ?? 50,
      defaultDurationSec: session.settings?.defaultDurationSec ?? 20,
      defaultPoints: session.settings?.defaultPoints ?? 1000,
      speedScoring: session.settings?.speedScoring ?? true,
      randomizeQuestions: session.settings?.randomizeQuestions ?? false,
      randomizeOptions: session.settings?.randomizeOptions ?? false,
      showLeaderboardEachQ: session.settings?.showLeaderboardEachQ ?? true,
      allowLateJoin: session.settings?.allowLateJoin ?? true,
      requireApproval: session.settings?.requireApproval ?? false,
      musicEnabled: session.settings?.musicEnabled ?? true,
      sfxEnabled: session.settings?.sfxEnabled ?? true,
      showNicknames: session.settings?.showNicknames ?? true,
      autoAdvance: session.settings?.autoAdvance ?? false,
      allowAnswerReview: session.settings?.allowAnswerReview ?? true,
      teamCount: session.settings?.teamCount ?? 2,
    };

    const participants: RoomParticipant[] = session.participants.map((p) => ({
      id: p.id,
      sessionId: p.sessionId,
      teamId: p.teamId,
      nickname: p.nickname,
      avatar: p.avatar,
      reconnectToken: p.reconnectToken,
      approvalStatus: p.approvalStatus as ApprovalStatus,
      connectionStatus: p.connectionStatus as ConnectionStatus,
      isBlocked: p.isBlocked,
      isMuted: p.isMuted,
      isDisqualified: p.isDisqualified,
      score: p.score,
      streak: p.streak,
      lastDelta: 0,
      hasAnsweredCurrent: false,
      lastAnswerCorrect: null,
      lastPointsAwarded: 0,
      joinedAt: p.joinedAt.toISOString(),
      socketId: null,
    }));

    const room = new GameRoom({
      io: this.io,
      sessionId: session.id,
      gamePin: session.gamePin,
      hostId: session.hostId,
      quizTitle: session.quiz.title,
      settings,
      questions: session.quiz.questions.map(mapQuestionToDTO),
      teams: session.teams.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        totalScore: t.totalScore,
        memberCount: participants.filter((p) => p.teamId === t.id).length,
      })),
      status: session.status as SessionStatus,
      currentQuestionIndex: session.currentQuestionIndex,
      isLobbyLocked: session.isLobbyLocked,
      participants,
    });

    this.rooms.set(session.id, room);
    this.pinToSessionId.set(session.gamePin, session.id);
    return room;
  }

  public async getRoomByPin(pin: string): Promise<GameRoom | null> {
    const cleanPin = pin.trim();
    const cachedId = this.pinToSessionId.get(cleanPin);
    if (cachedId) {
      return this.getOrLoadRoom(cachedId);
    }

    const session = await prisma.gameSession.findUnique({
      where: { gamePin: cleanPin },
      select: { id: true },
    });
    if (!session) return null;
    return this.getOrLoadRoom(session.id);
  }

  public handleDisconnect(socketId: string) {
    for (const room of this.rooms.values()) {
      room.unregisterSocket(socketId);
    }
  }

  public cleanupAll() {
    for (const room of this.rooms.values()) {
      room.cleanup();
    }
    this.rooms.clear();
    this.pinToSessionId.clear();
  }
}
