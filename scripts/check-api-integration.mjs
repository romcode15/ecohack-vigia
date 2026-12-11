import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { validateRiskCells } from '../lib/validate-risk-cells.mjs';
import { rainfallWindow } from '../lib/rainfall-windows.mjs';
import { parseRiskCollection } from '../apps/mobile/src/domain/risk.ts';

const bases = process.argv.slice(2);
if (!bases.length) bases.push('http://127.0.0.1:8000');
const results = [];
for (const value of bases) {
  const base = new URL(value);
  assert.ok(['http:', 'https:'].includes(base.protocol) && !base.username && !base.password);
  const request = path => fetch(new URL(path, base), { signal: AbortSignal.timeout(10_000) });
  const healthResponse = await request('/health');
  assert.equal(healthResponse.status, 200);
  const health = await healthResponse.json();
  assert.equal(health.service, 'vigia-fastapi');
  const combinations = [];
  for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
    const response = await request('/api/v1/risk-cells?hazard=' + hazard + '&horizon_hours=' + horizon);
    const body = await response.json();
    if (health.risk_mode === 'demo' || response.status === 200) {
      assert.equal(response.status, 200);
      assert.equal(body.metadata.execution_mode, health.risk_mode);
      validateRiskCells(body, health.risk_mode === 'operational' ? { asOf: new Date().toISOString() } : {});
      parseRiskCollection(body, { hazard, horizon });
      assert.equal(response.headers.get('content-type'), 'application/geo+json');
    } else {
      assert.equal(response.status, 503);
      assert.ok(['risk_not_ready', 'risk_snapshot_unusable'].includes(body.detail.code));
    }
    combinations.push({ hazard, horizon_hours: horizon, http_status: response.status });
  }
  const weatherResponse = await request('/api/v1/weather/points/alluriquin-anchor/latest');
  let weather = null;
  if (weatherResponse.status === 200) {
    const capture = await weatherResponse.json();
    const rawResponse = await request('/api/v1/weather/captures/' + capture.capture_id + '/raw');
    assert.equal(rawResponse.status, 200);
    const raw = Buffer.from(await rawResponse.arrayBuffer());
    assert.equal(createHash('sha256').update(raw).digest('hex'), capture.source.sha256);
    const body = JSON.parse(raw.toString('utf8'));
    for (const window of Object.values(capture.windows)) {
      assert.deepEqual(rainfallWindow(body, window.period_start, window.period_end), window);
    }
    weather = { capture_id: capture.capture_id, raw_hash_verified: true,
      windows_match_javascript: true, nature: capture.source.nature,
      freshness: capture.freshness.status };
  } else assert.equal(weatherResponse.status, 404);
  const openapi = await request('/openapi.json');
  assert.equal(openapi.status, 200);
  const duplicate = await request('/api/v1/risk-cells?hazard=flood&horizon_hours=24&horizon_hours=6');
  assert.equal(duplicate.status, 400);
  results.push({ base_url: base.toString(), health, combinations, weather,
    openapi_http_status: openapi.status, duplicate_query_http_status: duplicate.status });
}
const report = { checked_at: new Date().toISOString(),
  purpose: 'Prueba HTTP local, contrato del cliente y paridad de ventanas; no evalúa amenaza.', results };
const folder = new URL('../data/evidence/backend-api/', import.meta.url);
await mkdir(folder, { recursive: true });
const name = report.checked_at.replace(/[:.]/g, '-') + '.json';
await writeFile(new URL(name, folder), JSON.stringify(report, null, 2) + '\n');
process.stdout.write('OK integración HTTP: ' + results.length + ' modos; evidencia ' + name + '\n');
