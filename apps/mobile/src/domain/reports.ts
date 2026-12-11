import { isPublicIncident } from './incidents.ts';
import type { PublicIncident } from './incidents.ts';
export type ReportMode = 'real' | 'demonstration';
export type ReportCategory = 'flood' | 'landslide' | 'road' | 'sinkhole' | 'other';
export type Position = [number, number];
export type ReportZone = {
  type: 'Feature'; id: string;
  properties: { label: string; display_point: Position };
  geometry: { type: 'Polygon'; coordinates: Position[][] }
    | { type: 'MultiPolygon'; coordinates: Position[][][] };
};
export type ReportTerritory = {
  type: 'FeatureCollection'; features: ReportZone[];
  metadata: { notice: string; source: { attribution: string; license_url: string; notice: string } };
};
export type CitizenReport = {
  report_id: string; hazard: ReportCategory; cell_id: string;
  reported_at: string; received_at: string;
  review_status: 'pending'; data_mode: ReportMode;
  publication_status?: 'approved'; moderation_source?: 'staff' | 'gemini';
  incident?: PublicIncident;
};
export type ReportPage = {
  reports: CitizenReport[]; data_mode: ReportMode; next_cursor: string | null;
  generated_at: string; review_available: boolean;
  coordination?: { active: boolean; active_until: string | null; version: number };
};
export const reportLabels: Record<ReportCategory, string> = {
  flood: 'Inundación', landslide: 'Derrumbe', road: 'Vía / puente', sinkhole: 'Socavón', other: 'Otro',
};
export const reportColors: Record<ReportCategory, string> = {
  flood: '#246BA0', landslide: '#7954A1', road: '#886039', sinkhole: '#A33A5B', other: '#56636E',
};

function inRing([x, y]: Position, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    const cross = (x - a) * (d - b) - (y - b) * (c - a);
    if (Math.abs(cross) < 1e-12 && x >= Math.min(a, c) && x <= Math.max(a, c)
      && y >= Math.min(b, d) && y <= Math.max(b, d)) return true;
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}
export function zoneAt(territory: ReportTerritory, longitude: number, latitude: number): ReportZone | null {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
  const p: Position = [longitude, latitude];
  return territory.features.find(zone => {
    const polygons = zone.geometry.type === 'Polygon' ? [zone.geometry.coordinates] : zone.geometry.coordinates;
    return polygons.some(rings => inRing(p, rings[0]) && !rings.slice(1).some(ring => inRing(p, ring)));
  }) || null;
}
export function zoneFromMessage(value: unknown, territory: ReportTerritory): ReportZone | null {
  if (typeof value !== 'object' || !value) return null;
  const v = value as Record<string, unknown>;
  if (v.type === 'vigia:report-zone') return territory.features.find(zone => zone.id === v.cellId) || null;
  return v.type === 'vigia:report-point' && typeof v.longitude === 'number' && typeof v.latitude === 'number'
    ? zoneAt(territory, v.longitude, v.latitude) : null;
}
function date(value: unknown): value is string {
  return typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value));
}
export function parseReportPage(value: unknown, mode: ReportMode, territory: ReportTerritory): ReportPage {
  const v = value as ReportPage;
  const ids = new Set(territory.features.map(z => z.id));
  if (!v || v.data_mode !== mode || !Array.isArray(v.reports) || !date(v.generated_at)
    || typeof v.review_available !== 'boolean'
    || (v.next_cursor !== null && typeof v.next_cursor !== 'string')) throw new Error('Respuesta de reportes no válida.');
  const seen = new Set<string>();
  for (const r of v.reports) {
    if (!r || typeof r.report_id !== 'string' || !/^rep_[a-f0-9]{32}$/.test(r.report_id)
      || seen.has(r.report_id) || r.data_mode !== mode || !Object.hasOwn(reportLabels, r.hazard)
      || !ids.has(r.cell_id) || r.review_status !== 'pending'
      || !date(r.reported_at) || !date(r.received_at)) throw new Error('Reporte fuera del contrato o del modo seleccionado.');
    if (mode === 'real' && (r.publication_status !== 'approved'
      || !['staff', 'gemini'].includes(r.moderation_source || ''))) throw new Error('Reporte sin publicación aprobada.');
    if (r.incident && (!isPublicIncident(r.incident) || r.incident.report_id !== r.report_id || r.incident.cell_id !== r.cell_id)) throw new Error('La revisión del reporte no corresponde a esta publicación.');
    seen.add(r.report_id);
  }
  if (v.coordination && (typeof v.coordination.active !== 'boolean' || (v.coordination.active_until !== null && !date(v.coordination.active_until)) || !Number.isSafeInteger(v.coordination.version))) throw new Error('Disponibilidad de revisión no válida.');
  return v;
}
