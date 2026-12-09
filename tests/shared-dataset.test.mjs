import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addContribution, DATASET, inspectContribution, rebuildDataset, sha } from '../lib/shared-dataset.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = '20261209T011036980836Z';
const capture = 'data/evidence/basin-weather/20261209T010843086422Z';
function fixture() {
  mkdirSync(resolve(root, 'tmp'), { recursive: true });
  const temp = mkdtempSync(resolve(root, 'tmp/shared-dataset-'));
  const entry = inspectContribution(root, run, capture).contribution;
  for (const path of Object.keys(entry.files)) {
    mkdirSync(dirname(resolve(temp, path)), { recursive: true });
    copyFileSync(resolve(root, path), resolve(temp, path));
  }
  return temp;
}
function alias(temp) {
  const newRun = '20261209T161144850413Z';
  const original = resolve(temp, 'data/evidence/preventive', run);
  const target = resolve(temp, 'data/evidence/preventive', newRun);
  mkdirSync(target, { recursive: true });
  const manifest = JSON.parse(readFileSync(resolve(original, 'manifest.json'), 'utf8'));
  for (const name of Object.keys(manifest.files)) {
    let raw = readFileSync(resolve(original, name));
    if (name.endsWith('.geojson')) {
      const doc = JSON.parse(raw);
      doc.metadata.run_id = doc.metadata.run_id.replace(run, newRun);
      doc.metadata.generated_at = '2026-12-09T16:11:44.850Z';
      for (const f of doc.features) {
        if (f.properties.calculated_at !== null) f.properties.calculated_at = doc.metadata.generated_at;
      }
      raw = Buffer.from(JSON.stringify(doc));
    }
    writeFileSync(resolve(target, name), raw);
    manifest.files[name] = sha(raw);
  }
  manifest.run = newRun;
  writeFileSync(resolve(target, 'manifest.json'), JSON.stringify(manifest));
  return newRun;
}

test('Repetir el mismo aporte es idempotente; otra ejecución idéntica conserva filas únicas', () => {
  const temp = fixture();
  const first = addContribution(temp, run, capture);
  const data = readFileSync(resolve(temp, DATASET, 'risk-cells.jsonl'));
  assert.equal(first.counts.risk_rows, 312);
  assert.equal(addContribution(temp, run, capture).version, first.version);
  const second = addContribution(temp, alias(temp), capture);
  assert.equal(second.counts.contributions, 2);
  assert.equal(second.counts.unique_samples, 1);
  assert.equal(second.counts.repeated_executions, 1);
  assert.equal(second.counts.rainfall_rows, first.counts.rainfall_rows);
  assert.deepEqual(readFileSync(resolve(temp, DATASET, 'risk-cells.jsonl')), data);
  rebuildDataset(temp, true);
});

test('Un original modificado impide aportar y comprobar sin alterar el dataset previo', () => {
  const temp = fixture();
  addContribution(temp, run, capture);
  const path = resolve(temp, DATASET, 'index.json');
  const before = readFileSync(path);
  writeFileSync(resolve(temp, capture, 'batch-0.json'), '{}');
  assert.throws(() => addContribution(temp, run, capture), /Hash incorrecto/);
  assert.throws(() => rebuildDataset(temp, true), /Hash incorrecto/);
  assert.deepEqual(readFileSync(path), before);
});

test('No se acepta una captura sin sus respuestas originales', () => {
  const temp = fixture();
  unlinkSync(resolve(temp, capture, 'batch-0.json'));
  assert.throws(() => addContribution(temp, run, capture), /ENOENT/);
});

test('Modificar una tabla derivada se detecta y el rebuild la recupera', () => {
  const temp = fixture();
  const first = addContribution(temp, run, capture);
  writeFileSync(resolve(temp, DATASET, 'risk-cells.jsonl'), '{}\n');
  assert.throws(() => rebuildDataset(temp, true), /desactualizado/);
  assert.equal(rebuildDataset(temp).version, first.version);
  rebuildDataset(temp, true);
});

test('No se aceptan rutas ajenas al conjunto meteorológico público', () => {
  assert.throws(() => inspectContribution(root, run, 'apps/api/.env.local'), /no admitida/);
  assert.throws(() => inspectContribution(root, '../otro', capture), /ID de ejecución/);
});
