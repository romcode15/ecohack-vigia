/** Aceptación HTTP local: dos clientes, servidor reiniciado y repositorio móvil real. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { mobileRepository } from './load-mobile-repository.mjs';

const root = new URL('../', import.meta.url);
process.loadEnvFile(fileURLToPath(new URL('apps/api/.env.local', root)));
if (!process.env.VIGIA_DATABASE_URL) throw new Error('Primero prepara PostgreSQL local.');
const listener = createServer();
await new Promise((accept, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', accept); });
const port = listener.address().port;
await new Promise(accept => listener.close(accept));
const base = 'http://127.0.0.1:' + port;
const repository = await mobileRepository();
const territory = JSON.parse(await readFile(new URL('data/territory/report-zones.geojson', root), 'utf8'));
const python = fileURLToPath(new URL(process.platform === 'win32' ? 'apps/api/.venv/Scripts/python.exe' : 'apps/api/.venv/bin/python', root));
let child;
async function start() {
  child = spawn(python, ['-m', 'vigia_api.cli', 'serve', '--host', '127.0.0.1', '--port', String(port)], {
    cwd: fileURLToPath(root), env: { ...process.env, VIGIA_RISK_MODE: 'operational' },
    windowsHide: true, stdio: 'ignore',
  });
  child.on('error', () => {});
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('El servidor local no arrancó. Revisa migraciones y PostgreSQL.');
    try { if ((await fetch(base + '/health')).ok) return; } catch {}
    await new Promise(accept => setTimeout(accept, 100));
  }
  throw new Error('El servidor local no respondió.');
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  await new Promise(accept => { child.once('exit', accept); child.kill(); });
}
const signal = () => AbortSignal.timeout(20_000);
try {
  await start();
  const layers = [];
  for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
    const result = await repository.loadRiskCollection({ mode: 'api', apiUrl: base, hazard, horizon, signal: signal() });
    assert.equal(result.source, 'operational');
    assert.equal(result.data.features.length, 78);
    layers.push({ hazard, horizon, reference: result.data.metadata.reference_time });
  }
  const payload = { hazard: 'road', description: 'DEMOSTRACIÓN: aceptación H09 local, no es un incidente real.',
    cell_id: territory.features[0].id, reported_at: new Date().toISOString(), data_mode: 'demonstration', submission_key: randomUUID() };
  const first = await repository.sendReport(base, payload, signal());
  assert.deepEqual(await repository.sendReport(base, payload, signal()), first);
  await stop();
  await assert.rejects(repository.loadReports(base, 'demonstration', territory, signal()));
  await start();
  const demo = await repository.loadReports(base, 'demonstration', territory, signal());
  const real = await repository.loadReports(base, 'real', territory, signal());
  assert.equal(demo.reports.filter(row => row.report_id === first.report_id).length, 1);
  assert.ok(!real.reports.some(row => row.report_id === first.report_id));
  assert.ok(!Object.hasOwn(demo.reports.find(row => row.report_id === first.report_id), 'description'));
  const evidence = { checked_at: new Date().toISOString(), purpose: 'H09 local: PostgreSQL, objetos locales y repositorio móvil real.',
    scope: 'Clientes HTTP simulados; no teléfonos físicos, Supabase ni API HTTPS.', layers,
    assertions: { four_real_source_layers: true, report_idempotency: true, persisted_after_restart: true,
      modes_separated: true, private_description_excluded: true, outage_and_recovery: true }, report_mode: 'demonstration' };
  const folder = new URL('data/evidence/local-integration/', root);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('h09-' + evidence.checked_at.replace(/[:.]/g, '-') + '.json', folder), JSON.stringify(evidence, null, 2) + '\n');
  console.log('OK H09 local: cuatro capas, reporte sin duplicados, persistencia tras reinicio, modos separados y recuperación.');
} finally { await stop(); }
