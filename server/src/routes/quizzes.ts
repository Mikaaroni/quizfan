import { Router } from 'express';
import {
  createQuizSchema,
  questionInputSchema,
  reorderQuestionsSchema,
  updateQuizSchema,
} from '@quiz-platform/shared';
import { getSupabase } from '../lib/supabase.js';
import { mapQuestionToDTO, type DbQuestionRow } from '../lib/mappers.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export const quizzesRouter = Router();

quizzesRouter.use(requireAuth);

async function checkQuizOwnership(quizId: string, userId: string, role: string) {
  const supabase = getSupabase();
  const { data: quiz, error } = await supabase
    .from('quizzes')
    .select('id, owner_id')
    .eq('id', quizId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!quiz) return { quiz: null, status: 404 as const };
  if (quiz.owner_id !== userId && role !== 'ADMIN') return { quiz: null, status: 403 as const };
  return { quiz, status: 200 as const };
}

// List quizzes owned by the authenticated Host (or all if ADMIN)
quizzesRouter.get('/', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const supabase = getSupabase();
  let query = supabase
    .from('quizzes')
    .select('id, owner_id, title, description, category, cover_image_url, is_published, created_at, updated_at')
    .order('updated_at', { ascending: false });

  if (req.user!.role !== 'ADMIN') {
    query = query.eq('owner_id', req.user!.userId);
  }

  const { data: quizRows, error } = await query;
  if (error) throw new Error(error.message);

  const quizIds = (quizRows ?? []).map((q) => q.id);
  const questionCounts = new Map<string, number>();
  const sessionCounts = new Map<string, number>();

  if (quizIds.length > 0) {
    const [qRes, sRes] = await Promise.all([
      supabase.from('questions').select('quiz_id').in('quiz_id', quizIds),
      supabase.from('game_sessions').select('quiz_id').in('quiz_id', quizIds),
    ]);
    if (qRes.error) throw new Error(qRes.error.message);
    if (sRes.error) throw new Error(sRes.error.message);

    for (const row of qRes.data ?? []) {
      questionCounts.set(row.quiz_id, (questionCounts.get(row.quiz_id) ?? 0) + 1);
    }
    for (const row of sRes.data ?? []) {
      sessionCounts.set(row.quiz_id, (sessionCounts.get(row.quiz_id) ?? 0) + 1);
    }
  }

  const quizzes = (quizRows ?? []).map((q) => ({
    id: q.id,
    ownerId: q.owner_id,
    title: q.title,
    description: q.description,
    category: q.category,
    coverImageUrl: q.cover_image_url ?? null,
    isPublished: q.is_published,
    createdAt: q.created_at,
    updatedAt: q.updated_at,
    _count: {
      questions: questionCounts.get(q.id) ?? 0,
      sessions: sessionCounts.get(q.id) ?? 0,
    },
  }));

  res.json({ quizzes });
}));

// Get single quiz with full questions & options (parallel fetch)
quizzesRouter.get('/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const quizId = String(req.params.id);
  const supabase = getSupabase();

  const [quizRes, questionsRes] = await Promise.all([
    supabase.from('quizzes').select('*').eq('id', quizId).maybeSingle(),
    supabase
      .from('questions')
      .select('*, answer_options(*)')
      .eq('quiz_id', quizId)
      .order('order_index', { ascending: true }),
  ]);

  if (quizRes.error) throw new Error(quizRes.error.message);
  if (!quizRes.data) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }

  const quiz = quizRes.data;
  if (quiz.owner_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  if (questionsRes.error) throw new Error(questionsRes.error.message);
  const questions = (questionsRes.data ?? []).map((row) => mapQuestionToDTO(row as DbQuestionRow));

  res.json({
    quiz: {
      id: quiz.id,
      ownerId: quiz.owner_id,
      title: quiz.title,
      description: quiz.description,
      category: quiz.category,
      coverImageUrl: quiz.cover_image_url ?? null,
      isPublished: quiz.is_published,
      createdAt: quiz.created_at,
      updatedAt: quiz.updated_at,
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

  const supabase = getSupabase();
  const { data: quiz, error } = await supabase
    .from('quizzes')
    .insert({
      owner_id: req.user!.userId,
      title: parsed.data.title,
      description: parsed.data.description ?? '',
      category: parsed.data.category ?? 'General Knowledge',
      cover_image_url: parsed.data.coverImageUrl ?? null,
      is_published: parsed.data.isPublished ?? true,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  res.status(201).json({
    quiz: {
      id: quiz.id,
      ownerId: quiz.owner_id,
      title: quiz.title,
      description: quiz.description,
      category: quiz.category,
      coverImageUrl: quiz.cover_image_url ?? null,
      isPublished: quiz.is_published,
      createdAt: quiz.created_at,
      updatedAt: quiz.updated_at,
    },
  });
}));

// Update quiz metadata
quizzesRouter.patch('/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const { quiz: existing, status } = await checkQuizOwnership(
    String(req.params.id),
    req.user!.userId,
    req.user!.role
  );
  if (status === 404) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (status === 403 || !existing) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = updateQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.category !== undefined) patch.category = parsed.data.category;
  if (parsed.data.coverImageUrl !== undefined) patch.cover_image_url = parsed.data.coverImageUrl;
  if (parsed.data.isPublished !== undefined) patch.is_published = parsed.data.isPublished;

  const supabase = getSupabase();
  const { data: updated, error } = await supabase
    .from('quizzes')
    .update(patch)
    .eq('id', existing.id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  res.json({
    quiz: {
      id: updated.id,
      ownerId: updated.owner_id,
      title: updated.title,
      description: updated.description,
      category: updated.category,
      coverImageUrl: updated.cover_image_url ?? null,
      isPublished: updated.is_published,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    },
  });
}));

