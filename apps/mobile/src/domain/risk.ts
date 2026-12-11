export type Hazard = 'flood' | 'landslide';
export type Horizon = 6 | 24;
export type Level = 'low' | 'moderate' | 'high' | 'unknown';
export type DataMode = 'bundled' | 'api';
export type ClockMode = 'reference' | 'current';
export type OperationalContext = {
  policy_version: 'live-hourly-v1'; capture_started_at: string; capture_completed_at: string;
  valid_until: string; issuance_known: false; antecedent_kind: 'model_estimate';
  historical_availability: 'not_established';
};

export type Source = {
  id: string; provider: string; nature: string; uri: string | null;
  retrieved_at: string; issued_at: string | null;
};
export type RiskCell = {
  type: 'Feature';
  id: string;
  geometry: { type: 'Polygon'; coordinates: number[][][] };
  properties: {
    label: string;
    subscription_cell?: string;
    index: number | null;
    level: Level;
    quality: {
      status: 'complete' | 'partial' | 'unavailable';
      valid_area_fraction: number;
      reason_codes: string[];
    };
    calculated_at: string | null;
    valid_from: string | null;
    valid_until: string | null;
    source_ids: string[];
    hydrology: { reach_ids: string[]; catchment_ids: string[]; upstream_data_complete: boolean } | null;
    last_known: {
      index: number; level: Exclude<Level, 'unknown'>;
      calculated_at: string; valid_from: string; valid_until: string;
    } | null;
  };
};
export type RiskCollection = {
  type: 'FeatureCollection';
  metadata: {
    schema_version: string; run_id: string;
    execution_mode: 'demo' | 'operational' | 'historical_replay';
    notice: string; hazard: Hazard; horizon_hours: Horizon;
    reference_time: string; generated_at: string;
    forecast_window: { start: string; end: string };
    h3_resolution: number; model_version: string;
    parameters: { version: string; provisional: boolean };
    sources: Source[];
    operational_context?: OperationalContext;
  };
  features: RiskCell[];
};

export const hazardLabels: Record<Hazard, string> = {
  flood: 'Inundación', landslide: 'Deslizamiento',
};
export const levelLabels: Record<Level, string> = {
  low: 'Bajo', moderate: 'Intermedio', high: 'Alto', unknown: 'Sin estimación',
};
export const levelColors: Record<Level, string> = {
  low: '#2C805B', moderate: '#D6A229', high: '#C95445', unknown: '#8A9690',
};
/** Accessible foreground colors (>= 4.5:1 on paper and on matching badge backgrounds). */
export const levelTextColors: Record<Level, string> = {
  low: '#1F5E42', moderate: '#7A5C1E', high: '#9A3227', unknown: '#4A5E55',
};
export const levelTagBackgrounds: Record<Level, string> = {
  low: '#E4F2EC', moderate: '#FBF0D6', high: '#FCEAE8', unknown: '#E8F0E4',
};
export const reasonLabels: Record<string, string> = {
  unresolved_drainage: 'Drenaje sin resolver',
  incomplete_upstream_basin: 'Cuenca aportante incompleta',
  unsupported_terrain: 'Terreno no representado por el método',
  missing_rainfall: 'Falta precipitación',
  stale_rainfall: 'Precipitación sin actualización vigente',
  source_unavailable: 'Fuente no disponible',
  incomplete_coverage: 'Solo parte de la celda tiene estimación',
  essential_variable_missing: 'Falta una variable esencial',
  outside_model_scope: 'Fuera del alcance del modelo',
};

function record(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function date(value: unknown): value is string {
  return typeof value === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    && Number.isFinite(Date.parse(value));
}
function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}
const H3_ID = /^[0-9a-f]{15}$/;

