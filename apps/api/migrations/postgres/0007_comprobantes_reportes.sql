BEGIN;
ALTER TABLE vigia.citizen_reports ADD COLUMN IF NOT EXISTS receipt_hash TEXT;
CREATE INDEX IF NOT EXISTS citizen_report_receipts ON vigia.citizen_reports(receipt_hash,received_at DESC)
 WHERE receipt_hash IS NOT NULL;
INSERT INTO vigia.schema_migrations(version,description)
 VALUES ('0007','Comprobantes privados de reportes para avisos internos');
COMMIT;
