import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveChannel, assertReportChannel } from '../apps/mobile/src/domain/channel.ts';
import { dataAge, horizonText } from '../apps/mobile/src/domain/presentation.ts';
import { viewLevel } from '../apps/mobile/src/domain/risk.ts';
import { mobileRepository } from '../scripts/load-mobile-repository.mjs';
import { buildFixture } from '../scripts/generate-fixtures.mjs';
import { liveLayer, liveDescriptor } from './helpers/live-model.mjs';

const repository = await mobileRepository();
const options = { mode: 'api', apiUrl: 'http://local.test:8000', channel: 'publico', hazard: 'flood', horizon: 24 };
const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url), 'utf8'));
const catalog = JSON.parse(await readFile(new URL('../data/pilot/reproducible-inputs.json', import.meta.url), 'utf8'));
const real = JSON.parse(await readFile(new URL(`../data/evidence/preventive/${catalog.basin_run}/flood-24h.geojson`, import.meta.url), 'utf8'));

test('CAN-01 configuración inválida se rechaza, compatibilidad pública nunca rebaja el canal', () => {
  assert.equal(resolveChannel(), 'interno');
  assert.equal(resolveChannel('publico'), 'publico');
  assert.equal(resolveChannel('interno', 'true'), 'publico');
  for (const invalid of ['production', 'PUBLICO', ' ']) assert.throws(() => resolveChannel(invalid));
  assert.throws(() => assertReportChannel('demonstration', 'publico'));
  assert.doesNotThrow(() => assertReportChannel('real', 'publico'));
});

for (const status of [429, 503, 404]) test(`CAN-02 público HTTP ${status} sin peticiones a demo`, async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => new Response('', { status }));
  await assert.rejects(repository.loadRiskCollection({ ...options, signal: new AbortController().signal }));
  assert.equal(calls.mock.callCount(), 1);
});

test('CAN-02 público sin red o JSON corrupto no intenta otra fuente', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
  await assert.rejects(repository.loadRiskCollection({ ...options, signal: new AbortController().signal }));
  assert.equal(calls.mock.callCount(), 1);
  calls.mock.mockImplementation(async () => new Response('{bad'));
  await assert.rejects(repository.loadRiskCollection({ ...options, signal: new AbortController().signal }), SyntaxError);
  assert.equal(calls.mock.callCount(), 2);
});

test('CAN-02 público con host silencioso termina y no consulta puerto alterno', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = t.mock.method(globalThis, 'fetch', (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  const pending = repository.loadRiskCollection({ ...options, signal: new AbortController().signal });
  t.mock.timers.tick(5000);
  await assert.rejects(pending);
  assert.equal(calls.mock.callCount(), 1);
});

test('CAN-01 público no carga bundled ni acepta demo servido como replay', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async url => Response.json(url.endsWith('/risk/current')
    ? liveDescriptor(liveLayer(real)) : buildFixture('flood', 24)));
  await assert.rejects(repository.loadRiskCollection({ ...options, mode: 'bundled', signal: new AbortController().signal }));
  assert.equal(calls.mock.callCount(), 0);
  await assert.rejects(repository.loadRiskCollection({ ...options, signal: new AbortController().signal }), /no corresponde/);
  assert.equal(calls.mock.callCount(), 2);
});

test('CAN-03 lecturas y envíos demo manipulados se bloquean antes de llamar al servidor', async t => {
  const previous = process.env.EXPO_PUBLIC_VIGIA_CHANNEL;
  process.env.EXPO_PUBLIC_VIGIA_CHANNEL = 'publico';
  t.after(() => { if (previous === undefined) delete process.env.EXPO_PUBLIC_VIGIA_CHANNEL; else process.env.EXPO_PUBLIC_VIGIA_CHANNEL = previous; });
  const calls = t.mock.method(globalThis, 'fetch', async () => { throw new Error('no debe llamarse'); });
  await assert.rejects(repository.loadReports(options.apiUrl, 'demonstration', territory, new AbortController().signal));
  await assert.rejects(repository.sendReport(options.apiUrl, { data_mode: 'demonstration' }, new AbortController().signal));
  assert.equal(calls.mock.callCount(), 0);
});

test('DAT-01 reconstrucción real conserva su referencia e índices y no anuncia próximas horas actuales', async t => {
  t.mock.method(globalThis, 'fetch', async url => Response.json(url.includes('latest-replay')
    ? { risk_cells_path: `/api/v1/replays/${catalog.basin_run}/risk-cells` } : real));
  const result = await repository.loadRiskCollection({ ...options, channel: 'interno', executionMode: 'historical_replay', signal: new AbortController().signal });
  assert.deepEqual(result.data, real);
  assert.equal(result.source, 'replay');
  assert.equal(horizonText(result.data), '24 horas del registro consultado');
  assert.doesNotMatch(horizonText(result.data), /[Pp]róximas|[Hh]oy/);
});

test('DAT-03 vencimiento exacto y reloj no rejuvenecen al consultar', () => {
  const fixture = buildFixture('flood', 24), cell = fixture.features.find(c => c.properties.level !== 'unknown');
  assert.equal(viewLevel(cell, cell.properties.valid_until), 'unknown');
  assert.notEqual(viewLevel(cell, new Date(Date.parse(cell.properties.valid_until) - 1).toISOString()), 'unknown');
  assert.equal(dataAge('2026-12-10T04:59:00Z', '2026-12-10T05:01:00Z'), 'Calculado hace 2 min');
  assert.equal(dataAge(null, '2026-12-10T05:01:00Z'), 'Fecha no disponible');
  assert.match(dataAge('2026-12-10T05:01:00Z', '2026-12-10T04:59:00Z'), /posterior/);
});
