import { Router } from 'express';
import { z } from 'zod';
import { getSupabase } from '../lib/supabase.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/users', asyncHandler(async (_req, res) => {
  const supabase = getSupabase();
  const [usersRes, quizzesRes, sessionsRes] = await Promise.all([
    supabase
      .from('users')
      .select('id, email, display_name, role, is_active, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('quizzes').select('owner_id'),
    supabase.from('game_sessions').select('host_id'),
  ]);

  if (usersRes.error) throw new Error(usersRes.error.message);
  if (quizzesRes.error) throw new Error(quizzesRes.error.message);
  if (sessionsRes.error) throw new Error(sessionsRes.error.message);

  const quizCounts = new Map<string, number>();
  for (const q of quizzesRes.data ?? []) {
    quizCounts.set(q.owner_id, (quizCounts.get(q.owner_id) ?? 0) + 1);
  }

  const sessionCounts = new Map<string, number>();
  for (const s of sessionsRes.data ?? []) {
    sessionCounts.set(s.host_id, (sessionCounts.get(s.host_id) ?? 0) + 1);
  }

  const users = (usersRes.data ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    role: u.role,
    isActive: u.is_active,
    createdAt: u.created_at,
    _count: {
      quizzes: quizCounts.get(u.id) ?? 0,
      sessions: sessionCounts.get(u.id) ?? 0,
    },
  }));

  res.json({ users });
}));

const updateUserSchema = z.object({
  role: z.enum(['HOST', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.patch('/users/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed' });
    return;
  }

  const targetId = String(req.params.id);
  if (targetId === req.user!.userId) {
    if (parsed.data.isActive === false || parsed.data.role === 'HOST') {
      res.status(400).json({ error: 'You cannot disable or demote your own admin account' });
      return;
    }
  }

  const supabase = getSupabase();
  const { data: current } = await supabase
    .from('users')
    .select('token_version')
    .eq('id', targetId)
    .maybeSingle();

  if (!current) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    token_version: (current.token_version ?? 1) + 1,
  };
  if (parsed.data.role !== undefined) patch.role = parsed.data.role;
  if (parsed.data.isActive !== undefined) patch.is_active = parsed.data.isActive;

  const { data: updated, error } = await supabase
    .from('users')
    .update(patch)
    .eq('id', targetId)
    .select('id, email, display_name, role, is_active')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({
    user: {
      id: updated.id,
      email: updated.email,
      displayName: updated.display_name,
      role: updated.role,
      isActive: updated.is_active,
    },
  });
}));

adminRouter.get('/quizzes', asyncHandler(async (_req, res) => {
  const supabase = getSupabase();
  const [quizzesRes, usersRes, questionsRes, sessionsRes] = await Promise.all([
    supabase
      .from('quizzes')
      .select('id, title, description, category, owner_id, updated_at')
      .order('updated_at', { ascending: false }),
    supabase.from('users').select('id, display_name, email'),
    supabase.from('questions').select('quiz_id'),
    supabase.from('game_sessions').select('quiz_id'),
  ]);

  if (quizzesRes.error) throw new Error(quizzesRes.error.message);
  if (usersRes.error) throw new Error(usersRes.error.message);
  if (questionsRes.error) throw new Error(questionsRes.error.message);
  if (sessionsRes.error) throw new Error(sessionsRes.error.message);

  const userMap = new Map<string, { id: string; displayName: string; email: string }>();
  for (const u of usersRes.data ?? []) {
    userMap.set(u.id, { id: u.id, displayName: u.display_name, email: u.email });
  }

  const questionCounts = new Map<string, number>();
  for (const q of questionsRes.data ?? []) {
    questionCounts.set(q.quiz_id, (questionCounts.get(q.quiz_id) ?? 0) + 1);
  }

  const sessionCounts = new Map<string, number>();
  for (const s of sessionsRes.data ?? []) {
    sessionCounts.set(s.quiz_id, (sessionCounts.get(s.quiz_id) ?? 0) + 1);
  }

  const quizzes = (quizzesRes.data ?? []).map((q) => ({
    id: q.id,
    title: q.title,
    description: q.description,
    category: q.category,
    ownerId: q.owner_id,
    updatedAt: q.updated_at,
    owner: userMap.get(q.owner_id) ?? { id: q.owner_id, displayName: 'Unknown', email: '' },
    _count: {
      questions: questionCounts.get(q.id) ?? 0,
      sessions: sessionCounts.get(q.id) ?? 0,
    },
  }));

  res.json({ quizzes });
}));

adminRouter.delete('/quizzes/:id', asyncHandler(async (req, res) => {
  const supabase = getSupabase();
  const { error } = await supabase.from('quizzes').delete().eq('id', String(req.params.id));
  if (error) throw new Error(error.message);
  res.json({ deleted: true });
}));

adminRouter.get('/sessions', asyncHandler(async (_req, res) => {
  const supabase = getSupabase();
  const { data: sessionRows, error } = await supabase
    .from('game_sessions')
    .select('id, game_pin, status, created_at, quiz_id, host_id, settings, history')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);

  const rows = sessionRows ?? [];
  const sessionIds = rows.map((s) => s.id);
  const quizIds = [...new Set(rows.map((s) => s.quiz_id))];
  const hostIds = [...new Set(rows.map((s) => s.host_id))];

  const [quizzesRes, usersRes, participantsRes] = await Promise.all([
    quizIds.length > 0
      ? supabase.from('quizzes').select('id, title').in('id', quizIds)
      : Promise.resolve({ data: [], error: null }),
    hostIds.length > 0
      ? supabase.from('users').select('id, display_name, email').in('id', hostIds)
      : Promise.resolve({ data: [], error: null }),
    sessionIds.length > 0
      ? supabase.from('participants').select('session_id').in('session_id', sessionIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (quizzesRes.error) throw new Error(quizzesRes.error.message);
  if (usersRes.error) throw new Error(usersRes.error.message);
  if (participantsRes.error) throw new Error(participantsRes.error.message);

  const quizTitleMap = new Map<string, { id: string; title: string }>();
  for (const q of quizzesRes.data ?? []) {
    quizTitleMap.set(q.id, { id: q.id, title: q.title });
  }

  const userMap = new Map<string, { id: string; displayName: string; email: string }>();
  for (const u of usersRes.data ?? []) {
    userMap.set(u.id, { id: u.id, displayName: u.display_name, email: u.email });
  }

  const pCounts = new Map<string, number>();
  for (const p of participantsRes.data ?? []) {
    pCounts.set(p.session_id, (pCounts.get(p.session_id) ?? 0) + 1);
  }

  const sessions = rows.map((s) => ({
    id: s.id,
    gamePin: s.game_pin,
    status: s.status,
    createdAt: s.created_at,
    quiz: quizTitleMap.get(s.quiz_id) ?? { id: s.quiz_id, title: 'Quiz' },
    host: userMap.get(s.host_id) ?? { id: s.host_id, displayName: 'Host', email: '' },
    settings: s.settings ?? null,
    history: s.history ?? null,
    _count: { participants: pCounts.get(s.id) ?? 0 },
  }));

  res.json({ sessions });
}));
