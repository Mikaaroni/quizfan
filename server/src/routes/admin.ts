import { Router } from 'express';
import { z } from 'zod';
import { COLLECTIONS, getDb } from '../lib/firebase.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/users', asyncHandler(async (_req, res) => {
  const db = getDb();
  const [usersSnap, quizzesSnap, sessionsSnap] = await Promise.all([
    db.collection(COLLECTIONS.users).get(),
    db.collection(COLLECTIONS.quizzes).get(),
    db.collection(COLLECTIONS.sessions).get(),
  ]);

  const quizCounts = new Map<string, number>();
  for (const d of quizzesSnap.docs) {
    const ownerId = d.data().ownerId as string;
    quizCounts.set(ownerId, (quizCounts.get(ownerId) ?? 0) + 1);
  }

  const sessionCounts = new Map<string, number>();
  for (const d of sessionsSnap.docs) {
    const hostId = d.data().hostId as string;
    sessionCounts.set(hostId, (sessionCounts.get(hostId) ?? 0) + 1);
  }

  const users = usersSnap.docs
    .map((d) => {
      const u = d.data();
      return {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
        _count: {
          quizzes: quizCounts.get(u.id) ?? 0,
          sessions: sessionCounts.get(u.id) ?? 0,
        },
      };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  res.json({ users });
}));

const updateUserSchema = z.object({
  role: z.enum(['HOST', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.patch('/users/:id', asyncHandler(async (req, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed' });
    return;
  }

  const db = getDb();
  const ref = db.collection(COLLECTIONS.users).doc(String(req.params.id));
  const snap = await ref.get();
  if (!snap.exists) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const existing = snap.data() as {
    id: string;
    email: string;
    displayName: string;
    role: string;
    isActive: boolean;
  };
  const updateData = {
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  await ref.update(updateData);
  const updated = { ...existing, ...updateData };

  res.json({
    user: {
      id: updated.id,
      email: updated.email,
      displayName: updated.displayName,
      role: updated.role,
      isActive: updated.isActive,
    },
  });
}));

adminRouter.get('/quizzes', asyncHandler(async (_req, res) => {
  const db = getDb();
  const [quizzesSnap, usersSnap, sessionsSnap] = await Promise.all([
    db.collection(COLLECTIONS.quizzes).get(),
    db.collection(COLLECTIONS.users).get(),
    db.collection(COLLECTIONS.sessions).get(),
  ]);

  const userMap = new Map<string, { id: string; displayName: string; email: string }>();
  for (const d of usersSnap.docs) {
    const u = d.data();
    userMap.set(u.id, { id: u.id, displayName: u.displayName, email: u.email });
  }

  const sessionCounts = new Map<string, number>();
  for (const d of sessionsSnap.docs) {
    const qId = d.data().quizId as string;
    sessionCounts.set(qId, (sessionCounts.get(qId) ?? 0) + 1);
  }

  const quizzes = await Promise.all(
    quizzesSnap.docs.map(async (d) => {
      const q = d.data();
      const qSnap = await d.ref.collection(COLLECTIONS.questions).get();
      return {
        id: q.id,
        title: q.title,
        description: q.description,
        category: q.category,
        ownerId: q.ownerId,
        updatedAt: q.updatedAt,
        owner: userMap.get(q.ownerId) ?? { id: q.ownerId, displayName: 'Unknown', email: '' },
        _count: {
          questions: qSnap.size,
          sessions: sessionCounts.get(q.id) ?? 0,
        },
      };
    })
  );

  quizzes.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  res.json({ quizzes });
}));

adminRouter.delete('/quizzes/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const ref = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const questionsSnap = await ref.collection(COLLECTIONS.questions).get();

  const batch = db.batch();
  for (const qDoc of questionsSnap.docs) {
    batch.delete(qDoc.ref);
  }
  batch.delete(ref);
  await batch.commit();

  res.json({ deleted: true });
}));

adminRouter.get('/sessions', asyncHandler(async (_req, res) => {
  const db = getDb();
  const [sessionsSnap, quizzesSnap, usersSnap] = await Promise.all([
    db.collection(COLLECTIONS.sessions).get(),
    db.collection(COLLECTIONS.quizzes).get(),
    db.collection(COLLECTIONS.users).get(),
  ]);

  const quizTitleMap = new Map<string, { id: string; title: string }>();
  for (const d of quizzesSnap.docs) {
    const q = d.data();
    quizTitleMap.set(q.id, { id: q.id, title: q.title });
  }

  const userMap = new Map<string, { id: string; displayName: string; email: string }>();
  for (const d of usersSnap.docs) {
    const u = d.data();
    userMap.set(u.id, { id: u.id, displayName: u.displayName, email: u.email });
  }

  const sortedDocs = [...sessionsSnap.docs]
    .sort((a, b) => String(b.data().createdAt).localeCompare(String(a.data().createdAt)))
    .slice(0, 100);

  const sessions = await Promise.all(
    sortedDocs.map(async (d) => {
      const s = d.data();
      const pSnap = await d.ref.collection(COLLECTIONS.participants).get();
      return {
        id: s.id,
        gamePin: s.gamePin,
        status: s.status,
        createdAt: s.createdAt,
        quiz: quizTitleMap.get(s.quizId) ?? { id: s.quizId, title: 'Quiz' },
        host: userMap.get(s.hostId) ?? { id: s.hostId, displayName: 'Host', email: '' },
        settings: s.settings ?? null,
        history: s.history ?? null,
        _count: { participants: pSnap.size },
      };
    })
  );

  res.json({ sessions });
}));
