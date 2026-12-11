import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { mobileRepository } from './load-mobile-repository.mjs';

const root = new URL('../', import.meta.url);
const client = await mobileRepository();
const territory = JSON.parse(await readFile(new URL('data/territory/report-zones.geojson', root), 'utf8'));
const catalog = JSON.parse(await readFile(new URL('data/pilot/reproducible-inputs.json', root), 'utf8'));
const inputs = JSON.parse(await readFile(new URL(catalog.basin_capture + '/inputs.json', root), 'utf8'));
async function portAvailable(port) {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const selected = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return selected;
}
await portAvailable(8001); // Production local fallback uses this port. Never stop an existing service.
const port = await portAvailable(0);
const main = 'http://127.0.0.1:' + port;
const demo = 'http://127.0.0.1:8001';
const folder = new URL('tmp/local-v1-' + Date.now() + '/', root);
await mkdir(folder, { recursive: true });
const python = fileURLToPath(new URL(process.platform === 'win32' ? 'apps/api/.venv/Scripts/python.exe' : 'apps/api/.venv/bin/python', root));
const children = [];
async function start(mode, port) {
  const process = spawn(python, [fileURLToPath(new URL('scripts/serve-v1-check.py', root)),
    '--mode', mode, '--port', String(port), '--database', fileURLToPath(new URL(mode + '.sqlite3', folder))],
    { cwd: fileURLToPath(root), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(process);
  let error = '';
  process.stderr.on('data', chunk => { error = (error + chunk).slice(-2000); });
  process.on('error', caught => { error = caught.message; });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (process.exitCode !== null) throw new Error('Integration server failed: ' + error);
    try { if ((await fetch('http://127.0.0.1:' + port + '/health')).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Integration server did not start: ' + error);
}
const signal = () => AbortSignal.timeout(20_000);
try {
  await Promise.all([start('operational', port), start('demo', 8001)]);
  const combinations = [];
  for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
    const result = await client.loadRiskCollection({ mode: 'api', apiUrl: main, hazard, horizon, executionMode: 'historical_replay', signal: signal() });
    assert.equal(result.source, 'replay');
    assert.equal(result.data.features.length, 78);
    combinations.push({ hazard, horizon, cells: result.data.features.length });
  }
  const unavailable = await portAvailable(0);
  const fallback = await client.loadRiskCollection({ mode: 'api', apiUrl: 'http://127.0.0.1:' + unavailable,
    hazard: 'flood', horizon: 24, signal: signal() });
  assert.equal(fallback.source, 'demo-server');
  const zone = territory.features.find(z => z.id === '8766d3684ffffff') || territory.features[0];
  const report = { hazard: 'road', description: 'Prueba de integración local. No representa un incidente.',
    cell_id: zone.id, reported_at: inputs.reference_time };
  const demoReceipt = await client.sendReport(main, { ...report, data_mode: 'demonstration' }, signal());
  // Isolated temporary database: the real flag is exercised only as a segregation test.
  const realReceipt = await client.sendReport(main, { ...report, data_mode: 'real' }, signal());
  for (const [mode, receipt] of [['real', realReceipt], ['demonstration', demoReceipt]]) {
    const page = await client.loadReports(main, mode, territory, signal());
    assert.deepEqual(page.reports.map(r => r.report_id), [receipt.report_id]);
    assert.ok(!Object.hasOwn(page.reports[0], 'description'));
  }
  await assert.rejects(client.sendReport(demo, { ...report, data_mode: 'real' }, signal()));
  const alerts = await client.loadActiveAlerts(main, signal());
  assert.equal(alerts.emissionStatus, 'not_enabled');
  const evidence = { checked_at: new Date().toISOString(), purpose: 'Integración HTTP local con repositorio móvil de producción.',
    test_clock: inputs.reference_time, reference_catalog: 'data/pilot/reproducible-inputs.json',
    scope: 'Saved real layers, isolated test databases; no live forecast or physical device certification.',
    combinations, assertions: { layers_parsed: 4, fallback_labeled_demo: true, report_modes_isolated: true,
      report_receipts_and_map_metadata: true, demo_rejects_real: true, private_description_not_republished: true,
      alert_emission_explicitly_disabled: true } };
  const evidenceDir = new URL('data/evidence/local-integration/', root);
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(new URL(evidence.checked_at.replace(/[:.]/g, '-') + '.json', evidenceDir), JSON.stringify(evidence, null, 2) + '\n');
  console.log('OK integración local v1: cuatro capas, respaldo, recepción y consulta de reportes separados y estado de avisos.');
} finally {
  await Promise.all(children.map(child => new Promise(resolve => {
    if (child.exitCode !== null || !child.pid) return resolve();
    child.once('exit', resolve); child.kill();
  })));
}
