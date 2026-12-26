import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const serverRoot = path.resolve(__dirname, '..');

export const config = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret:
    process.env.JWT_SECRET ||
    'dev-speedbump-map-secret-change-in-production-9f8e7d6c5b4a',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl: process.env.DATABASE_URL || '',
  dbMode: (process.env.DB_MODE || 'auto') as 'auto' | 'postgres' | 'sqlite',
  sqlitePath: process.env.SQLITE_PATH
    ? path.resolve(serverRoot, process.env.SQLITE_PATH)
    : path.resolve(serverRoot, 'data', 'speedbump.sqlite'),
  uploadsDir: path.resolve(serverRoot, 'uploads'),
  clientDistDir: path.resolve(serverRoot, '..', 'client', 'dist'),
  seedDemoData: process.env.SEED_DEMO_DATA !== 'false',
  duplicateRadiusMeters: 35,
  sensorClusterRadiusMeters: 45,
};