// Delete quiz (cascades to questions, options, sessions, participants, answers)
quizzesRouter.delete('/:id', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const { quiz: existing, status } = await checkQuizOwnership(
    String(req.params.id),
    req.user!.userId,
    req.user!.role
  );
  if (status === 404) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (status === 403 || !existing) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const supabase = getSupabase();
  const { error } = await supabase.from('quizzes').delete().eq('id', existing.id);
  if (error) throw new Error(error.message);

  res.json({ deleted: true });
}));

// Add question to quiz (minimized round-trips via parallel queries)
quizzesRouter.post('/:id/questions', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const parsed = questionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    res.status(400).json({
      error: firstIssue || 'Validation failed',
      details: parsed.error.flatten(),
    });
    return;
  }

  const quizId = String(req.params.id);
  const supabase = getSupabase();

  const [quizRes, lastQRes] = await Promise.all([
    supabase.from('quizzes').select('id, owner_id').eq('id', quizId).maybeSingle(),
    supabase
      .from('questions')
      .select('order_index')
      .eq('quiz_id', quizId)
      .order('order_index', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (quizRes.error) throw new Error(quizRes.error.message);
  if (!quizRes.data) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quizRes.data.owner_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const nextOrderIndex =
    lastQRes.data && typeof lastQRes.data.order_index === 'number'
      ? lastQRes.data.order_index + 1
      : 0;
  const { options, acceptedAnswers, ...rest } = parsed.data;

  const { data: createdQ, error: qErr } = await supabase
    .from('questions')
    .insert({
      quiz_id: quizId,
      order_index: nextOrderIndex,
      type: rest.type,
      title: rest.title,
      media_url: rest.mediaUrl ?? null,
      media_type: rest.mediaType ?? 'NONE',
      time_limit_sec: rest.timeLimitSec ?? null,
      points: rest.points ?? 1000,
      explanation: rest.explanation ?? null,
      accepted_answers: acceptedAnswers,
    })
    .select('*')
    .single();

  if (qErr) throw new Error(qErr.message);

  const [optRes] = await Promise.all([
    options.length > 0
      ? supabase
          .from('answer_options')
          .insert(
            options.map((o, idx) => ({
              question_id: createdQ.id,
              order_index: o.orderIndex ?? idx,
              text: o.text,
              color: o.color,
              is_correct: o.isCorrect,
            }))
          )
          .select('*')
      : Promise.resolve({ data: [], error: null }),
    supabase.from('quizzes').update({ updated_at: new Date().toISOString() }).eq('id', quizId),
  ]);

  if (optRes.error) throw new Error(optRes.error.message);

  res.status(201).json({
    question: mapQuestionToDTO({
      ...(createdQ as DbQuestionRow),
      answer_options: optRes.data ?? [],
    }),
  });
}));

// Update question (replaces options cleanly with minimal round-trips)
quizzesRouter.patch('/:id/questions/:qId', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const parsed = questionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    res.status(400).json({
      error: firstIssue || 'Validation failed',
      details: parsed.error.flatten(),
    });
    return;
  }

  const quizId = String(req.params.id);
  const qId = String(req.params.qId);
  const { quiz, status } = await checkQuizOwnership(quizId, req.user!.userId, req.user!.role);
  if (status === 404) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (status === 403 || !quiz) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const supabase = getSupabase();
  const { options, acceptedAnswers, ...rest } = parsed.data;
  const now = new Date().toISOString();

  // Update question and delete old options in parallel
  const [uRes, delRes] = await Promise.all([
    supabase
      .from('questions')
      .update({
        type: rest.type,
        title: rest.title,
        media_url: rest.mediaUrl ?? null,
        media_type: rest.mediaType ?? 'NONE',
        time_limit_sec: rest.timeLimitSec ?? null,
        points: rest.points ?? 1000,
        explanation: rest.explanation ?? null,
        accepted_answers: acceptedAnswers,
        updated_at: now,
      })
      .eq('id', qId)
      .eq('quiz_id', quizId)
      .select('*')
      .maybeSingle(),
    supabase.from('answer_options').delete().eq('question_id', qId),
  ]);

  if (uRes.error) throw new Error(uRes.error.message);
  if (!uRes.data) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }
  if (delRes.error) throw new Error(delRes.error.message);

  const [optRes] = await Promise.all([
    options.length > 0
      ? supabase
          .from('answer_options')
          .insert(
            options.map((o, idx) => ({
              question_id: qId,
              order_index: o.orderIndex ?? idx,
              text: o.text,
              color: o.color,
              is_correct: o.isCorrect,
            }))
          )
          .select('*')
      : Promise.resolve({ data: [], error: null }),
    supabase.from('quizzes').update({ updated_at: now }).eq('id', quizId),
  ]);

  if (optRes.error) throw new Error(optRes.error.message);

  res.json({
    question: mapQuestionToDTO({
      ...(uRes.data as DbQuestionRow),
      answer_options: optRes.data ?? [],
    }),
  });
}));

