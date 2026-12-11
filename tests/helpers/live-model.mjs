/** Controlled operational contract examples for tests. Never a data source for the app. */
export function liveLayer(historical) {
  const doc = structuredClone(historical), m = doc.metadata;
  if (m.sources.some(source => source.nature === 'synthetic')) throw new Error('Use a real-source replay in this test helper.');
  const ref = Date.parse(m.reference_time), at = minutes => new Date(ref + minutes * 60_000).toISOString();
  m.schema_version = '0.1.3'; m.execution_mode = 'operational'; m.generated_at = at(3);
  m.notice = 'Ejemplo controlado de contrato operativo para pruebas; no publicación real.';
  m.operational_context = {
    policy_version: 'live-hourly-v1', capture_started_at: at(1), capture_completed_at: at(2),
    valid_until: at(60), issuance_known: false, antecedent_kind: 'model_estimate', historical_availability: 'not_established',
  };
  for (const source of m.sources) if (source.nature === 'captured_model_series') {
    source.nature = 'live_model_series'; source.retrieved_at = at(2); source.issued_at = null;
  }
  for (const cell of doc.features) if (cell.properties.level !== 'unknown') Object.assign(cell.properties, {
    calculated_at: m.generated_at, valid_from: m.reference_time, valid_until: at(60),
  });
  return doc;
}

export function liveDescriptor(doc) {
  const m = doc.metadata, run = m.run_id.replace(/-(?:flood|landslide)-(?:6|24)h$/, '');
  return { run, execution_mode: 'operational', reference_time: m.reference_time,
    valid_until: m.operational_context.valid_until, risk_cells_path: `/api/v1/publications/${run}/risk-cells`,
    layers: ['flood', 'landslide'].flatMap(hazard => [6, 24].map(horizon_hours => ({ hazard, horizon_hours, sha256: 'a'.repeat(64) }))),
  };
}
