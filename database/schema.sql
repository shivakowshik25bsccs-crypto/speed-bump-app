-- SpeedBump Map: PostgreSQL + PostGIS Schema
-- Requires PostgreSQL 14+ with PostGIS 3.x extension

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'driver' CHECK (role IN ('driver', 'admin')),
  notification_prefs JSONB NOT NULL DEFAULT '{
    "enabled": true,
    "voiceAlerts": true,
    "alertRadiusMeters": 250,
    "minSeverity": "Low",
    "cooldownSeconds": 90
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));

-- 2. Hazards
CREATE TABLE IF NOT EXISTS hazards (
  hazard_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
  hazard_type VARCHAR(40) NOT NULL CHECK (
    hazard_type IN ('pothole', 'speed_bump', 'damaged_road', 'uneven_surface', 'other')
  ),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  geom GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('Low', 'Medium', 'High')),
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (
    verification_status IN ('Pending', 'Verified', 'Resolved')
  ),
  source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'sensor', 'imported')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  confidence_score DOUBLE PRECISION NOT NULL DEFAULT 0.35 CHECK (confidence_score BETWEEN 0 AND 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hazards_geom ON hazards USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_hazards_status ON hazards (verification_status);
CREATE INDEX IF NOT EXISTS idx_hazards_severity ON hazards (severity);
CREATE INDEX IF NOT EXISTS idx_hazards_type ON hazards (hazard_type);
CREATE INDEX IF NOT EXISTS idx_hazards_created_at ON hazards (created_at DESC);

-- 3. Sensor_Events
CREATE TABLE IF NOT EXISTS sensor_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  geom GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  acceleration_data JSONB NOT NULL,
  gyroscope_data JSONB,
  peak_accel DOUBLE PRECISION NOT NULL DEFAULT 0,
  detection_confidence DOUBLE PRECISION NOT NULL CHECK (detection_confidence BETWEEN 0 AND 1),
  suggested_type VARCHAR(40) NOT NULL DEFAULT 'speed_bump' CHECK (
    suggested_type IN ('pothole', 'speed_bump', 'damaged_road', 'uneven_surface', 'other')
  ),
  status VARCHAR(20) NOT NULL DEFAULT 'pending_review' CHECK (
    status IN ('pending_review', 'promoted', 'dismissed')
  ),
  hazard_id UUID REFERENCES hazards(hazard_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sensor_events_geom ON sensor_events USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_sensor_events_status ON sensor_events (status);
CREATE INDEX IF NOT EXISTS idx_sensor_events_created_at ON sensor_events (created_at DESC);

-- 4. Hazard_Verifications
CREATE TABLE IF NOT EXISTS hazard_verifications (
  verification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hazard_id UUID NOT NULL REFERENCES hazards(hazard_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  verification_status VARCHAR(20) NOT NULL CHECK (
    verification_status IN ('Confirmed', 'Repaired', 'Disputed')
  ),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hazard_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_verifications_hazard ON hazard_verifications (hazard_id);
CREATE INDEX IF NOT EXISTS idx_verifications_user ON hazard_verifications (user_id);

-- Auto-update updated_at on hazards
CREATE OR REPLACE FUNCTION update_hazard_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_hazards_updated_at ON hazards;
CREATE TRIGGER trg_hazards_updated_at
  BEFORE UPDATE ON hazards
  FOR EACH ROW
  EXECUTE FUNCTION update_hazard_timestamp();

-- Helpful view for municipal authority analytics
CREATE OR REPLACE VIEW municipal_hazard_summary AS
SELECT
  h.hazard_id,
  h.hazard_type,
  h.latitude,
  h.longitude,
  h.severity,
  h.verification_status,
  h.source,
  h.is_demo,
  h.confidence_score,
  h.description,
  h.created_at,
  h.updated_at,
  COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Confirmed') AS confirmations,
  COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Repaired') AS repaired_votes,
  COUNT(v.verification_id) FILTER (WHERE v.verification_status = 'Disputed') AS disputed_votes
FROM hazards h
LEFT JOIN hazard_verifications v ON v.hazard_id = h.hazard_id
GROUP BY h.hazard_id;
