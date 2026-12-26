import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { anonymizeName } from '../utils/geo.js';
import { hashPassword } from '../utils/password.js';
import { DEMO_HAZARDS, DEMO_USERS } from './seedData.js';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type CreateHazardInput,
  type CreateSensorEventInput,
  type DatabaseAdapter,
  type HazardFilter,
  type HazardRecord,
  type NotificationPrefs,
  type SensorEventRecord,
  type SensorEventStatus,
  type UserRecord,
  type UserRole,
  type VerificationRecord,
  type VerificationStatus,
  type VerificationVote,
} from './types.js';

const { Pool } = pg;

export class PostgresPostgisAdapter implements DatabaseAdapter {
  readonly engine = 'postgres-postgis' as const;
  private pool: pg.Pool;

  constructor(
    connectionString: string,
    private readonly seedDemoData: boolean,
  ) {
    this.pool = new Pool({
      connectionString,
      connectionTimeoutMillis: 3000,
    });
  }

  async init(): Promise<void> {
    await this.pool.query('SELECT 1');

    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const schemaPath = path.resolve(__dirname, '..', '..', '..', 'database', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const sql = fs.readFileSync(schemaPath, 'utf8');
      await this.pool.query(sql);
    }

    if (this.seedDemoData) {
      await this.seedIfEmpty();
    }
  }

  private async seedIfEmpty(): Promise<void> {
    const userCountRes = await this.pool.query<{ cnt: string }>(
      'SELECT COUNT(*)::text AS cnt FROM users',
    );
    if (Number(userCountRes.rows[0]?.cnt ?? 0) === 0) {
      for (const u of Object.values(DEMO_USERS)) {
        await this.pool.query(
          `INSERT INTO users (user_id, name, email, password_hash, role, notification_prefs)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb)
           ON CONFLICT (email) DO NOTHING`,
          [
            u.user_id,
            u.name,
            u.email.toLowerCase(),
            hashPassword(u.password),
            u.role,
            JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
          ],
        );
      }
    }

    const hazardCountRes = await this.pool.query<{ cnt: string }>(
      'SELECT COUNT(*)::text AS cnt FROM hazards',
    );
    if (Number(hazardCountRes.rows[0]?.cnt ?? 0) === 0) {
      for (const spec of DEMO_HAZARDS) {
        const created = new Date(
          Date.now() - spec.daysAgo * 24 * 60 * 60 * 1000,
        ).toISOString();
        await this.pool.query(
          `INSERT INTO hazards (
            hazard_id, user_id, hazard_type, latitude, longitude, severity, description,
            verification_status, source, is_demo, confidence_score, created_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$11)
          ON CONFLICT (hazard_id) DO NOTHING`,
          [
            spec.hazard_id,
            spec.source === 'sensor' ? null : DEMO_USERS.driver.user_id,
            spec.hazard_type,
            spec.latitude,
            spec.longitude,
            spec.severity,
            spec.description,
            spec.verification_status,
            spec.source,
            spec.confidence_score,
            created,
          ],
        );
      }
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private mapUser(row: Record<string, unknown> | undefined): UserRecord | null {
    if (!row) return null;
    return {
      user_id: String(row.user_id),
      name: String(row.name),
      email: String(row.email),
      password_hash: String(row.password_hash),
      role: row.role === 'admin' ? 'admin' : 'driver',
      notification_prefs:
        (row.notification_prefs as NotificationPrefs) ?? DEFAULT_NOTIFICATION_PREFS,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email.trim()],
    );
    return this.mapUser(res.rows[0]);
  }

  async findUserById(userId: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM users WHERE user_id = $1 LIMIT 1',
      [userId],
    );
    return this.mapUser(res.rows[0]);
  }

  async createUser(input: {
    name: string;
    email: string;
    password_hash: string;
    role?: UserRole;
  }): Promise<UserRecord> {
    const res = await this.pool.query(
      `INSERT INTO users (name, email, password_hash, role, notification_prefs)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING *`,
      [
        input.name.trim(),
        input.email.trim().toLowerCase(),
        input.password_hash,
        input.role ?? 'driver',
        JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
      ],
    );
    return this.mapUser(res.rows[0])!;
  }

