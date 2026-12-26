import { config } from '../config.js';
import { PostgresPostgisAdapter } from './postgres.js';
import { SqliteAdapter } from './sqlite.js';
import type { DatabaseAdapter } from './types.js';

export async function createDatabase(overrides?: {
  mode?: 'auto' | 'postgres' | 'sqlite';
  sqlitePath?: string;
  seedDemoData?: boolean;
}): Promise<DatabaseAdapter> {
  const mode = overrides?.mode ?? config.dbMode;
  const seedDemoData = overrides?.seedDemoData ?? config.seedDemoData;
  const sqlitePath = overrides?.sqlitePath ?? config.sqlitePath;

  if (mode === 'postgres' || (mode === 'auto' && config.databaseUrl)) {
    const pgAdapter = new PostgresPostgisAdapter(config.databaseUrl, seedDemoData);
    try {
      await pgAdapter.init();
      console.log('[DB] Connected to PostgreSQL with PostGIS.');
      return pgAdapter;
    } catch (err) {
      await pgAdapter.close().catch(() => {});
      if (mode === 'postgres') {
        throw err;
      }
      console.warn(
        '[DB] PostgreSQL unavailable, falling back to local SQLite store:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  const sqlite = new SqliteAdapter(sqlitePath, seedDemoData);
  await sqlite.init();
  console.log(`[DB] Using local SQLite fallback (${sqlitePath}).`);
  return sqlite;
}
