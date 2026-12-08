import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFixture } from '../scripts/generate-fixtures.mjs';
import { effectiveClock, parseRiskCollection, viewLevel } from '../apps/mobile/src/domain/risk.ts';
import { parseFavorites, upsertFavorite } from '../apps/mobile/src/domain/favorites.ts';
import { explainSelection } from '../apps/mobile/src/domain/assistant.ts';

const expected = { hazard: 'flood', horizon: 24 };
test('El cliente acepta las cuatro combinaciones publicadas', () => {
  for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
    const data = buildFixture(hazard, horizon);
    assert.equal(parseRiskCollection(data, { hazard, horizon }), data);
  }
});
test('Una respuesta de otra combinación no se muestra bajo el encabezado nuevo', () => {
  assert.throws(() => parseRiskCollection(buildFixture('flood', 6), expected), /contrato/);
  assert.throws(() => parseRiskCollection(buildFixture('landslide', 24), expected), /contrato/);
});
test('El cliente rechaza índice cero en gris y límites esenciales sin resolver', () => {
  const data = buildFixture('flood', 24);
  data.features[3].properties.index = 0;
  assert.throws(() => parseRiskCollection(data, expected), /contrato/);
  data.features[3].properties.index = null;
  data.features[5].properties.quality.reason_codes = ['essential_variable_missing'];
  assert.throws(() => parseRiskCollection(data, expected), /contrato/);
});
test('El vencimiento en el cliente coincide con el límite final exclusivo', () => {
  const data = buildFixture('flood', 24);
  assert.equal(viewLevel(data.features[2], '2026-12-06T12:59:59Z'), 'high');
  assert.equal(viewLevel(data.features[2], '2026-12-06T13:00:00Z'), 'unknown');
  assert.equal(viewLevel(data.features[4], data.metadata.reference_time), 'unknown');
  assert.equal(data.features[2].properties.level, 'high');
});
test('El reloj fijo solo corresponde a ejemplos íntegramente sintéticos', () => {
  const data = buildFixture('flood', 24);
  const now = '2026-12-07T12:00:00Z';
  assert.equal(effectiveClock(data, 'reference', now), data.metadata.reference_time);
  assert.equal(effectiveClock(data, 'current', now), now);
  data.metadata.sources[0].nature = 'terrain_model';
  assert.equal(effectiveClock(data, 'reference', now), now);
  for (const mode of ['operational', 'historical_replay']) {
    data.metadata.execution_mode = mode;
    assert.equal(effectiveClock(data, 'reference', now), now);
  }
});
test('Una explicación conserva su selección aunque luego cambien los datos', () => {
  const data = buildFixture('flood', 24);
  const answer = explainSelection(data, data.features[2], data.metadata.reference_time, 'status');
  const original = structuredClone(answer);
  data.features[2].properties.label = 'Otra zona';
  data.metadata.hazard = 'landslide';
  assert.deepEqual(answer, original);
  assert.match(answer.text, /nivel mostrado es alto/);
  assert.equal(answer.hazard, 'Inundación');
});
test('La explicación no recupera como actual un nivel vencido', () => {
  const data = buildFixture('flood', 24);
  const answer = explainSelection(data, data.features[2], '2026-12-07T12:00:00Z', 'status');
  assert.match(answer.text, /No hay estimación vigente/);
  assert.doesNotMatch(answer.text, /nivel mostrado es alto/);
});
test('La consulta rechaza una celda ajena a la colección', () => {
  const data = buildFixture('flood', 24);
  const cell = structuredClone(data.features[0]);
  cell.id = 'outside-loaded-collection';
  assert.throws(() => explainSelection(data, cell, data.metadata.reference_time, 'status'), /no pertenece/);
});
test('La explicación toma el contenido canónico, no propiedades de otra selección', () => {
  const data = buildFixture('flood', 24);
  const passed = structuredClone(data.features[2]);
  passed.properties.label = 'Lugar equivocado';
  passed.properties.level = 'low';
  const answer = explainSelection(data, passed, data.metadata.reference_time, 'status');
  assert.equal(answer.zone, data.features[2].properties.label);
  assert.match(answer.text, /nivel mostrado es alto/);
});
test('El almacenamiento de favoritas descarta entradas inválidas y duplicadas', () => {
  const favorite = { id: '8766d3684ffffff', label: 'Mi zona', createdAt: '2026-12-06T12:00:00Z' };
  assert.deepEqual(parseFavorites([favorite, { ...favorite, label: 'Duplicada' }, { id: 'no-h3' }, null]), [favorite]);
  const updated = upsertFavorite([favorite], { ...favorite, label: 'Casa', createdAt: '2026-12-07T12:00:00Z' });
  assert.equal(updated[0].label, 'Casa');
  assert.equal(updated[0].createdAt, favorite.createdAt);
  assert.deepEqual(Object.keys(updated[0]).sort(), ['createdAt', 'id', 'label']);
});
test('El límite de favoritas no impide renombrar una ya guardada', () => {
  const items = ['8766d3684ffffff', '8766d36a2ffffff', '8766d3685ffffff'].map(id => ({ id, label: id, createdAt: '2026-12-06T12:00:00Z' }));
  assert.throws(() => upsertFavorite(items, { ...items[0], id: '8766d3686ffffff' }), /tres zonas/);
  assert.equal(upsertFavorite(items, { ...items[0], label: 'Renombrada' }).length, 3);
});