  async updateUserPrefs(
    userId: string,
    prefs: NotificationPrefs,
  ): Promise<UserRecord | null> {
    const res = await this.pool.query(
      `UPDATE users SET notification_prefs = $1::jsonb WHERE user_id = $2 RETURNING *`,
      [JSON.stringify(prefs), userId],
    );
    return this.mapUser(res.rows[0]);
  }

  private mapHazard(row: Record<string, unknown>): HazardRecord {
    const source = String(row.source) as HazardRecord['source'];
    return {
      hazard_id: String(row.hazard_id),
      user_id: row.user_id ? String(row.user_id) : null,
      reporter_label: anonymizeName(
        row.reporter_name ? String(row.reporter_name) : null,
        source,
      ),
      hazard_type: String(row.hazard_type) as HazardRecord['hazard_type'],
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      severity: String(row.severity) as HazardRecord['severity'],
      description: String(row.description ?? ''),
      image_url: row.image_url ? String(row.image_url) : null,
      verification_status: String(
        row.verification_status,
      ) as HazardRecord['verification_status'],
      source,
      is_demo: Boolean(row.is_demo),
      confidence_score: Number(row.confidence_score),
      confirmations: Number(row.confirmations ?? 0),
      repaired_votes: Number(row.repaired_votes ?? 0),
      disputed_votes: Number(row.disputed_votes ?? 0),
      created_at: new Date(String(row.created_at)).toISOString(),
      updated_at: new Date(String(row.updated_at)).toISOString(),
      ...(row.distance_meters !== undefined
        ? { distance_meters: Math.round(Number(row.distance_meters)) }
        : {}),
    };
  }

  async listHazards(filter: HazardFilter = {}): Promise<HazardRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    let distanceSelect = '';
    const hasCoords =
      typeof filter.lat === 'number' &&
      typeof filter.lng === 'number' &&
      Number.isFinite(filter.lat) &&
      Number.isFinite(filter.lng);

    if (hasCoords) {
      const lngIdx = idx++;
      const latIdx = idx++;
      params.push(filter.lng, filter.lat);
      distanceSelect = `, ST_Distance(h.geom, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography) AS distance_meters`;
      if (typeof filter.radiusMeters === 'number' && filter.radiusMeters > 0) {
        clauses.push(
          `ST_DWithin(h.geom, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography, $${idx++})`,
        );
        params.push(filter.radiusMeters);
      }
    }

