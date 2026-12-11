import type { Hazard, Level } from './risk.ts';
import { isPublicIncident, effectLabels } from './incidents.ts';
import type { PublicIncident } from './incidents.ts';

type OriginalBase = { title: string; text: string; data_mode: 'real'; created_at: string; valid_until: string };
export type ModelOriginal = OriginalBase & { hazard: Hazard; horizon_hours: 6 | 24; level: Level;
  kind: 'priority' | 'preventive' | 'decrease'; zone_label: string; reference_time: string; run_id: string;
  rule_version: string; provisional: true; coverage: 'partial'; provenance: 'system_estimate' };
export type IncidentOriginal = OriginalBase & { kind: 'incident' | 'incident_update' | 'incident_resolved';
  hazard: null; level: null; horizon_hours: null; run_id: null; effect: keyof typeof effectLabels;
  incident_id: string; notice_revision: number; evidence_at: string; reviewed_at: string; reference_time: string;
  rule_version: string; provisional: true; coverage: 'reported_area'; provenance: 'citizen_report_reviewed_by_staff' };
export type WithdrawnOriginal = OriginalBase & { kind: 'incident_withdrawn'; provenance: 'publication_withdrawn' };
export type Alert = { id: string; episode_id: string; version: number;
  status: 'active' | 'expired' | 'superseded' | 'withdrawn'; opened_at: string | null;
  zones: string[]; original: ModelOriginal | IncidentOriginal | WithdrawnOriginal };
export type AlertCondition = { zone: string; hazard: Hazard; horizon_hours: 6 | 24; level: Level;
  estimated_cells: number; unknown_cells: number; coverage: 'partial' | 'unavailable';
  reference_time: string | null; valid_until: string | null; reason: string | null };
export type AlertPage = { schema_version: 'alerts-1' | 'alerts-2'; alerts: Alert[]; current: AlertCondition[];
  next_cursor: string | null; generated_at: string; emission_status: 'in_app'; push_enabled: false; notice: string };
export type AlertDetail = { schema_version: 'alerts-1' | 'alerts-2'; alert: Alert; history: Alert[]; current: AlertCondition[];
  incident_current?: PublicIncident | null; generated_at: string; push_enabled: false };
const date = (s: unknown) => typeof s === 'string' && Number.isFinite(Date.parse(s));
const id = (s: unknown) => typeof s === 'string' && /^evt_[a-f0-9]{32}$/.test(s);
export function alertId(value: string): string { if (!id(value)) throw new Error('El aviso no es válido.'); return value; }
function checkAlert(a: any): boolean {
  const o = a?.original;
  if (!a || !id(a.id) || !/^ep_[a-f0-9]{32}$/.test(a.episode_id) || !Number.isSafeInteger(a.version) || a.version < 1
    || !['active', 'expired', 'superseded', 'withdrawn'].includes(a.status) || !(a.opened_at === null || date(a.opened_at))
    || !Array.isArray(a.zones) || a.zones.length > 3 || !a.zones.every((z: unknown) => typeof z === 'string' && /^87[0-9a-f]{13}$/.test(z))
    || !o || o.data_mode !== 'real' || !date(o.created_at) || !date(o.valid_until)
    || !['title', 'text'].every(k => typeof o[k] === 'string' && o[k].length > 0 && o[k].length <= 1200)) return false;
  if (o.kind === 'incident_withdrawn') return a.status === 'withdrawn' && !a.zones.length && o.provenance === 'publication_withdrawn';
  if (!a.zones.length || a.status === 'withdrawn' || o.provisional !== true || !date(o.reference_time)
    || Date.parse(o.reference_time) > Date.parse(o.created_at) || Date.parse(o.created_at) >= Date.parse(o.valid_until)) return false;
  if (o.provenance === 'system_estimate') return ['flood', 'landslide'].includes(o.hazard) && [6, 24].includes(o.horizon_hours)
    && ['low', 'moderate', 'high'].includes(o.level) && ['priority', 'preventive', 'decrease'].includes(o.kind)
    && o.coverage === 'partial' && ['zone_label', 'run_id', 'rule_version'].every(k => typeof o[k] === 'string' && o[k].length > 0);
  return o.provenance === 'citizen_report_reviewed_by_staff' && ['incident', 'incident_update', 'incident_resolved'].includes(o.kind)
    && o.hazard === null && o.level === null && o.horizon_hours === null && o.run_id === null
    && Object.hasOwn(effectLabels, o.effect) && /^inc_[a-f0-9]{32}$/.test(o.incident_id)
    && Number.isSafeInteger(o.notice_revision) && o.notice_revision > 0 && date(o.evidence_at) && date(o.reviewed_at)
    && Date.parse(o.evidence_at) <= Date.parse(o.reviewed_at) && o.coverage === 'reported_area' && o.rule_version === 'incidents-1';
}
function checkBase(v: any): boolean {
  return !!v && ['alerts-1', 'alerts-2'].includes(v.schema_version) && v.push_enabled === false && date(v.generated_at)
    && Array.isArray(v.current) && v.current.length <= 12 && v.current.every((s: any) => s && /^87[0-9a-f]{13}$/.test(s.zone)
      && ['flood', 'landslide'].includes(s.hazard) && [6, 24].includes(s.horizon_hours) && ['high', 'moderate', 'low', 'unknown'].includes(s.level)
      && ['estimated_cells', 'unknown_cells'].every(k => Number.isSafeInteger(s[k]) && s[k] >= 0)
      && ['partial', 'unavailable'].includes(s.coverage) && (s.reference_time === null || date(s.reference_time))
      && (s.valid_until === null || date(s.valid_until)) && (s.reason === null || typeof s.reason === 'string'));
}
function versions(v: any, alerts: Alert[]): boolean {
  return v.schema_version === 'alerts-2' || alerts.every(a => a.original.provenance === 'system_estimate');
}
export function parseAlertPage(v: any): AlertPage {
  if (!checkBase(v) || !Array.isArray(v.alerts) || v.alerts.length > 50 || !v.alerts.every(checkAlert) || !versions(v, v.alerts)
    || (v.next_cursor !== null && !id(v.next_cursor)) || v.emission_status !== 'in_app' || typeof v.notice !== 'string') throw new Error('No se pudo comprobar la bandeja de avisos.');
  return v;
}
export function parseAlertDetail(v: any): AlertDetail {
  if (!checkBase(v) || !checkAlert(v.alert) || !Array.isArray(v.history) || v.history.length > 50 || !v.history.every(checkAlert)
    || !versions(v, [v.alert, ...v.history]) || v.history.some((a: Alert) => a.episode_id !== v.alert.episode_id)
    || (v.incident_current != null && (!isPublicIncident(v.incident_current) || v.incident_current.incident_id !== v.alert.original.incident_id))) throw new Error('No se pudo comprobar el detalle del aviso.');
  return v;
}