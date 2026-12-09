import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from '../apps/mobile/node_modules/typescript/lib/typescript.js';
import { buildFixture } from '../scripts/generate-fixtures.mjs';

// Exercise the production repository with a controlled fixture module and mocked transport.
// Transpilation resolves the Expo-only generated import without changing the app's bundler.
const fixtures = Object.fromEntries(['flood', 'landslide'].flatMap(hazard =>
  [6, 24].map(horizon => [hazard + ':' + horizon, buildFixture(hazard, horizon)])));
const fixtureModule = 'data:text/javascript,' + encodeURIComponent(
  'export const bundledFixtures = ' + JSON.stringify(fixtures));
const source = (await readFile(new URL('../apps/mobile/src/services/risk-repository.ts', import.meta.url), 'utf8'))
  .replace("'../generated/risk-fixtures'", JSON.stringify(fixtureModule))
  .replace("'../domain/risk.ts'", JSON.stringify(new URL('../apps/mobile/src/domain/risk.ts', import.meta.url).href));
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { loadRiskCollection } = await import('data:text/javascript,' + encodeURIComponent(compiled));
const options = { mode: 'api', apiUrl: 'http://example.test:8000', hazard: 'flood', horizon: 24 };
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