    if (filter.type) {
      clauses.push(`h.hazard_type = $${idx++}`);
      params.push(filter.type);
    }
    if (filter.severity) {
      clauses.push(`h.severity = $${idx++}`);
      params.push(filter.severity);
    }
    if (filter.status) {
      clauses.push(`h.verification_status = $${idx++}`);
      params.push(filter.status);
    }
    if (filter.includeDemo === false) {
      clauses.push('h.is_demo = FALSE');
    }
    if (filter.fromDate) {
      clauses.push(`h.created_at >= $${idx++}::timestamptz`);
      params.push(filter.fromDate);
    }
    if (filter.toDate) {
      clauses.push(`h.created_at <= $${idx++}::timestamptz`);
      params.push(filter.toDate);
    }
    if (filter.search) {
      const sIdx = idx++;
      clauses.push(`(LOWER(h.description) LIKE $${sIdx} OR LOWER(h.hazard_type) LIKE $${sIdx})`);
      params.push(`%${filter.search.toLowerCase()}%`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const orderBy = hasCoords ? 'distance_meters ASC' : 'h.created_at DESC';
    const limitSql = filter.limit && filter.limit > 0 ? `LIMIT ${Math.floor(filter.limit)}` : '';

    const sql = `
      SELECT
        h.*,
        u.name AS reporter_name,
        COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Confirmed') AS confirmations,
        COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Repaired') AS repaired_votes,
        COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Disputed') AS disputed_votes
        ${distanceSelect}
      FROM hazards h
      LEFT JOIN users u ON u.user_id = h.user_id
      LEFT JOIN hazard_verifications v ON v.hazard_id = h.hazard_id
      ${where}
      GROUP BY h.hazard_id, u.name
      ORDER BY ${orderBy}
      ${limitSql}
    `;
    const res = await this.pool.query(sql, params);
    return res.rows.map((r) => this.mapHazard(r));
  }

  async getHazardById(hazardId: string): Promise<HazardRecord | null> {
    const res = await this.pool.query(
      `SELECT
         h.*,
         u.name AS reporter_name,
         COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Confirmed') AS confirmations,
         COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Repaired') AS repaired_votes,
         COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Disputed') AS disputed_votes
       FROM hazards h
       LEFT JOIN users u ON u.user_id = h.user_id
       LEFT JOIN hazard_verifications v ON v.hazard_id = h.hazard_id
       WHERE h.hazard_id = $1
       GROUP BY h.hazard_id, u.name
       LIMIT 1`,
      [hazardId],
    );
    return res.rows[0] ? this.mapHazard(res.rows[0]) : null;
  }

  async createHazard(input: CreateHazardInput): Promise<HazardRecord> {
    const res = await this.pool.query<{ hazard_id: string }>(
      `INSERT INTO hazards (
         user_id, hazard_type, latitude, longitude, severity, description,
         image_url, source, is_demo, confidence_score
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING hazard_id`,
      [
        input.user_id,
        input.hazard_type,
        input.latitude,
        input.longitude,
        input.severity,
        input.description,
        input.image_url ?? null,
        input.source ?? 'manual',
        Boolean(input.is_demo),
        input.confidence_score ?? 0.35,
      ],
    );
    return (await this.getHazardById(res.rows[0].hazard_id))!;
  }

  async findNearbyHazards(
    lat: number,
    lng: number,
    radiusMeters: number,
    includeDemo = true,
  ): Promise<HazardRecord[]> {
    return this.listHazards({ lat, lng, radiusMeters, includeDemo });
  }

  async updateHazardStatus(
    hazardId: string,
    status: VerificationStatus,
    confidenceScore?: number,
  ): Promise<HazardRecord | null> {
    if (typeof confidenceScore === 'number') {
      await this.pool.query(
        'UPDATE hazards SET verification_status = $1, confidence_score = $2 WHERE hazard_id = $3',
        [status, Math.max(0, Math.min(1, confidenceScore)), hazardId],
      );
    } else {
      await this.pool.query(
        'UPDATE hazards SET verification_status = $1 WHERE hazard_id = $2',
        [status, hazardId],
      );
    }
    return this.getHazardById(hazardId);
  }

  async listHazardsByUser(userId: string): Promise<HazardRecord[]> {
    const res = await this.pool.query(
      `SELECT
         h.*,
         u.name AS reporter_name,
         COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Confirmed') AS confirmations,
         COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Repaired') AS repaired_votes,
         COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Disputed') AS disputed_votes
       FROM hazards h
       LEFT JOIN users u ON u.user_id = h.user_id
       LEFT JOIN hazard_verifications v ON v.hazard_id = h.hazard_id
       WHERE h.user_id = $1
       GROUP BY h.hazard_id, u.name
       ORDER BY h.created_at DESC`,
      [userId],
    );
    return res.rows.map((r) => this.mapHazard(r));
  }

  async getVerificationsForHazard(hazardId: string): Promise<VerificationRecord[]> {
    const res = await this.pool.query(
      `SELECT v.*, u.name AS voter_name
       FROM hazard_verifications v
       LEFT JOIN users u ON u.user_id = v.user_id
       WHERE v.hazard_id = $1
       ORDER BY v.created_at DESC`,
      [hazardId],
    );
    return res.rows.map((r) => ({
      verification_id: String(r.verification_id),
      hazard_id: String(r.hazard_id),
      user_id: String(r.user_id),
      voter_label: anonymizeName(r.voter_name ? String(r.voter_name) : null),
      verification_status: String(r.verification_status) as VerificationVote,
      comment: String(r.comment ?? ''),
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async upsertVerification(input: {
    hazard_id: string;
    user_id: string;
    verification_status: VerificationVote;
    comment?: string;
  }): Promise<VerificationRecord> {
    const res = await this.pool.query(
      `INSERT INTO hazard_verifications (hazard_id, user_id, verification_status, comment)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (hazard_id, user_id)
       DO UPDATE SET verification_status = EXCLUDED.verification_status,
                     comment = EXCLUDED.comment,
                     created_at = NOW()
       RETURNING *`,
      [input.hazard_id, input.user_id, input.verification_status, input.comment ?? ''],
    );
    const r = res.rows[0];
    const user = await this.findUserById(input.user_id);
    return {
      verification_id: String(r.verification_id),
      hazard_id: String(r.hazard_id),
      user_id: String(r.user_id),
      voter_label: anonymizeName(user?.name ?? null),
      verification_status: String(r.verification_status) as VerificationVote,
      comment: String(r.comment ?? ''),
      created_at: new Date(String(r.created_at)).toISOString(),
    };
  }

  async countVerificationsByUser(userId: string): Promise<number> {
    const res = await this.pool.query<{ cnt: string }>(
      'SELECT COUNT(*)::text AS cnt FROM hazard_verifications WHERE user_id = $1',
      [userId],
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  private mapSensorEvent(row: Record<string, unknown>): SensorEventRecord {
    return {
      event_id: String(row.event_id),
      user_id: row.user_id ? String(row.user_id) : null,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      acceleration_data: (row.acceleration_data as Record<string, unknown>) ?? {},
      gyroscope_data: (row.gyroscope_data as Record<string, unknown>) ?? null,
      peak_accel: Number(row.peak_accel ?? 0),
      detection_confidence: Number(row.detection_confidence),
      suggested_type: String(row.suggested_type) as SensorEventRecord['suggested_type'],
      status: String(row.status) as SensorEventStatus,
      hazard_id: row.hazard_id ? String(row.hazard_id) : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }

  async createSensorEvent(input: CreateSensorEventInput): Promise<SensorEventRecord> {
    const res = await this.pool.query(
      `INSERT INTO sensor_events (
         user_id, latitude, longitude, acceleration_data, gyroscope_data,
         peak_accel, detection_confidence, suggested_type
       ) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8)
       RETURNING *`,
      [
        input.user_id,
        input.latitude,
        input.longitude,
        JSON.stringify(input.acceleration_data),
        input.gyroscope_data ? JSON.stringify(input.gyroscope_data) : null,
        input.peak_accel,
        input.detection_confidence,
        input.suggested_type,
      ],
    );
    return this.mapSensorEvent(res.rows[0]);
  }

  async listSensorEvents(
    limit = 50,
    status?: SensorEventStatus,
  ): Promise<SensorEventRecord[]> {
    const res = status
      ? await this.pool.query(
          'SELECT * FROM sensor_events WHERE status = $1 ORDER BY created_at DESC LIMIT $2',
          [status, limit],
        )
      : await this.pool.query(
          'SELECT * FROM sensor_events ORDER BY created_at DESC LIMIT $1',
          [limit],
        );
    return res.rows.map((r) => this.mapSensorEvent(r));
  }

  async getSensorEventById(eventId: string): Promise<SensorEventRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM sensor_events WHERE event_id = $1 LIMIT 1',
      [eventId],
    );
    return res.rows[0] ? this.mapSensorEvent(res.rows[0]) : null;
  }

  async findNearbySensorEvents(
    lat: number,
    lng: number,
    radiusMeters: number,
  ): Promise<SensorEventRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM sensor_events
       WHERE ST_DWithin(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
       ORDER BY created_at DESC`,
      [lng, lat, radiusMeters],
    );
    return res.rows.map((r) => this.mapSensorEvent(r));
  }

  async updateSensorEventStatus(
    eventId: string,
    status: SensorEventStatus,
    hazardId?: string | null,
  ): Promise<SensorEventRecord | null> {
    const res =
      hazardId !== undefined
        ? await this.pool.query(
            'UPDATE sensor_events SET status = $1, hazard_id = $2 WHERE event_id = $3 RETURNING *',
            [status, hazardId, eventId],
          )
        : await this.pool.query(
            'UPDATE sensor_events SET status = $1 WHERE event_id = $2 RETURNING *',
            [status, eventId],
          );
    return res.rows[0] ? this.mapSensorEvent(res.rows[0]) : null;
  }
}
