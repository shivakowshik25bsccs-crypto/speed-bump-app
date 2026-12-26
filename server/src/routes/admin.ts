import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseAdapter, HazardRecord } from '../db/types.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { generateHazardsCsv, generateHazardsPdf } from '../utils/csvPdf.js';

const updateStatusSchema = z.object({
  verification_status: z.enum(['Pending', 'Verified', 'Resolved']),
});

function parseDateFilter(value: unknown, endOfDay = false): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const raw = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return `${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function computeHotspots(hazards: HazardRecord[]) {
  // Cluster into ~220m grid cells (0.002 deg)
  const grid = new Map<
    string,
    {
      cellKey: string;
      latSum: number;
      lngSum: number;
      count: number;
      highCount: number;
      unresolvedCount: number;
      hazardIds: string[];
      topType: Record<string, number>;
    }
  >();

  for (const h of hazards) {
    if (h.verification_status === 'Resolved') continue;
    const cellLat = Math.round(h.latitude / 0.003) * 0.003;
    const cellLng = Math.round(h.longitude / 0.003) * 0.003;
    const key = `${cellLat.toFixed(4)}:${cellLng.toFixed(4)}`;
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = {
        cellKey: key,
        latSum: 0,
        lngSum: 0,
        count: 0,
        highCount: 0,
        unresolvedCount: 0,
        hazardIds: [],
        topType: {},
      };
      grid.set(key, bucket);
    }
    bucket.latSum += h.latitude;
    bucket.lngSum += h.longitude;
    bucket.count += 1;
    bucket.unresolvedCount += 1;
    if (h.severity === 'High') bucket.highCount += 1;
    bucket.hazardIds.push(h.hazard_id);
    bucket.topType[h.hazard_type] = (bucket.topType[h.hazard_type] ?? 0) + 1;
  }

  return Array.from(grid.values())
    .map((b) => {
      const riskScore = b.highCount * 3 + (b.count - b.highCount) * 1.2;
      const primaryType =
        Object.entries(b.topType).sort((a, z) => z[1] - a[1])[0]?.[0] ?? 'pothole';
      return {
        cellKey: b.cellKey,
        latitude: Number((b.latSum / b.count).toFixed(5)),
        longitude: Number((b.lngSum / b.count).toFixed(5)),
        hazardCount: b.count,
        highSeverityCount: b.highCount,
        primaryType,
        riskScore: Number(riskScore.toFixed(1)),
        riskLevel: riskScore >= 3 ? 'Critical' : riskScore >= 2 ? 'Elevated' : 'Moderate',
        hazardIds: b.hazardIds,
      };
    })
    .sort((a, z) => z.riskScore - a.riskScore)
    .slice(0, 10);
}

export function createAdminRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.use(requireAuth, requireAdmin);

  async function loadFiltered(query: Record<string, unknown>) {
    const fromDate = parseDateFilter(query.from, false);
    const toDate = parseDateFilter(query.to, true);
    const includeDemo = query.includeDemo !== 'false';
    const hazards = await db.listHazards({
      fromDate,
      toDate,
      includeDemo,
    });
    const dateRangeLabel =
      fromDate || toDate
        ? `${fromDate?.slice(0, 10) ?? 'Beginning'} to ${toDate?.slice(0, 10) ?? 'Today'}`
        : 'All recorded dates';
    return { hazards, dateRangeLabel };
  }

  router.get('/summary', async (req, res, next) => {
    try {
      const { hazards, dateRangeLabel } = await loadFiltered(
        req.query as Record<string, unknown>,
      );
      const pendingSensorEvents = await db.listSensorEvents(100, 'pending_review');

      const total = hazards.length;
      const verified = hazards.filter((h) => h.verification_status === 'Verified').length;
      const resolved = hazards.filter((h) => h.verification_status === 'Resolved').length;
      const unresolved = total - resolved;
      const highSeverity = hazards.filter(
        (h) => h.severity === 'High' && h.verification_status !== 'Resolved',
      ).length;

      const bySeverity = {
        High: hazards.filter((h) => h.severity === 'High').length,
        Medium: hazards.filter((h) => h.severity === 'Medium').length,
        Low: hazards.filter((h) => h.severity === 'Low').length,
      };

      const byType = {
        pothole: hazards.filter((h) => h.hazard_type === 'pothole').length,
        speed_bump: hazards.filter((h) => h.hazard_type === 'speed_bump').length,
        damaged_road: hazards.filter((h) => h.hazard_type === 'damaged_road').length,
        uneven_surface: hazards.filter((h) => h.hazard_type === 'uneven_surface').length,
        other: hazards.filter((h) => h.hazard_type === 'other').length,
      };

      const hotspots = computeHotspots(hazards);

      res.json({
        dateRangeLabel,
        engine: db.engine,
        kpis: {
          total,
          verified,
          unresolved,
          resolved,
          highSeverity,
          pendingSensorEvents: pendingSensorEvents.length,
          demoRecords: hazards.filter((h) => h.is_demo).length,
          liveRecords: hazards.filter((h) => !h.is_demo).length,
        },
        bySeverity,
        byType,
        hotspots,
        hazards,
        pendingSensorEvents,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/hazards/:id/status', async (req, res, next) => {
    try {
      const parsed = updateStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }
      const hazard = await db.getHazardById(req.params.id);
      if (!hazard) {
        res.status(404).json({ error: 'Hazard report not found.' });
        return;
      }
      const nextConfidence =
        parsed.data.verification_status === 'Verified'
          ? Math.max(hazard.confidence_score, 0.85)
          : parsed.data.verification_status === 'Resolved'
            ? Math.max(hazard.confidence_score, 0.92)
            : hazard.confidence_score;
      const updated = await db.updateHazardStatus(
        hazard.hazard_id,
        parsed.data.verification_status,
        nextConfidence,
      );
      res.json({ hazard: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/export/csv', async (req, res, next) => {
    try {
      const { hazards } = await loadFiltered(req.query as Record<string, unknown>);
      const csv = generateHazardsCsv(hazards);
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="speedbump-map-report-${stamp}.csv"`,
      );
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  router.get('/export/pdf', async (req, res, next) => {
    try {
      const { hazards, dateRangeLabel } = await loadFiltered(
        req.query as Record<string, unknown>,
      );
      const pdf = generateHazardsPdf(hazards, {
        total: hazards.length,
        verified: hazards.filter((h) => h.verification_status === 'Verified').length,
        unresolved: hazards.filter((h) => h.verification_status !== 'Resolved').length,
        resolved: hazards.filter((h) => h.verification_status === 'Resolved').length,
        highSeverity: hazards.filter(
          (h) => h.severity === 'High' && h.verification_status !== 'Resolved',
        ).length,
        dateRangeLabel,
      });
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="speedbump-map-report-${stamp}.pdf"`,
      );
      res.send(pdf);
    } catch (err) {
      next(err);
    }
  });

  // Structured GeoJSON municipal share package (no user PII exposed)
  router.get('/share-package', async (req, res, next) => {
    try {
      const { hazards, dateRangeLabel } = await loadFiltered(
        req.query as Record<string, unknown>,
      );
      const hotspots = computeHotspots(hazards);
      res.json({
        schemaVersion: '1.0',
        provider: 'SpeedBump Map',
        generatedAt: new Date().toISOString(),
        dateRangeLabel,
        summary: {
          total: hazards.length,
          unresolved: hazards.filter((h) => h.verification_status !== 'Resolved').length,
          highRiskHotspots: hotspots.slice(0, 5),
        },
        geojson: {
          type: 'FeatureCollection',
          features: hazards.map((h) => ({
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [h.longitude, h.latitude],
            },
            properties: {
              hazard_id: h.hazard_id,
              hazard_type: h.hazard_type,
              severity: h.severity,
              verification_status: h.verification_status,
              confidence_score: h.confidence_score,
              confirmations: h.confirmations,
              source: h.source,
              is_demo: h.is_demo,
              description: h.description,
              created_at: h.created_at,
            },
          })),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
