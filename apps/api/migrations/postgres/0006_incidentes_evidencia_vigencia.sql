BEGIN;

CREATE TABLE IF NOT EXISTS vigia.staff_permissions(
 user_id TEXT NOT NULL REFERENCES vigia.staff_users ON DELETE CASCADE,
 permission TEXT NOT NULL CHECK(permission='review_incidents'), granted_by TEXT NOT NULL,
 granted_at TEXT NOT NULL, PRIMARY KEY(user_id,permission)
);
CREATE TABLE IF NOT EXISTS vigia.incident_coordination(
 control_id TEXT PRIMARY KEY CHECK(control_id='reports'), version INTEGER NOT NULL,
 active_until TEXT, changed_by TEXT NOT NULL, changed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vigia.incident_rule_versions(
 version TEXT PRIMARY KEY, parameters_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vigia.incidents(
 incident_id TEXT PRIMARY KEY, report_id TEXT UNIQUE NOT NULL REFERENCES vigia.citizen_reports,
 data_mode TEXT NOT NULL CHECK(data_mode IN ('real','demonstration')),
 cell_id TEXT NOT NULL, zones_json TEXT NOT NULL,
 effect TEXT NOT NULL CHECK(effect IN ('active_overflow','road_closed','bridge_impassable')),
 version INTEGER NOT NULL, notice_revision INTEGER NOT NULL,
 review_state TEXT NOT NULL CHECK(review_state IN ('accepted','withdrawn')),
 attention TEXT NOT NULL CHECK(attention IN ('pending','in_progress','resolved')),
 evidence_at TEXT NOT NULL, evidence_source TEXT NOT NULL,
 evidence_reference TEXT NOT NULL, evidence_notes TEXT NOT NULL,
 reviewed_at TEXT NOT NULL, reviewed_by TEXT NOT NULL, valid_until TEXT NOT NULL,
 resolved_at TEXT, rule_version TEXT NOT NULL REFERENCES vigia.incident_rule_versions
);
CREATE INDEX IF NOT EXISTS incidents_public ON vigia.incidents(data_mode,review_state,reviewed_at);
CREATE TABLE IF NOT EXISTS vigia.incident_reviews(
 review_id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES vigia.incidents,
 version INTEGER NOT NULL, evidence_at TEXT NOT NULL, evidence_source TEXT NOT NULL,
 evidence_reference TEXT NOT NULL, evidence_notes TEXT NOT NULL,
 accepted_at TEXT NOT NULL, accepted_by TEXT NOT NULL, reason TEXT NOT NULL,
 UNIQUE(incident_id,version)
);
CREATE TABLE IF NOT EXISTS vigia.incident_status_events(
 status_id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES vigia.incidents,
 version INTEGER NOT NULL, action TEXT NOT NULL, actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL, reason TEXT NOT NULL, metadata_json TEXT NOT NULL,
 UNIQUE(incident_id,version)
);
CREATE TABLE IF NOT EXISTS vigia.incident_commands(
 request_key TEXT PRIMARY KEY, actor_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
 incident_id TEXT, version INTEGER NOT NULL, created_at TEXT NOT NULL
);

ALTER TABLE vigia.alert_episodes ALTER COLUMN hazard DROP NOT NULL;
ALTER TABLE vigia.alert_episodes ADD COLUMN incident_id TEXT REFERENCES vigia.incidents;
ALTER TABLE vigia.alert_episodes ADD CONSTRAINT alert_episode_source CHECK
 ((incident_id IS NULL AND hazard IS NOT NULL) OR (incident_id IS NOT NULL AND hazard IS NULL));
CREATE UNIQUE INDEX alert_incident_episode ON vigia.alert_episodes(incident_id)
 WHERE incident_id IS NOT NULL;
ALTER TABLE vigia.alert_events ALTER COLUMN run_id DROP NOT NULL;
ALTER TABLE vigia.alert_events ALTER COLUMN horizon DROP NOT NULL;
ALTER TABLE vigia.alert_events ALTER COLUMN level DROP NOT NULL;
ALTER TABLE vigia.alert_events DROP CONSTRAINT alert_events_kind_check;
ALTER TABLE vigia.alert_events ADD CONSTRAINT alert_events_kind_check CHECK
 (kind IN ('priority','preventive','decrease','incident','incident_update','incident_resolved'));
DO $$ DECLARE t text; r text; BEGIN
 FOREACH t IN ARRAY ARRAY['staff_permissions','incident_coordination','incident_rule_versions','incidents','incident_reviews','incident_status_events','incident_commands'] LOOP
 EXECUTE format('ALTER TABLE vigia.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON TABLE vigia.%I FROM PUBLIC',t);
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
 EXECUTE format('REVOKE ALL ON TABLE vigia.%I FROM %I',t,r);
 END IF; END LOOP; END LOOP; END; $$;
INSERT INTO vigia.schema_migrations(version,description) VALUES ('0006','F4: evidencia humana, vigencia y avisos provinciales');
COMMIT;
