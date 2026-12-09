import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { zoneAt, zoneFromMessage, parseReportPage } from '../apps/mobile/src/domain/reports.ts';

const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url)));
const now = '2026-12-08T18:00:00Z';
test('Gestión cubre La Concordia y Damas, y rechaza Quito y puntos fuera del límite', () => {
  assert.ok(zoneAt(territory, -79.383, -0.003));
  assert.ok(zoneAt(territory, -78.9977, -0.3235));
  assert.equal(zoneAt(territory, -78.5, -0.2), null);
  assert.equal(zoneAt(territory, NaN, 0), null);
  assert.equal(zoneFromMessage({ type: 'vigia:report-zone', cellId: 'fake' }, territory), null);
});
test('El cliente rechaza reportes de otro modo, zonas ajenas y duplicados', () => {
  const row = { report_id: 'rep_' + 'a'.repeat(32), hazard: 'road', cell_id: territory.features[0].id,
    reported_at: now, received_at: now, review_status: 'pending', data_mode: 'real' };
  const page = { reports: [row], data_mode: 'real', generated_at: now, next_cursor: null, review_available: false };
  assert.equal(parseReportPage(page, 'real', territory), page);
  assert.throws(() => parseReportPage(page, 'demonstration', territory));
  assert.throws(() => parseReportPage({ ...page, reports: [row, row] }, 'real', territory));
  assert.throws(() => parseReportPage({ ...page, reports: [{ ...row, cell_id: 'fake' }] }, 'real', territory));
  assert.throws(() => parseReportPage({ ...page, reports: [{ ...row, data_mode: 'demonstration' }] }, 'real', territory));
});
