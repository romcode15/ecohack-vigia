import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mobileRepository } from '../scripts/load-mobile-repository.mjs';
import { buildFixture } from '../scripts/generate-fixtures.mjs';
import { viewLevel } from '../apps/mobile/src/domain/risk.ts';
import { liveLayer, liveDescriptor } from './helpers/live-model.mjs';

// Exercise the production repository with a controlled fixture module and mocked transport.
// Transpilation resolves the Expo-only generated import without changing the app's bundler.
const fixtures = Object.fromEntries(['flood', 'landslide'].flatMap(hazard =>
  [6, 24].map(horizon => [hazard + ':' + horizon, buildFixture(hazard, horizon)])));
const { loadRiskCollection, loadReports, sendReport } = await mobileRepository();
const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url), 'utf8'));
const options = { mode: 'api', apiUrl: 'http://example.test:8000', hazard: 'flood', horizon: 24, executionMode: 'historical_replay' };
const reply = () => Response.json(fixtures['flood:24']);
const flush = () => new Promise(resolve => setImmediate(resolve));
function pending(signal) {
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

test('Un servidor silencioso deja pasar al respaldo tras cinco segundos', { timeout: 2000 }, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const urls = [];
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    urls.push(url);
    return url.includes(':8001/') ? Promise.resolve(reply()) : pending(signal);
  });
  const controller = new AbortController();
  const job = loadRiskCollection({ ...options, signal: controller.signal });
  t.mock.timers.tick(5000);
  const result = await job;
  assert.equal(result.source, 'demo-server');
  assert.match(result.fallbackReason, /sin respuesta/);
  assert.equal(urls.length, 2);
  assert.equal(controller.signal.aborted, false);
});

test('El plazo también cubre un cuerpo JSON que nunca termina', { timeout: 2000 }, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    if (url.includes('latest-replay')) {
      return Response.json({ risk_cells_path: '/api/v1/replays/20261208T040127784726Z/risk-cells' });
    }
    if (url.includes(':8001/')) return reply();
    return { ok: true, json: () => pending(signal) };
  });
  const job = loadRiskCollection({ ...options, signal: new AbortController().signal });
  await flush();
  t.mock.timers.tick(5000);
  assert.equal((await job).source, 'demo-server');
});

