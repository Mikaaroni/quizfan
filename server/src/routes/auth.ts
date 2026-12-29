import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { loginSchema, registerSchema, type UserRole } from '@quiz-platform/shared';
import { COLLECTIONS, getDb } from '../lib/firebase.js';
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
  const db = getDb();
  const existingSnap = await db
    .collection(COLLECTIONS.users)
    .where('email', '==', email)
    .limit(1)
    .get();

  if (!existingSnap.empty) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = await bcrypt.hash(password, 10);

  const userDoc = {
    id,
    email,
    passwordHash,
    displayName,
    role: 'HOST' as UserRole,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection(COLLECTIONS.users).doc(id).set(userDoc);

  const token = signAuthToken({
    userId: id,
    email,
    role: 'HOST',
    displayName,
  });

  res.status(201).json({
    token,
    user: {
      id,
      email,
      displayName,
      role: 'HOST',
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
  const db = getDb();
  const snap = await db
    .collection(COLLECTIONS.users)
    .where('email', '==', email)
    .limit(1)
    .get();

  if (snap.empty) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const user = snap.docs[0].data() as {
    id: string;
    email: string;
    passwordHash: string;
    displayName: string;
    role: UserRole;
    isActive: boolean;
  };

  if (!user.isActive) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const token = signAuthToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    displayName: user.displayName,
  });

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    },
  });
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const doc = await db.collection(COLLECTIONS.users).doc(req.user!.userId).get();
  if (!doc.exists) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const data = doc.data()!;
  res.json({
    user: {
      id: data.id,
      email: data.email,
      displayName: data.displayName,
      role: data.role,
      isActive: data.isActive,
      createdAt: data.createdAt,
    },
  });
}));
