import { Router } from 'express';
import crypto from 'node:crypto';
import {
  createQuizSchema,
  questionInputSchema,
  reorderQuestionsSchema,
  updateQuizSchema,
} from '@quiz-platform/shared';
import { COLLECTIONS, getDb } from '../lib/firebase.js';
import { mapQuestionToDTO, type StoredQuestion } from '../lib/mappers.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export const quizzesRouter = Router();

quizzesRouter.use(requireAuth);

// List quizzes owned by the authenticated Host (or all if ADMIN)
quizzesRouter.get('/', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const query =
    req.user!.role === 'ADMIN'
      ? db.collection(COLLECTIONS.quizzes)
      : db.collection(COLLECTIONS.quizzes).where('ownerId', '==', req.user!.userId);

  const [quizzesSnap, sessionsSnap] = await Promise.all([
    query.get(),
    db.collection(COLLECTIONS.sessions).get(),
  ]);

  const sessionCounts = new Map<string, number>();
  for (const sDoc of sessionsSnap.docs) {
    const qId = sDoc.data().quizId as string;
    sessionCounts.set(qId, (sessionCounts.get(qId) ?? 0) + 1);
  }

  const quizzes = await Promise.all(
    quizzesSnap.docs.map(async (d) => {
      const q = d.data();
      const questionsSnap = await d.ref.collection(COLLECTIONS.questions).get();
      return {
        id: q.id,
        ownerId: q.ownerId,
        title: q.title,
        description: q.description,
        category: q.category,
        coverImageUrl: q.coverImageUrl ?? null,
        isPublished: q.isPublished ?? false,
        createdAt: q.createdAt,
        updatedAt: q.updatedAt,
        _count: {
          questions: questionsSnap.size,
          sessions: sessionCounts.get(q.id) ?? 0,
        },
      };
    })
  );

  quizzes.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  res.json({ quizzes });
}));

// Get single quiz with full questions & options
quizzesRouter.get('/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const quizSnap = await quizRef.get();

  if (!quizSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }

  const quiz = quizSnap.data()!;
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const questionsSnap = await quizRef.collection(COLLECTIONS.questions).get();
  const questions = questionsSnap.docs
    .map((d) => d.data() as StoredQuestion)
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map(mapQuestionToDTO);

  res.json({
    quiz: {
      ...quiz,
      questions,
    },
  });
}));

// Create quiz
quizzesRouter.post('/', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const parsed = createQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const quiz = {
    id,
    ownerId: req.user!.userId,
    title: parsed.data.title,
    description: parsed.data.description ?? '',
    category: parsed.data.category ?? 'General Knowledge',
    coverImageUrl: parsed.data.coverImageUrl ?? null,
    isPublished: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection(COLLECTIONS.quizzes).doc(id).set(quiz);
  res.status(201).json({ quiz });
}));

// Update quiz metadata
quizzesRouter.patch('/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const existingSnap = await quizRef.get();

  if (!existingSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const existing = existingSnap.data()!;
  if (existing.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = updateQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const updateData = {
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  await quizRef.update(updateData);

  res.json({ quiz: { ...existing, ...updateData } });
}));

// Delete quiz
quizzesRouter.delete('/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const existingSnap = await quizRef.get();

  if (!existingSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const existing = existingSnap.data()!;
  if (existing.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const questionsSnap = await quizRef.collection(COLLECTIONS.questions).get();
  const batch = db.batch();
  for (const qDoc of questionsSnap.docs) {
    batch.delete(qDoc.ref);
  }
  batch.delete(quizRef);
  await batch.commit();

  res.json({ deleted: true });
}));

// Add question to quiz
quizzesRouter.post('/:id/questions', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const quizSnap = await quizRef.get();

  if (!quizSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const quiz = quizSnap.data()!;
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = questionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const existingQuestions = await quizRef.collection(COLLECTIONS.questions).get();
  const { options, acceptedAnswers, ...rest } = parsed.data;
  const qId = crypto.randomUUID();
  const now = new Date().toISOString();

  const created: StoredQuestion & { createdAt: string; updatedAt: string } = {
    id: qId,
    quizId: quiz.id,
    orderIndex: existingQuestions.size,
    type: rest.type,
    title: rest.title,
    mediaUrl: rest.mediaUrl ?? null,
    mediaType: rest.mediaType ?? 'NONE',
    timeLimitSec: rest.timeLimitSec ?? null,
    points: rest.points ?? 1000,
    explanation: rest.explanation ?? null,
    acceptedAnswers,
    options: options.map((o, idx) => ({
      id: crypto.randomUUID(),
      orderIndex: o.orderIndex ?? idx,
      text: o.text,
      color: o.color,
      isCorrect: o.isCorrect,
    })),
    createdAt: now,
    updatedAt: now,
  };

  await Promise.all([
    quizRef.collection(COLLECTIONS.questions).doc(qId).set(created),
    quizRef.update({ updatedAt: now }),
  ]);

  res.status(201).json({ question: mapQuestionToDTO(created) });
}));

