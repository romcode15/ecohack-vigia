import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { validateRiskCells } from '../lib/validate-risk-cells.mjs';

const generated = new URL('../apps/mobile/src/generated/', import.meta.url);
await mkdir(generated, { recursive: true });
const place = JSON.parse(await readFile(new URL('../data/territory/references/alluriquin.json', import.meta.url), 'utf8'));
const zones = JSON.parse(await readFile(new URL('../data/territory/prevention-zones.json', import.meta.url), 'utf8'));
await writeFile(new URL('zone-references.ts', generated),
  '// Derived from the cached OSM reference and stable prevention-zone catalog. No runtime geocoding.\n'
  + 'export const referencePlace = ' + JSON.stringify(place) + ';\n'
  + 'export const preventionZones = ' + JSON.stringify(zones.zones) + ';\n');
const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url), 'utf8'));
await writeFile(new URL('report-territory.ts', generated),
  '// Generado desde data/territory/report-zones.geojson. No editar.\n'
  + 'export const reportingTerritory: unknown = ' + JSON.stringify(territory) + ';\n');
const records = {};
const channel = process.env.EXPO_PUBLIC_VIGIA_PUBLIC_MODE === 'true' ? 'publico' : process.env.EXPO_PUBLIC_VIGIA_CHANNEL || 'interno';
if (!['interno', 'publico'].includes(channel)) throw new Error('Canal de empaquetado no válido.');
const hashes = {};
for (const hazard of ['flood', 'landslide']) {
  for (const horizon of [6, 24]) {
    const name = hazard + '-' + horizon + 'h.demo.geojson';
    const raw = await readFile(new URL('../fixtures/risk-cells/' + name, import.meta.url), 'utf8');
    const collection = validateRiskCells(JSON.parse(raw));
    if (collection.metadata.execution_mode !== 'demo') throw new Error('Solo se empaquetan ejemplos demo.');
    if (channel === 'interno') records[hazard + ':' + horizon] = collection;
    hashes[name] = createHash('sha256').update(raw).digest('hex');
  }
}
await writeFile(new URL('risk-fixtures.ts', generated),
  '// Generado desde fixtures/risk-cells. No editar.\n'
  + 'export const bundledFixtures: Record<string, unknown> = '
  + JSON.stringify(records, null, 2) + ';\n');
await writeFile(new URL('fixtures-manifest.json', generated), JSON.stringify(hashes, null, 2) + '\n');

const leaflet = new URL('../apps/mobile/node_modules/leaflet/', import.meta.url);
const [js, css, license] = await Promise.all([
  readFile(new URL('dist/leaflet.js', leaflet), 'utf8'),
  readFile(new URL('dist/leaflet.css', leaflet), 'utf8'),
  readFile(new URL('LICENSE', leaflet), 'utf8'),
]);
await writeFile(new URL('leaflet-assets.ts', generated),
  '// Generado desde Leaflet 1.9.4; licencia en LEAFLET-LICENSE.txt.\n'
  + 'export const leafletJs = ' + JSON.stringify(js) + ';\n'
  + 'export const leafletCss = ' + JSON.stringify(css) + ';\n');
await writeFile(new URL('LEAFLET-LICENSE.txt', generated), license);
// Real same-origin URLs retain a valid Referer inside the sandboxed web maps.
// Opaque srcdoc documents suppress it and can be blocked by tile providers.
// Node 22.8 (the existing mobile minimum) needs its explicit TS-loader flag.
await new Promise((done, reject) => {
  const child = spawn(process.execPath, ['--experimental-strip-types', fileURLToPath(new URL('./generate-map-pages.mjs', import.meta.url))],
    { stdio: 'inherit', windowsHide: true });
  child.on('error', () => reject(new Error('Could not generate static map pages.')));
  child.on('exit', code => code === 0 ? done() : reject(new Error('Static map generation failed.')));
});
process.stdout.write('Ejemplos validados y recursos Leaflet locales: ' + fileURLToPath(generated) + '\n');