/** Client boundary guard. The backend remains responsible for full Schema/H3 validation. */
export function parseRiskCollection(value: unknown, expected: { hazard: Hazard; horizon: Horizon }): RiskCollection {
  const invalid = () => { throw new Error('La respuesta no cumple el contrato de datos de Vigía.'); };
  if (!record(value) || value.type !== 'FeatureCollection' || !record(value.metadata)
    || !Array.isArray(value.features) || !value.features.length) return invalid();
  const m = value.metadata;
  if (!['0.1.0', '0.1.1', '0.1.2', '0.1.3'].includes(m.schema_version)
    || m.hazard !== expected.hazard || m.horizon_hours !== expected.horizon
    || !['demo', 'operational', 'historical_replay'].includes(m.execution_mode)
    || !nonempty(m.run_id) || !nonempty(m.notice) || !nonempty(m.model_version)
    || !date(m.reference_time) || !date(m.generated_at)
    || !Number.isInteger(m.h3_resolution) || m.h3_resolution < 0 || m.h3_resolution > 15
    || !record(m.forecast_window) || !date(m.forecast_window.start) || !date(m.forecast_window.end)
    || !record(m.parameters) || !nonempty(m.parameters.version)
    || typeof m.parameters.provisional !== 'boolean' || !Array.isArray(m.sources)) return invalid();
  if (Date.parse(m.forecast_window.start) !== Date.parse(m.reference_time)
    || Date.parse(m.forecast_window.end) - Date.parse(m.reference_time) !== m.horizon_hours * 3_600_000
    || Date.parse(m.generated_at) < Date.parse(m.reference_time)) return invalid();
  if (m.execution_mode === 'demo' && !m.notice.includes('DEMOSTRACIÓN')) return invalid();
  const live = m.operational_context;
  if (m.schema_version === '0.1.3') {
    if (m.execution_mode !== 'operational' || m.parameters.provisional !== true || !record(live)
      || live.policy_version !== 'live-hourly-v1' || live.issuance_known !== false
      || live.antecedent_kind !== 'model_estimate' || live.historical_availability !== 'not_established'
      || !date(live.capture_started_at) || !date(live.capture_completed_at) || !date(live.valid_until)
      || Date.parse(m.reference_time) % 3_600_000 !== 0
      || !(Date.parse(m.reference_time) <= Date.parse(live.capture_started_at)
        && Date.parse(live.capture_started_at) <= Date.parse(live.capture_completed_at)
        && Date.parse(live.capture_completed_at) <= Date.parse(m.generated_at)
        && Date.parse(m.generated_at) < Date.parse(live.valid_until))
      || Date.parse(live.valid_until) !== Date.parse(m.reference_time) + 3_600_000
      || !m.sources.some(source => record(source) && source.nature === 'live_model_series')) return invalid();
  } else if (live !== undefined) return invalid();
  const sources = new Set<string>();
  const natures = ['synthetic', 'station_observation', 'satellite_estimate', 'reanalysis',
    'forecast', 'archived_forecast', 'terrain_model', 'vector_dataset', 'captured_model_series', 'live_model_series'];
  for (const source of m.sources) {
    if (!record(source) || !nonempty(source.id) || sources.has(source.id)
      || !nonempty(source.provider) || !natures.includes(source.nature)
      || !(source.uri === null || typeof source.uri === 'string')
      || !date(source.retrieved_at) || !(source.issued_at === null || date(source.issued_at))) return invalid();
    if (m.execution_mode !== 'demo' && source.nature === 'synthetic') return invalid();
    if (source.nature === 'captured_model_series'
      && (m.execution_mode !== 'historical_replay' || m.schema_version !== '0.1.2')) return invalid();
    if (Date.parse(source.retrieved_at) > Date.parse(m.generated_at)
      || (source.issued_at && Date.parse(source.issued_at) > Date.parse(source.retrieved_at))
      || (['forecast', 'archived_forecast'].includes(source.nature)
        && (!source.issued_at || Date.parse(source.issued_at) > Date.parse(m.reference_time)))) return invalid();
    if (source.nature === 'live_model_series' && (m.schema_version !== '0.1.3'
      || source.issued_at !== null || Date.parse(source.retrieved_at) !== Date.parse(live.capture_completed_at))) return invalid();
    sources.add(source.id);
  }
  const ids = new Set<string>();
  for (const cell of value.features) {
    if (!record(cell) || cell.type !== 'Feature' || !nonempty(cell.id) || !H3_ID.test(cell.id)
      || ids.has(cell.id) || !record(cell.geometry) || cell.geometry.type !== 'Polygon'
      || !Array.isArray(cell.geometry.coordinates) || cell.geometry.coordinates.length !== 1
      || !record(cell.properties)) return invalid();
    ids.add(cell.id);
    const ring = cell.geometry.coordinates[0];
    if (!Array.isArray(ring) || ring.length < 4 || ring.some(point => !Array.isArray(point)
      || point.length !== 2 || point.some(x => typeof x !== 'number' || !Number.isFinite(x))
      || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90)
      || ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) return invalid();
    const p = cell.properties;
    if (!nonempty(p.label) || !['low', 'moderate', 'high', 'unknown'].includes(p.level)
      || !record(p.quality) || !['complete', 'partial', 'unavailable'].includes(p.quality.status)
      || typeof p.quality.valid_area_fraction !== 'number'
      || !Array.isArray(p.quality.reason_codes) || p.quality.reason_codes.some(code => typeof code !== 'string' || !Object.hasOwn(reasonLabels, code))
      || !Array.isArray(p.source_ids) || p.source_ids.some(id => !sources.has(id))) return invalid();
    if (p.subscription_cell !== undefined && (typeof p.subscription_cell !== 'string'
      || !H3_ID.test(p.subscription_cell) || p.subscription_cell === cell.id)) return invalid();
    const fraction = p.quality.valid_area_fraction;
    if (p.quality.status === 'complete' && (fraction !== 1 || p.quality.reason_codes.length)) return invalid();
    if (p.quality.status === 'partial' && (!(fraction > 0 && fraction < 1) || !p.quality.reason_codes.length)) return invalid();
    if (p.level === 'unknown') {
      if (p.index !== null || p.quality.status !== 'unavailable' || fraction !== 0
        || !p.quality.reason_codes.length || p.calculated_at !== null
        || p.valid_from !== null || p.valid_until !== null) return invalid();
    } else {
      if (live && !m.sources.some(source => p.source_ids.includes(source.id) && source.nature === 'live_model_series')) return invalid();
      if (live && (Date.parse(p.calculated_at) !== Date.parse(m.generated_at)
        || Date.parse(p.valid_from) !== Date.parse(m.reference_time)
        || Date.parse(p.valid_until) !== Date.parse(live.valid_until))) return invalid();
      if (typeof p.index !== 'number' || !Number.isFinite(p.index) || p.index < 0 || p.index > 100
        || p.quality.status === 'unavailable' || !date(p.calculated_at)
        || !date(p.valid_from) || !date(p.valid_until) || !p.source_ids.length
        || Date.parse(p.valid_from) > Date.parse(m.reference_time)
        || Date.parse(p.valid_until) <= Date.parse(m.reference_time)
        || Date.parse(p.valid_until) > Date.parse(m.forecast_window.end)
        || Date.parse(p.calculated_at) > Date.parse(m.generated_at)
        || p.quality.reason_codes.some(code => code !== 'incomplete_coverage')) return invalid();
      if (m.sources.some(source => p.source_ids.includes(source.id)
        && Date.parse(source.retrieved_at) > Date.parse(p.calculated_at))) return invalid();
    }
    if (p.last_known !== null && (!record(p.last_known) || p.level !== 'unknown'
      || !['low', 'moderate', 'high'].includes(p.last_known.level)
      || typeof p.last_known.index !== 'number' || !Number.isFinite(p.last_known.index)
      || p.last_known.index < 0 || p.last_known.index > 100
      || !date(p.last_known.calculated_at) || !date(p.last_known.valid_from)
      || !date(p.last_known.valid_until)
      || !p.quality.reason_codes.includes('stale_rainfall')
      || Date.parse(p.last_known.valid_from) >= Date.parse(p.last_known.valid_until)
      || Date.parse(p.last_known.valid_until) > Date.parse(m.reference_time))) return invalid();
    if (m.hazard === 'flood' && p.level !== 'unknown'
      && (!record(p.hydrology) || p.hydrology.upstream_data_complete !== true
        || !Array.isArray(p.hydrology.reach_ids) || !p.hydrology.reach_ids.length
        || !Array.isArray(p.hydrology.catchment_ids) || !p.hydrology.catchment_ids.length)) return invalid();
    if (m.hazard === 'landslide' && p.hydrology !== null) return invalid();
  }
  return value as RiskCollection;
}

