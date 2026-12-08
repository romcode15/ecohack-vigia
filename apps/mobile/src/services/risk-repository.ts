import { bundledFixtures } from '../generated/risk-fixtures';
import { parseRiskCollection } from '../domain/risk.ts';
import type { DataMode, Hazard, Horizon, RiskCollection } from '../domain/risk.ts';

export function normalizeApiUrl(value: string): string {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || url.search || url.hash) throw new Error('Usa una dirección HTTP o HTTPS sin credenciales ni parámetros.');
  return url.toString().replace(/\/$/, '');
}

export async function loadRiskCollection(options: {
  mode: DataMode; apiUrl: string; hazard: Hazard; horizon: Horizon; signal: AbortSignal;
}): Promise<RiskCollection> {
  let payload: unknown;
  if (options.mode === 'bundled') {
    payload = bundledFixtures[options.hazard + ':' + options.horizon];
  } else {
    const base = normalizeApiUrl(options.apiUrl);
    const response = await fetch(base + '/api/v1/risk-cells?hazard='
      + options.hazard + '&horizon_hours=' + options.horizon, { signal: options.signal });
    if (!response.ok) throw new Error('No se pudieron consultar los datos (HTTP ' + response.status + ').');
    payload = await response.json();
  }
  if (options.signal.aborted) throw new Error('Consulta cancelada.');
  return parseRiskCollection(payload, { hazard: options.hazard, horizon: options.horizon });
}
