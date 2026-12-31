import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { getSupabase } from '../lib/supabase.js';

process.env.DISABLE_REALTIME_BROADCAST = 'true';

const app = createApp();

describe('Serverless Authoritative Game Engine (Supabase)', () => {
  let hostToken = '';
  let quizId = '';
  let sessionId = '';
  let gamePin = '';

  beforeAll(async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'host@quizpulse.dev', password: 'host123' });
    expect(loginRes.status).toBe(200);
    hostToken = loginRes.body.token;

    const quizRes = await request(app)
      .post('/api/quizzes')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: 'Serverless Engine Test Quiz', category: 'General Knowledge' });
    expect(quizRes.status).toBe(201);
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

    await request(app)
      .post(`/api/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        type: 'TRUE_FALSE',
        title: 'Supabase uses PostgreSQL.',
        timeLimitSec: 15,
        points: 1000,
        options: [
          { orderIndex: 0, text: 'True', color: '#1368CE', isCorrect: true },
          { orderIndex: 1, text: 'False', color: '#E21B3C', isCorrect: false },
        ],
      });

    const sessRes = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        quizId,
        settings: {
          mode: 'CLASSIC',
          speedScoring: true,
          defaultDurationSec: 15,
          showLeaderboardEachQ: true,
        },
      });
    expect(sessRes.status).toBe(201);
    sessionId = sessRes.body.session.id;
    gamePin = sessRes.body.session.gamePin;
  });

  afterAll(async () => {
    const supabase = getSupabase();
    if (quizId) {
      // Cascades to sessions, questions, options, teams, participants, answers
      await supabase.from('quizzes').delete().eq('id', quizId);
    }
  });

  it('runs full Host-controlled lifecycle, prevents cheating/duplicates, honors showLeaderboardEachQ, and persists history', async () => {
    // Host loads lobby state
    const hostInit = await request(app)
      .get(`/api/sessions/${sessionId}/host-state`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(hostInit.status).toBe(200);
    expect(hostInit.body.state.phase).toBe('LOBBY');

    // Players join via PIN
    const p1Join = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin, nickname: 'Alice', avatar: '🦊' });
    expect(p1Join.status).toBe(201);
    const p1Token = p1Join.body.participantToken as string;
    expect(p1Join.body.state.hostQuestion).toBeUndefined();

    const p2Join = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin, nickname: 'Bob', avatar: '🐼' });
    expect(p2Join.status).toBe(201);
    const p2Token = p2Join.body.participantToken as string;

    // Duplicate nickname (case-insensitive) is rejected
    const dupNick = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin, nickname: 'alice', avatar: '🦁' });
    expect(dupNick.status).toBe(409);

    // Unauthenticated player cannot call Host actions
    const unauthorizedStart = await request(app).post(
      `/api/sessions/${sessionId}/host/start_game`
    );
    expect(unauthorizedStart.status).toBe(401);

    // Host starts game -> enters COUNTDOWN
    const startRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/start_game`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(startRes.status).toBe(200);
    expect(startRes.body.state.phase).toBe('COUNTDOWN');

    // Wait 1.6s for server countdown reconciliation -> QUESTION_ACTIVE
    await new Promise((r) => setTimeout(r, 1650));

    const p1ActiveRes = await request(app)
      .get('/api/sessions/player/state')
      .set('X-Participant-Token', p1Token);
    expect(p1ActiveRes.status).toBe(200);
    expect(p1ActiveRes.body.state.phase).toBe('QUESTION_ACTIVE');
    expect(p1ActiveRes.body.state.playerQuestion).toBeTruthy();
    // Ensure isCorrect is NEVER exposed to players
    expect(p1ActiveRes.body.state.playerQuestion.options[0].isCorrect).toBeUndefined();

    // Host pauses & resumes game
    const pauseRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/pause_game`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.state.phase).toBe('PAUSED');

    const resumeRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/resume_game`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.state.phase).toBe('QUESTION_ACTIVE');

    // Host adds 5s
    const addTimeRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/timer_add`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ seconds: 5 });
    expect(addTimeRes.status).toBe(200);
    expect(addTimeRes.body.state.timer.durationMs).toBe(20000);

    // Alice submits correct answer ('4')
    const q = p1ActiveRes.body.state.playerQuestion;
    const correctOpt = q.options.find((o: { text: string }) => o.text === '4');
    const wrongOpt = q.options.find((o: { text: string }) => o.text === '3');

    const ans1 = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', p1Token)
      .send({ questionId: q.id, selectedOptionIds: [correctOpt.id] });
    expect(ans1.status).toBe(200);
    expect(ans1.body.accepted).toBe(true);

    // Duplicate answer submission is rejected (409)
    const dupAns = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', p1Token)
      .send({ questionId: q.id, selectedOptionIds: [correctOpt.id] });
    expect(dupAns.status).toBe(409);

    // Bob submits wrong answer ('3') -> all players answered -> QUESTION_ENDED
    const ans2 = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', p2Token)
      .send({ questionId: q.id, selectedOptionIds: [wrongOpt.id] });
    expect(ans2.status).toBe(200);
    expect(ans2.body.state.phase).toBe('QUESTION_ENDED');

    // Host reveals answer
    const revealRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/reveal_answer`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(revealRes.status).toBe(200);
    expect(revealRes.body.state.phase).toBe('ANSWER_REVEALED');

    // Player fetches state (rejoin / reconnect check)
    const p1Revealed = await request(app)
      .get('/api/sessions/player/state')
      .set('X-Participant-Token', p1Token);
    expect(p1Revealed.status).toBe(200);
    expect(p1Revealed.body.state.selfResult.isCorrect).toBe(true);
    expect(p1Revealed.body.state.selfResult.pointsAwarded).toBeGreaterThan(0);

    // Clicking Next from ANSWER_REVEALED with showLeaderboardEachQ=true shows LEADERBOARD first
    const nextToBoard = await request(app)
      .post(`/api/sessions/${sessionId}/host/next_question`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(nextToBoard.status).toBe(200);
    expect(nextToBoard.body.state.phase).toBe('LEADERBOARD');

    // Host ends game & verifies GameHistory persisted in Supabase
    const endRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/end_game`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(endRes.status).toBe(200);
    expect(endRes.body.state.phase).toBe('FINISHED');

    const { data: sessionRow } = await getSupabase()
      .from('game_sessions')
      .select('history')
      .eq('id', sessionId)
      .single();

    expect(sessionRow?.history).toBeTruthy();
    expect(sessionRow?.history.totalParticipants).toBe(2);
    expect(sessionRow?.history.averageAccuracy).toBe(50);
  }, 20000);
});
