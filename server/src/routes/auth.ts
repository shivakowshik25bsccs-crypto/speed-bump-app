import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import type { DatabaseAdapter, PublicUser, UserRecord } from '../db/types.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const prefsSchema = z.object({
  enabled: z.boolean(),
  voiceAlerts: z.boolean(),
  alertRadiusMeters: z.number().min(50).max(2000),
  minSeverity: z.enum(['Low', 'Medium', 'High']),
  cooldownSeconds: z.number().min(15).max(600),
});

function toPublicUser(u: UserRecord): PublicUser {
  return {
    user_id: u.user_id,
    name: u.name,
    email: u.email,
    role: u.role,
    notification_prefs: u.notification_prefs,
    created_at: u.created_at,
  };
}

export function createAuthRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid registration data',
          issues: parsed.error.issues,
        });
        return;
      }

      const existing = await db.findUserByEmail(parsed.data.email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const password_hash = hashPassword(parsed.data.password);
      const user = await db.createUser({
        name: parsed.data.name,
        email: parsed.data.email,
        password_hash,
        role: 'driver',
      });

      const token = signJwt(
        { sub: user.user_id, role: user.role, name: user.name },
        config.jwtSecret,
      );

      res.status(201).json({ token, user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please provide valid email and password.' });
        return;
      }

      const user = await db.findUserByEmail(parsed.data.email);
      if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signJwt(
        { sub: user.user_id, role: user.role, name: user.name },
        config.jwtSecret,
      );

      res.json({ token, user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await db.findUserById(req.user!.sub);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      const [reports, verificationsCount] = await Promise.all([
        db.listHazardsByUser(user.user_id),
        db.countVerificationsByUser(user.user_id),
      ]);
      res.json({
        user: toPublicUser(user),
        stats: {
          reportsCount: reports.length,
          verifiedReportsCount: reports.filter((r) => r.verification_status === 'Verified')
            .length,
          resolvedReportsCount: reports.filter((r) => r.verification_status === 'Resolved')
            .length,
          verificationsCount,
        },
        recentReports: reports.slice(0, 20),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/preferences', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = prefsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid notification preferences.',
        });
        return;
      }
      const updated = await db.updateUserPrefs(req.user!.sub, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({ user: toPublicUser(updated) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
