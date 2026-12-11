import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { cellToBoundary, cellToParent, getResolution, isValidCell } from 'h3-js';

const schema = JSON.parse(readFileSync(
  new URL('../contracts/risk-cells.schema.json', import.meta.url), 'utf8',
));
const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
const validateSchema = ajv.compile(schema);
const HOUR_MS = 3_600_000;

export class ContractError extends Error {
  constructor(issues) {
    super(issues.map(issue => issue.path + ': ' + issue.message).join('\n'));
    this.name = 'ContractError';
    this.issues = issues;
  }
}

function samePosition(a, b) {
  return a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) < 1e-6);
}

function matchesBoundary(ring, boundary) {
  const points = ring.slice(0, -1);
  const expected = samePosition(boundary[0], boundary.at(-1))
    ? boundary.slice(0, -1) : boundary;
  if (points.length !== expected.length) return false;
  return expected.some((_, offset) => points.every((point, i) => (
    samePosition(point, expected[(offset + i) % expected.length])
  )));
}

/**
 * Validates structure and domain consistency, not scientific validity.
 * Default asOf is the snapshot reference time, allowing deterministic replays.
 * Callers checking present-day use must explicitly pass their server UTC clock.
 */
export function validateRiskCells(document, { asOf } = {}) {
  if (!validateSchema(document)) {
    throw new ContractError(validateSchema.errors.map(error => ({
      path: error.instancePath || '/',
      message: error.message,
    })));
  }
  const issues = [];
  const fail = (path, message) => issues.push({ path, message });
  const { metadata, features } = document;
  const reference = Date.parse(metadata.reference_time);
  const checkTime = asOf === undefined ? reference : Date.parse(asOf);
  const generated = Date.parse(metadata.generated_at);
  const live = metadata.operational_context;
  if (live && (!(reference <= Date.parse(live.capture_started_at)
    && Date.parse(live.capture_started_at) <= Date.parse(live.capture_completed_at)
    && Date.parse(live.capture_completed_at) <= generated
    && generated < Date.parse(live.valid_until))
    || reference % HOUR_MS !== 0 || Date.parse(live.valid_until) !== reference + HOUR_MS)) {
    fail('/metadata/operational_context', 'La captura operativa no pertenece a un ciclo horario vigente.');
  }
  if (live && (!(reference <= checkTime && checkTime < Date.parse(live.valid_until))
    || (asOf !== undefined && generated > checkTime))) {
    fail('/metadata/operational_context', 'La publicación operativa no está vigente o aún no fue generada.');
  }
  if (!Number.isFinite(checkTime)) fail('/metadata', 'asOf debe ser una fecha válida.');
  if (Date.parse(metadata.forecast_window.start) !== reference) {
    fail('/metadata/forecast_window/start', 'Debe coincidir con reference_time.');
  }
  if (Date.parse(metadata.forecast_window.end) - reference !== metadata.horizon_hours * HOUR_MS) {
    fail('/metadata/forecast_window/end', 'La ventana no coincide con horizon_hours.');
  }
  if (generated < reference) {
    fail('/metadata/generated_at', 'No puede preceder al instante de referencia.');
  }
  const sourceIds = new Set();
  const sourcesById = new Map();
  for (const [i, source] of metadata.sources.entries()) {
    if (sourceIds.has(source.id)) fail('/metadata/sources/' + i, 'Identificador de fuente duplicado.');
    sourceIds.add(source.id);
    sourcesById.set(source.id, source);
    if (Date.parse(source.retrieved_at) > generated) {
      fail('/metadata/sources/' + i + '/retrieved_at', 'La fuente se recupera después de generar la colección.');
    }
    if (source.issued_at && Date.parse(source.issued_at) > Date.parse(source.retrieved_at)) {
      fail('/metadata/sources/' + i + '/issued_at', 'La emisión no puede ser posterior a su recuperación.');
    }
    if (['forecast', 'archived_forecast'].includes(source.nature)
      && (!source.issued_at || Date.parse(source.issued_at) > reference)) {
      fail('/metadata/sources/' + i + '/issued_at', 'Un pronóstico requiere emisión conocida no posterior al instante de referencia.');
    }
    if (metadata.execution_mode !== 'demo' && source.nature === 'synthetic') {
      fail('/metadata/sources/' + i, 'Una fuente sintética requiere execution_mode=demo.');
    }
    if (live && source.nature === 'live_model_series'
      && (source.issued_at !== null || Date.parse(source.retrieved_at) !== Date.parse(live.capture_completed_at))) {
      fail('/metadata/sources/' + i, 'Debe conservar emisión desconocida y fin de recuperación.');
    }
  }
  const seenCells = new Set();
  for (const [i, feature] of features.entries()) {
    const path = '/features/' + i;
    const p = feature.properties;
    if (seenCells.has(feature.id)) fail(path + '/id', 'Celda repetida en la misma combinación.');
    seenCells.add(feature.id);
    const validCell = isValidCell(feature.id);
    if (!validCell) {
      fail(path + '/id', 'El identificador no es una celda H3 válida.');
    } else if (getResolution(feature.id) !== metadata.h3_resolution) {
      fail(path + '/id', 'La resolución H3 difiere de la declarada.');
    }
    if (p.subscription_cell) {
      const parent = p.subscription_cell;
      if (!validCell || !isValidCell(parent)
        || getResolution(parent) >= metadata.h3_resolution
        || cellToParent(feature.id, getResolution(parent)) !== parent) {
        fail(path + '/properties/subscription_cell', 'La suscripción debe ser una celda H3 antecesora más amplia.');
      }
    }
    const ring = feature.geometry.coordinates[0];
    if (!samePosition(ring[0], ring.at(-1))) {
      fail(path + '/geometry', 'El anillo debe estar cerrado.');
    } else if (validCell && !matchesBoundary(ring, cellToBoundary(feature.id, true))) {
      fail(path + '/geometry', 'La geometría no corresponde a la celda H3; revisar orden longitud/latitud.');
    }
    for (const sourceId of p.source_ids) {
      if (!sourceIds.has(sourceId)) fail(path + '/properties/source_ids', 'Fuente no declarada: ' + sourceId);
    }
    if (metadata.hazard === 'landslide' && p.hydrology !== null) {
      fail(path + '/properties/hydrology', 'La capa de ladera no atribuye resultados a un tramo fluvial.');
    }
    if (p.level !== 'unknown') {
      if (live && !p.source_ids.some(id => sourcesById.get(id)?.nature === 'live_model_series')) {
        fail(path + '/properties/source_ids', 'Se requiere la fuente de lluvia reciente.');
      }
      if (live && (Date.parse(p.calculated_at) !== generated
        || Date.parse(p.valid_from) !== reference
        || Date.parse(p.valid_until) !== Date.parse(live.valid_until))) {
        fail(path + '/properties', 'La celda no respeta la vigencia operativa.');
      }
      if (Date.parse(p.calculated_at) > generated) {
        fail(path + '/properties/calculated_at', 'El cálculo no puede ser posterior a la generación de la colección.');
      }
      if (!(Date.parse(p.valid_from) <= checkTime && checkTime < Date.parse(p.valid_until))) {
        fail(path + '/properties/valid_until', 'La estimación no es vigente en el instante comprobado.');
      }
      for (const sourceId of p.source_ids) {
        const source = sourcesById.get(sourceId);
        if (source && Date.parse(source.retrieved_at) > Date.parse(p.calculated_at)) {
          fail(path + '/properties/calculated_at', 'El cálculo precede a la recuperación de una de sus fuentes.');
        }
      }
      if (Date.parse(p.valid_until) > Date.parse(metadata.forecast_window.end)) {
        fail(path + '/properties/valid_until', 'La vigencia no puede extenderse fuera de la ventana pronosticada.');
      }
      if (metadata.hazard === 'flood' && (!p.hydrology || !p.hydrology.upstream_data_complete)) {
        fail(path + '/properties/hydrology', 'Inundación requiere atribución a tramos con cuenca aportante completa.');
      }
      if (p.quality.reason_codes.some(code => code !== 'incomplete_coverage')) {
        fail(path + '/properties/quality', 'Una limitación esencial sin resolver no puede producir un nivel actual.');
      }
    }
    if (p.last_known) {
      const previous = p.last_known;
      if (p.level !== 'unknown' || !p.quality.reason_codes.includes('stale_rainfall')) {
        fail(path + '/properties/last_known', 'La estimación anterior solo se muestra como contexto vencido.');
      }
      if (!(Date.parse(previous.calculated_at) <= generated
        && Date.parse(previous.valid_from) < Date.parse(previous.valid_until)
        && Date.parse(previous.valid_until) <= reference)) {
        fail(path + '/properties/last_known', 'La estimación anterior debe tener un intervalo ya vencido.');
      }
    }
  }
  if (issues.length) throw new ContractError(issues);
  return document;
}

/** Display-only degradation. Never replaces the server alert state machine. */
export function displayLevel(properties, asOf) {
  const instant = Date.parse(asOf);
  if (!Number.isFinite(instant)) throw new TypeError('asOf inválido.');
  if (properties.level === 'unknown' || properties.index === null) return 'unknown';
  if (!(Date.parse(properties.valid_from) <= instant && instant < Date.parse(properties.valid_until))) {
    return 'unknown';
  }
  return properties.level;
}
