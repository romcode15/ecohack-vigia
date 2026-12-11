import { contextKey, formatTime, hazardLabels, levelLabels, reasonLabels, viewLevel } from './risk.ts';
import type { RiskCell, RiskCollection } from './risk.ts';

export type GuidedQuestion = 'status' | 'sources';
export type Explanation = {
  context: string; zone: string; hazard: string; horizon: number; referenceTime: string;
  calculatedAt: string | null; validUntil: string | null; asOf: string; text: string;
};
/** A copied, read-only answer snapshot: changing the selection cannot retarget it. */
export function explainSelection(data: RiskCollection, selection: Pick<RiskCell, 'id'>, asOf: string, question: GuidedQuestion): Explanation {
  const cell = data.features.find(item => item.id === selection.id);
  if (!cell) throw new Error('La celda no pertenece a esta consulta.');
  const level = viewLevel(cell, asOf);
  const p = cell.properties;
  const providers = data.metadata.sources.filter(source => p.source_ids.includes(source.id)).map(source => source.provider);
  const status = level === 'unknown'
    ? 'No hay estimación vigente suficiente para esta selección. '
      + (p.level !== 'unknown' ? 'El cálculo disponible está vencido o fuera de su periodo de vigencia.'
        : p.quality.reason_codes.map(code => reasonLabels[code]).join('. '))
    : 'El nivel mostrado es ' + levelLabels[level].toLowerCase() + ', con índice ' + p.index + ' de 100. '
      + (p.quality.status === 'partial' ? 'La estimación cubre solo parte de la celda. ' : '')
      + 'Es una estimación de condiciones, no una probabilidad ni una garantía de seguridad.';
  return {
    context: contextKey(data, cell.id), zone: p.label, hazard: hazardLabels[data.metadata.hazard],
    horizon: data.metadata.horizon_hours, referenceTime: data.metadata.reference_time,
    calculatedAt: p.calculated_at, validUntil: p.valid_until, asOf,
    text: question === 'sources'
      ? (data.metadata.execution_mode === 'demo' ? 'Datos sintéticos de demostración. '
        : data.metadata.execution_mode === 'historical_replay'
          ? 'Reconstrucción exploratoria del motor preventivo del Damas; no es un pronóstico oficial. ' : '')
        + (providers.length ? 'Fuentes declaradas: ' + providers.join('; ') + '. ' : 'No hay fuentes utilizables para una estimación actual. ')
        + (p.valid_until ? 'Vigencia hasta ' + formatTime(p.valid_until).replace(/\.?$/, '. ') : '') + status
      : status,
  };
}
