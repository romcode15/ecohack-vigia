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
    reported_at: now, received_at: now, review_status: 'pending', data_mode: 'real',
    publication_status: 'approved', moderation_source: 'staff' };
  const page = { reports: [row], data_mode: 'real', generated_at: now, next_cursor: null, review_available: false };
  assert.equal(parseReportPage(page, 'real', territory), page);
  assert.throws(() => parseReportPage(page, 'demonstration', territory));
  assert.throws(() => parseReportPage({ ...page, reports: [row, row] }, 'real', territory));
  assert.throws(() => parseReportPage({ ...page, reports: [{ ...row, cell_id: 'fake' }] }, 'real', territory));
  assert.throws(() => parseReportPage({ ...page, reports: [{ ...row, data_mode: 'demonstration' }] }, 'real', territory));
});
test('Socavón y Otro son categorías válidas; una categoría desconocida se rechaza', () => {
  const row = { report_id: 'rep_' + 'b'.repeat(32), hazard: 'sinkhole', cell_id: territory.features[0].id,
    reported_at: now, received_at: now, review_status: 'pending', data_mode: 'real',
    publication_status: 'approved', moderation_source: 'staff' };
  const page = h => ({ reports: [{ ...row, hazard: h }], data_mode: 'real', generated_at: now, next_cursor: null, review_available: false });
  for (const h of ['flood', 'landslide', 'road', 'sinkhole', 'other']) assert.ok(parseReportPage(page(h), 'real', territory));
  assert.throws(() => parseReportPage(page('volcano'), 'real', territory));
});
import { prepareReport } from '../apps/mobile/src/domain/report-submission.ts';

test('Un reintento conserva clave y fecha; cambiar contenido o servidor crea otro envío', () => {
  const draft = { hazard: 'road', description: 'Prueba', cell_id: '8766d3684ffffff', data_mode: 'demonstration' };
  const first = prepareReport(null, 'http://localhost:8000', draft, '2026-12-09T15:00:00Z');
  const retry = prepareReport(first, first.server, { ...draft }, '2026-12-09T15:05:00Z');
  assert.deepEqual(retry, first);
  assert.match(first.body.submission_key, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.notEqual(prepareReport(first, first.server, { ...draft, description: 'Otra' }).body.submission_key, first.body.submission_key);
  assert.notEqual(prepareReport(first, 'http://localhost:8001', draft).body.submission_key, first.body.submission_key);
});
