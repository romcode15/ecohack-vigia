BEGIN;

CREATE TABLE vigia.installations (
 installation_id TEXT PRIMARY KEY,
 platform TEXT NOT NULL CHECK(platform IN ('android','ios','web')),
 credential_hash TEXT UNIQUE NOT NULL,
 pending_hash TEXT UNIQUE, pending_until TEXT,
 consent_version TEXT NOT NULL CHECK(consent_version='zones-v1'),
 version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0),
 created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, expires_at TEXT NOT NULL,
 CHECK ((pending_hash IS NULL) = (pending_until IS NULL))
);
CREATE INDEX installation_expiry ON vigia.installations(expires_at);
CREATE TABLE vigia.installation_subscriptions (
 installation_id TEXT NOT NULL REFERENCES vigia.installations ON DELETE CASCADE,
 cell_id TEXT NOT NULL CHECK(cell_id ~ '^[0-9a-f]{15}$'),
 PRIMARY KEY(installation_id,cell_id)
);
CREATE TABLE vigia.installation_preferences (
 installation_id TEXT PRIMARY KEY REFERENCES vigia.installations ON DELETE CASCADE,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 preventive_24h INTEGER NOT NULL DEFAULT 1 CHECK(preventive_24h IN (0,1)),
 yellow_24h INTEGER NOT NULL DEFAULT 0 CHECK(yellow_24h IN (0,1)),
 updates INTEGER NOT NULL DEFAULT 1 CHECK(updates IN (0,1)),
 CHECK(yellow_24h=0 OR preventive_24h=1)
);

DO $$
DECLARE t text; r text;
BEGIN
 FOREACH t IN ARRAY ARRAY['installations','installation_subscriptions','installation_preferences'] LOOP
  EXECUTE format('ALTER TABLE vigia.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('REVOKE ALL ON TABLE vigia.%I FROM PUBLIC', t);
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
    EXECUTE format('REVOKE ALL ON TABLE vigia.%I FROM %I', t, r);
   END IF;
  END LOOP;
 END LOOP;
END;
$$;
INSERT INTO vigia.schema_migrations(version,description)
 VALUES ('0004','F2: instalaciones privadas, suscripciones consentidas y preferencias');
COMMIT;
