import { zoneAt } from './reports.ts';
import type { ReportTerritory, ReportZone } from './reports.ts';

export type LocationReader = {
  permission: () => Promise<boolean>;
  position: () => Promise<{ latitude: number; longitude: number; accuracy: number | null }>;
};

/** Solo devuelve una zona propuesta: la pantalla debe pedir confirmación. */
export async function proposeReportZone(territory: ReportTerritory, reader: LocationReader,
  timeoutMs = 20_000): Promise<{ zone: ReportZone; accuracy: number | null }> {
  if (!await reader.permission()) throw new Error('No se concedió permiso. Puedes elegir el lugar en el mapa o en la lista.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      reader.position(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('La ubicación tardó demasiado. Puedes elegir el lugar manualmente.')), timeoutMs); }),
    ]);
    const zone = zoneAt(territory, position.longitude, position.latitude);
    if (!zone) throw new Error('La ubicación no corresponde a una zona de reporte dentro de la provincia. Elige dónde ocurrió el incidente.');
    const accuracy = position.accuracy;
    return { zone, accuracy: accuracy !== null && Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null };
  } finally { if (timer) clearTimeout(timer); }
}
