import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { buildFixture, FIXTURE_DIR, FIXTURE_NAMES } from '../scripts/generate-fixtures.mjs';
import { ContractError, displayLevel, validateRiskCells } from '../lib/validate-risk-cells.mjs';
import { parseRiskCollection } from '../apps/mobile/src/domain/risk.ts';
import { liveLayer } from './helpers/live-model.mjs';

function rejectChange(change, expected) {
  const document = buildFixture('flood', 24);
  change(document);
  assert.throws(() => validateRiskCells(document), error => (
    error instanceof ContractError && expected.test(error.message)
  ));
}

for (const name of FIXTURE_NAMES) {
  test('El archivo publicado cumple el contrato: ' + name, async () => {
    const document = JSON.parse(await readFile(resolve(FIXTURE_DIR, name + '.demo.geojson'), 'utf8'));
    assert.equal(validateRiskCells(document), document);
    assert.equal(document.metadata.execution_mode, 'demo');
    assert.equal(document.features.length, 6);
  });
}

test('Contrato operativo 0.1.3 preserva emisión desconocida y una hora de vigencia', async () => {
  const catalog = JSON.parse(await readFile('data/pilot/reproducible-inputs.json', 'utf8'));
  const replay = JSON.parse(await readFile(`data/evidence/preventive/${catalog.basin_run}/flood-24h.geojson`, 'utf8'));
  const live = liveLayer(replay);
  assert.equal(validateRiskCells(live), live);
  assert.equal(parseRiskCollection(live, { hazard: 'flood', horizon: 24 }), live);
  const equivalent = structuredClone(live);
  equivalent.metadata.sources[1].retrieved_at = equivalent.metadata.sources[1].retrieved_at.replace('Z', '+00:00');
  equivalent.features[0].properties.calculated_at = equivalent.features[0].properties.calculated_at.replace('Z', '+00:00');
  assert.equal(validateRiskCells(equivalent), equivalent);
  assert.equal(parseRiskCollection(equivalent, { hazard: 'flood', horizon: 24 }), equivalent);
  for (const change of [
    d => { d.metadata.sources[1].issued_at = d.metadata.operational_context.capture_completed_at; },
    d => { d.metadata.operational_context.capture_started_at = '2099-01-01T00:00:00Z'; },
    d => { d.metadata.operational_context.valid_until = d.metadata.forecast_window.end; },
    d => { d.metadata.schema_version = '0.1.2'; },
    d => { d.metadata.execution_mode = 'historical_replay'; },
    d => { d.metadata.sources[1].nature = 'synthetic'; },
    d => { d.metadata.parameters.provisional = false; },
    d => { d.features[0].properties.source_ids = ['terrain']; },
    d => { d.features[0].properties.valid_until = d.metadata.forecast_window.end; },
  ]) {
    const broken = structuredClone(live); change(broken);
    assert.throws(() => validateRiskCells(broken));
    assert.throws(() => parseRiskCollection(broken, { hazard: 'flood', horizon: 24 }));
  }
  assert.throws(() => validateRiskCells(live, { asOf: live.metadata.operational_context.valid_until }), /vigente/);
  assert.equal(validateRiskCells(replay), replay);
});

