BEGIN;
ALTER TABLE vigia.installation_subscriptions ADD COLUMN subscribed_at TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z';

CREATE TABLE IF NOT EXISTS vigia.alert_rule_versions(version TEXT PRIMARY KEY, parameters_json TEXT
NOT NULL);
CREATE TABLE IF NOT EXISTS vigia.alert_jobs(
 run_id TEXT PRIMARY KEY, reference_time TEXT NOT NULL, valid_until TEXT NOT NULL,
 rule_version TEXT NOT NULL REFERENCES vigia.alert_rule_versions, status TEXT NOT NULL,
 diagnostic TEXT, created_at TEXT NOT NULL,
 CHECK(status IN ('pending','evaluated','expired','superseded'))
);
CREATE INDEX IF NOT EXISTS alert_jobs_pending ON vigia.alert_jobs(status,reference_time,run_id);
CREATE TABLE IF NOT EXISTS vigia.alert_states(
 data_mode TEXT NOT NULL, hazard TEXT NOT NULL, horizon INTEGER NOT NULL, cell_id TEXT NOT NULL,
 subscription_cell TEXT NOT NULL, reference_time TEXT NOT NULL, valid_until TEXT NOT NULL,
 run_id TEXT NOT NULL, state_json TEXT NOT NULL,
 PRIMARY KEY(data_mode,hazard,horizon,cell_id),
 CHECK(data_mode IN ('real','demonstration')), CHECK(hazard IN ('flood','landslide')),
 CHECK(horizon IN (6,24))
);
CREATE TABLE IF NOT EXISTS vigia.alert_episodes(
 episode_id TEXT PRIMARY KEY, data_mode TEXT NOT NULL, hazard TEXT NOT NULL,
 created_at TEXT NOT NULL, version INTEGER NOT NULL, last_event_at TEXT, status TEXT NOT NULL,
 quiet_since TEXT, CHECK(status IN ('open','closed')),
 CHECK(data_mode IN ('real','demonstration')), CHECK(hazard IN ('flood','landslide'))
);
CREATE UNIQUE INDEX IF NOT EXISTS alert_episode_open ON vigia.alert_episodes(data_mode,hazard)
 WHERE status='open';
CREATE TABLE IF NOT EXISTS vigia.alert_events(
 event_id TEXT PRIMARY KEY, episode_id TEXT NOT NULL REFERENCES vigia.alert_episodes,
 version INTEGER NOT NULL, run_id TEXT NOT NULL, kind TEXT NOT NULL,
 horizon INTEGER NOT NULL, level TEXT NOT NULL, data_mode TEXT NOT NULL,
 created_at TEXT NOT NULL, valid_until TEXT NOT NULL, payload_json TEXT NOT NULL,
 UNIQUE(episode_id,version), CHECK(kind IN ('priority','preventive','decrease')),
 CHECK(horizon IN (6,24)), CHECK(level IN ('low','moderate','high')),
 CHECK(data_mode IN ('real','demonstration'))
);
CREATE INDEX IF NOT EXISTS alert_events_date ON vigia.alert_events(created_at,event_id);
CREATE TABLE IF NOT EXISTS vigia.alert_recipients(
 event_id TEXT NOT NULL REFERENCES vigia.alert_events ON DELETE CASCADE,
 installation_id TEXT NOT NULL REFERENCES vigia.installations ON DELETE CASCADE,
 zones_json TEXT NOT NULL, PRIMARY KEY(event_id,installation_id)
);
CREATE INDEX IF NOT EXISTS alert_recipients_installation ON
vigia.alert_recipients(installation_id,event_id);
CREATE TABLE IF NOT EXISTS vigia.notification_outbox(
 job_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, installation_id TEXT NOT NULL,
 status TEXT NOT NULL, not_before TEXT NOT NULL, lease_until TEXT, lease_token TEXT,
 attempts INTEGER NOT NULL DEFAULT 0, reason TEXT,
 UNIQUE(event_id,installation_id),
 FOREIGN KEY(event_id,installation_id) REFERENCES vigia.alert_recipients ON DELETE CASCADE,
 CHECK(status IN ('pending','leased','retry','recorded_test','cancelled','failed','ambiguous'))
);
CREATE INDEX IF NOT EXISTS notification_outbox_pending ON
vigia.notification_outbox(status,not_before);
CREATE TABLE IF NOT EXISTS vigia.notification_attempts(
 attempt_id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES vigia.notification_outbox ON DELETE
CASCADE,
 created_at TEXT NOT NULL, result TEXT NOT NULL, provider TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vigia.alert_open_events(
 event_id TEXT NOT NULL, installation_id TEXT NOT NULL, opened_at TEXT NOT NULL,
 PRIMARY KEY(event_id,installation_id),
 FOREIGN KEY(event_id,installation_id) REFERENCES vigia.alert_recipients ON DELETE CASCADE
);
DO $$ DECLARE t text; r text; BEGIN
 FOREACH t IN ARRAY ARRAY['alert_rule_versions','alert_jobs','alert_states','alert_episodes','alert_events','alert_recipients','notification_outbox','notification_attempts','alert_open_events'] LOOP
 EXECUTE format('ALTER TABLE vigia.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON TABLE vigia.%I FROM PUBLIC',t);
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
 EXECUTE format('REVOKE ALL ON TABLE vigia.%I FROM %I',t,r);
 END IF; END LOOP; END LOOP; END; $$;
INSERT INTO vigia.schema_migrations(version,description) VALUES ('0005','F3: estados, avisos privados y outbox sin proveedor');
COMMIT;
