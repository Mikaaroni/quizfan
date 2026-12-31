import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { getSupabase } from '../lib/supabase.js';

const app = createApp();

describe('Core REST API (Supabase)', () => {
  let hostToken = '';
  let adminToken = '';
  let createdQuizId = '';
  let createdSessionId = '';
  let createdPin = '';
  let createdUserId = '';

  const testHostEmail = `Test-Host-${Date.now()}@QuizPulse.dev`;

  beforeAll(async () => {
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@quizpulse.dev', password: 'admin123' });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;
  });

  afterAll(async () => {
    const supabase = getSupabase();
    if (createdQuizId) {
      await supabase.from('quizzes').delete().eq('id', createdQuizId);
    }
    if (createdUserId) {
      await supabase.from('users').delete().eq('id', createdUserId);
    }
  });

  it('responds on /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.backend).toBe('supabase');
  });

  it('normalizes email case, registers a HOST, enforces RBAC, and revokes disabled users immediately', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: testHostEmail,
      password: 'password123',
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
      password: 'password123',
      displayName: 'Dup Host',
    });
    expect(dup.status).toBe(409);

    // Host cannot access admin endpoints
    const forbidden = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${hostToken}`);
    expect(forbidden.status).toBe(403);

    // Admin can access admin endpoints
    const allowed = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);
    expect(Array.isArray(allowed.body.users)).toBe(true);

    // Disabling user immediately invalidates their existing JWT
    const disableRes = await request(app)
      .patch(`/api/admin/users/${createdUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);

    const blockedRes = await request(app)
      .get('/api/quizzes')
      .set('Authorization', `Bearer ${hostToken}`);
    expect(blockedRes.status).toBe(401);

    // Re-enable user for remaining tests
    const enableRes = await request(app)
      .patch(`/api/admin/users/${createdUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(enableRes.status).toBe(200);
  });

  it('supports full Quiz and Question CRUD, validation, duplicate, and reorder', async () => {
    const createQuiz = await request(app)
      .post('/api/quizzes')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: 'API Test Quiz', category: 'Science & Tech' });
    expect(createQuiz.status).toBe(201);
    createdQuizId = createQuiz.body.quiz.id;

    // Reject question with no correct option
    const invalidQ = await request(app)
      .post(`/api/quizzes/${createdQuizId}/questions`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        type: 'MCQ_SINGLE',
        title: 'Invalid question?',
        options: [
          { orderIndex: 0, text: 'A', color: '#E21B3C', isCorrect: false },
          { orderIndex: 1, text: 'B', color: '#1368CE', isCorrect: false },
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
          { orderIndex: 0, text: 'A', color: '#E21B3C', isCorrect: true },
          { orderIndex: 1, text: 'B', color: '#1368CE', isCorrect: false },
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
