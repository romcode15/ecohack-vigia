const HOUR = 3_600_000;

/**
 * Open-Meteo precipitation is labelled at the end of the preceding hour.
 * Sum samples with timestamps in (start, end], never replace gaps with zero.
 * This helper requires UTC and whole-hour windows; no temporal interpolation.
 */
export function rainfallWindow(body, start, end) {
  const first = Date.parse(start);
  const last = Date.parse(end);
  if (!Number.isFinite(first) || !Number.isFinite(last) || first >= last
    || first % HOUR !== 0 || last % HOUR !== 0) {
    throw new TypeError('La ventana debe tener extremos UTC alineados a horas completas.');
  }
  if (body.utc_offset_seconds !== 0 || body.hourly_units?.precipitation !== 'mm') {
    throw new TypeError('La fuente debe declarar UTC y precipitación en mm.');
  }
  const times = body.hourly?.time;
  const values = body.hourly?.precipitation;
  if (!Array.isArray(times) || !Array.isArray(values) || times.length !== values.length) {
    throw new TypeError('Series horarias sin correspondencia.');
  }
  const byTime = new Map();
  for (const [i, value] of times.entries()) {
    const time = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + 'Z');
    if (!Number.isFinite(time) || byTime.has(time)) {
      throw new TypeError('Tiempos inválidos o repetidos en la fuente.');
    }
    byTime.set(time, values[i]);
  }
  let total = 0;
  const missing = [];
  const expected = (last - first) / HOUR;
  for (let time = first + HOUR; time <= last; time += HOUR) {
    const value = byTime.get(time);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      missing.push(new Date(time).toISOString());
    } else {
      total += value;
    }
  }
  return {
    period_start: new Date(first).toISOString(),
    period_end: new Date(last).toISOString(),
    status: missing.length ? 'incomplete' : 'complete',
    total_mm: missing.length ? null : Math.round(total * 1e6) / 1e6,
    expected_samples: expected,
    usable_samples: expected - missing.length,
    missing_timestamps: missing,
  };
}
