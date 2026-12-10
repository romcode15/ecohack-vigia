BEGIN;
ALTER TABLE vigia.pipeline_cycles ADD COLUMN claim_token uuid;
ALTER TABLE vigia.pipeline_cycles ADD COLUMN lease_until timestamptz;
COMMENT ON COLUMN vigia.pipeline_cycles.claim_token IS
 'Fencing token: solamente la reclamación actual puede publicar o registrar su fallo.';
COMMENT ON COLUMN vigia.pipeline_cycles.lease_until IS
 'Vencimiento recuperable; no es vigencia meteorológica y nunca la prolonga.';
INSERT INTO vigia.schema_migrations(version,description)
 VALUES ('0003','Reclamaciones de worker con vencimiento y fencing transaccional');
COMMIT;
