import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { rainfallWindow } from '../lib/rainfall-windows.mjs';

const base = new URL('../data/evidence/open-meteo/2026-12-06T22-40-41-364Z/', import.meta.url);
const summary = JSON.parse(await readFile(new URL('summary.json', base), 'utf8'));
const HOUR = 3_600_000;
for (const result of summary.results) {
  const raw = await readFile(new URL(result.id + '.response.txt', base), 'utf8');
  assert.equal(createHash('sha256').update(raw).digest('hex'), result.sha256);
  assert.equal(result.status, 200);
  const body = JSON.parse(raw);
  assert.ok(result.windows, 'La captura debe incluir ventanas comprobadas.');
  const reference = Date.parse(result.windows.reference_time);
  for (const [name, expected] of Object.entries(result.windows)) {
    if (name === 'reference_time') continue;
    const [, kind, hours] = /^(antecedent|forecast)_(6|24|72)h$/.exec(name);
    const start = kind === 'antecedent' ? reference - Number(hours) * HOUR : reference;
    const end = kind === 'forecast' ? reference + Number(hours) * HOUR : reference;
    const actual = rainfallWindow(body, new Date(start).toISOString(), new Date(end).toISOString());
    assert.deepEqual(actual, expected);
    assert.equal(actual.status, 'complete');
  }
  process.stdout.write('OK evidencia guardada: ' + result.id + ' (hash y ventanas)\n');
}
const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('data/pilot/reproducible-inputs.json', root), 'utf8'));
async function readJson(url) {
  return JSON.parse(await readFile(url, 'utf8'));
}
async function checkHash(url, expected) {
  assert.match(expected, /^[a-f0-9]{64}$/);
  const bytes = await readFile(url);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, url.pathname);
}
for (const kind of ['basin', 'historical']) {
  const folder = new URL(catalog[kind + '_capture'] + '/', root);
  const capture = await readJson(new URL('capture.json', folder));
  assert.equal(capture.batches.length, kind === 'basin' ? 4 : 8);
  for (const batch of capture.batches) {
    await checkHash(new URL(batch.file, folder), batch.sha256);
  }
  const run = new URL('data/evidence/preventive/' + catalog[kind + '_run'] + '/', root);
  const manifest = await readJson(new URL('manifest.json', run));
  assert.equal(manifest.run, catalog[kind + '_run']);
  assert.equal(Object.keys(manifest.files).length, 9);
  for (const [file, hash] of Object.entries(manifest.files)) {
    await checkHash(new URL(file, run), hash);
  }
  await checkHash(new URL('inputs.json', folder), manifest.input_sha256);
  await checkHash(new URL('design.json', run), manifest.design_sha256);
  if (kind === 'historical') {
    const protocolUrl = new URL(catalog.historical_protocol, root);
    await checkHash(protocolUrl, capture.protocol_sha256);
    const protocol = await readJson(protocolUrl);
    await checkHash(new URL(protocol.design_path, root), protocol.design_sha256);
    assert.equal(manifest.design_sha256, protocol.design_sha256);
  }
  process.stdout.write('OK referencia ' + kind + ': originales, entradas y cuatro capas (SHA-256)\n');
}
const territory = new URL('data/territory/', root);
for (const [file, hash] of Object.entries(await readJson(new URL('manifest.json', territory)))) {
  await checkHash(new URL(file, territory), hash);
}
process.stdout.write('OK territorio: límite OSM, procedencia y zonas de reporte (SHA-256)\n');
process.stdout.write('Comprobación de integridad y ventanas; no valida exactitud meteorológica ni amenaza.\n');
