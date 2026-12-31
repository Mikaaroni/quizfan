import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { getSupabase } from '../lib/supabase.js';

process.env.DISABLE_REALTIME_BROADCAST = 'true';

const app = createApp();

describe('Serverless Authoritative Game Engine (QUIZFAN)', () => {
  let hostToken = '';
  let quizId = '';
  let sessionId = '';
  let gamePin = '';

  beforeAll(async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: process.env.SEED_HOST_EMAIL || 'host@quizfan.app',
      password: process.env.SEED_HOST_PASSWORD || 'Host@QuizFan2026!',
    });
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
          { orderIndex: 0, text: '3', color: '#DC2626', isCorrect: false },
          { orderIndex: 1, text: '4', color: '#1D4ED8', isCorrect: true },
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
          { orderIndex: 0, text: 'True', color: '#1D4ED8', isCorrect: true },
          { orderIndex: 1, text: 'False', color: '#DC2626', isCorrect: false },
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
      await supabase.from('quizzes').delete().eq('id', quizId);
    }
  });

  it('runs full Host-controlled lifecycle, prevents cheating/duplicates, honors showLeaderboardEachQ, and persists history', async () => {
    const hostInit = await request(app)
      .get(`/api/sessions/${sessionId}/host-state`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(hostInit.status).toBe(200);
    expect(hostInit.body.state.phase).toBe('LOBBY');

    // Players join via PIN with illustrated character avatar IDs
    const p1Join = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin, nickname: 'Alice', avatar: 'shield' });
    expect(p1Join.status).toBe(201);
    const p1Token = p1Join.body.participantToken as string;
    expect(p1Join.body.state.hostQuestion).toBeUndefined();
    expect(Array.isArray(p1Join.body.state.lobbyPlayers)).toBe(true);
    expect(p1Join.body.state.lobbyPlayers).toHaveLength(1);
    expect(p1Join.body.state.lobbyPlayers[0].nickname).toBe('Alice');
    expect(p1Join.body.state.lobbyPlayers[0].avatar).toBe('shield');

    const p2Join = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin, nickname: 'Bob', avatar: 'bolt' });
    expect(p2Join.status).toBe(201);
    const p2Token = p2Join.body.participantToken as string;
    expect(p2Join.body.state.lobbyPlayers).toHaveLength(2);

    // Player can live-swap character avatar in the waiting lobby
    const avatarSwapRes = await request(app)
      .post('/api/sessions/player/avatar')
      .set('X-Participant-Token', p1Token)
      .send({ avatar: 'rocket' });
    expect(avatarSwapRes.status).toBe(200);
    expect(avatarSwapRes.body.state.self.avatar).toBe('rocket');
    const swappedAlice = avatarSwapRes.body.state.lobbyPlayers.find(
      (lp: { nickname: string }) => lp.nickname === 'Alice'
    );
    expect(swappedAlice?.avatar).toBe('rocket');

    const dupNick = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin, nickname: 'alice', avatar: 'compass' });
    expect(dupNick.status).toBe(409);

    const unauthorizedStart = await request(app).post(
      `/api/sessions/${sessionId}/host/start_game`
    );
    expect(unauthorizedStart.status).toBe(401);

    const startRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/start_game`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(startRes.status).toBe(200);
    expect(startRes.body.state.phase).toBe('COUNTDOWN');

    await new Promise((r) => setTimeout(r, 1650));

    const p1ActiveRes = await request(app)
      .get('/api/sessions/player/state')
      .set('X-Participant-Token', p1Token);
    expect(p1ActiveRes.status).toBe(200);
    expect(p1ActiveRes.body.state.phase).toBe('QUESTION_ACTIVE');
    expect(p1ActiveRes.body.state.playerQuestion).toBeTruthy();
    expect(p1ActiveRes.body.state.playerQuestion.options[0].isCorrect).toBeUndefined();
    expect(p1ActiveRes.body.state.answerStats).toBeUndefined();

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

    const addTimeRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/timer_add`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ seconds: 5 });
    expect(addTimeRes.status).toBe(200);
    expect(addTimeRes.body.state.timer.durationMs).toBe(20000);

    const q = p1ActiveRes.body.state.playerQuestion;
    const correctOpt = q.options.find((o: { text: string }) => o.text === '4');
    const wrongOpt = q.options.find((o: { text: string }) => o.text === '3');

    const ans1 = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', p1Token)
      .send({ questionId: q.id, selectedOptionIds: [correctOpt.id] });
    expect(ans1.status).toBe(200);
    expect(ans1.body.accepted).toBe(true);

    const dupAns = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', p1Token)
      .send({ questionId: q.id, selectedOptionIds: [correctOpt.id] });
    expect(dupAns.status).toBe(409);

    const ans2 = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', p2Token)
      .send({ questionId: q.id, selectedOptionIds: [wrongOpt.id] });
    expect(ans2.status).toBe(200);
    expect(ans2.body.state.phase).toBe('QUESTION_ENDED');

    const revealRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/reveal_answer`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(revealRes.status).toBe(200);
    expect(revealRes.body.state.phase).toBe('ANSWER_REVEALED');

    const p1Revealed = await request(app)
      .get('/api/sessions/player/state')
      .set('X-Participant-Token', p1Token);
    expect(p1Revealed.status).toBe(200);
    expect(p1Revealed.body.state.selfResult.isCorrect).toBe(true);
    expect(p1Revealed.body.state.selfResult.pointsAwarded).toBeGreaterThan(0);
    // Room vote breakdown + Fastest Finger Spotlight are revealed after each question
    expect(p1Revealed.body.state.answerStats).toBeTruthy();
    expect(p1Revealed.body.state.answerStats.answeredCount).toBe(2);
    expect(p1Revealed.body.state.answerStats.distribution).toHaveLength(2);
    expect(p1Revealed.body.state.answerStats.fastestCorrect?.nickname).toBe('Alice');
    expect(p1Revealed.body.state.selfResult.accuracyPct).toBe(100);
    // Live Top 10 ranking is immediately visible after Question 1 reveal
    expect(Array.isArray(p1Revealed.body.state.leaderboard)).toBe(true);
    expect(p1Revealed.body.state.leaderboard).toHaveLength(2);
    expect(p1Revealed.body.state.leaderboard[0].nickname).toBe('Alice');
    expect(p1Revealed.body.state.leaderboard[0].rank).toBe(1);
    expect(p1Revealed.body.state.leaderboard[0].delta).toBeGreaterThan(0);
    expect(p1Revealed.body.state.leaderboard[0].avatar).toBe('rocket');
    expect(p1Revealed.body.state.leaderboard[1].nickname).toBe('Bob');
    expect(p1Revealed.body.state.leaderboard[1].rank).toBe(2);

    const nextToBoard = await request(app)
      .post(`/api/sessions/${sessionId}/host/next_question`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(nextToBoard.status).toBe(200);
    expect(nextToBoard.body.state.phase).toBe('LEADERBOARD');

    const endRes = await request(app)
      .post(`/api/sessions/${sessionId}/host/end_game`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(endRes.status).toBe(200);
    expect(endRes.body.state.phase).toBe('FINISHED');

    // Verify full Post-Game Analytics Report endpoint
    const reportRes = await request(app)
      .get(`/api/sessions/${sessionId}/report`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.report.summary.totalParticipants).toBe(2);
    expect(reportRes.body.report.summary.overallAccuracyPct).toBe(50);
    expect(reportRes.body.report.players).toHaveLength(2);
    expect(reportRes.body.report.questions).toHaveLength(2);

    const { data: sessionRow } = await getSupabase()
      .from('game_sessions')
      .select('history')
      .eq('id', sessionId)
      .single();

    expect(sessionRow?.history).toBeTruthy();
    expect(sessionRow?.history.totalParticipants).toBe(2);
    expect(sessionRow?.history.averageAccuracy).toBe(50);
  }, 20000);

  it('supports Wayground-style SELF_PACED mode, Power-Up earning on 2-streak, 2X Finale, and Redemption retry', async () => {
    const spSessRes = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        quizId,
        settings: {
          mode: 'SELF_PACED',
          powerUpsEnabled: true,
          redemptionEnabled: true,
          doubleFinaleEnabled: true,
        },
      });
    expect(spSessRes.status).toBe(201);
    const spId = spSessRes.body.session.id as string;
    const spPin = spSessRes.body.session.gamePin as string;

    // Two players join self-paced race
    const r1 = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin: spPin, nickname: 'Ace', avatar: 'crown' });
    expect(r1.status).toBe(201);
    const aceToken = r1.body.participantToken as string;

    const r2 = await request(app)
      .post('/api/sessions/join')
      .send({ gamePin: spPin, nickname: 'Rex', avatar: 'flame' });
    expect(r2.status).toBe(201);
    const rexToken = r2.body.participantToken as string;

    // Host starts Self-Paced race -> immediately QUESTION_ACTIVE without blocking countdown
    const startRes = await request(app)
      .post(`/api/sessions/${spId}/host/start_game`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(startRes.status).toBe(200);
    expect(startRes.body.state.phase).toBe('QUESTION_ACTIVE');
    expect(startRes.body.state.isSelfPaced).toBe(true);

    // Ace answers Q1 correctly and immediately gets feedback
    const aceQ1State = await request(app)
      .get('/api/sessions/player/state')
      .set('X-Participant-Token', aceToken);
    const q1 = aceQ1State.body.state.playerQuestion;
    const q1Right = q1.options.find((o: { text: string }) => o.text === '4');
    const q1Wrong = q1.options.find((o: { text: string }) => o.text === '3');

    const aceAns1 = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', aceToken)
      .send({ questionId: q1.id, selectedOptionIds: [q1Right.id] });
    expect(aceAns1.status).toBe(200);
    expect(aceAns1.body.state.selfResult.isCorrect).toBe(true);

    // Ace advances to Q2 (2X Finale!) independently while Rex is still on Q1
    const aceNext = await request(app)
      .post('/api/sessions/player/next')
      .set('X-Participant-Token', aceToken);
    expect(aceNext.status).toBe(200);
    expect(aceNext.body.state.currentQuestionIndex).toBe(1);
    expect(aceNext.body.state.isDoubleFinale).toBe(true);

    const q2 = aceNext.body.state.playerQuestion;
    const q2Right = q2.options.find((o: { text: string }) => o.text === 'True');

    // Ace answers Q2 right -> earns 2X Finale points + unlocks a Power-Up on 2-streak!
    const aceAns2 = await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', aceToken)
      .send({ questionId: q2.id, selectedOptionIds: [q2Right.id] });
    expect(aceAns2.status).toBe(200);
    expect(aceAns2.body.state.selfResult.wasDoubleFinale).toBe(true);
    expect(aceAns2.body.state.selfResult.pointsAwarded).toBeGreaterThanOrEqual(2000);
    expect(aceAns2.body.state.selfResult.powerUpEarned).toBeTruthy();

    // Rex misses Q1, gets Q2 right, then gets offered Redemption Question for Q1!
    await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', rexToken)
      .send({ questionId: q1.id, selectedOptionIds: [q1Wrong.id] });
    await request(app).post('/api/sessions/player/next').set('X-Participant-Token', rexToken);
    await request(app)
      .post('/api/sessions/player/answer')
      .set('X-Participant-Token', rexToken)
      .send({ questionId: q2.id, selectedOptionIds: [q2Right.id] });
    const rexToRedeem = await request(app)
      .post('/api/sessions/player/next')
      .set('X-Participant-Token', rexToken);
    expect(rexToRedeem.status).toBe(200);
    expect(rexToRedeem.body.state.isRedemptionActive).toBe(true);
    expect(rexToRedeem.body.state.playerQuestion.id).toBe(q1.id);

    // Rex nails the Redemption Shot -> 50% points + finishes cleanly!
    const redeemRes = await request(app)
      .post('/api/sessions/player/redemption')
      .set('X-Participant-Token', rexToken)
      .send({ questionId: q1.id, selectedOptionIds: [q1Right.id] });
    expect(redeemRes.status).toBe(200);
    expect(redeemRes.body.isCorrect).toBe(true);
    expect(redeemRes.body.pointsAwarded).toBe(500);
    expect(redeemRes.body.state.self.isFinished).toBe(true);
    expect(redeemRes.body.state.self.accuracyPct).toBe(100);
  }, 25000);
});
