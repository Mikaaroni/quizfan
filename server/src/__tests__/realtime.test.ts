import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { Server } from 'socket.io';
import { io as ioc, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { ClientToServerEvents, ServerToClientEvents } from '@quiz-platform/shared';
import { createApp } from '../app.js';
import { registerSocketHandlers } from '../socket/registerSocketHandlers.js';
import { COLLECTIONS, getDb } from '../lib/firebase.js';
import type { GameManager } from '../game/GameManager.js';

type ClientSock = Socket<ServerToClientEvents, ClientToServerEvents>;

describe('Phase 4 Real-Time Game Engine', () => {
  let httpServer: http.Server;
  let port: number;
  let manager: GameManager;
  let hostToken = '';
  let quizId = '';
  let sessionId = '';
  let gamePin = '';

  const sockets: ClientSock[] = [];

  beforeAll(async () => {
    const app = createApp();
    httpServer = http.createServer(app);
    const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer);
    manager = registerSocketHandlers(io);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        port = typeof addr === 'object' && addr ? addr.port : 4099;
        resolve();
      });
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'host@quizpulse.dev', password: 'host123' });
    hostToken = loginRes.body.token;

    const quizRes = await request(app)
      .post('/api/quizzes')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: 'Realtime Engine Test Quiz', category: 'General Knowledge' });
    quizId = quizRes.body.quiz.id;

    await request(app)
      .post(`/api/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        type: 'MCQ_SINGLE',
        title: 'What is 2 + 2?',
        timeLimitSec: 15,
        points: 1000,
        explanation: '2 + 2 equals 4.',
        options: [
          { orderIndex: 0, text: '3', color: '#E21B3C', isCorrect: false },
          { orderIndex: 1, text: '4', color: '#1368CE', isCorrect: true },
        ],
      });

    const sessRes = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        quizId,
        settings: { mode: 'CLASSIC', speedScoring: true, defaultDurationSec: 15 },
      });
    sessionId = sessRes.body.session.id;
    gamePin = sessRes.body.session.gamePin;
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    manager.cleanupAll();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    const db = getDb();
    if (sessionId) await db.collection(COLLECTIONS.sessions).doc(sessionId).delete().catch(() => {});
    if (quizId) await db.collection(COLLECTIONS.quizzes).doc(quizId).delete().catch(() => {});
  });

  function connectClient(token?: string): Promise<ClientSock> {
    return new Promise((resolve) => {
      const sock: ClientSock = ioc(`http://127.0.0.1:${port}`, {
        auth: token ? { token } : undefined,
        transports: ['websocket'],
      });
      sockets.push(sock);
      sock.on('connect', () => resolve(sock));
    });
  }

  it('runs full Host-controlled lifecycle, prevents cheating/duplicates, and supports reconnect', async () => {
    const hostSock = await connectClient(hostToken);
    const p1Sock = await connectClient();
    const p2Sock = await connectClient();

    // Host joins room
    const hostJoinAck = await new Promise<any>((res) =>
      hostSock.emit('host:join', { sessionId }, res)
    );
    expect(hostJoinAck.ok).toBe(true);
    expect(hostJoinAck.data.phase).toBe('LOBBY');

    // Players join via PIN
    const p1Join = await new Promise<any>((res) =>
      p1Sock.emit('player:join', { gamePin, nickname: 'Alice', avatar: '🦊' }, res)
    );
    expect(p1Join.ok).toBe(true);
    const p1Token = p1Join.data.participantToken;
    expect(p1Join.data.state.hostQuestion).toBeUndefined();

    const p2Join = await new Promise<any>((res) =>
      p2Sock.emit('player:join', { gamePin, nickname: 'Bob', avatar: '🐼' }, res)
    );
    expect(p2Join.ok).toBe(true);

    // Player cannot call Host-only actions
    const unauthorizedStart = await new Promise<any>((res) =>
      p1Sock.emit('host:start_game', res)
    );
    expect(unauthorizedStart.ok).toBe(false);

    // Host starts game -> waits for QUESTION_ACTIVE
    const activeStatePromise = new Promise<any>((resolve) => {
      p1Sock.on('game:state_sync', (state) => {
        if (state.phase === 'QUESTION_ACTIVE') resolve(state);
      });
    });

    const startAck = await new Promise<any>((res) => hostSock.emit('host:start_game', res));
    expect(startAck.ok).toBe(true);

    const activePlayerState = await activeStatePromise;
    expect(activePlayerState.playerQuestion).toBeTruthy();
    // Ensure isCorrect is NOT exposed to player
    expect((activePlayerState.playerQuestion.options[0] as any).isCorrect).toBeUndefined();

    // Host pauses and resumes game
    const pauseAck = await new Promise<any>((res) => hostSock.emit('host:pause_game', res));
    expect(pauseAck.ok).toBe(true);
    const resumeAck = await new Promise<any>((res) => hostSock.emit('host:resume_game', res));
    expect(resumeAck.ok).toBe(true);

    // Host adds 5s
    const addTimeAck = await new Promise<any>((res) =>
      hostSock.emit('host:timer_add', { seconds: 5 }, res)
    );
    expect(addTimeAck.ok).toBe(true);

    // Alice submits correct answer ('4')
    const q = activePlayerState.playerQuestion;
    const correctOpt = q.options.find((o: any) => o.text === '4');
    const wrongOpt = q.options.find((o: any) => o.text === '3');

    const ans1 = await new Promise<any>((res) =>
      p1Sock.emit('player:submit_answer', { questionId: q.id, selectedOptionIds: [correctOpt.id] }, res)
    );
    expect(ans1.ok).toBe(true);

    // Duplicate submission is rejected
    const dupAns = await new Promise<any>((res) =>
      p1Sock.emit('player:submit_answer', { questionId: q.id, selectedOptionIds: [correctOpt.id] }, res)
    );
    expect(dupAns.ok).toBe(false);

    // Bob submits wrong answer ('3')
    const ans2 = await new Promise<any>((res) =>
      p2Sock.emit('player:submit_answer', { questionId: q.id, selectedOptionIds: [wrongOpt.id] }, res)
    );
    expect(ans2.ok).toBe(true);

    // Host reveals answer
    const revealPromise = new Promise<any>((resolve) => {
      p1Sock.on('game:state_sync', (state) => {
        if (state.phase === 'ANSWER_REVEALED') resolve(state);
      });
    });
    const revealAck = await new Promise<any>((res) => hostSock.emit('host:reveal_answer', res));
    expect(revealAck.ok).toBe(true);

    const revealedState = await revealPromise;
    expect(revealedState.selfResult.isCorrect).toBe(true);
    expect(revealedState.selfResult.pointsAwarded).toBeGreaterThan(0);

    // Alice disconnects and reconnects via player:rejoin
    p1Sock.disconnect();
    const p1Reconnected = await connectClient();
    const rejoinAck = await new Promise<any>((res) =>
      p1Reconnected.emit('player:rejoin', { participantToken: p1Token }, res)
    );
    expect(rejoinAck.ok).toBe(true);
    expect(rejoinAck.data.self.nickname).toBe('Alice');
    expect(rejoinAck.data.self.score).toBe(revealedState.selfResult.pointsAwarded);

    // Host ends game & verifies GameHistory persisted
    const endAck = await new Promise<any>((res) => hostSock.emit('host:end_game', res));
    expect(endAck.ok).toBe(true);

    const sessionDoc = await getDb().collection(COLLECTIONS.sessions).doc(sessionId).get();
    const history = sessionDoc.data()?.history;
    expect(history).toBeTruthy();
    expect(history?.totalParticipants).toBe(2);
    expect(history?.averageAccuracy).toBe(50);
  });
});
