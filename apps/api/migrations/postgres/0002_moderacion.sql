BEGIN;
CREATE TABLE vigia.staff_users (
 user_id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','moderator')), active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX one_staff_admin ON vigia.staff_users(role) WHERE role='admin';
CREATE TABLE vigia.staff_sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES vigia.staff_users(user_id),
 expires_at TEXT NOT NULL
);
CREATE TABLE vigia.report_publications (
 report_id TEXT PRIMARY KEY REFERENCES vigia.citizen_reports(report_id),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),
 version INTEGER NOT NULL DEFAULT 0, human_override INTEGER NOT NULL DEFAULT 0,
 analysis_status TEXT NOT NULL DEFAULT 'waiting', analysis_until TEXT, reason TEXT NOT NULL DEFAULT '',
 decided_by TEXT, decided_at TEXT
);
CREATE TABLE vigia.moderation_audit (
 audit_id TEXT PRIMARY KEY, report_id TEXT, actor_id TEXT NOT NULL,
 action TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL, metadata TEXT NOT NULL
);
CREATE TABLE vigia.request_limits (
 bucket TEXT PRIMARY KEY, window_start TEXT NOT NULL, attempts INTEGER NOT NULL
);
DO $$
DECLARE t text; r text;
BEGIN
 FOREACH t IN ARRAY ARRAY['staff_users','staff_sessions','report_publications','moderation_audit','request_limits'] LOOP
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
 VALUES ('0002','Gestión y moderación privada de reportes');
COMMIT;
