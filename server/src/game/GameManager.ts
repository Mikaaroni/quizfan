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
import { COLLECTIONS, getDb } from '../lib/firebase.js';
import { mapQuestionToDTO, type StoredQuestion } from '../lib/mappers.js';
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

    const db = getDb();
    const sessionRef = db.collection(COLLECTIONS.sessions).doc(sessionId);
    const sessionSnap = await sessionRef.get();
    if (!sessionSnap.exists) return null;

    const session = sessionSnap.data()!;
    const quizRef = db.collection(COLLECTIONS.quizzes).doc(session.quizId);

    const [quizSnap, questionsSnap, participantsSnap] = await Promise.all([
      quizRef.get(),
      quizRef.collection(COLLECTIONS.questions).get(),
      sessionRef.collection(COLLECTIONS.participants).get(),
    ]);

    if (!quizSnap.exists) return null;
    const quiz = quizSnap.data()!;

    const questions = questionsSnap.docs
      .map((d) => d.data() as StoredQuestion)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(mapQuestionToDTO);

    const sSettings = session.settings ?? {};
    const settings: GameSettingsDTO = {
      mode: (sSettings.mode as GameMode) ?? 'CLASSIC',
      maxParticipants: sSettings.maxParticipants ?? 50,
      defaultDurationSec: sSettings.defaultDurationSec ?? 20,
      defaultPoints: sSettings.defaultPoints ?? 1000,
      speedScoring: sSettings.speedScoring ?? true,
      randomizeQuestions: sSettings.randomizeQuestions ?? false,
      randomizeOptions: sSettings.randomizeOptions ?? false,
      showLeaderboardEachQ: sSettings.showLeaderboardEachQ ?? true,
      allowLateJoin: sSettings.allowLateJoin ?? true,
      requireApproval: sSettings.requireApproval ?? false,
      musicEnabled: sSettings.musicEnabled ?? true,
      sfxEnabled: sSettings.sfxEnabled ?? true,
      showNicknames: sSettings.showNicknames ?? true,
      autoAdvance: sSettings.autoAdvance ?? false,
      allowAnswerReview: sSettings.allowAnswerReview ?? true,
      teamCount: sSettings.teamCount ?? 2,
    };

    const participants: RoomParticipant[] = participantsSnap.docs.map((d) => {
      const p = d.data();
      return {
        id: p.id,
        sessionId: p.sessionId,
        teamId: p.teamId ?? null,
        nickname: p.nickname,
        avatar: p.avatar,
        reconnectToken: p.reconnectToken,
        approvalStatus: p.approvalStatus as ApprovalStatus,
        connectionStatus: p.connectionStatus as ConnectionStatus,
        isBlocked: Boolean(p.isBlocked),
        isMuted: Boolean(p.isMuted),
        isDisqualified: Boolean(p.isDisqualified),
        score: p.score ?? 0,
        streak: p.streak ?? 0,
        lastDelta: 0,
        hasAnsweredCurrent: false,
        lastAnswerCorrect: null,
        lastPointsAwarded: 0,
        joinedAt: typeof p.joinedAt === 'string' ? p.joinedAt : new Date().toISOString(),
        socketId: null,
      };
    });

    const teams = ((session.teams as Array<{ id: string; name: string; color: string; totalScore?: number }>) ?? []).map(
      (t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        totalScore: t.totalScore ?? 0,
        memberCount: participants.filter((p) => p.teamId === t.id).length,
      })
    );

    const room = new GameRoom({
      io: this.io,
      sessionId: session.id,
      gamePin: session.gamePin,
      hostId: session.hostId,
      quizTitle: quiz.title,
      settings,
      questions,
      teams,
      status: session.status as SessionStatus,
      currentQuestionIndex: session.currentQuestionIndex ?? 0,
      isLobbyLocked: Boolean(session.isLobbyLocked),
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

    const db = getDb();
    const snap = await db
      .collection(COLLECTIONS.sessions)
      .where('gamePin', '==', cleanPin)
      .limit(1)
      .get();

    if (snap.empty) return null;
    return this.getOrLoadRoom(snap.docs[0].id);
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
