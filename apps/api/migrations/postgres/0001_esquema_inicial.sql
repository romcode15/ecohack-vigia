-- H09 · Esquema inicial de persistencia compartida (PostgreSQL / Supabase).
--
-- Se aplica una sola vez, dentro de una transacción, con el usuario propietario del backend.
-- Todo vive en el esquema `vigia`, que no se expone por la Data API de Supabase (esta solo
-- publica `public` salvo configuración explícita). Además, cada tabla activa RLS sin políticas
-- y se revocan permisos a `anon` y `authenticated`: los clientes no leen ni escriben directo,
-- solo a través de la API de FastAPI, que aplica validación y proyección pública.
--
-- Fechas: timestamptz en UTC. Hashes: SHA-256 en hexadecimal minúsculo de los bytes originales.
-- Los originales (respuestas meteorológicas, capas, trazas, manifiestos) se guardan en
-- almacenamiento de objetos; aquí solo su URI y hash.

BEGIN;

CREATE SCHEMA IF NOT EXISTS vigia;

CREATE TABLE vigia.schema_migrations (
  version     text PRIMARY KEY,
  applied_at  timestamptz NOT NULL DEFAULT now(),
  description text NOT NULL
);

-- Dominios reutilizables ---------------------------------------------------------------------

CREATE DOMAIN vigia.sha256 AS text CHECK (VALUE ~ '^[0-9a-f]{64}$');
CREATE DOMAIN vigia.h3_cell AS text CHECK (VALUE ~ '^[0-9a-f]{15}$');
CREATE DOMAIN vigia.execution_mode AS text
  CHECK (VALUE IN ('demo', 'historical_replay', 'operational'));

-- Reportes ciudadanos --------------------------------------------------------------------------
-- Un reporte recibido es una declaración sin verificar. Su zona es la celda H3 r7 aproximada del
-- territorio provincial de reportes (no las celdas r8 del piloto Damas). La descripción es privada.

CREATE TABLE vigia.citizen_reports (
  report_id      text PRIMARY KEY CHECK (report_id ~ '^rep_[0-9a-f]{32}$'),
  hazard         text NOT NULL CHECK (hazard IN ('flood', 'landslide', 'road')),
  description    text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 500
                                      AND btrim(description) <> ''),
  cell_id        vigia.h3_cell,
  reported_at    timestamptz NOT NULL,
  received_at    timestamptz NOT NULL DEFAULT now(),
  data_mode      text NOT NULL CHECK (data_mode IN ('real', 'demonstration', 'legacy_unclassified')),
  review_status  text NOT NULL DEFAULT 'pending' CHECK (review_status = 'pending'),
  -- Clave opcional del cliente para que un reintento tras una respuesta perdida no duplique.
  submission_key uuid,
  -- Filas importadas desde SQLite: se conservan sin asumir que son reales.
  imported_from  text CHECK (imported_from IS NULL OR imported_from = 'sqlite_v3'),
  CONSTRAINT report_submission_unique UNIQUE (data_mode, submission_key),
  CONSTRAINT legacy_only_imported CHECK (data_mode <> 'legacy_unclassified' OR imported_from IS NOT NULL)
);
CREATE INDEX report_mode_date ON vigia.citizen_reports (data_mode, received_at DESC, report_id DESC);
CREATE INDEX report_mode_hazard_date
  ON vigia.citizen_reports (data_mode, hazard, received_at DESC, report_id DESC);

-- Instantáneas de riesgo (modo demostración y futuro modo operativo), equivalentes a SQLite v3.

CREATE TABLE vigia.risk_snapshots (
  run_id          text PRIMARY KEY,
  execution_mode  vigia.execution_mode NOT NULL,
  hazard          text NOT NULL CHECK (hazard IN ('flood', 'landslide')),
  horizon_hours   smallint NOT NULL CHECK (horizon_hours IN (6, 24)),
  reference_time  timestamptz NOT NULL,
  imported_at     timestamptz NOT NULL DEFAULT now(),
  payload_sha256  vigia.sha256 NOT NULL,
  payload         jsonb NOT NULL
);
CREATE INDEX risk_latest
  ON vigia.risk_snapshots (execution_mode, hazard, horizon_hours, reference_time DESC);

