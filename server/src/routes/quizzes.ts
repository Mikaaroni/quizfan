import { Router } from 'express';
import {
  createQuizSchema,
  questionInputSchema,
  reorderQuestionsSchema,
  updateQuizSchema,
} from '@quiz-platform/shared';
import { prisma } from '../lib/prisma.js';
import { mapQuestionToDTO } from '../lib/mappers.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const quizzesRouter = Router();

quizzesRouter.use(requireAuth);

// List quizzes owned by the authenticated Host (or all if ADMIN)
quizzesRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const where = req.user!.role === 'ADMIN' ? {} : { ownerId: req.user!.userId };
  const quizzes = await prisma.quiz.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { questions: true, sessions: true } },
    },
  });
  res.json({ quizzes });
});

// Get single quiz with full questions & options
quizzesRouter.get('/:id', async (req: AuthenticatedRequest, res) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: String(req.params.id) },
    include: {
      questions: {
        orderBy: { orderIndex: 'asc' },
        include: { options: { orderBy: { orderIndex: 'asc' } } },
      },
    },
  });

  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }

  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  res.json({
    quiz: {
      ...quiz,
      questions: quiz.questions.map(mapQuestionToDTO),
    },
  });
});

// Create quiz
quizzesRouter.post('/', async (req: AuthenticatedRequest, res) => {
  const parsed = createQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const quiz = await prisma.quiz.create({
    data: {
      ...parsed.data,
      ownerId: req.user!.userId,
    },
  });

  res.status(201).json({ quiz });
});

// Update quiz metadata
quizzesRouter.patch('/:id', async (req: AuthenticatedRequest, res) => {
  const existing = await prisma.quiz.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (existing.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = updateQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const quiz = await prisma.quiz.update({
    where: { id: String(req.params.id) },
    data: parsed.data,
  });

  res.json({ quiz });
});

// Delete quiz
quizzesRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const existing = await prisma.quiz.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (existing.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  await prisma.quiz.delete({ where: { id: String(req.params.id) } });
  res.json({ deleted: true });
});

// Add question to quiz
quizzesRouter.post('/:id/questions', async (req: AuthenticatedRequest, res) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: String(req.params.id) },
    include: { _count: { select: { questions: true } } },
  });
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = questionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const { options, acceptedAnswers, ...rest } = parsed.data;
  const created = await prisma.question.create({
    data: {
      quizId: quiz.id,
      orderIndex: quiz._count.questions,
      ...rest,
      acceptedAnswers: JSON.stringify(acceptedAnswers),
      options: {
        create: options.map((o, idx) => ({
          orderIndex: o.orderIndex ?? idx,
          text: o.text,
          color: o.color,
          isCorrect: o.isCorrect,
        })),
      },
    },
    include: { options: { orderBy: { orderIndex: 'asc' } } },
  });

  res.status(201).json({ question: mapQuestionToDTO(created) });
});

// Update question (replaces options cleanly)
quizzesRouter.patch('/:id/questions/:qId', async (req: AuthenticatedRequest, res) => {
  const quiz = await prisma.quiz.findUnique({ where: { id: String(req.params.id) } });
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const existingQ = await prisma.question.findFirst({
    where: { id: String(req.params.qId), quizId: quiz.id },
  });
  if (!existingQ) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  const parsed = questionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const { options, acceptedAnswers, ...rest } = parsed.data;
  const updated = await prisma.$transaction(async (tx) => {
    await tx.answerOption.deleteMany({ where: { questionId: existingQ.id } });
    return tx.question.update({
      where: { id: existingQ.id },
      data: {
        ...rest,
        acceptedAnswers: JSON.stringify(acceptedAnswers),
        options: {
          create: options.map((o, idx) => ({
            orderIndex: o.orderIndex ?? idx,
            text: o.text,
            color: o.color,
            isCorrect: o.isCorrect,
          })),
        },
      },
      include: { options: { orderBy: { orderIndex: 'asc' } } },
    });
  });

  res.json({ question: mapQuestionToDTO(updated) });
});

// Duplicate question
quizzesRouter.post('/:id/questions/:qId/duplicate', async (req: AuthenticatedRequest, res) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: String(req.params.id) },
    include: { _count: { select: { questions: true } } },
  });
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const source = await prisma.question.findFirst({
    where: { id: String(req.params.qId), quizId: quiz.id },
    include: { options: { orderBy: { orderIndex: 'asc' } } },
  });
  if (!source) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  const duplicated = await prisma.question.create({
    data: {
      quizId: quiz.id,
      orderIndex: quiz._count.questions,
      type: source.type,
      title: `${source.title} (Copy)`,
      mediaUrl: source.mediaUrl,
      mediaType: source.mediaType,
      timeLimitSec: source.timeLimitSec,
      points: source.points,
      explanation: source.explanation,
      acceptedAnswers: source.acceptedAnswers,
      options: {
        create: source.options.map((o) => ({
          orderIndex: o.orderIndex,
          text: o.text,
          color: o.color,
          isCorrect: o.isCorrect,
        })),
      },
    },
    include: { options: { orderBy: { orderIndex: 'asc' } } },
  });

  res.status(201).json({ question: mapQuestionToDTO(duplicated) });
});

// Delete question & re-normalize orderIndex
quizzesRouter.delete('/:id/questions/:qId', async (req: AuthenticatedRequest, res) => {
  const quiz = await prisma.quiz.findUnique({ where: { id: String(req.params.id) } });
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const existingQ = await prisma.question.findFirst({
    where: { id: String(req.params.qId), quizId: quiz.id },
  });
  if (!existingQ) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.question.delete({ where: { id: existingQ.id } });
    const remaining = await tx.question.findMany({
      where: { quizId: quiz.id },
      orderBy: { orderIndex: 'asc' },
    });
    for (let i = 0; i < remaining.length; i++) {
      await tx.question.update({
        where: { id: remaining[i].id },
        data: { orderIndex: i },
      });
    }
  });

  res.json({ deleted: true });
});

// Reorder questions
quizzesRouter.put('/:id/questions/reorder', async (req: AuthenticatedRequest, res) => {
  const quiz = await prisma.quiz.findUnique({ where: { id: String(req.params.id) } });
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quiz.ownerId !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = reorderQuestionsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  await prisma.$transaction(
    parsed.data.questionIds.map((qId, index) =>
      prisma.question.updateMany({
        where: { id: qId, quizId: quiz.id },
        data: { orderIndex: index },
      })
    )
  );

  res.json({ reordered: true });
});
