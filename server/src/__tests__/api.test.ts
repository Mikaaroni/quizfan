import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { getSupabase } from '../lib/supabase.js';

const app = createApp();

describe('Core REST API & Security Hardening (QUIZFAN)', () => {
  let hostToken = '';
  let adminToken = '';
  let adminId = '';
  let createdQuizId = '';
  let createdSessionId = '';
  let createdPin = '';
  let createdUserId = '';
  let lockoutUserId = '';

  const testHostEmail = `Test-Host-${Date.now()}@QuizFan.app`;
  const testHostPassword = 'Secure#Host2026!';
  const lockoutEmail = `lockout-${Date.now()}@quizfan.app`;

  beforeAll(async () => {
    const adminRes = await request(app).post('/api/auth/login').send({
      email: process.env.SEED_ADMIN_EMAIL || 'admin@quizfan.app',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@QuizFan2026!',
    });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;
    adminId = adminRes.body.user.id;
  });

  afterAll(async () => {
    const supabase = getSupabase();
    if (createdQuizId) {
      await supabase.from('quizzes').delete().eq('id', createdQuizId);
    }
    if (createdUserId) {
      await supabase.from('users').delete().eq('id', createdUserId);
    }
    if (lockoutUserId) {
      await supabase.from('users').delete().eq('id', lockoutUserId);
    }
  });

  it('responds on /api/health with security headers and QUIZFAN branding', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.app).toContain('QUIZFAN');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
  });

  it('enforces strong password rules, honeypot check, RBAC, and session revocation', async () => {
    // Reject weak password
    const weak = await request(app).post('/api/auth/register').send({
      email: testHostEmail,
      password: 'password123',
      displayName: 'Test Host',
    });
    expect(weak.status).toBe(400);

    // Reject honeypot bot submission
    const bot = await request(app).post('/api/auth/register').send({
      email: testHostEmail,
      password: testHostPassword,
      displayName: 'Test Host',
      website: 'https://spam.example',
    });
    expect(bot.status).toBe(400);

    // Valid secure registration
    const reg = await request(app).post('/api/auth/register').send({
      email: testHostEmail,
      password: testHostPassword,
      displayName: 'Test Host',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('HOST');
    expect(reg.body.user.email).toBe(testHostEmail.toLowerCase());
    hostToken = reg.body.token;
    createdUserId = reg.body.user.id;

    // Duplicate email with different casing must be rejected
    const dup = await request(app).post('/api/auth/register').send({
      email: testHostEmail.toLowerCase(),
      password: testHostPassword,
      displayName: 'Dup Host',
    });
    expect(dup.status).toBe(409);

    // Host cannot access admin endpoints
    const forbidden = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${hostToken}`);
    expect(forbidden.status).toBe(403);

    // Admin cannot self-disable
    const selfDisable = await request(app)
      .patch(`/api/admin/users/${adminId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfDisable.status).toBe(400);

    // Password change revokes previous JWT and issues a fresh one
    const oldToken = hostToken;
    const nextPassword = 'Rotated#Host2026!';
    const changeRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ currentPassword: testHostPassword, newPassword: nextPassword });
    expect(changeRes.status).toBe(200);
    expect(changeRes.body.token).toBeTruthy();
    hostToken = changeRes.body.token;

    const oldTokenAttempt = await request(app)
      .get('/api/quizzes')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldTokenAttempt.status).toBe(401);

    // Disabling user immediately revokes their active JWT
    const disableRes = await request(app)
      .patch(`/api/admin/users/${createdUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);

    const blockedRes = await request(app)
      .get('/api/quizzes')
      .set('Authorization', `Bearer ${hostToken}`);
    expect(blockedRes.status).toBe(401);

    // Re-enable user and re-login for remaining tests
    const enableRes = await request(app)
      .patch(`/api/admin/users/${createdUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(enableRes.status).toBe(200);

    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ email: testHostEmail, password: nextPassword });
    expect(relogin.status).toBe(200);
    hostToken = relogin.body.token;
  }, 20000);

  it('locks an account for 15 minutes after 5 failed sign-in attempts', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: lockoutEmail,
      password: 'Lockout#Pass2026!',
      displayName: 'Lockout Test',
    });
    expect(reg.status).toBe(201);
    lockoutUserId = reg.body.user.id;

    for (let i = 0; i < 4; i++) {
      const fail = await request(app)
        .post('/api/auth/login')
        .send({ email: lockoutEmail, password: 'WrongPassword1!' });
      expect(fail.status).toBe(401);
    }

    const fifth = await request(app)
      .post('/api/auth/login')
      .send({ email: lockoutEmail, password: 'WrongPassword1!' });
    expect(fifth.status).toBe(429);

    // Even the correct password is blocked while locked
    const duringLock = await request(app)
      .post('/api/auth/login')
      .send({ email: lockoutEmail, password: 'Lockout#Pass2026!' });
    expect(duringLock.status).toBe(429);
  }, 20000);

  it('supports full Quiz and Question CRUD, validation, duplicate, and reorder', async () => {
    const createQuiz = await request(app)
      .post('/api/quizzes')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: 'API Test Quiz', category: 'Science & Tech' });
    expect(createQuiz.status).toBe(201);
    createdQuizId = createQuiz.body.quiz.id;

    const invalidQ = await request(app)
      .post(`/api/quizzes/${createdQuizId}/questions`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        type: 'MCQ_SINGLE',
        title: 'Invalid question?',
        options: [
          { orderIndex: 0, text: 'A', color: '#DC2626', isCorrect: false },
          { orderIndex: 1, text: 'B', color: '#1D4ED8', isCorrect: false },
        ],
      });
    expect(invalidQ.status).toBe(400);

    const addQ1 = await request(app)
      .post(`/api/quizzes/${createdQuizId}/questions`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        type: 'MCQ_SINGLE',
        title: 'First question?',
        timeLimitSec: 20,
        points: 1000,
        options: [
          { orderIndex: 0, text: 'A', color: '#DC2626', isCorrect: true },
          { orderIndex: 1, text: 'B', color: '#1D4ED8', isCorrect: false },
        ],
      });
    expect(addQ1.status).toBe(201);
    const q1Id = addQ1.body.question.id;

    const dupQ = await request(app)
      .post(`/api/quizzes/${createdQuizId}/questions/${q1Id}/duplicate`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(dupQ.status).toBe(201);
    const q2Id = dupQ.body.question.id;
    expect(dupQ.body.question.title).toContain('(Copy)');

    const reorder = await request(app)
      .put(`/api/quizzes/${createdQuizId}/questions/reorder`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ questionIds: [q2Id, q1Id] });
    expect(reorder.status).toBe(200);

    const fetched = await request(app)
      .get(`/api/quizzes/${createdQuizId}`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.quiz.questions[0].id).toBe(q2Id);
    expect(fetched.body.quiz.questions[1].id).toBe(q1Id);
  });

  it('creates a GameSession with unique PIN and exposes public PIN lookup', async () => {
    const createSession = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        quizId: createdQuizId,
        settings: { mode: 'TEAM', teamCount: 2, defaultDurationSec: 30 },
      });
    expect(createSession.status).toBe(201);
    createdSessionId = createSession.body.session.id;
    createdPin = createSession.body.session.gamePin;
    expect(createdPin).toMatch(/^\d{6}$/);
    expect(createSession.body.session.teams).toHaveLength(2);

    const lookup = await request(app).get(`/api/sessions/pin/${createdPin}`);
    expect(lookup.status).toBe(200);
    expect(lookup.body.session.quizTitle).toBe('API Test Quiz');
    expect(lookup.body.session.mode).toBe('TEAM');
    expect(createdSessionId).toBeTruthy();
  });
});
