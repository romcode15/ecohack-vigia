import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { FIXTURE_DIR, FIXTURE_NAMES } from './generate-fixtures.mjs';
import { validateRiskCells } from '../lib/validate-risk-cells.mjs';

const files = (await readdir(FIXTURE_DIR)).filter(name => name.endsWith('.demo.geojson')).sort();
const expected = FIXTURE_NAMES.map(name => name + '.demo.geojson').sort();
if (JSON.stringify(files) !== JSON.stringify(expected)) {
  throw new Error('Se esperan exactamente los cuatro archivos de amenaza y horizonte.');
}
for (const name of files) {
  const document = JSON.parse(await readFile(resolve(FIXTURE_DIR, name), 'utf8'));
  validateRiskCells(document);
  if (document.metadata.execution_mode !== 'demo') throw new Error('Ejemplo sin marca demo: ' + name);
  if (name !== document.metadata.hazard + '-' + document.metadata.horizon_hours + 'h.demo.geojson') {
    throw new Error('El nombre del archivo contradice su contenido: ' + name);
  }
  process.stdout.write('OK ' + name + ' (' + document.features.length + ' celdas)\n');
}
