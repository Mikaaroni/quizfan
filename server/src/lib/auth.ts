import jwt from 'jsonwebtoken';
import type { UserRole } from '@quiz-platform/shared';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-quiz-platform-secret-change-in-prod';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  displayName: string;
}

export interface ParticipantTokenPayload {
  participantId: string;
  sessionId: string;
  type: 'PARTICIPANT';
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, JWT_SECRET) as AuthTokenPayload;
}

export function signParticipantToken(payload: Omit<ParticipantTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'PARTICIPANT' }, JWT_SECRET, { expiresIn: '24h' });
}

export function verifyParticipantToken(token: string): ParticipantTokenPayload {
  const decoded = jwt.verify(token, JWT_SECRET) as ParticipantTokenPayload;
  if (decoded.type !== 'PARTICIPANT') {
    throw new Error('Invalid participant token');
  }
  return decoded;
}
