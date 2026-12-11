import { bundledFixtures } from '../generated/risk-fixtures';
import { normalizeApiUrl } from '../domain/api-url.ts';
export { normalizeApiUrl } from '../domain/api-url.ts';
import { assertReportChannel, configuredChannel } from '../domain/channel.ts';
import type { Channel } from '../domain/channel.ts';
import { parseRiskCollection } from '../domain/risk.ts';
import type { DataMode, Hazard, Horizon, RiskCollection } from '../domain/risk.ts';
import { parseReportPage } from '../domain/reports.ts';
import type { ReportCategory, ReportMode, ReportPage, ReportTerritory } from '../domain/reports.ts';

/** Where the map data came from: bundled examples, the engine replay, or the FastAPI demo used as fallback. */
export type RiskSource = 'bundled' | 'operational' | 'replay' | 'demo-server';
export type RiskLoad = {
  data: RiskCollection; source: RiskSource;
  /** Server that answered, reused by Avisos and Reportar. */
  serverUrl: string | null;
  /** Why the engine replay was not used, when the demo server answered instead. */
  fallbackReason: string | null;
};

/** Same host as the main server, on the port used by `npm run api:demo -- --port 8001`. */
export function demoServerUrl(apiUrl: string): string {
  const url = new URL(normalizeApiUrl(apiUrl));
  url.port = '8001';
  return url.toString().replace(/\/$/, '');
}

class ServerUnavailable extends Error {}
const REPLAY_PATH = /^\/api\/v1\/replays\/[0-9]{8}T[0-9]{12}Z\/risk-cells$/;
const PUBLICATION_PATH = /^\/api\/v1\/publications\/([0-9]{8}T[0-9]{12}Z)\/risk-cells$/;

const REQUEST_TIMEOUT_MS = 5_000;

/** One request with its own time limit, so a silent host (Windows firewall drops packets) still leaves time for the fallback. */
async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) throw signal.reason || new Error('Consulta cancelada.');
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.addEventListener('abort', stop);
  const timer = setTimeout(stop, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new ServerUnavailable('HTTP ' + response.status + ' en ' + new URL(url).pathname);
    // Keep the deadline active while receiving and parsing the response body.
    return await response.json();
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof SyntaxError || error instanceof ServerUnavailable) throw error;
    throw new ServerUnavailable((controller.signal.aborted ? 'sin respuesta de ' : 'sin conexión con ') + new URL(url).host);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

export async function loadRiskCollection(options: {
  mode: DataMode; apiUrl: string; hazard: Hazard; horizon: Horizon; signal: AbortSignal;
  channel?: Channel;
  /** Explicit historical tooling only; public map always uses current operational data. */
  executionMode?: 'operational' | 'historical_replay';
}): Promise<RiskLoad> {
  const channel = options.channel ?? configuredChannel();
  const expected = { hazard: options.hazard, horizon: options.horizon };
  if (options.mode === 'bundled') {
    if (channel === 'publico') throw new Error('Los ejemplos no están disponibles en el canal público.');
    const data = parseRiskCollection(bundledFixtures[options.hazard + ':' + options.horizon], expected);
    return { data, source: 'bundled', serverUrl: null, fallbackReason: null };
  }
  const query = '?hazard=' + options.hazard + '&horizon_hours=' + options.horizon;
  const base = normalizeApiUrl(options.apiUrl);
  let reason: string;
  const historical = options.executionMode === 'historical_replay';
  if (historical && channel === 'publico') throw new Error('El mapa público requiere una publicación operativa.');
  // Pin the layer to the descriptor's immutable run, even if a new run is published meanwhile.
  try {
    const latest = await getJson(base + (historical ? '/api/v1/pilot/latest-replay' : '/api/v1/risk/current'), options.signal) as {
      risk_cells_path?: unknown; run?: string; execution_mode?: string; reference_time?: string; valid_until?: string;
      layers?: { hazard: string; horizon_hours: number; sha256: string }[];
    };
    if (typeof latest?.risk_cells_path !== 'string'
      || !(historical ? REPLAY_PATH : PUBLICATION_PATH).test(latest.risk_cells_path)) {
      throw new Error('El servidor devolvió una ruta de publicación no válida.');
    }
    if (!historical && (latest.execution_mode !== 'operational'
      || PUBLICATION_PATH.exec(latest.risk_cells_path)?.[1] !== latest.run
      || !Array.isArray(latest.layers) || latest.layers.length !== 4
      || new Set(latest.layers.map(layer => layer.hazard + ':' + layer.horizon_hours)).size !== 4
      || !['flood:6', 'flood:24', 'landslide:6', 'landslide:24'].every(key => latest.layers?.some(layer => layer.hazard + ':' + layer.horizon_hours === key))
      || latest.layers.some(layer => !/^[a-f0-9]{64}$/.test(layer.sha256)))) {
      throw new Error('La publicación operativa no contiene las cuatro capas esperadas.');
    }
    const payload = await getJson(base + latest.risk_cells_path + query, options.signal);
    if (options.signal.aborted) throw new Error('Consulta cancelada.');
    // A contract violation in real data is an error, never a reason to show other data.
    const data = parseRiskCollection(payload, expected);
    if (!historical && (data.metadata.execution_mode !== 'operational'
      || data.metadata.run_id !== `${latest.run}-${options.hazard}-${options.horizon}h`
      || data.metadata.reference_time !== latest.reference_time
      || data.metadata.operational_context?.valid_until !== latest.valid_until)) {
      throw new Error('La capa recibida no corresponde a la publicación operativa seleccionada.');
    }
    if (channel === 'publico' && (data.metadata.execution_mode === 'demo'
      || data.metadata.sources.some(source => source.nature === 'synthetic'))) {
      throw new Error('El servidor devolvió datos de prueba. No se mostrarán como estimaciones reales.');
    }
    return { data, source: historical ? 'replay' : 'operational', serverUrl: base, fallbackReason: null };
  } catch (error) {
    if (!(error instanceof ServerUnavailable)) throw error;
    reason = error.message;
  }
  if (new URL(base).protocol === 'https:' || channel === 'publico') {
    throw new Error('No hay una estimación vigente disponible (' + reason + '). No se sustituyeron los datos por demostraciones.');
  }
  // 2. Fallback: FastAPI demo server with the four synthetic fixtures. The UI labels it as demo.
  const demo = demoServerUrl(base);
  try {
    const payload = await getJson(demo + '/api/v1/risk-cells' + query, options.signal);
    if (options.signal.aborted) throw new Error('Consulta cancelada.');
    return { data: parseRiskCollection(payload, expected), source: 'demo-server', serverUrl: demo, fallbackReason: reason };
  } catch (error) {
    if (!(error instanceof ServerUnavailable)) throw error;
    throw new Error('No hay una estimación vigente del motor (' + reason
      + ') y el servidor de demostración tampoco respondió (' + error.message + ').');
  }
}

