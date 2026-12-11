-- F5 operator action, after migrations 0001-0006. Passwords are provisioned privately.
-- Does not alter schema versions, table contents, anonymous policies, or ownership.
BEGIN;
DO $$
DECLARE role_name text; table_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['vigia_api_runtime','vigia_worker_runtime'] LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT',role_name);
    END IF;
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=role_name
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN
      RAISE EXCEPTION 'Runtime role has unexpected privileges';
    END IF;
    EXECUTE format('GRANT USAGE ON SCHEMA vigia TO %I',role_name);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA vigia FROM %I',role_name);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA vigia FROM %I',role_name);
    EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA vigia TO %I',role_name);
    FOR table_name IN SELECT tablename FROM pg_tables WHERE schemaname='vigia' LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON vigia.%I',role_name,table_name);
      EXECUTE format('CREATE POLICY %I ON vigia.%I TO %I USING (true) WITH CHECK (true)',role_name,table_name,role_name);
    END LOOP;
  END LOOP;
END; $$;
GRANT INSERT,UPDATE,DELETE ON TABLE
  vigia.citizen_reports,vigia.staff_users,vigia.staff_sessions,vigia.report_publications,
  vigia.moderation_audit,vigia.request_limits,vigia.installations,
  vigia.installation_subscriptions,vigia.installation_preferences,
  vigia.alert_episodes,vigia.alert_events,vigia.alert_recipients,vigia.notification_outbox,
  vigia.notification_attempts,vigia.alert_open_events,vigia.staff_permissions,
  vigia.incident_coordination,vigia.incident_rule_versions,vigia.incidents,
  vigia.incident_reviews,vigia.incident_status_events,vigia.incident_commands
  TO vigia_api_runtime;
-- The inbox prunes old model events/jobs; it never publishes or recalculates layers.
GRANT DELETE ON vigia.alert_jobs TO vigia_api_runtime;
GRANT INSERT,UPDATE,DELETE ON TABLE
  vigia.weather_captures,vigia.terrain_versions,vigia.engine_runs,vigia.run_outputs,
  vigia.latest_publication,vigia.pipeline_cycles,vigia.pipeline_failures,
  vigia.alert_rule_versions,vigia.alert_jobs,vigia.alert_states,vigia.alert_episodes,
  vigia.alert_events,vigia.alert_recipients,vigia.notification_outbox,
  vigia.notification_attempts,vigia.alert_open_events
  TO vigia_worker_runtime;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA vigia TO vigia_worker_runtime;
GRANT EXECUTE ON FUNCTION vigia.publish_run(text) TO vigia_worker_runtime;
REVOKE EXECUTE ON FUNCTION vigia.publish_run(text) FROM vigia_api_runtime;
COMMIT;
