import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import type { DatabaseAdapter } from './db/types.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createHazardsRouter } from './routes/hazards.js';
import { createSensorsRouter } from './routes/sensors.js';

export function createApp(db: DatabaseAdapter): express.Express {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (
          config.corsOrigins.includes(origin) ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:')
        ) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  // Simple in-memory rate limit for auth endpoints
  const authHits = new Map<string, { count: number; resetAt: number }>();
  app.use('/api/auth', (req, res, next) => {
    if (req.method !== 'POST') return next();
    const ip = req.ip || 'local';
    const now = Date.now();
    const bucket = authHits.get(ip);
    if (!bucket || bucket.resetAt < now) {
      authHits.set(ip, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= 60) {
      res.status(429).json({ error: 'Too many auth attempts. Please wait a minute.' });
      return;
    }
    bucket.count += 1;
    next();
  });

  // Safe static serving for uploaded hazard photos
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(config.uploadsDir, { fallthrough: false }),
  );

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'SpeedBump Map API',
      database: db.engine,
      timestamp: new Date().toISOString(),
    });
  });

  // API Routes
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/hazards', createHazardsRouter(db));
  app.use('/api/sensors', createSensorsRouter(db));
  app.use('/api/admin', createAdminRouter(db));

  // Unknown API routes -> JSON 404
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built React frontend in production
  if (fs.existsSync(config.clientDistDir)) {
    app.use(express.static(config.clientDistDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(config.clientDistDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[API Error]', err);
    const message =
      err instanceof Error ? err.message : 'An unexpected server error occurred.';
    res.status(500).json({ error: message });
  });

  return app;
}
