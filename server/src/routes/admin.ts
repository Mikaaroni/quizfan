import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/users', async (_req, res) => {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      displayName: true,
      role: true,
      isActive: true,
      createdAt: true,
      _count: { select: { quizzes: true, sessions: true } },
    },
  });
  res.json({ users });
});

const updateUserSchema = z.object({
  role: z.enum(['HOST', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.patch('/users/:id', async (req, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed' });
    return;
  }

  const user = await prisma.user.update({
    where: { id: String(req.params.id) },
    data: parsed.data,
    select: { id: true, email: true, displayName: true, role: true, isActive: true },
  });
  res.json({ user });
});

adminRouter.get('/quizzes', async (_req, res) => {
  const quizzes = await prisma.quiz.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      owner: { select: { id: true, displayName: true, email: true } },
      _count: { select: { questions: true, sessions: true } },
    },
  });
  res.json({ quizzes });
});

adminRouter.delete('/quizzes/:id', async (req, res) => {
  await prisma.quiz.delete({ where: { id: String(req.params.id) } });
  res.json({ deleted: true });
});

adminRouter.get('/sessions', async (_req, res) => {
  const sessions = await prisma.gameSession.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      quiz: { select: { id: true, title: true } },
      host: { select: { id: true, displayName: true, email: true } },
      settings: true,
      history: true,
      _count: { select: { participants: true } },
    },
  });
  res.json({ sessions });
});
