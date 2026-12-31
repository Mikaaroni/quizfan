import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { loginSchema, registerSchema, type UserRole } from '@quiz-platform/shared';
import { getSupabase } from '../lib/supabase.js';
import { signAuthToken } from '../lib/auth.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export const authRouter = Router();

authRouter.post('/register', asyncHandler(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const { email, password, displayName } = parsed.data;
  const supabase = getSupabase();

  const { data: existing } = await supabase
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const { data: user, error } = await supabase
    .from('users')
    .insert({
      email,
      password_hash: passwordHash,
      display_name: displayName,
      role: 'HOST',
      is_active: true,
    })
    .select('id, email, display_name, role')
    .single();

  if (error) {
    if (error.code === '23505') {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    throw new Error(error.message);
  }

  const token = signAuthToken({
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
    displayName: user.display_name,
  });

  res.status(201).json({
    token,
    user: {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
    },
  });
}));

authRouter.post('/login', asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const { email, password } = parsed.data;
  const supabase = getSupabase();

  const { data: user, error } = await supabase
    .from('users')
    .select('id, email, password_hash, display_name, role, is_active')
    .eq('email', email)
    .maybeSingle();

  if (error) throw new Error(error.message);

  if (!user || !user.is_active) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const token = signAuthToken({
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
    displayName: user.display_name,
  });

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
    },
  });
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req: AuthenticatedRequest, res) => {
  const supabase = getSupabase();
  const { data: user, error } = await supabase
    .from('users')
    .select('id, email, display_name, role, is_active, created_at')
    .eq('id', req.user!.userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({
    user: {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
      isActive: user.is_active,
      createdAt: user.created_at,
    },
  });
}));
