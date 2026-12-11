-- Operational fallback, separate from application migrations; owner-only setup.
-- Explicitly authorized for F5. Store only a repository-scoped Actions token in Vault.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS http WITH SCHEMA extensions;
-- Use bounded synchronous HTTP: credentials never enter pg_net's shared queue.
CREATE SCHEMA IF NOT EXISTS vigia_ops;
REVOKE ALL ON SCHEMA vigia_ops FROM PUBLIC,anon,authenticated,
  vigia_api_runtime,vigia_worker_runtime;
CREATE TABLE IF NOT EXISTS vigia_ops.worker_dispatches (
  request_id bigint PRIMARY KEY,
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  source text NOT NULL CHECK(source IN ('manual','scheduled','proof'))
);
ALTER TABLE vigia_ops.worker_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE vigia_ops.worker_dispatches ADD COLUMN IF NOT EXISTS http_status integer;
ALTER TABLE vigia_ops.worker_dispatches ADD COLUMN IF NOT EXISTS transport text NOT NULL DEFAULT 'pg_net';
CREATE SEQUENCE IF NOT EXISTS vigia_ops.dispatch_request_id START 1000;
REVOKE ALL ON SEQUENCE vigia_ops.dispatch_request_id FROM PUBLIC,anon,authenticated,
  vigia_api_runtime,vigia_worker_runtime;
REVOKE ALL ON vigia_ops.worker_dispatches FROM PUBLIC,anon,authenticated,
  vigia_api_runtime,vigia_worker_runtime;
CREATE OR REPLACE FUNCTION vigia_ops.dispatch_worker(p_source text)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE access_token text; request_key bigint; response_status integer;
BEGIN
  IF p_source NOT IN ('manual','scheduled','proof') THEN
    RAISE EXCEPTION 'Invalid dispatcher source';
  END IF;
  SELECT decrypted_secret INTO access_token FROM vault.decrypted_secrets
    WHERE name='vigia_worker_github_dispatch';
  IF access_token IS NULL THEN
    RAISE EXCEPTION 'Configure the private Actions-only token before scheduling';
  END IF;
  PERFORM pg_catalog.set_config('http.curlopt_timeout_msec','15000',true);
  PERFORM pg_catalog.set_config('http.curlopt_connecttimeout_msec','5000',true);
  SELECT status INTO response_status FROM extensions.http(ROW(
    'POST',
    'https://api.github.com/repos/romcode15/ecohack-vigia/actions/workflows/refresh-risk.yml/dispatches',
    ARRAY[
      ROW('Authorization','Bearer '||access_token)::extensions.http_header,
      ROW('Accept','application/vnd.github+json')::extensions.http_header,
      ROW('X-GitHub-Api-Version','2022-11-28')::extensions.http_header,
      ROW('User-Agent','Vigia-Supabase-Scheduler')::extensions.http_header
    ],'application/json','{"ref":"main"}'
  )::extensions.http_request);
  request_key := pg_catalog.nextval('vigia_ops.dispatch_request_id');
  INSERT INTO vigia_ops.worker_dispatches(request_id,source,http_status,transport)
    VALUES(request_key,p_source,response_status,'http');
  RETURN request_key;
EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'Worker dispatch failed; inspect scheduler configuration privately'
    USING ERRCODE='08006';
END;
$$;
REVOKE ALL ON FUNCTION vigia_ops.dispatch_worker(text) FROM PUBLIC,anon,authenticated,
  vigia_api_runtime,vigia_worker_runtime;
COMMIT;
-- Owner-only activation, after Vault configuration and HTTP/Actions acceptance:
-- SELECT cron.schedule('vigia-worker','7,22,37,52 * * * *',
--   $$SELECT vigia_ops.dispatch_worker('scheduled');$$);