test('Gris requiere índice nulo, no cero', () => {
  rejectChange(d => { d.features[3].properties.index = 0; }, /index/);
});
test('Un nivel vigente requiere una estimación numérica', () => {
  rejectChange(d => { d.features[0].properties.index = null; }, /index/);
});
test('No se presenta cobertura parcial como completa', () => {
  rejectChange(d => { d.features[5].properties.quality.status = 'complete'; }, /quality/);
});
test('La cobertura parcial no puede ser 100 %', () => {
  rejectChange(d => { d.features[5].properties.quality.valid_area_fraction = 1; }, /valid_area_fraction/);
});
test('Una causa de falta de datos es explícita', () => {
  rejectChange(d => { d.features[3].properties.quality.reason_codes = []; }, /reason_codes/);
});
test('Una ventana de 24 horas no admite fin a las 6 horas', () => {
  rejectChange(d => { d.metadata.forecast_window.end = '2026-12-06T18:00:00Z'; }, /ventana/);
});
test('Una estimación vencida no conserva un color actual', () => {
  rejectChange(d => { d.features[0].properties.valid_until = '2026-12-06T11:00:00Z'; }, /vigente/);
});
test('El cliente degrada la visualización al vencer sin modificar el registro', () => {
  const p = buildFixture('flood', 24).features[2].properties;
  assert.equal(displayLevel(p, '2026-12-06T12:30:00Z'), 'high');
  assert.equal(displayLevel(p, '2026-12-06T13:00:00Z'), 'unknown');
  assert.equal(p.level, 'high');
});
test('El índice anterior no sustituye el gris', () => {
  const p = buildFixture('flood', 24).features[4].properties;
  assert.equal(p.last_known.level, 'high');
  assert.equal(p.index, null);
  assert.equal(displayLevel(p, '2026-12-06T12:00:00Z'), 'unknown');
});
test('No se intercambian longitud y latitud aunque ambas sean numéricas', () => {
  rejectChange(d => {
    d.features[0].geometry.coordinates[0] = d.features[0].geometry.coordinates[0].map(([lon, lat]) => [lat, lon]);
  }, /geometría/);
});
test('La geometría debe corresponder al identificador H3', () => {
  rejectChange(d => { d.features[0].geometry = structuredClone(d.features[1].geometry); }, /geometría/);
});
test('Se rechaza un anillo abierto', () => {
  rejectChange(d => { d.features[0].geometry.coordinates[0].pop(); }, /cerrado/);
});
test('Se rechazan celdas repetidas', () => {
  rejectChange(d => { d.features[1] = structuredClone(d.features[0]); }, /repetida/);
});
test('Las fuentes de cada celda deben existir', () => {
  rejectChange(d => { d.features[0].properties.source_ids = ['invented']; }, /Fuente no declarada/);
});
test('No se envía una muestra sintética como estimación operativa', () => {
  rejectChange(d => { d.metadata.execution_mode = 'operational'; }, /sintética/);
});
test('Inundación requiere cuenca aportante completa para la parte evaluada', () => {
  rejectChange(d => { d.features[0].properties.hydrology.upstream_data_complete = false; }, /cuenca aportante/);
});
test('Cambiar amenaza sin cambiar la atribución hidrológica es inconsistente', () => {
  rejectChange(d => { d.metadata.hazard = 'landslide'; }, /ladera/);
});
test('Una instantánea no puede usar fuentes recuperadas en su futuro', () => {
  rejectChange(d => { d.metadata.sources[0].retrieved_at = '2026-12-07T12:00:00Z'; }, /fuente se recupera/);
});
test('La comprobación en otro instante requiere vigencia en ese instante', () => {
  assert.throws(() => validateRiskCells(buildFixture('flood', 24), {
    asOf: '2026-12-07T12:00:00Z',
  }), /vigente/);
});
test('Fechas sin zona horaria no son aceptadas', () => {
  rejectChange(d => { d.metadata.reference_time = '2026-12-06T12:00:00'; }, /date-time/);
});
test('Un pronóstico emitido después no puede explicar un índice anterior', () => {
  rejectChange(d => {
    d.metadata.generated_at = '2026-12-06T13:00:00Z';
    Object.assign(d.metadata.sources[1], {
      nature: 'forecast',
      issued_at: '2026-12-06T12:30:00Z',
      retrieved_at: '2026-12-06T12:45:00Z',
    });
  }, /instante de referencia/);
});
test('Una reconstrucción conserva la fecha real de ejecución, separada del reloj histórico', () => {
  const d = buildFixture('flood', 24);
  // Sigue siendo una demostración sintética: no es evidencia histórica.
  d.metadata.reference_time = '2025-03-10T12:00:00Z';
  d.metadata.forecast_window = {
    start: '2025-03-10T12:00:00Z', end: '2025-03-11T12:00:00Z',
  };
  for (const feature of d.features) {
    const p = feature.properties;
    if (p.level !== 'unknown') {
      p.valid_from = '2025-03-10T12:00:00Z';
      p.valid_until = '2025-03-10T13:00:00Z';
    }
    if (p.last_known) {
      p.last_known.valid_from = '2025-03-10T09:00:00Z';
      p.last_known.valid_until = '2025-03-10T10:00:00Z';
    }
  }
  assert.equal(validateRiskCells(d).features[0].properties.calculated_at, '2026-12-06T12:00:00Z');
});
test('No puede calcularse una celda antes de recuperar las fuentes que utiliza', () => {
  rejectChange(d => {
    d.metadata.generated_at = '2026-12-06T12:30:00Z';
    d.metadata.sources[0].retrieved_at = '2026-12-06T12:15:00Z';
  }, /recuperación/);
});

test('El contrato mantiene compatibilidad con v0.1.0 sin celda de suscripción', () => {
  const d = buildFixture('flood', 24);
  d.metadata.schema_version = '0.1.0';
  for (const feature of d.features) delete feature.properties.subscription_cell;
  assert.equal(validateRiskCells(d), d);
});
test('La favorita no puede guardar la misma celda fina como si fuera más amplia', () => {
  rejectChange(d => { d.features[0].properties.subscription_cell = d.features[0].id; }, /antecesora/);
});
test('La celda de suscripción debe contener la celda evaluada', () => {
  rejectChange(d => { d.features[0].properties.subscription_cell = '8766d36a2ffffff'; }, /antecesora/);
});
