import jwt from 'jsonwebtoken';
import type { UserRole } from '@quiz-platform/shared';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';

  if (secret && secret.length >= 16) {
    return secret;
  }

  if (isProd) {
    throw new Error(
      'JWT_SECRET environment variable must be set and at least 16 characters in production.'
    );
  }

  return secret || 'dev-only-quizfan-secret-change-in-production';
}

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  displayName: string;
  tokenVersion: number;
}

export interface ParticipantTokenPayload {
  participantId: string;
  sessionId: string;
  type: 'PARTICIPANT';
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
}

export function signParticipantToken(payload: Omit<ParticipantTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'PARTICIPANT' }, getJwtSecret(), { expiresIn: '24h' });
}

export function verifyParticipantToken(token: string): ParticipantTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret()) as ParticipantTokenPayload;
  if (decoded.type !== 'PARTICIPANT') {
    throw new Error('Invalid participant token');
  }
  return decoded;
}
