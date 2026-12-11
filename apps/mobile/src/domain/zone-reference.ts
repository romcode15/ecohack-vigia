import { referencePlace, preventionZones } from '../generated/zone-references.ts';
import type { RiskCell, RiskCollection } from './risk.ts';

type Point = { latitude: number; longitude: number };
const rad = (degrees: number) => degrees * Math.PI / 180;
const directions = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
const numbers = new Map(preventionZones.map(zone => [zone.id, zone.number]));

/** Small convex H3 polygons: vertex mean is an approximate representative centre. */
export function zoneCenter(cell: Pick<RiskCell, 'geometry'>): Point | null {
  const ring = cell.geometry.coordinates[0];
  if (!ring || ring.length < 4) return null;
  const points = ring.slice(0, -1);
  if (points.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  return { longitude: points.reduce((sum, p) => sum + p[0], 0) / points.length,
    latitude: points.reduce((sum, p) => sum + p[1], 0) / points.length };
}

export function relativePosition(point: Point, origin: Point = referencePlace) {
  const a = rad(origin.latitude), b = rad(point.latitude), dl = rad(point.longitude - origin.longitude);
  const hav = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(dl / 2) ** 2;
  const distanceKm = 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, hav))));
  const bearing = (Math.atan2(Math.sin(dl) * Math.cos(b), Math.cos(a) * Math.sin(b)
    - Math.sin(a) * Math.cos(b) * Math.cos(dl)) * 180 / Math.PI + 360) % 360;
  return { distanceKm, direction: directions[Math.round(bearing / 45) % 8] };
}

export function geographicReference(cell: Pick<RiskCell, 'geometry'>): string {
  const point = zoneCenter(cell);
  if (!point) return 'Referencia geográfica no disponible';
  const { distanceKm, direction } = relativePosition(point);
  return distanceKm < 1 ? 'Cerca del punto de referencia de Alluriquín'
    : `Aprox. ${Math.round(distanceKm)} km al ${direction} de Alluriquín`;
}

/** Stable numbers survive layer order changes, refreshes and missing cells. */
export function zoneLabel(cell: Pick<RiskCell, 'id'>, data?: RiskCollection): string {
  const number = numbers.get(cell.id);
  if (number !== undefined) return `Zona ${number}`;
  if (data?.metadata.execution_mode === 'demo') {
    const index = data.features.map(item => item.id).sort().indexOf(cell.id);
    return index >= 0 ? `Zona de ejemplo ${index + 1}` : 'Zona de ejemplo';
  }
  return 'Zona del río Damas';
}

export const zoneReferenceSource = { provider: referencePlace.provider, uri: referencePlace.uri,
  licenseUrl: referencePlace.license_url, osmVersion: referencePlace.osm_version };