export function effectiveClock(data: RiskCollection, clock: ClockMode, now: string): string {
  const syntheticDemo = data.metadata.execution_mode === 'demo'
    && data.metadata.sources.length > 0 && data.metadata.sources.every(source => source.nature === 'synthetic');
  return clock === 'reference' && syntheticDemo ? data.metadata.reference_time : now;
}
export function viewLevel(cell: RiskCell, asOf: string): Level {
  const p = cell.properties;
  const instant = Date.parse(asOf);
  if (!Number.isFinite(instant) || p.level === 'unknown' || p.index === null
    || !p.valid_from || !p.valid_until || Date.parse(p.valid_from) > instant
    || Date.parse(p.valid_until) <= instant) return 'unknown';
  return p.level;
}
export function isExpired(cell: RiskCell, asOf: string): boolean {
  return cell.properties.level !== 'unknown' && viewLevel(cell, asOf) === 'unknown';
}
export function contextKey(data: RiskCollection, cellId: string): string {
  return [data.metadata.run_id, data.metadata.hazard, data.metadata.horizon_hours, cellId].join(':');
}
const timeFormatter = new Intl.DateTimeFormat('es-EC', {
  timeZone: 'America/Guayaquil', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function formatTime(value: string | null): string {
  if (!value || !date(value)) return 'No disponible';
  return timeFormatter.format(new Date(value));
}
