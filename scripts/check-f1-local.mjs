/** Read-only acceptance of a running F1 API. No report writes or weather captures. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { mobileRepository } from './load-mobile-repository.mjs';

const { values } = parseArgs({ options: { 'api-url': { type: 'string', default: 'http://127.0.0.1:8000' } } });
const repository = await mobileRepository();
const base = repository.normalizeApiUrl(values['api-url']);
const get = async path => {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(20_000) });
  assert.equal(response.status, 200, 'La API no tiene publicación operativa vigente: ' + path);
  return response;
};
const current = await (await get('/api/v1/risk/current')).json();
assert.equal(current.execution_mode, 'operational');
assert.match(current.run, /^[0-9]{8}T[0-9]{12}Z$/);
assert.equal(current.risk_cells_path, `/api/v1/publications/${current.run}/risk-cells`);
assert.equal(current.layers.length, 4);
assert.equal(new Set(current.layers.map(layer => `${layer.hazard}:${layer.horizon_hours}`)).size, 4);
const layers = [];
for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
  const layer = current.layers.find(item => item.hazard === hazard && item.horizon_hours === horizon);
  assert.ok(layer);
  const response = await get(current.risk_cells_path + `?hazard=${hazard}&horizon_hours=${horizon}`);
  const raw = await response.text();
  assert.equal(createHash('sha256').update(raw).digest('hex'), layer.sha256);
  assert.equal(response.headers.get('x-vigia-execution-mode'), 'operational');
  const direct = JSON.parse(raw);
  assert.equal(direct.metadata.run_id, `${current.run}-${hazard}-${horizon}h`);
  const mobile = await repository.loadRiskCollection({ mode: 'api', apiUrl: base, hazard, horizon,
    channel: 'publico', signal: AbortSignal.timeout(20_000) });
  assert.equal(mobile.source, 'operational');
  assert.equal(mobile.data.metadata.sources.find(source => source.nature === 'live_model_series').issued_at, null);
  layers.push({ hazard, horizon, sha256: layer.sha256, cells: direct.features.length,
    mobile_run: mobile.data.metadata.run_id });
}
const ready = await (await get('/ready')).json();
assert.equal(ready.ready_for, 'operational_prevention');
const result = { checked_at: new Date().toISOString(), publication: current, layers,
  notice: 'HTTP y repositorio móvil comprobados. No acredita precisión predictiva, teléfonos físicos ni servicios cloud.' };
const folder = new URL('../tmp/f1-local/', import.meta.url);
await mkdir(folder, { recursive: true });
const file = new URL(new Date().toISOString().replace(/[:.]/g, '-') + '.json', folder);
await writeFile(file, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ status: 'passed', run: current.run, layers: layers.length, record: file.pathname }));
