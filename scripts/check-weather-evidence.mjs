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
process.stdout.write('Comprobación de captura histórica; no valida exactitud meteorológica ni amenaza.\n');