// Duplicate question (parallelized fetches & inserts)
quizzesRouter.post('/:id/questions/:qId/duplicate', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const quizId = String(req.params.id);
  const qId = String(req.params.qId);
  const supabase = getSupabase();

  const [quizRes, sourceRes, lastQRes] = await Promise.all([
    supabase.from('quizzes').select('id, owner_id').eq('id', quizId).maybeSingle(),
    supabase
      .from('questions')
      .select('*, answer_options(*)')
      .eq('id', qId)
      .eq('quiz_id', quizId)
      .maybeSingle(),
    supabase
      .from('questions')
      .select('order_index')
      .eq('quiz_id', quizId)
      .order('order_index', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (quizRes.error) throw new Error(quizRes.error.message);
  if (!quizRes.data) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (quizRes.data.owner_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (!sourceRes.data) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  const source = sourceRes.data as DbQuestionRow;
  const nextOrderIndex =
    lastQRes.data && typeof lastQRes.data.order_index === 'number'
      ? lastQRes.data.order_index + 1
      : 0;

  const { data: duplicatedQ, error: dupErr } = await supabase
    .from('questions')
    .insert({
      quiz_id: quizId,
      order_index: nextOrderIndex,
      type: source.type,
      title: `${source.title} (Copy)`,
      media_url: source.media_url,
      media_type: source.media_type,
      time_limit_sec: source.time_limit_sec,
      points: source.points,
      explanation: source.explanation,
      accepted_answers: source.accepted_answers,
    })
    .select('*')
    .single();

  if (dupErr) throw new Error(dupErr.message);

  const srcOptions = source.answer_options ?? [];
  const [optRes] = await Promise.all([
    srcOptions.length > 0
      ? supabase
          .from('answer_options')
          .insert(
            srcOptions.map((o) => ({
              question_id: duplicatedQ.id,
              order_index: o.order_index,
              text: o.text,
              color: o.color,
              is_correct: o.is_correct,
            }))
          )
          .select('*')
      : Promise.resolve({ data: [], error: null }),
    supabase.from('quizzes').update({ updated_at: new Date().toISOString() }).eq('id', quizId),
  ]);

  if (optRes.error) throw new Error(optRes.error.message);

  res.status(201).json({
    question: mapQuestionToDTO({
      ...(duplicatedQ as DbQuestionRow),
      answer_options: optRes.data ?? [],
    }),
  });
}));

// Delete question (fast 2-step delete; ORDER BY order_index handles gaps cleanly without N updates)
quizzesRouter.delete('/:id/questions/:qId', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const quizId = String(req.params.id);
  const qId = String(req.params.qId);
  const { quiz, status } = await checkQuizOwnership(quizId, req.user!.userId, req.user!.role);
  if (status === 404) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (status === 403 || !quiz) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const supabase = getSupabase();
  const [delRes] = await Promise.all([
    supabase
      .from('questions')
      .delete()
      .eq('id', qId)
      .eq('quiz_id', quizId)
      .select('id')
      .maybeSingle(),
    supabase.from('quizzes').update({ updated_at: new Date().toISOString() }).eq('id', quizId),
  ]);

  if (delRes.error) throw new Error(delRes.error.message);
  if (!delRes.data) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  res.json({ deleted: true });
}));

// Reorder questions
quizzesRouter.put('/:id/questions/reorder', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const quizId = String(req.params.id);
  const { quiz, status } = await checkQuizOwnership(quizId, req.user!.userId, req.user!.role);
  if (status === 404) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  if (status === 403 || !quiz) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = reorderQuestionsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabase();
  await Promise.all([
    ...parsed.data.questionIds.map((qId, index) =>
      supabase
        .from('questions')
        .update({ order_index: index })
        .eq('id', qId)
        .eq('quiz_id', quizId)
    ),
    supabase.from('quizzes').update({ updated_at: new Date().toISOString() }).eq('id', quizId),
  ]);

  res.json({ reordered: true });
}));
