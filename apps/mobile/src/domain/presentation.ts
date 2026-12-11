import { formatTime } from './risk.ts';
import type { RiskCollection } from './risk.ts';

/** Age of the actual calculation, never the time of the UI fetch. */
export function dataAge(calculated: string | null, now: string): string {
  const age = Date.parse(now) - Date.parse(calculated || '');
  if (!Number.isFinite(age)) return 'Fecha no disponible';
  if (age < 0) return 'Fecha posterior a la consulta; revisar referencia';
  if (age < 60_000) return 'Calculado hace menos de un minuto';
  if (age < 3_600_000) return `Calculado hace ${Math.floor(age / 60_000)} min`;
  if (age < 86_400_000) return `Calculado hace ${Math.floor(age / 3_600_000)} h`;
  return `Calculado el ${formatTime(calculated)} (Ecuador)`;
}

export function horizonText(data: RiskCollection): string {
  return data.metadata.execution_mode === 'operational'
    ? `Ventana de ${data.metadata.horizon_hours} h desde ${formatTime(data.metadata.reference_time)}`
    : `${data.metadata.horizon_hours} h desde la referencia del ${formatTime(data.metadata.reference_time)}`;
}

/** Current catalog has IDs, not verified neighborhood names. */
export function selectedZoneLabel(index?: number): string {
  return index !== undefined && index >= 0 ? `Zona del piloto ${index + 1}` : 'Zona seleccionada en el mapa';
}
