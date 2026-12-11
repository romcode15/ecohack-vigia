import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Un archivo guardado con la codificación equivocada cambia letras como "í" o "©" por "?" o "�".
// Revisa los textos que la app muestra al público (atribución y avisos del territorio).
const damaged = /[�]|\p{L}\?\p{L}|(^|\s)\?(\s|$)/u;
const files = ['province.source.json', 'province.geojson', 'report-zones.geojson', 'prevention-zones.json', 'references/alluriquin.json'];

function texts(value, path = '') {
  if (typeof value === 'string') return /^https?:\/\//.test(value) ? [] : [[path, value]];
  if (Array.isArray(value)) return value.length && typeof value[0] === 'number' ? [] : value.flatMap((v, i) => texts(v, `${path}[${i}]`));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => k === 'coordinates' ? [] : texts(v, `${path}.${k}`));
  return [];
}

for (const file of files) {
  test(`Los textos del territorio no tienen caracteres dañados: ${file}`, async () => {
    const data = JSON.parse(await readFile(new URL('../data/territory/' + file, import.meta.url), 'utf8'));
    for (const [path, text] of texts(data)) assert.doesNotMatch(text, damaged, `${file}${path}: ${text}`);
  });
}

test('La atribución de OpenStreetMap usa el símbolo ©', async () => {
  const source = JSON.parse(await readFile(new URL('../data/territory/province.source.json', import.meta.url), 'utf8'));
  assert.equal(source.attribution, '© OpenStreetMap contributors');
  assert.match(source.notice, /^Límite OSM/);
});
