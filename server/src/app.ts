import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { authRouter } from './routes/auth.js';
import { quizzesRouter } from './routes/quizzes.js';
import { mediaRouter } from './routes/media.js';
import { adminRouter } from './routes/admin.js';
import { sessionsRouter } from './routes/sessions.js';

export function getAllowedOrigins(): string | string[] | boolean {
  const raw = process.env.CLIENT_ORIGIN?.trim();
  if (!raw) {
    // On Vercel, frontend and /api share the same origin by default
    return process.env.VERCEL === '1' ? true : 'http://localhost:5173';
  }
  const list = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length <= 1 ? list[0] || 'http://localhost:5173' : list;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: getAllowedOrigins(),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, backend: 'supabase', timestamp: Date.now() });
  });

  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/quizzes', quizzesRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/sessions', sessionsRouter);

  app.use(
    (
      err: Error & { status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled error:', err.message);
      const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({ error: err.message || 'Internal server error' });
    }
  );

  return app;
}
