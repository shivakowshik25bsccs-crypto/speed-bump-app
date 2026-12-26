# SpeedBump Map

**AI-Powered Road Hazard Detection & Navigation Application**

SpeedBump Map is a crowd-sourced, mobile-first full-stack web application that helps drivers identify, report, verify, and avoid potholes, unmarked speed bumps, damaged roads, uneven surfaces, and other road hazards—while providing municipal authorities with actionable geospatial analytics and exportable reports.

---

## Project Architecture

```text
speedbump-map/
├── package.json                  # Workspace scripts (build, start, test, typecheck)
├── database/
│   ├── schema.sql                # PostgreSQL + PostGIS schema, GIST indexes, views
│   └── seed.sql                  # Clearly labeled demo seed hazards
├── server/                       # Node.js + Express + TypeScript API
│   ├── .env.example
│   ├── uploads/                  # Validated hazard photos (JPEG/PNG/WebP magic-byte checked)
│   └── src/
│       ├── index.ts              # HTTP server bootstrap
│       ├── app.ts                # Express middleware, security headers, static client serving
│       ├── config.ts
│       ├── db/
│       │   ├── postgres.ts       # Real pg + PostGIS ST_DWithin / ST_Distance adapter
│       │   ├── sqlite.ts         # Persistent local node:sqlite fallback adapter
│       │   ├── index.ts          # Automatic DB selection (auto | postgres | sqlite)
│       │   ├── seedData.ts       # Demo dataset (explicitly tagged is_demo = true)
│       │   └── types.ts
│       ├── middleware/
│       │   ├── auth.ts           # HS256 JWT auth & admin role guard
│       │   └── upload.ts         # Multer upload + magic-byte signature validation
│       ├── routes/
│       │   ├── auth.ts           # Register, login, profile, notification preferences
│       │   ├── hazards.ts        # CRUD, geospatial filter, duplicate check, photo, verify
│       │   ├── sensors.ts        # Sensor ingestion, noise filtering, cluster review & promote
│       │   └── admin.ts          # KPIs, hotspots, date filters, CSV/PDF/GeoJSON exports
│       ├── utils/
│       │   ├── geo.ts            # Haversine distance, bearing, reporter PII anonymization
│       │   ├── jwt.ts            # HMAC-SHA256 JWT sign/verify (node:crypto)
│       │   ├── password.ts       # scrypt + timingSafeEqual password hashing
│       │   └── csvPdf.ts         # CSV (injection-safe) & multi-page PDF 1.4 generators
│       └── __tests__/api.test.ts # Automated end-to-end API integration tests
└── client/                       # React + TypeScript + Tailwind CSS v4 + Leaflet
    └── src/
        ├── App.tsx
        ├── api.ts
        ├── types.ts
        ├── index.css             # Deep Navy (#0B1F3A) & Bright Orange (#F97316) theme
        ├── utils/
        │   ├── geo.ts
        │   └── sensorEngine.ts   # DeviceMotion accelerometer + gyro noise rejection
        ├── context/
        │   ├── AuthContext.tsx
        │   └── LiveSafetyContext.tsx
        ├── components/           # SplashScreen, AppShell, HazardMap, SensorMonitor, AlertOverlay, HazardBadge
        └── screens/              # Home, Map, Report, HazardDetail, Notifications, Profile, Admin, Auth
```

---

## Quick Start

### 1. Run with automatic local SQLite fallback (zero DB setup)

```powershell
cd speedbump-map
npm run install:all
npm run build
npm start
```

Open **http://localhost:4000** (the Express server serves both the API and built React app).

For hot-reload development:

```powershell
# Terminal 1
npm run dev:server

# Terminal 2
npm run dev:client
```

### 2. Run with PostgreSQL + PostGIS

1. Create a database and enable PostGIS:
   ```sql
   CREATE DATABASE speedbump_map;
   \c speedbump_map
   CREATE EXTENSION postgis;
   ```
2. Copy `server/.env.example` to `server/.env` and set:
   ```env
   DATABASE_URL=postgres://postgres:postgres@localhost:5432/speedbump_map
   DB_MODE=postgres
   ```
3. Run `npm start` — the server automatically executes `database/schema.sql` and seeds demo records if empty.

---

## Demo Accounts (Local Evaluation)

All seeded hazard records are explicitly marked **`DEMO`** (`is_demo = true`) so they are never confused with verified real-world crowd-sourced reports.

| Role | Email | Password |
|---|---|---|
| Driver | `driver@speedbumpmap.demo` | `Password123!` |
| Municipal Admin | `admin@speedbumpmap.demo` | `AdminPassword123!` |

You can also register new driver accounts directly on the Sign In / Create Account screen.

---

## Security & Privacy Highlights

- **Explicit consent**: GPS tracking and smartphone motion sensors are never enabled until you tap **Enable GPS / Start Drive Alerts** or **Enable Sensors**.
- **Password security**: Unique per-user random salt with `crypto.scrypt` and constant-time verification (`crypto.timingSafeEqual`).
- **No PII leakage**: Public hazard reports and municipal GeoJSON exports never expose user emails or password hashes.
- **Upload validation**: Hazard photos are restricted to JPEG/PNG/WebP ≤ 5 MB and verified by file magic bytes.
- **Export hardening**: CSV exports escape leading formula characters (`=`, `+`, `-`, `@`).
- **Role protection**: Municipal admin endpoints (`/api/admin/*`) enforce server-side `role === 'admin'` verification.

---

## Scripts

| Command | Description |
|---|---|
| `npm run typecheck` | Type-check both `server` and `client` |
| `npm run build` | Compile backend TypeScript and build frontend Vite bundle |
| `npm test` | Run backend integration test suite (`node --test`) |
| `npm start` | Start production server on `http://localhost:4000` |
