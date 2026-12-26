import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import type { DatabaseAdapter, HazardType, Severity, VerificationStatus } from '../db/types.js';
import {
  optionalAuth,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import {
  safeDeleteFile,
  uploadHazardPhoto,
  validateImageMagicBytes,
} from '../middleware/upload.js';

const hazardTypeEnum = z.enum([
  'pothole',
  'speed_bump',
  'damaged_road',
  'uneven_surface',
  'other',
]);
const severityEnum = z.enum(['Low', 'Medium', 'High']);
const statusEnum = z.enum(['Pending', 'Verified', 'Resolved']);

const createHazardSchema = z.object({
  hazard_type: hazardTypeEnum,
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  severity: severityEnum,
  description: z.string().trim().max(600).default(''),
  allowDuplicate: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  source: z.enum(['manual', 'sensor']).optional(),
});

const verifySchema = z.object({
  verification_status: z.enum(['Confirmed', 'Repaired', 'Disputed']),
  comment: z.string().trim().max(300).optional(),
});

export function createHazardsRouter(db: DatabaseAdapter): Router {
  const router = Router();

  // Public list with optional geospatial radius & filters
  router.get('/', optionalAuth, async (req, res, next) => {
    try {
      const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
      const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
      const radiusMeters =
        req.query.radius !== undefined ? Number(req.query.radius) : undefined;
      const type = hazardTypeEnum.safeParse(req.query.type).success
        ? (req.query.type as HazardType)
        : undefined;
      const severity = severityEnum.safeParse(req.query.severity).success
        ? (req.query.severity as Severity)
        : undefined;
      const status = statusEnum.safeParse(req.query.status).success
        ? (req.query.status as VerificationStatus)
        : undefined;
      const includeDemo = req.query.includeDemo !== 'false';
      const search = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;
      const limit =
        req.query.limit !== undefined ? Math.min(500, Math.max(1, Number(req.query.limit))) : undefined;

      const hazards = await db.listHazards({
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        radiusMeters: Number.isFinite(radiusMeters) ? radiusMeters : undefined,
        type,
        severity,
        status,
        includeDemo,
        search,
        limit,
      });

      const stats = {
        total: hazards.length,
        verified: hazards.filter((h) => h.verification_status === 'Verified').length,
        pending: hazards.filter((h) => h.verification_status === 'Pending').length,
        resolved: hazards.filter((h) => h.verification_status === 'Resolved').length,
        highSeverity: hazards.filter(
          (h) => h.severity === 'High' && h.verification_status !== 'Resolved',
        ).length,
        demoCount: hazards.filter((h) => h.is_demo).length,
      };

      res.json({ hazards, stats, engine: db.engine });
    } catch (err) {
      next(err);
    }
  });

  // Duplicate check endpoint before submitting report
  router.get('/check-duplicate', async (req, res, next) => {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      const type = hazardTypeEnum.safeParse(req.query.type).success
        ? (req.query.type as HazardType)
        : undefined;

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
        return;
      }

      const nearby = await db.findNearbyHazards(
        lat,
        lng,
        config.duplicateRadiusMeters,
        true,
      );
      const matches = nearby.filter(
        (h) =>
          h.verification_status !== 'Resolved' && (!type || h.hazard_type === type),
      );
      res.json({
        radiusMeters: config.duplicateRadiusMeters,
        duplicates: matches,
      });
    } catch (err) {
      next(err);
    }
  });

  // Public single hazard detail + anonymized verifications
  router.get('/:id', async (req, res, next) => {
    try {
      const hazard = await db.getHazardById(req.params.id);
      if (!hazard) {
        res.status(404).json({ error: 'Hazard report not found.' });
        return;
      }
      const verifications = await db.getVerificationsForHazard(hazard.hazard_id);
      const nearby = await db.findNearbyHazards(
        hazard.latitude,
        hazard.longitude,
        300,
        true,
      );
      res.json({
        hazard,
        verifications: verifications.map((v) => ({
          verification_id: v.verification_id,
          hazard_id: v.hazard_id,
          voter_label: v.voter_label,
          verification_status: v.verification_status,
          comment: v.comment,
          created_at: v.created_at,
        })),
        nearbyHazards: nearby
          .filter((h) => h.hazard_id !== hazard.hazard_id)
          .slice(0, 5),
      });
    } catch (err) {
      next(err);
    }
  });

  // Authenticated create hazard report (supports optional multipart photo)
  router.post(
    '/',
    requireAuth,
    (req, res, next) => {
      const ct = req.headers['content-type'] || '';
      if (ct.includes('multipart/form-data')) {
        uploadHazardPhoto.single('photo')(req, res, (err) => {
          if (err) {
            res.status(400).json({ error: err.message || 'Image upload failed.' });
            return;
          }
          next();
        });
      } else {
        next();
      }
    },
    async (req: AuthenticatedRequest, res, next) => {
      const uploadedPath = req.file?.path;
      try {
        if (uploadedPath && !validateImageMagicBytes(uploadedPath)) {
          safeDeleteFile(uploadedPath);
          res.status(400).json({
            error: 'Uploaded file failed image signature validation (must be JPEG, PNG, or WebP).',
          });
          return;
        }

        const parsed = createHazardSchema.safeParse(req.body);
        if (!parsed.success) {
          safeDeleteFile(uploadedPath);
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Invalid hazard report data.',
            issues: parsed.error.issues,
          });
          return;
        }

        const nearby = await db.findNearbyHazards(
          parsed.data.latitude,
          parsed.data.longitude,
          config.duplicateRadiusMeters,
          true,
        );
        const duplicates = nearby.filter(
          (h) =>
            h.verification_status !== 'Resolved' &&
            h.hazard_type === parsed.data.hazard_type,
        );

        if (duplicates.length > 0 && !parsed.data.allowDuplicate) {
          safeDeleteFile(uploadedPath);
          res.status(409).json({
            error: `A similar ${parsed.data.hazard_type.replace('_', ' ')} was already reported within ${config.duplicateRadiusMeters} m.`,
            duplicates,
          });
          return;
        }

        const image_url = req.file ? `/uploads/${req.file.filename}` : null;
        const created = await db.createHazard({
          user_id: req.user!.sub,
          hazard_type: parsed.data.hazard_type,
          latitude: parsed.data.latitude,
          longitude: parsed.data.longitude,
          severity: parsed.data.severity,
          description: parsed.data.description,
          image_url,
          source: parsed.data.source ?? 'manual',
          is_demo: false,
          confidence_score: parsed.data.source === 'sensor' ? 0.42 : 0.45,
        });

        res.status(201).json({
          hazard: created,
          message: 'Hazard report submitted and queued for community verification.',
        });
      } catch (err) {
        safeDeleteFile(uploadedPath);
        next(err);
      }
    },
  );

  // Community verification: Confirm, Mark Repaired, or Dispute
  router.post(
    '/:id/verify',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = verifySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Invalid verification vote.',
          });
          return;
        }

        const hazard = await db.getHazardById(req.params.id);
        if (!hazard) {
          res.status(404).json({ error: 'Hazard report not found.' });
          return;
        }

        await db.upsertVerification({
          hazard_id: hazard.hazard_id,
          user_id: req.user!.sub,
          verification_status: parsed.data.verification_status,
          comment: parsed.data.comment ?? '',
        });

        const allVotes = await db.getVerificationsForHazard(hazard.hazard_id);
        const confirmations = allVotes.filter(
          (v) => v.verification_status === 'Confirmed',
        ).length;
        const repairedVotes = allVotes.filter(
          (v) => v.verification_status === 'Repaired',
        ).length;
        const disputedVotes = allVotes.filter(
          (v) => v.verification_status === 'Disputed',
        ).length;

        // Calculate new confidence score based on independent community consensus
        let confidence =
          0.35 +
          confirmations * 0.22 +
          (hazard.source === 'sensor' ? 0.1 : 0) -
          disputedVotes * 0.18;
        confidence = Math.max(0.05, Math.min(0.99, Number(confidence.toFixed(2))));

        let nextStatus: VerificationStatus = hazard.verification_status;
        if (repairedVotes >= 2 || (req.user!.role === 'admin' && parsed.data.verification_status === 'Repaired')) {
          nextStatus = 'Resolved';
          confidence = Math.max(confidence, 0.9);
        } else if (confirmations >= 2) {
          nextStatus = 'Verified';
        } else if (confirmations === 1 && repairedVotes === 0 && nextStatus === 'Resolved') {
          nextStatus = 'Pending';
        }

        const updated = await db.updateHazardStatus(
          hazard.hazard_id,
          nextStatus,
          confidence,
        );

        res.json({
          hazard: updated,
          verifications: allVotes.map((v) => ({
            verification_id: v.verification_id,
            hazard_id: v.hazard_id,
            voter_label: v.voter_label,
            verification_status: v.verification_status,
            comment: v.comment,
            created_at: v.created_at,
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