-- Fuentes ---------------------------------------------------------------------------------------

CREATE TABLE vigia.weather_captures (
  capture_id     text PRIMARY KEY,
  point_id       text,                    -- punto exploratorio de la API actual; NULL para cuadrículas
  provider       text NOT NULL,
  product        text NOT NULL,
  model          text,
  nature         text NOT NULL CHECK (nature IN ('station_observation', 'satellite_estimate',
                   'reanalysis', 'forecast', 'archived_forecast', 'captured_model_series', 'synthetic')),
  spatial        jsonb NOT NULL,          -- puntos o cuadrícula devuelta, tal como los declara la fuente
  windows        jsonb NOT NULL,          -- ventanas cubiertas y huecos declarados (sin rellenar con cero)
  reference_time timestamptz NOT NULL,
  retrieved_at   timestamptz NOT NULL,
  issued_at      timestamptz,             -- NULL cuando la emisión no está acreditada
  quality        jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_uri        text NOT NULL,
  raw_sha256     vigia.sha256 NOT NULL,
  raw_bytes      bigint NOT NULL CHECK (raw_bytes >= 0),
  metadata       jsonb NOT NULL,
  CONSTRAINT issued_not_after_retrieval CHECK (issued_at IS NULL OR issued_at <= retrieved_at)
);
CREATE INDEX weather_latest
  ON vigia.weather_captures (point_id, nature, reference_time DESC, retrieved_at DESC);

CREATE TABLE vigia.terrain_versions (
  terrain_id      text PRIMARY KEY,
  provenance      jsonb NOT NULL,
  version         text NOT NULL,
  resolution_m    numeric NOT NULL CHECK (resolution_m > 0),
  coverage        jsonb NOT NULL,
  manifest_uri    text NOT NULL,
  manifest_sha256 vigia.sha256 NOT NULL
);

-- Ejecuciones del motor y salidas -------------------------------------------------------------