test('Una consulta cancelada no inicia más peticiones', async t => {
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', (url, { signal }) => pending(signal));
  const job = loadRiskCollection({ ...options, signal: controller.signal });
  controller.abort();
  await assert.rejects(job, { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
  await assert.rejects(loadRiskCollection({ ...options, signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('Una respuesta JSON corrupta mantiene el error sin pasar al respaldo', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('{broken'));
  await assert.rejects(loadRiskCollection({ ...options, signal: new AbortController().signal }), SyntaxError);
  assert.equal(fetch.mock.callCount(), 1);
});

test('El envío conserva modo y zona sin enviar coordenadas ni usar el respaldo del mapa', async t => {
  const body = { hazard: 'road', description: 'Prueba', cell_id: territory.features[0].id,
    data_mode: 'demonstration', reported_at: '2026-12-08T18:00:00Z' };
  const calls = t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.equal(url, 'http://example.test:8000/api/v1/reports');
    assert.deepEqual(JSON.parse(request.body), body);
    return Response.json({ report_id: 'rep_' + 'a'.repeat(32), status: 'received', data_mode: body.data_mode }, { status: 201 });
  });
  assert.equal((await sendReport(options.apiUrl, body, new AbortController().signal)).data_mode, body.data_mode);
  assert.equal(calls.mock.callCount(), 1);
});

test('Un listado de otro modo se rechaza sin mezclarlo ni buscar otro servidor', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => Response.json({ reports: [],
    data_mode: 'demonstration', next_cursor: null, generated_at: '2026-12-08T18:00:00Z', review_available: false }));
  await assert.rejects(loadReports(options.apiUrl, 'real', territory, new AbortController().signal));
  assert.equal(calls.mock.callCount(), 1);
});

test('Sin red falla la consulta; al reconectar recupera el motor sin renovar la vigencia de la captura', async t => {
  const catalog = JSON.parse(await readFile(new URL('../data/pilot/reproducible-inputs.json', import.meta.url), 'utf8'));
  const data = JSON.parse(await readFile(new URL('../data/evidence/preventive/' + catalog.basin_run + '/flood-24h.geojson', import.meta.url), 'utf8'));
  let online = false;
  const calls = t.mock.method(globalThis, 'fetch', async url => {
    if (!online) throw new TypeError('Network request failed');
    return Response.json(url.includes('latest-replay')
      ? { risk_cells_path: '/api/v1/replays/' + catalog.basin_run + '/risk-cells' } : data);
  });
  await assert.rejects(loadRiskCollection({ ...options, signal: new AbortController().signal }), /tampoco respondió/);
  assert.equal(calls.mock.callCount(), 2);
  online = true;
  const result = await loadRiskCollection({ ...options, signal: new AbortController().signal });
  assert.equal(result.source, 'replay');
  assert.deepEqual(result.data, data);
  const cell = result.data.features.find(row => row.properties.level !== 'unknown');
  assert.ok(cell);
  const expiry = cell.properties.valid_until;
  assert.notEqual(viewLevel(cell, new Date(Date.parse(expiry) - 1).toISOString()), 'unknown');
  assert.equal(viewLevel(cell, expiry), 'unknown');
  assert.equal(cell.properties.valid_until, expiry);
  assert.equal(calls.mock.callCount(), 4);
});

test('Un envío sin conexión no confirma recepción ni se redirige; un reintento explícito sí recibe confirmación', async t => {
  const body = { hazard: 'flood', description: 'Prueba de desconexión', cell_id: territory.features[0].id,
    data_mode: 'demonstration', reported_at: '2026-12-08T18:00:00Z' };
  let online = false;
  const calls = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, options.apiUrl + '/api/v1/reports');
    if (!online) throw new TypeError('Network request failed');
    return Response.json({ report_id: 'rep_' + 'b'.repeat(32), status: 'received', data_mode: body.data_mode }, { status: 201 });
  });
  await assert.rejects(sendReport(options.apiUrl, body, new AbortController().signal), /No se pudo conectar/);
  assert.equal(calls.mock.callCount(), 1);
  online = true;
  const receipt = await sendReport(options.apiUrl, body, new AbortController().signal);
  assert.equal(receipt.status, 'received');
  assert.equal(receipt.data_mode, 'demonstration');
  assert.equal(calls.mock.callCount(), 2);
});
test('Una API HTTPS caída no se sustituye por un servidor ficticio', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => { calls.push(url); return Response.json({}, { status: 503 }); });
  await assert.rejects(loadRiskCollection({ ...options, apiUrl: 'https://api.example.test', signal: new AbortController().signal }), /No se sustituyeron/);
  assert.equal(calls.length, 1);
});

test('El recorrido normal fija una publicación operativa aunque cambie el puntero', async t => {
  const catalog = JSON.parse(await readFile(new URL('../data/pilot/reproducible-inputs.json', import.meta.url), 'utf8'));
  const historical = JSON.parse(await readFile(new URL(`../data/evidence/preventive/${catalog.basin_run}/flood-24h.geojson`, import.meta.url), 'utf8'));
  const live = liveLayer(historical), descriptor = liveDescriptor(live), urls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(url);
    return Response.json(url.endsWith('/risk/current') ? descriptor : live);
  });
  const result = await loadRiskCollection({ ...options, executionMode: 'operational', channel: 'publico', signal: new AbortController().signal });
  assert.equal(result.source, 'operational');
  assert.equal(urls.length, 2);
  assert.ok(urls[1].includes(descriptor.risk_cells_path));
  const other = structuredClone(live); other.metadata.run_id = '20991201T000000000000Z-flood-24h';
  t.mock.method(globalThis, 'fetch', async url => Response.json(url.endsWith('/risk/current') ? descriptor : other));
  await assert.rejects(loadRiskCollection({ ...options, executionMode: 'operational', signal: new AbortController().signal }), /no corresponde/);
});
