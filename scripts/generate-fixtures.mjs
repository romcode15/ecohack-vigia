import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { cellToBoundary, cellToParent, gridDisk, latLngToCell } from 'h3-js';
import { validateRiskCells } from '../lib/validate-risk-cells.mjs';

export const FIXTURE_TIME = '2026-12-06T12:00:00Z';
export const FIXTURE_NAMES = ['flood-6h', 'flood-24h', 'landslide-6h', 'landslide-24h'];
export const FIXTURE_DIR = fileURLToPath(new URL('../fixtures/risk-cells/', import.meta.url));

export function buildFixture(hazard, horizonHours) {
  if (!['flood', 'landslide'].includes(hazard) || ![6, 24].includes(horizonHours)) {
    throw new TypeError('Combinación de amenaza y horizonte no admitida.');
  }
  const end = new Date(Date.parse(FIXTURE_TIME) + horizonHours * 3_600_000).toISOString();
  // An approximate display anchor only; this does NOT delineate a catchment.
  const cells = gridDisk(latLngToCell(-0.3235, -78.9977, 8), 1).sort().slice(0, 6);
  const levels = ['low', 'moderate', 'high', 'unknown', 'unknown', 'high'];
  const scores = horizonHours === 6 ? [12, 55, 85, null, null, 78] : [20, 58, 87, null, null, 82];
  const metadata = {
    schema_version: '0.1.1',
    run_id: 'fixture-' + hazard + '-' + horizonHours + 'h-v0.1.1',
    execution_mode: 'demo',
    notice: 'DEMOSTRACIÓN: geometrías H3 de referencia; índices, fuentes, tramos y cobertura sintéticos. No son resultados del motor.',
    hazard,
    horizon_hours: horizonHours,
    reference_time: FIXTURE_TIME,
    generated_at: FIXTURE_TIME,
    forecast_window: { start: FIXTURE_TIME, end },
    h3_resolution: 8,
    model_version: 'interface-fixture-only',
    parameters: { version: 'not-calibrated-demo', provisional: true },
    sources: [
      {
        id: 'demo-terrain',
        provider: 'Vigía: datos sintéticos de interfaz',
        nature: 'synthetic',
        uri: null,
        retrieved_at: FIXTURE_TIME,
        issued_at: null,
      },
      {
        id: 'demo-rain',
        provider: 'Vigía: lluvia ficticia; no es Open-Meteo',
        nature: 'synthetic',
        uri: null,
        retrieved_at: FIXTURE_TIME,
        issued_at: null,
      },
    ],
  };
  const features = cells.map((cell, i) => {
    const unknown = levels[i] === 'unknown';
    const partial = i === 5;
    const reason = i === 3
      ? (hazard === 'flood' ? 'incomplete_upstream_basin' : 'essential_variable_missing')
      : 'stale_rainfall';
    return {
      type: 'Feature',
      id: cell,
      geometry: { type: 'Polygon', coordinates: [cellToBoundary(cell, true)] },
      properties: {
        label: ['Bajo sintético', 'Intermedio sintético', 'Alto sintético',
          'Sin cobertura suficiente', 'Lluvia vencida', 'Cobertura parcial sintética'][i],
        subscription_cell: cellToParent(cell, 7),
        index: scores[i],
        level: levels[i],
        quality: {
          status: unknown ? 'unavailable' : partial ? 'partial' : 'complete',
          valid_area_fraction: unknown ? 0 : partial ? 0.6 : 1,
          reason_codes: unknown ? [reason] : partial ? ['incomplete_coverage'] : [],
        },
        calculated_at: unknown ? null : FIXTURE_TIME,
        valid_from: unknown ? null : FIXTURE_TIME,
        valid_until: unknown ? null : '2026-12-06T13:00:00Z',
        source_ids: ['demo-terrain', 'demo-rain'],
        hydrology: hazard === 'flood' && !unknown ? {
          reach_ids: ['demo-reach-' + i],
          catchment_ids: ['demo-catchment-' + i],
          upstream_data_complete: true,
        } : null,
        last_known: i === 4 ? {
          index: 90,
          level: 'high',
          calculated_at: '2026-12-06T09:00:00Z',
          valid_from: '2026-12-06T09:00:00Z',
          valid_until: '2026-12-06T10:00:00Z',
        } : null,
      },
    };
  });
  return validateRiskCells({ type: 'FeatureCollection', metadata, features });
}

async function main() {
  await mkdir(FIXTURE_DIR, { recursive: true });
  for (const hazard of ['flood', 'landslide']) {
    for (const horizon of [6, 24]) {
      const name = hazard + '-' + horizon + 'h.demo.geojson';
      await writeFile(resolve(FIXTURE_DIR, name), JSON.stringify(buildFixture(hazard, horizon), null, 2) + '\n');
      process.stdout.write('Generado y validado: ' + name + '\n');
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });
}
