import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@quiz-platform/shared';
import {
  verifyAuthToken,
  verifyParticipantToken,
  type AuthTokenPayload,
  type ParticipantTokenPayload,
} from '../lib/auth.js';
import { getSupabase } from '../lib/supabase.js';

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
  participant?: ParticipantTokenPayload;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  let decoded: AuthTokenPayload;
  try {
    decoded = verifyAuthToken(token);
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  // Always check live user status, role, and token_version so disabled/logged-out/password-changed sessions revoke immediately
  try {
    const supabase = getSupabase();
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, display_name, role, is_active, token_version')
      .eq('id', decoded.userId)
      .maybeSingle();

    if (error || !user || !user.is_active) {
      res.status(401).json({ error: 'Account is disabled or no longer exists' });
      return;
    }

    const currentVersion = user.token_version ?? 1;
    if (decoded.tokenVersion !== currentVersion) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    req.user = {
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
      displayName: user.display_name,
      tokenVersion: currentVersion,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
}

export function requireParticipant(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const rawHeader = req.headers['x-participant-token'];
  const token = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!token) {
    res.status(401).json({ error: 'Participant token required' });
    return;
  }

  try {
    req.participant = verifyParticipantToken(token.trim());
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired participant token' });
  }
}
