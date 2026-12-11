import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { geographicReference, relativePosition, zoneCenter, zoneLabel } from '../apps/mobile/src/domain/zone-reference.ts';
const reference = JSON.parse(await readFile(new URL('../data/territory/references/alluriquin.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(await readFile(new URL('../data/territory/prevention-zones.json', import.meta.url), 'utf8'));
const data = JSON.parse(await readFile(new URL('../' + catalog.source, import.meta.url), 'utf8'));
test('Reference is a cached, traceable OSM settlement point, not the exploratory weather anchor', async () => {
  const raw = await readFile(new URL('../data/territory/references/alluriquin.osm.json', import.meta.url));
  assert.equal(createHash('sha256').update(raw).digest('hex'), reference.raw_sha256);
  const point = JSON.parse(raw).elements[0];
  assert.equal(point.id, reference.osm_id); assert.equal(point.version, reference.osm_version);
  assert.equal(point.tags.place, 'village'); assert.equal(reference.latitude, point.lat);
  assert.equal(reference.longitude, point.lon); assert.match(point.tags.name, /Alluriqu/);
});
test('Great-circle distance and compass point run from reference to zone, not backwards', () => {
  for (const [point, expected] of [[{ latitude: 1, longitude: 0 }, 'norte'], [{ latitude: 0, longitude: 1 }, 'este'],
    [{ latitude: -1, longitude: 0 }, 'sur'], [{ latitude: 0, longitude: -1 }, 'oeste']]) {
    const result = relativePosition(point, { latitude: 0, longitude: 0 });
    assert.equal(result.direction, expected); assert.ok(Math.abs(result.distanceKm - 111.195) < 0.01);
  }
});
test('Zone numbers remain stable after reordering and when a layer omits other cells', () => {
  assert.equal(catalog.zones.length, 78); assert.equal(new Set(catalog.zones.map(z => z.id)).size, 78);
  for (const z of catalog.zones) {
    assert.equal(zoneLabel(z, data), 'Zona ' + z.number);
    assert.equal(zoneLabel(z, { ...data, features: [...data.features].reverse() }), 'Zona ' + z.number);
    assert.equal(zoneLabel(z, { ...data, features: data.features.filter(f => f.id === z.id) }), 'Zona ' + z.number);
  }
});
test('References use approximate zone geometry without inventing neighborhoods or precise routes', () => {
  for (const cell of data.features) {
    assert.ok(zoneCenter(cell)); assert.match(geographicReference(cell), /Alluriquín/);
    assert.doesNotMatch(geographicReference(cell), /NaN|Infinity|carretera|barrio/);
  }
  assert.equal(geographicReference({ geometry: { type: 'Polygon', coordinates: [] } }), 'Referencia geográfica no disponible');
  assert.equal(zoneLabel({ id: 'unknown-zone' }), 'Zona del río Damas');
});
