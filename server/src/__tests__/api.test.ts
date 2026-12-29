import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { COLLECTIONS, getDb } from '../lib/firebase.js';

const app = createApp();

describe('Phase 3 Core REST API', () => {
  let hostToken = '';
  let adminToken = '';
  let createdQuizId = '';
  let createdSessionId = '';
  let createdPin = '';

  const testHostEmail = `test-host-${Date.now()}@quizpulse.dev`;

  beforeAll(async () => {
    // Login seeded admin
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@quizpulse.dev', password: 'admin123' });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;
  });

  afterAll(async () => {
    const db = getDb();
    if (createdSessionId) {
      await db.collection(COLLECTIONS.sessions).doc(createdSessionId).delete().catch(() => {});
    }
    if (createdQuizId) {
      await db.collection(COLLECTIONS.quizzes).doc(createdQuizId).delete().catch(() => {});
    }
    const userSnap = await db.collection(COLLECTIONS.users).where('email', '==', testHostEmail).get();
    for (const d of userSnap.docs) {
      await d.ref.delete().catch(() => {});
    }
  });

  it('responds on /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('registers a new HOST and enforces RBAC on admin routes', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: testHostEmail,
      password: 'password123',
      displayName: 'Test Host',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('HOST');
    hostToken = reg.body.token;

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
  });

  it('supports full Quiz and Question CRUD, duplicate, and reorder', async () => {
    const createQuiz = await request(app)
      .post('/api/quizzes')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: 'API Test Quiz', category: 'Science & Tech' });
    expect(createQuiz.status).toBe(201);
    createdQuizId = createQuiz.body.quiz.id;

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
  });
});
