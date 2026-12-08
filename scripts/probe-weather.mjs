import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { rainfallWindow } from '../lib/rainfall-windows.mjs';

const point = {
  latitude: -0.3235, longitude: -78.9977,
  role: 'Punto exploratorio próximo a Alluriquín; no es una cuenca delimitada ni coordenada de un incidente.',
};
const model = 'ecmwf_ifs';
const common = {
  latitude: String(point.latitude), longitude: String(point.longitude),
  hourly: 'precipitation', models: model, timezone: 'GMT',
};
function endpoint(host, parameters) {
  const url = new URL('/v1/forecast', host);
  url.search = new URLSearchParams({ ...common, ...parameters }).toString();
  return url.toString();
}
const requests = [
  {
    id: 'current',
    nature: 'forecast',
    url: endpoint('https://api.open-meteo.com', { past_hours: '73', forecast_hours: '48' }),
  },
  {
    id: 'historical-run',
    nature: 'archived_forecast',
    url: endpoint('https://single-runs-api.open-meteo.com', {
      run: '2025-03-09T12:00', forecast_days: '3',
    }),
  },
  {
    id: 'historical-antecedent',
    nature: 'archived_forecast_stitched',
    url: endpoint('https://historical-forecast-api.open-meteo.com', {
      start_date: '2025-03-06', end_date: '2025-03-10',
    }),
  },
];
const startedAt = new Date().toISOString();
const stamp = startedAt.replaceAll(':', '-').replaceAll('.', '-');
const directory = fileURLToPath(new URL('../data/probes/' + stamp + '/', import.meta.url));
await mkdir(directory, { recursive: true });

function checksFor(body) {
  const times = body?.hourly?.time;
  const values = body?.hourly?.precipitation;
  const shape = Array.isArray(times) && Array.isArray(values) && times.length > 0 && times.length === values.length;
  const epochs = shape ? times.map(value => Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + 'Z')) : [];
  const hourly = shape && epochs.every(Number.isFinite)
    && epochs.every((time, i) => i === 0 || time - epochs[i - 1] === 3_600_000);
  const nonNull = shape ? values.filter(value => value !== null) : [];
  return {
    aligned_arrays: shape,
    precipitation_unit_mm: body?.hourly_units?.precipitation === 'mm',
    utc_offset_zero: body?.utc_offset_seconds === 0,
    hourly_timestamps: hourly,
    finite_nonnegative_values: shape && nonNull.every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0),
    samples: shape ? times.length : 0,
    null_samples: shape ? values.filter(value => value === null).length : null,
    first_time: shape ? times[0] : null,
    last_time: shape ? times.at(-1) : null,
  };
}

const results = await Promise.all(requests.map(async request => {
  const before = Date.now();
  try {
    const response = await fetch(request.url, { signal: AbortSignal.timeout(20_000) });
    const raw = await response.text();
    await writeFile(resolve(directory, request.id + '.response.txt'), raw);
    let body;
    try { body = JSON.parse(raw); } catch { body = null; }
    const checks = response.ok ? checksFor(body) : null;
    const reference = request.id === 'current'
      ? new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString()
      : '2025-03-10T12:00:00Z';
    let windows = null;
    if (checks?.hourly_timestamps && checks.precipitation_unit_mm && checks.utc_offset_zero) {
      const time = Date.parse(reference);
      const before = hours => new Date(time - hours * 3_600_000).toISOString();
      const after = hours => new Date(time + hours * 3_600_000).toISOString();
      windows = request.id === 'historical-run' ? {
        reference_time: reference,
        forecast_6h: rainfallWindow(body, reference, after(6)),
        forecast_24h: rainfallWindow(body, reference, after(24)),
      } : request.id === 'historical-antecedent' ? {
        reference_time: reference,
        antecedent_24h: rainfallWindow(body, before(24), reference),
        antecedent_72h: rainfallWindow(body, before(72), reference),
      } : {
        reference_time: reference,
        antecedent_24h: rainfallWindow(body, before(24), reference),
        antecedent_72h: rainfallWindow(body, before(72), reference),
        forecast_6h: rainfallWindow(body, reference, after(6)),
        forecast_24h: rainfallWindow(body, reference, after(24)),
      };
    }
    const usable = Boolean(response.ok && checks?.aligned_arrays
      && checks.precipitation_unit_mm && checks.utc_offset_zero
      && checks.hourly_timestamps && checks.finite_nonnegative_values && windows
      && Object.entries(windows).every(([key, value]) => (
        key === 'reference_time' || value.status === 'complete'
      )));
    const result = {
      ...request, retrieved_at: new Date().toISOString(),
      status: response.status, response_date: response.headers.get('date'),
      elapsed_ms: Date.now() - before,
      sha256: createHash('sha256').update(raw).digest('hex'),
      response_grid: body ? {
        latitude: body.latitude, longitude: body.longitude, elevation: body.elevation,
      } : null,
      checks,
      windows,
      usable_for_requested_windows: usable,
      error: response.ok ? (usable ? null : 'required_checks_failed') : (body?.reason || raw.slice(0, 300)),
    };
    return result;
  } catch (error) {
    return {
      ...request, retrieved_at: new Date().toISOString(), status: null,
      elapsed_ms: Date.now() - before,
      error: error.cause?.code || error.message,
    };
  }
}));
const summary = {
  started_at: startedAt, completed_at: new Date().toISOString(),
  purpose: 'Prueba de acceso y estructura; no calcula índices ni valida capacidad predictiva.',
  point, requested_model: model,
  limitations: [
    'Un punto no prueba cobertura de una cuenca ni resolución de tormentas locales.',
    'El producto antecedente archivado es una serie ensamblada; no prueba disponibilidad exacta en una decisión histórica.',
    'No se han calibrado umbrales, calculado HAND ni producido estimaciones de amenaza.',
  ],
  results,
};
await writeFile(resolve(directory, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
process.stdout.write(JSON.stringify({ directory, ...summary }, null, 2) + '\n');
if (results.some(result => !result.usable_for_requested_windows)) process.exitCode = 1;
