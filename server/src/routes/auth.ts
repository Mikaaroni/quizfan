import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  type UserRole,
} from '@quiz-platform/shared';
import { getSupabase } from '../lib/supabase.js';
import { signAuthToken } from '../lib/auth.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export const authRouter = Router();

const BCRYPT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

// Dummy hash for constant-time comparison when email does not exist
const DUMMY_PASSWORD_HASH =
  '$2a$12$C6UzMDM.H6dfI/f/IKcEeO9j6sQ8I0f8s5kM3lQ5n5t0cW4V7G1iW';

const isTestEnv = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 200 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many account creation attempts. Try again in 15 minutes.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 200 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' },
});

function timingSafeMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Public auth configuration (lets frontend know whether an invite code is required)
authRouter.get('/config', (_req, res) => {
  const inviteRequired = Boolean(process.env.HOST_INVITE_CODE?.trim());
  res.json({ inviteRequired });
});

authRouter.post(
  '/register',
  registerLimiter,
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      res.status(400).json({
        error: firstIssue || 'Validation failed',
        details: parsed.error.flatten(),
      });
      return;
    }

    const { email, password, displayName, inviteCode, website } = parsed.data;

    // Honeypot trap for automated bot submissions
    if (website && website.trim().length > 0) {
      res.status(400).json({ error: 'Unable to complete registration' });
      return;
    }

    // Optional private Host Invite Code gate
    const requiredInvite = process.env.HOST_INVITE_CODE?.trim();
    if (requiredInvite) {
      if (!inviteCode || !timingSafeMatches(inviteCode.trim(), requiredInvite)) {
        res.status(403).json({ error: 'Invalid or missing Host invite code' });
        return;
      }
    }

    const supabase = getSupabase();
    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const { data: user, error } = await supabase
      .from('users')
      .insert({
        email,
        password_hash: passwordHash,
        display_name: displayName,
        role: 'HOST',
        is_active: true,
        token_version: 1,
        failed_login_attempts: 0,
        last_login_at: new Date().toISOString(),
      })
      .select('id, email, display_name, role, token_version')
      .single();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }
      throw new Error(error.message);
    }

    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
      displayName: user.display_name,
      tokenVersion: user.token_version ?? 1,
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
  })
);

authRouter.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { email, password } = parsed.data;
    const supabase = getSupabase();

    const { data: user, error } = await supabase
      .from('users')
      .select(
        'id, email, password_hash, display_name, role, is_active, failed_login_attempts, locked_until, token_version'
      )
      .eq('email', email)
      .maybeSingle();

    if (error) throw new Error(error.message);

    if (!user) {
      // Constant-time comparison to prevent timing-based email enumeration
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    if (!user.is_active) {
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    // Enforce per-account brute-force lockout
    if (user.locked_until) {
      const lockMs = Date.parse(user.locked_until);
      if (lockMs > Date.now()) {
        const minsLeft = Math.max(1, Math.ceil((lockMs - Date.now()) / 60000));
        res.status(429).json({
          error: `Account temporarily locked after repeated failed attempts. Try again in ${minsLeft} minute${minsLeft === 1 ? '' : 's'}.`,
        });
        return;
      }
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      const nextFailures = (user.failed_login_attempts ?? 0) + 1;
      const shouldLock = nextFailures >= MAX_FAILED_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + LOCKOUT_DURATION_MS).toISOString()
        : null;

      await supabase
        .from('users')
        .update({
          failed_login_attempts: shouldLock ? 0 : nextFailures,
          locked_until: lockedUntil,
        })
        .eq('id', user.id);

      if (shouldLock) {
        res.status(429).json({
          error: 'Account locked for 15 minutes after 5 failed sign-in attempts.',
        });
        return;
      }

      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    // Reset lockout state & record login timestamp
    await supabase
      .from('users')
      .update({
        failed_login_attempts: 0,
        locked_until: null,
        last_login_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
      displayName: user.display_name,
      tokenVersion: user.token_version ?? 1,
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
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const supabase = getSupabase();
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, display_name, role, is_active, created_at, last_login_at')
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
        lastLoginAt: user.last_login_at,
      },
    });
  })
);

authRouter.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      res.status(400).json({ error: firstIssue || 'Validation failed' });
      return;
    }

    const { currentPassword, newPassword } = parsed.data;
    const supabase = getSupabase();

    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, display_name, role, password_hash, token_version')
      .eq('id', req.user!.userId)
      .single();

    if (error || !user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const validCurrent = await bcrypt.compare(currentPassword, user.password_hash);
    if (!validCurrent) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    const sameAsCurrent = await bcrypt.compare(newPassword, user.password_hash);
    if (sameAsCurrent) {
      res.status(400).json({ error: 'New password must be different from your current password' });
      return;
    }

    const localPart = user.email.split('@')[0] || '';
    if (localPart.length >= 3 && newPassword.toLowerCase().includes(localPart)) {
      res.status(400).json({ error: 'Password cannot contain your email username' });
      return;
    }

    const nextVersion = (user.token_version ?? 1) + 1;
    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    const { error: uErr } = await supabase
      .from('users')
      .update({
        password_hash: newHash,
        token_version: nextVersion,
        failed_login_attempts: 0,
        locked_until: null,
      })
      .eq('id', user.id);

    if (uErr) throw new Error(uErr.message);

    // Return fresh token for current device while all other devices are revoked
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
      displayName: user.display_name,
      tokenVersion: nextVersion,
    });

    res.json({ ok: true, token });
  })
);

authRouter.post(
  '/logout-all',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const supabase = getSupabase();
    const nextVersion = (req.user!.tokenVersion ?? 1) + 1;

    const { error } = await supabase
      .from('users')
      .update({ token_version: nextVersion })
      .eq('id', req.user!.userId);

    if (error) throw new Error(error.message);
    res.json({ ok: true });
  })
);
