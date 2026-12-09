import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { proposeReportZone } from '../apps/mobile/src/domain/report-location.ts';
import { parseReportPage } from '../apps/mobile/src/domain/reports.ts';

const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url)));
test('La ubicación propone una zona sin devolver coordenadas; no envía ni confirma reportes', async () => {
  const proposal = await proposeReportZone(territory, { permission: async () => true,
    position: async () => ({ latitude: -0.3235, longitude: -78.9977, accuracy: 50 }) });
  assert.ok(territory.features.some(z => z.id === proposal.zone.id));
  assert.deepEqual(Object.keys(proposal).sort(), ['accuracy', 'zone']);
});
test('Permiso denegado no consulta GPS y permite una salida manual', async () => {
  await assert.rejects(proposeReportZone(territory, { permission: async () => false,
    position: () => { throw Error('No debe llamar al GPS'); } }), /permiso/);
});
test('Ubicación fuera del territorio y GPS lento no eligen una zona por defecto', async () => {
  await assert.rejects(proposeReportZone(territory, { permission: async () => true,
    position: async () => ({ latitude: 40, longitude: 0, accuracy: 1 }) }), /provincia/);
  await assert.rejects(proposeReportZone(territory, { permission: async () => true,
    position: () => new Promise(() => {}) }, 10), /demasiado/);
});
test('El cliente rechaza una fila real pendiente en el contrato con moderación', () => {
  const r = { report_id: 'rep_' + 'a'.repeat(32), data_mode:'real', hazard:'road',
    cell_id:territory.features[0].id, reported_at:'2026-12-09T18:00:00Z', received_at:'2026-12-09T18:00:00Z', review_status:'pending' };
  const page = { data_mode:'real', reports:[r], generated_at:'2026-12-09T18:00:00Z', review_available:true, next_cursor:null };
  assert.throws(() => parseReportPage(page, 'real', territory), /publicación/);
  assert.throws(() => parseReportPage({ ...page, review_available:false }, 'real', territory), /publicación/);
  r.publication_status='approved';r.moderation_source='staff';
  assert.equal(parseReportPage(page, 'real', territory).reports.length,1);
});