export type ActiveAlert = { level: string; hazard: string; zone: string; issued_at: string };
export type ActiveAlerts = {
  alerts: ActiveAlert[]; generatedAt: string; emissionStatus: 'not_enabled'; notice: string;
};

export async function loadActiveAlerts(serverUrl: string, signal: AbortSignal): Promise<ActiveAlerts> {
  let body: any;
  try { body = await getJson(normalizeApiUrl(serverUrl) + '/api/v1/alerts/active', signal); }
  catch (error) {
    if (error instanceof ServerUnavailable) throw new Error('No se pudo consultar el servicio de avisos (' + error.message + ').');
    throw error;
  }
  if (!body || !Array.isArray(body.alerts) || typeof body.generated_at !== 'string'
    || body.emission_status !== 'not_enabled' || body.push_enabled !== false || typeof body.notice !== 'string') {
    throw new Error('La respuesta de avisos no tiene el formato esperado.');
  }
  return { alerts: body.alerts, generatedAt: body.generated_at, emissionStatus: body.emission_status, notice: body.notice };
}

export type { ReportCategory } from '../domain/reports.ts';
export async function loadReports(serverUrl: string, mode: ReportMode, territory: ReportTerritory,
  signal: AbortSignal, options: { hazard?: ReportCategory; cursor?: string } = {}): Promise<ReportPage> {
  assertReportChannel(mode);
  const query = new URLSearchParams({ data_mode: mode, categories_version: '2' });
  if (options.hazard) query.set('hazard', options.hazard);
  if (options.cursor) query.set('cursor', options.cursor);
  try {
    return parseReportPage(await getJson(normalizeApiUrl(serverUrl) + '/api/v1/reports?' + query, signal), mode, territory);
  } catch (error) {
    if (error instanceof ServerUnavailable) throw new Error('No se pudieron consultar los reportes. Revisa la conexión con el servidor elegido.');
    throw error;
  }
}
export async function sendReport(serverUrl: string, report: {
  hazard: ReportCategory; description: string; cell_id: string; reported_at: string; data_mode: ReportMode; submission_key?: string;
}, signal: AbortSignal, authorization?: { headers: Record<string, string>; credentials: 'include' | 'omit' }): Promise<{ report_id: string; status: 'received'; data_mode: ReportMode;
  receipt_tracking?: boolean;
  publication_status?: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'demonstration' }> {
  assertReportChannel(report.data_mode);
  let response: Response;
  try {
    response = await fetch(normalizeApiUrl(serverUrl) + '/api/v1/reports', {
      ...(authorization || {}), method: 'POST', headers: { 'Content-Type': 'application/json', ...authorization?.headers }, body: JSON.stringify(report), signal,
    });
  } catch (error) {
    if (signal.aborted) throw new Error('El envío tardó demasiado. Revisa la conexión y vuelve a intentar.');
    throw new Error('No se pudo conectar con el servidor para enviar el reporte.');
  }
  if (response.status === 422) throw new Error('El servidor rechazó el reporte. Revisa la zona, la descripción y el modo. El servidor de demostración solo acepta pruebas.');
  if (response.status === 409) throw new Error('La clave de envío ya corresponde a otro reporte. Revisa el formulario antes de volver a enviar.');
  if (response.status === 429) throw new Error('Se recibieron demasiados envíos desde esta conexión. Espera unos minutos y vuelve a intentar.');
  if (!response.ok) throw new Error('El servidor no pudo recibir el reporte. Revisa la conexión y vuelve a intentar.');
  const body = await response.json();
  if (typeof body?.report_id !== 'string' || !/^rep_[a-f0-9]{32}$/.test(body.report_id)
    || body.status !== 'received' || body.data_mode !== report.data_mode
    || (body.receipt_tracking !== undefined && typeof body.receipt_tracking !== 'boolean')
    || (body.publication_status !== undefined && !['pending', 'approved', 'rejected', 'withdrawn', 'demonstration'].includes(body.publication_status))) throw new Error('La confirmación del servidor no es válida.');
  return body;
}
