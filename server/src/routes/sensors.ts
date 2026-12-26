import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import type { DatabaseAdapter, HazardType, Severity } from '../db/types.js';
import {
  optionalAuth,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';

const sensorEventSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  peak_accel: z.number().min(0).max(100),
  detection_confidence: z.number().min(0).max(1),
  suggested_type: z
    .enum(['pothole', 'speed_bump', 'damaged_road', 'uneven_surface', 'other'])
    .default('speed_bump'),
  acceleration_data: z.record(z.unknown()),
  gyroscope_data: z.record(z.unknown()).nullable().optional(),
});

const promoteSchema = z.object({
  hazard_type: z
    .enum(['pothole', 'speed_bump', 'damaged_road', 'uneven_surface', 'other'])
    .optional(),
  severity: z.enum(['Low', 'Medium', 'High']).optional(),
  description: z.string().trim().max(600).optional(),
});

export function createSensorsRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.get('/events', async (req, res, next) => {
    try {
      const status =
        req.query.status === 'pending_review' ||
        req.query.status === 'promoted' ||
        req.query.status === 'dismissed'
          ? req.query.status
          : undefined;
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const events = await db.listSensorEvents(limit, status);
      res.json({ events });
    } catch (err) {
      next(err);
    }
  });

  /**
   * Accepts candidate bump/pothole events detected by smartphone accelerometer + gyroscope.
   * Events are NEVER automatically treated as confirmed hazards — they enter pending_review
   * and are matched against nearby events/hazards to build cluster confidence.
   */
  router.post('/events', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = sensorEventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid sensor event payload.',
        });
        return;
      }

      // Server-side sanity check: reject weak noise spikes
      if (parsed.data.peak_accel < 2.5 || parsed.data.detection_confidence < 0.25) {
        res.status(202).json({
          accepted: false,
          reason: 'Filtered as low-magnitude road noise or ordinary phone movement.',
        });
        return;
      }

      const event = await db.createSensorEvent({
        user_id: req.user?.sub ?? null,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        acceleration_data: parsed.data.acceleration_data,
        gyroscope_data: parsed.data.gyroscope_data ?? null,
        peak_accel: parsed.data.peak_accel,
        detection_confidence: parsed.data.detection_confidence,
        suggested_type: parsed.data.suggested_type,
      });

      const [nearbyEvents, nearbyHazards] = await Promise.all([
        db.findNearbySensorEvents(
          event.latitude,
          event.longitude,
          config.sensorClusterRadiusMeters,
        ),
        db.findNearbyHazards(
          event.latitude,
          event.longitude,
          config.sensorClusterRadiusMeters,
          true,
        ),
      ]);

      const distinctContributors = new Set(
        nearbyEvents.map((e) => e.user_id || e.event_id),
      ).size;

      let validationRecommendation = 'queued_for_review';
      if (nearbyHazards.length > 0) {
        validationRecommendation = 'matches_existing_hazard';
      } else if (distinctContributors >= 2) {
        validationRecommendation = 'cluster_ready_for_promotion';
      }

      res.status(201).json({
        accepted: true,
        event,
        clusterCount: nearbyEvents.length,
        distinctContributors,
        matchingHazardsCount: nearbyHazards.length,
        validationRecommendation,
        note: 'Sensor event stored for validation; it is not auto-confirmed as a hazard.',
      });
    } catch (err) {
      next(err);
    }
  });

  // Promote a pending sensor event into a Pending community hazard report
  router.post(
    '/events/:id/promote',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const event = await db.getSensorEventById(req.params.id);
        if (!event) {
          res.status(404).json({ error: 'Sensor event not found.' });
          return;
        }
        if (event.status === 'promoted' && event.hazard_id) {
          const existing = await db.getHazardById(event.hazard_id);
          res.json({ event, hazard: existing });
          return;
        }

        const parsed = promoteSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid promotion payload.' });
          return;
        }

        const severity: Severity =
          parsed.data.severity ??
          (event.peak_accel >= 8 ? 'High' : event.peak_accel >= 5 ? 'Medium' : 'Low');
        const hazardType: HazardType = parsed.data.hazard_type ?? event.suggested_type;

        const hazard = await db.createHazard({
          user_id: req.user!.sub,
          hazard_type: hazardType,
          latitude: event.latitude,
          longitude: event.longitude,
          severity,
          description:
            parsed.data.description ||
            `Promoted from sensor detection (peak ${event.peak_accel.toFixed(1)} m/s², confidence ${Math.round(event.detection_confidence * 100)}%). Awaiting community confirmation.`,
          source: 'sensor',
          is_demo: false,
          confidence_score: Math.min(0.65, Math.max(0.35, event.detection_confidence * 0.75)),
        });

        const updatedEvent = await db.updateSensorEventStatus(
          event.event_id,
          'promoted',
          hazard.hazard_id,
        );

        res.status(201).json({ event: updatedEvent, hazard });
      } catch (err) {
        next(err);
      }
    },
  );

  // Dismiss a false-positive sensor event
  router.post(
    '/events/:id/dismiss',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const event = await db.getSensorEventById(req.params.id);
        if (!event) {
          res.status(404).json({ error: 'Sensor event not found.' });
          return;
        }
        const updated = await db.updateSensorEventStatus(event.event_id, 'dismissed');
        res.json({ event: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