CREATE TABLE vigia.engine_runs (
  run_id          text PRIMARY KEY CHECK (run_id ~ '^[0-9]{8}T[0-9]{12}Z$'),
  scope           text NOT NULL CHECK (scope = 'damas_pilot'),
  execution_mode  vigia.execution_mode NOT NULL,
  reference_time  timestamptz NOT NULL,
  code_version    text NOT NULL,          -- commit o tag que ejecutó el worker
  design_version  text NOT NULL,
  design_sha256   vigia.sha256 NOT NULL,
  terrain_id      text NOT NULL REFERENCES vigia.terrain_versions,
  capture_id      text REFERENCES vigia.weather_captures,
  inputs          jsonb NOT NULL,
  coverage        jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          text NOT NULL DEFAULT 'processing'
                  CHECK (status IN ('processing', 'validated', 'failed')),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE vigia.run_outputs (
  run_id          text NOT NULL REFERENCES vigia.engine_runs ON DELETE RESTRICT,
  hazard          text NOT NULL CHECK (hazard IN ('flood', 'landslide')),
  horizon_hours   smallint NOT NULL CHECK (horizon_hours IN (6, 24)),
  layer_uri       text NOT NULL,
  layer_sha256    vigia.sha256 NOT NULL,
  trace_uri       text NOT NULL,
  trace_sha256    vigia.sha256 NOT NULL,
  valid_from      timestamptz NOT NULL,
  valid_until     timestamptz NOT NULL,
  verified_at     timestamptz,           -- se marca solo tras releer el objeto y comprobar su hash
  PRIMARY KEY (run_id, hazard, horizon_hours),
  CONSTRAINT output_validity CHECK (valid_from < valid_until)
);

-- Puntero de la última ejecución publicada. Solo lo cambia vigia.publish_run().
CREATE TABLE vigia.latest_publication (
  scope         text PRIMARY KEY CHECK (scope = 'damas_pilot'),
  run_id        text NOT NULL REFERENCES vigia.engine_runs,
  published_at  timestamptz NOT NULL DEFAULT now()
);

-- Ciclos del worker y fallos ------------------------------------------------------------------
-- La clave idempotente es la hora de referencia: dos workers no publican el mismo ciclo.

CREATE TABLE vigia.pipeline_cycles (
  cycle_key    text PRIMARY KEY,
  status       text NOT NULL CHECK (status IN ('claimed', 'published', 'failed')),
  attempts     integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
  run_id       text REFERENCES vigia.engine_runs,
  worker       text NOT NULL,
  claimed_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  CONSTRAINT published_has_run CHECK (status <> 'published' OR run_id IS NOT NULL)
);

CREATE TABLE vigia.pipeline_failures (
  failure_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cycle_key   text NOT NULL,
  failed_at   timestamptz NOT NULL DEFAULT now(),
  stage       text NOT NULL,
  -- Sin secretos ni datos personales: mensaje acotado y redactado por el worker.
  reason      text NOT NULL CHECK (char_length(reason) <= 500)
);

-- Exportaciones del dataset --------------------------------------------------------------------

CREATE TABLE vigia.dataset_exports (
  export_id        text PRIMARY KEY,
  version          text NOT NULL,
  selection        jsonb NOT NULL,       -- periodo, zona, fuente y modo usados
  created_at       timestamptz NOT NULL DEFAULT now(),
  sources          jsonb NOT NULL,
  manifest_uri     text NOT NULL,
  manifest_sha256  vigia.sha256 NOT NULL,
  row_counts       jsonb NOT NULL
);

-- Publicación atómica ---------------------------------------------------------------------------
-- Cambia el puntero solo si la ejecución tiene las cuatro combinaciones verificadas.

CREATE FUNCTION vigia.publish_run(p_run_id text) RETURNS void
LANGUAGE plpgsql
SET search_path = vigia, pg_temp
AS $$
DECLARE
  verified integer;
  run_scope text;
BEGIN
  SELECT scope INTO run_scope FROM engine_runs WHERE run_id = p_run_id AND status = 'validated'
    FOR UPDATE;
  IF run_scope IS NULL THEN
    RAISE EXCEPTION 'La ejecución % no existe o no está validada.', p_run_id;
  END IF;
  SELECT count(*) INTO verified FROM run_outputs
    WHERE run_id = p_run_id AND verified_at IS NOT NULL;
  IF verified <> 4 THEN
    RAISE EXCEPTION 'La ejecución % tiene % de 4 capas verificadas.', p_run_id, verified;
  END IF;
  INSERT INTO latest_publication (scope, run_id, published_at) VALUES (run_scope, p_run_id, now())
    ON CONFLICT (scope) DO UPDATE SET run_id = EXCLUDED.run_id, published_at = EXCLUDED.published_at;
END;
$$;

-- Permisos -------------------------------------------------------------------------------------

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'vigia' LOOP
    -- Sin FORCE: el propietario (backend y worker) no queda bloqueado; los demás roles, sí.
    EXECUTE format('ALTER TABLE vigia.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END;
$$;

REVOKE ALL ON SCHEMA vigia FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA vigia FROM PUBLIC;
REVOKE ALL ON FUNCTION vigia.publish_run(text) FROM PUBLIC;

-- Roles de cliente de Supabase: sin acceso. Se omiten si no existen (PostgreSQL local de pruebas).
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA vigia FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA vigia FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA vigia FROM %I', r);
      EXECUTE format('REVOKE ALL ON FUNCTION vigia.publish_run(text) FROM %I', r);
    END IF;
  END LOOP;
END;
$$;

INSERT INTO vigia.schema_migrations (version, description)
  VALUES ('0001', 'Esquema inicial H09: reportes, fuentes, ejecuciones, ciclos y exportaciones');

COMMIT;