// Update question (replaces options cleanly)
quizzesRouter.patch('/:id/questions/:qId', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const quizSnap = await quizRef.get();

  if (!quizSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const quiz = quizSnap.data()!;
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const qRef = quizRef.collection(COLLECTIONS.questions).doc(String(req.params.qId));
  const existingQSnap = await qRef.get();
  if (!existingQSnap.exists) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  const parsed = questionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const existingQ = existingQSnap.data() as StoredQuestion;
  const { options, acceptedAnswers, ...rest } = parsed.data;
  const now = new Date().toISOString();

  const updated: StoredQuestion & { updatedAt: string } = {
    ...existingQ,
    type: rest.type,
    title: rest.title,
    mediaUrl: rest.mediaUrl ?? null,
    mediaType: rest.mediaType ?? 'NONE',
    timeLimitSec: rest.timeLimitSec ?? null,
    points: rest.points ?? 1000,
    explanation: rest.explanation ?? null,
    acceptedAnswers,
    options: options.map((o, idx) => ({
      id: crypto.randomUUID(),
      orderIndex: o.orderIndex ?? idx,
      text: o.text,
      color: o.color,
      isCorrect: o.isCorrect,
    })),
    updatedAt: now,
  };

  await Promise.all([qRef.set(updated), quizRef.update({ updatedAt: now })]);
  res.json({ question: mapQuestionToDTO(updated) });
}));

// Duplicate question
quizzesRouter.post('/:id/questions/:qId/duplicate', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const quizSnap = await quizRef.get();

  if (!quizSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const quiz = quizSnap.data()!;
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const sourceSnap = await quizRef.collection(COLLECTIONS.questions).doc(String(req.params.qId)).get();
  if (!sourceSnap.exists) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  const allQuestionsSnap = await quizRef.collection(COLLECTIONS.questions).get();
  const source = sourceSnap.data() as StoredQuestion;
  const qId = crypto.randomUUID();
  const now = new Date().toISOString();

  const duplicated: StoredQuestion & { createdAt: string; updatedAt: string } = {
    ...source,
    id: qId,
    orderIndex: allQuestionsSnap.size,
    title: `${source.title} (Copy)`,
    options: (source.options || []).map((o) => ({
      ...o,
      id: crypto.randomUUID(),
    })),
    createdAt: now,
    updatedAt: now,
  };

  await Promise.all([
    quizRef.collection(COLLECTIONS.questions).doc(qId).set(duplicated),
    quizRef.update({ updatedAt: now }),
  ]);

  res.status(201).json({ question: mapQuestionToDTO(duplicated) });
}));

// Delete question & re-normalize orderIndex
quizzesRouter.delete('/:id/questions/:qId', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const quizSnap = await quizRef.get();

  if (!quizSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const quiz = quizSnap.data()!;
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const qRef = quizRef.collection(COLLECTIONS.questions).doc(String(req.params.qId));
  const qSnap = await qRef.get();
  if (!qSnap.exists) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  await qRef.delete();
  const remainingSnap = await quizRef.collection(COLLECTIONS.questions).get();
  const remaining = remainingSnap.docs
    .map((d) => ({ ref: d.ref, orderIndex: (d.data().orderIndex as number) ?? 0 }))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const batch = db.batch();
  remaining.forEach((item, index) => {
    batch.update(item.ref, { orderIndex: index });
  });
  batch.update(quizRef, { updatedAt: new Date().toISOString() });
  await batch.commit();

  res.json({ deleted: true });
}));

// Reorder questions
quizzesRouter.put('/:id/questions/reorder', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const quizRef = db.collection(COLLECTIONS.quizzes).doc(String(req.params.id));
  const quizSnap = await quizRef.get();

  if (!quizSnap.exists) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const quiz = quizSnap.data()!;
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = reorderQuestionsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const batch = db.batch();
  parsed.data.questionIds.forEach((qId, index) => {
    batch.update(quizRef.collection(COLLECTIONS.questions).doc(qId), { orderIndex: index });
  });
  batch.update(quizRef, { updatedAt: new Date().toISOString() });
  await batch.commit();

  res.json({ reordered: true });
}));
