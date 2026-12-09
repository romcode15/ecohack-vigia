-- Vigia H09 schema (PostgreSQL). Compatible baseline for local PostgreSQL and Supabase.
-- Apply in order; idempotent where safe.

CREATE TABLE IF NOT EXISTS risk_snapshots (
  run_id TEXT PRIMARY KEY,
  execution_mode TEXT NOT NULL,
  hazard TEXT NOT NULL,
  horizon_hours INTEGER NOT NULL,
  reference_time TIMESTAMPTZ NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL,
  payload_sha256 TEXT NOT NULL,
  payload_json JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS risk_latest ON risk_snapshots
  (execution_mode, hazard, horizon_hours, reference_time DESC);

CREATE TABLE IF NOT EXISTS weather_captures (
  capture_id TEXT PRIMARY KEY,
  point_id TEXT NOT NULL,
  nature TEXT NOT NULL,
  reference_time TIMESTAMPTZ NOT NULL,
  retrieved_at TIMESTAMPTZ NOT NULL,
  raw_sha256 TEXT NOT NULL,
  metadata_json JSONB NOT NULL,
  raw_body BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS weather_latest ON weather_captures
  (point_id, nature, reference_time DESC, retrieved_at DESC);

CREATE TABLE IF NOT EXISTS citizen_reports (
  report_id TEXT PRIMARY KEY,
  hazard TEXT NOT NULL,
  description TEXT NOT NULL,
  cell_id TEXT,
  reported_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending',
  data_mode TEXT NOT NULL DEFAULT 'legacy_unclassified'
);
CREATE INDEX IF NOT EXISTS report_mode_date ON citizen_reports
  (data_mode, received_at DESC, report_id DESC);

CREATE TABLE IF NOT EXISTS refresh_cycles (
  reference TIMESTAMPTZ PRIMARY KEY,
  run TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS refresh_failures (
  at TIMESTAMPTZ NOT NULL,
  reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO schema_meta(key, value) VALUES ('schema_version', '3')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
