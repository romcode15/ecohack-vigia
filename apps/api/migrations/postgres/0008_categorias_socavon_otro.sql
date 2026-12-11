BEGIN;
-- Reportes ciudadanos: se suman las categorías "socavón" (sinkhole) y "otro" (other).
-- Solo amplía la lista permitida; los reportes existentes no cambian.
ALTER TABLE vigia.citizen_reports DROP CONSTRAINT IF EXISTS citizen_reports_hazard_check;
ALTER TABLE vigia.citizen_reports ADD CONSTRAINT citizen_reports_hazard_check
  CHECK (hazard IN ('flood', 'landslide', 'road', 'sinkhole', 'other'));
INSERT INTO vigia.schema_migrations(version,description) VALUES ('0008','Reportes: categorías socavón y otro');
COMMIT;
