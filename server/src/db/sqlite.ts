import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { anonymizeName, haversineDistanceMeters } from '../utils/geo.js';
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

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class SqliteAdapter implements DatabaseAdapter {
  readonly engine = 'sqlite-fallback' as const;
  private db!: DatabaseSync;

  constructor(
    private readonly dbPath: string,
    private readonly seedDemoData: boolean,
  ) {}

  async init(): Promise<void> {
    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'driver' CHECK (role IN ('driver', 'admin')),
        notification_prefs TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS hazards (
        hazard_id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
        hazard_type TEXT NOT NULL CHECK (hazard_type IN ('pothole','speed_bump','damaged_road','uneven_surface','other')),
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        severity TEXT NOT NULL CHECK (severity IN ('Low','Medium','High')),
        description TEXT NOT NULL DEFAULT '',
        image_url TEXT,
        verification_status TEXT NOT NULL DEFAULT 'Pending' CHECK (verification_status IN ('Pending','Verified','Resolved')),
        source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','sensor','imported')),
        is_demo INTEGER NOT NULL DEFAULT 0,
        confidence_score REAL NOT NULL DEFAULT 0.35,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_hazards_status ON hazards(verification_status);
      CREATE INDEX IF NOT EXISTS idx_hazards_created_at ON hazards(created_at DESC);

      CREATE TABLE IF NOT EXISTS sensor_events (
        event_id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        acceleration_data TEXT NOT NULL,
        gyroscope_data TEXT,
        peak_accel REAL NOT NULL DEFAULT 0,
        detection_confidence REAL NOT NULL,
        suggested_type TEXT NOT NULL DEFAULT 'speed_bump',
        status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review','promoted','dismissed')),
        hazard_id TEXT REFERENCES hazards(hazard_id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS hazard_verifications (
        verification_id TEXT PRIMARY KEY,
        hazard_id TEXT NOT NULL REFERENCES hazards(hazard_id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        verification_status TEXT NOT NULL CHECK (verification_status IN ('Confirmed','Repaired','Disputed')),
        comment TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        UNIQUE (hazard_id, user_id)
      );
    `);

    if (this.seedDemoData) {
      this.seedIfEmpty();
    }
  }

  private seedIfEmpty(): void {
    const userCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }
    ).cnt;

    if (userCount === 0) {
      const insertUser = this.db.prepare(`
        INSERT OR IGNORE INTO users (user_id, name, email, password_hash, role, notification_prefs, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const now = new Date().toISOString();
      for (const u of Object.values(DEMO_USERS)) {
        insertUser.run(
          u.user_id,
          u.name,
          u.email.toLowerCase(),
          hashPassword(u.password),
          u.role,
          JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
          now,
        );
      }
    }

    const hazardCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM hazards').get() as { cnt: number }
    ).cnt;

    if (hazardCount === 0) {
      const insertHazard = this.db.prepare(`
        INSERT OR IGNORE INTO hazards (
          hazard_id, user_id, hazard_type, latitude, longitude, severity, description,
          image_url, verification_status, source, is_demo, confidence_score, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?)
      `);
      const insertVote = this.db.prepare(`
        INSERT OR IGNORE INTO hazard_verifications (
          verification_id, hazard_id, user_id, verification_status, comment, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const spec of DEMO_HAZARDS) {
        const created = new Date(
          Date.now() - spec.daysAgo * 24 * 60 * 60 * 1000,
        ).toISOString();
        insertHazard.run(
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
          created,
        );

        if (spec.confirmations >= 1) {
          insertVote.run(
            crypto.randomUUID(),
            spec.hazard_id,
            DEMO_USERS.driver2.user_id,
            'Confirmed',
            'Confirmed while driving past this location (demo record).',
            created,
          );
        }
        if (spec.confirmations >= 2) {
          insertVote.run(
            crypto.randomUUID(),
            spec.hazard_id,
            DEMO_USERS.driver.user_id,
            'Confirmed',
            'Second independent confirmation recorded (demo record).',
            created,
          );
        }
        if (spec.verification_status === 'Resolved') {
          insertVote.run(
            crypto.randomUUID(),
            spec.hazard_id,
            DEMO_USERS.admin.user_id,
            'Repaired',
            'Municipal crew verified road repair completed (demo record).',
            created,
          );
        }
      }

      // Seed two pending sensor impact events for review demonstration
      const insertSensor = this.db.prepare(`
        INSERT OR IGNORE INTO sensor_events (
          event_id, user_id, latitude, longitude, acceleration_data, gyroscope_data,
          peak_accel, detection_confidence, suggested_type, status, hazard_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', NULL, ?)
      `);
      insertSensor.run(
        '22222222-2222-4222-8222-222222222201',
        DEMO_USERS.driver.user_id,
        12.9742,
        77.5961,
        JSON.stringify({ samples: [0.3, 0.9, 6.8, -4.1, 2.2, 0.4], sampleRateHz: 50 }),
        JSON.stringify({ alpha: 0.4, beta: 3.1, gamma: 0.8 }),
        6.8,
        0.74,
        'pothole',
        new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      );
      insertSensor.run(
        '22222222-2222-4222-8222-222222222202',
        DEMO_USERS.driver2.user_id,
        12.9698,
        77.5994,
        JSON.stringify({ samples: [0.2, 1.4, 4.9, 3.6, -2.1, 0.2], sampleRateHz: 50 }),
        JSON.stringify({ alpha: 0.2, beta: 1.9, gamma: 0.5 }),
        4.9,
        0.67,
        'speed_bump',
        new Date(Date.now() - 55 * 60 * 1000).toISOString(),
      );
    }
  }

  async close(): Promise<void> {
    this.db?.close();
  }

  private mapUser(row: Record<string, unknown> | undefined): UserRecord | null {
    if (!row) return null;
    return {
      user_id: String(row.user_id),
      name: String(row.name),
      email: String(row.email),
      password_hash: String(row.password_hash),
      role: row.role === 'admin' ? 'admin' : 'driver',
      notification_prefs: parseJson<NotificationPrefs>(
        row.notification_prefs,
        DEFAULT_NOTIFICATION_PREFS,
      ),
      created_at: String(row.created_at),
    };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
      .get(email.trim());
    return this.mapUser(row);
  }

  async findUserById(userId: string): Promise<UserRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
      .get(userId);
    return this.mapUser(row);
  }

  async createUser(input: {
    name: string;
    email: string;
    password_hash: string;
    role?: UserRole;
  }): Promise<UserRecord> {
    const user_id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    const role: UserRole = input.role ?? 'driver';
    this.db
      .prepare(
        `INSERT INTO users (user_id, name, email, password_hash, role, notification_prefs, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        user_id,
        input.name.trim(),
        input.email.trim().toLowerCase(),
        input.password_hash,
        role,
        JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
        created_at,
      );
    return {
      user_id,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      password_hash: input.password_hash,
      role,
      notification_prefs: { ...DEFAULT_NOTIFICATION_PREFS },
      created_at,
    };
  }

  async updateUserPrefs(
    userId: string,
    prefs: NotificationPrefs,
  ): Promise<UserRecord | null> {
    this.db
      .prepare('UPDATE users SET notification_prefs = ? WHERE user_id = ?')
      .run(JSON.stringify(prefs), userId);
    return this.findUserById(userId);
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
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  private hazardSelectSql(): string {
    return `
      SELECT
        h.*,
        u.name AS reporter_name,
        COALESCE(SUM(CASE WHEN v.verification_status = 'Confirmed' THEN 1 ELSE 0 END), 0) AS confirmations,
        COALESCE(SUM(CASE WHEN v.verification_status = 'Repaired' THEN 1 ELSE 0 END), 0) AS repaired_votes,
        COALESCE(SUM(CASE WHEN v.verification_status = 'Disputed' THEN 1 ELSE 0 END), 0) AS disputed_votes
      FROM hazards h
      LEFT JOIN users u ON u.user_id = h.user_id
      LEFT JOIN hazard_verifications v ON v.hazard_id = h.hazard_id
    `;
  }

  async listHazards(filter: HazardFilter = {}): Promise<HazardRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter.type) {
      clauses.push('h.hazard_type = ?');
      params.push(filter.type);
    }
    if (filter.severity) {
      clauses.push('h.severity = ?');
      params.push(filter.severity);
    }
    if (filter.status) {
      clauses.push('h.verification_status = ?');
      params.push(filter.status);
    }
    if (filter.includeDemo === false) {
      clauses.push('h.is_demo = 0');
    }
    if (filter.fromDate) {
      clauses.push('h.created_at >= ?');
      params.push(filter.fromDate);
    }
    if (filter.toDate) {
      clauses.push('h.created_at <= ?');
      params.push(filter.toDate);
    }
    if (filter.search) {
      clauses.push('(LOWER(h.description) LIKE ? OR LOWER(h.hazard_type) LIKE ?)');
      const q = `%${filter.search.toLowerCase()}%`;
      params.push(q, q);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `${this.hazardSelectSql()} ${where} GROUP BY h.hazard_id ORDER BY h.created_at DESC`;
    const rows = this.db.prepare(sql).all(...params);
    let results = rows.map((r) => this.mapHazard(r));

    if (
      typeof filter.lat === 'number' &&
      typeof filter.lng === 'number' &&
      Number.isFinite(filter.lat) &&
      Number.isFinite(filter.lng)
    ) {
      results = results.map((h) => ({
        ...h,
        distance_meters: Math.round(
          haversineDistanceMeters(filter.lat!, filter.lng!, h.latitude, h.longitude),
        ),
      }));
      if (typeof filter.radiusMeters === 'number' && filter.radiusMeters > 0) {
        results = results.filter((h) => (h.distance_meters ?? Infinity) <= filter.radiusMeters!);
      }
      results.sort((a, b) => (a.distance_meters ?? 0) - (b.distance_meters ?? 0));
    }

    if (filter.limit && filter.limit > 0) {
      results = results.slice(0, filter.limit);
    }

    return results;
  }

  async getHazardById(hazardId: string): Promise<HazardRecord | null> {
    const row = this.db
      .prepare(`${this.hazardSelectSql()} WHERE h.hazard_id = ? GROUP BY h.hazard_id LIMIT 1`)
      .get(hazardId);
    return row ? this.mapHazard(row) : null;
  }

  async createHazard(input: CreateHazardInput): Promise<HazardRecord> {
    const hazard_id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO hazards (
          hazard_id, user_id, hazard_type, latitude, longitude, severity, description,
          image_url, verification_status, source, is_demo, confidence_score, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?)`,
      )
      .run(
        hazard_id,
        input.user_id,
        input.hazard_type,
        input.latitude,
        input.longitude,
        input.severity,
        input.description,
        input.image_url ?? null,
        input.source ?? 'manual',
        input.is_demo ? 1 : 0,
        input.confidence_score ?? 0.35,
        now,
        now,
      );
    const created = await this.getHazardById(hazard_id);
    if (!created) throw new Error('Failed to load newly created hazard');
    return created;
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
    const now = new Date().toISOString();
    if (typeof confidenceScore === 'number') {
      this.db
        .prepare(
          'UPDATE hazards SET verification_status = ?, confidence_score = ?, updated_at = ? WHERE hazard_id = ?',
        )
        .run(status, Math.max(0, Math.min(1, confidenceScore)), now, hazardId);
    } else {
      this.db
        .prepare('UPDATE hazards SET verification_status = ?, updated_at = ? WHERE hazard_id = ?')
        .run(status, now, hazardId);
    }
    return this.getHazardById(hazardId);
  }

  async listHazardsByUser(userId: string): Promise<HazardRecord[]> {
    const rows = this.db
      .prepare(`${this.hazardSelectSql()} WHERE h.user_id = ? GROUP BY h.hazard_id ORDER BY h.created_at DESC`)
      .all(userId);
    return rows.map((r) => this.mapHazard(r));
  }

  async getVerificationsForHazard(hazardId: string): Promise<VerificationRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT v.*, u.name AS voter_name
         FROM hazard_verifications v
         LEFT JOIN users u ON u.user_id = v.user_id
         WHERE v.hazard_id = ?
         ORDER BY v.created_at DESC`,
      )
      .all(hazardId);
    return rows.map((r) => ({
      verification_id: String(r.verification_id),
      hazard_id: String(r.hazard_id),
      user_id: String(r.user_id),
      voter_label: anonymizeName(r.voter_name ? String(r.voter_name) : null),
      verification_status: String(r.verification_status) as VerificationVote,
      comment: String(r.comment ?? ''),
      created_at: String(r.created_at),
    }));
  }

  async upsertVerification(input: {
    hazard_id: string;
    user_id: string;
    verification_status: VerificationVote;
    comment?: string;
  }): Promise<VerificationRecord> {
    const existing = this.db
      .prepare(
        'SELECT verification_id FROM hazard_verifications WHERE hazard_id = ? AND user_id = ?',
      )
      .get(input.hazard_id, input.user_id);
    const now = new Date().toISOString();
    const verification_id = existing
      ? String(existing.verification_id)
      : crypto.randomUUID();

    if (existing) {
      this.db
        .prepare(
          `UPDATE hazard_verifications
           SET verification_status = ?, comment = ?, created_at = ?
           WHERE verification_id = ?`,
        )
        .run(input.verification_status, input.comment ?? '', now, verification_id);
    } else {
      this.db
        .prepare(
          `INSERT INTO hazard_verifications (verification_id, hazard_id, user_id, verification_status, comment, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          verification_id,
          input.hazard_id,
          input.user_id,
          input.verification_status,
          input.comment ?? '',
          now,
        );
    }

    const user = await this.findUserById(input.user_id);
    return {
      verification_id,
      hazard_id: input.hazard_id,
      user_id: input.user_id,
      voter_label: anonymizeName(user?.name ?? null),
      verification_status: input.verification_status,
      comment: input.comment ?? '',
      created_at: now,
    };
  }

  async countVerificationsByUser(userId: string): Promise<number> {
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM hazard_verifications WHERE user_id = ?')
      .get(userId) as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  private mapSensorEvent(row: Record<string, unknown>): SensorEventRecord {
    return {
      event_id: String(row.event_id),
      user_id: row.user_id ? String(row.user_id) : null,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      acceleration_data: parseJson<Record<string, unknown>>(row.acceleration_data, {}),
      gyroscope_data: row.gyroscope_data
        ? parseJson<Record<string, unknown>>(row.gyroscope_data, {})
        : null,
      peak_accel: Number(row.peak_accel ?? 0),
      detection_confidence: Number(row.detection_confidence),
      suggested_type: String(row.suggested_type) as SensorEventRecord['suggested_type'],
      status: String(row.status) as SensorEventStatus,
      hazard_id: row.hazard_id ? String(row.hazard_id) : null,
      created_at: String(row.created_at),
    };
  }

  async createSensorEvent(input: CreateSensorEventInput): Promise<SensorEventRecord> {
    const event_id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO sensor_events (
          event_id, user_id, latitude, longitude, acceleration_data, gyroscope_data,
          peak_accel, detection_confidence, suggested_type, status, hazard_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', NULL, ?)`,
      )
      .run(
        event_id,
        input.user_id,
        input.latitude,
        input.longitude,
        JSON.stringify(input.acceleration_data),
        input.gyroscope_data ? JSON.stringify(input.gyroscope_data) : null,
        input.peak_accel,
        input.detection_confidence,
        input.suggested_type,
        created_at,
      );
    return {
      event_id,
      user_id: input.user_id,
      latitude: input.latitude,
      longitude: input.longitude,
      acceleration_data: input.acceleration_data,
      gyroscope_data: input.gyroscope_data ?? null,
      peak_accel: input.peak_accel,
      detection_confidence: input.detection_confidence,
      suggested_type: input.suggested_type,
      status: 'pending_review',
      hazard_id: null,
      created_at,
    };
  }

  async listSensorEvents(
    limit = 50,
    status?: SensorEventStatus,
  ): Promise<SensorEventRecord[]> {
    const rows = status
      ? this.db
          .prepare('SELECT * FROM sensor_events WHERE status = ? ORDER BY created_at DESC LIMIT ?')
          .all(status, limit)
      : this.db
          .prepare('SELECT * FROM sensor_events ORDER BY created_at DESC LIMIT ?')
          .all(limit);
    return rows.map((r) => this.mapSensorEvent(r));
  }

  async getSensorEventById(eventId: string): Promise<SensorEventRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM sensor_events WHERE event_id = ? LIMIT 1')
      .get(eventId);
    return row ? this.mapSensorEvent(row) : null;
  }

  async findNearbySensorEvents(
    lat: number,
    lng: number,
    radiusMeters: number,
  ): Promise<SensorEventRecord[]> {
    const rows = this.db
      .prepare('SELECT * FROM sensor_events ORDER BY created_at DESC LIMIT 500')
      .all();
    return rows
      .map((r) => this.mapSensorEvent(r))
      .filter((e) => haversineDistanceMeters(lat, lng, e.latitude, e.longitude) <= radiusMeters);
  }

  async updateSensorEventStatus(
    eventId: string,
    status: SensorEventStatus,
    hazardId?: string | null,
  ): Promise<SensorEventRecord | null> {
    if (hazardId !== undefined) {
      this.db
        .prepare('UPDATE sensor_events SET status = ?, hazard_id = ? WHERE event_id = ?')
        .run(status, hazardId, eventId);
    } else {
      this.db
        .prepare('UPDATE sensor_events SET status = ? WHERE event_id = ?')
        .run(status, eventId);
    }
    return this.getSensorEventById(eventId);
  }
}
