export const effectLabels = { road_closed: 'Vía totalmente cerrada', bridge_impassable: 'Puente sin paso', active_overflow: 'Desbordamiento activo' };
export const attentionLabels = { pending: 'Atención pendiente', in_progress: 'En atención', resolved: 'Resolución registrada' };
export type PublicIncident = {
  incident_id: string; report_id: string; data_mode: 'real'; cell_id: string;
  effect: keyof typeof effectLabels; attention: keyof typeof attentionLabels;
  validity: 'current' | 'expired'; evidence_at: string; reviewed_at: string; valid_until: string;
  resolved_at: string | null; version: number; provisional: true; review_label: string; notice: string;
};
const date = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
export function isPublicIncident(v: any): v is PublicIncident {
  return !!v && /^inc_[a-f0-9]{32}$/.test(v.incident_id) && /^rep_[a-f0-9]{32}$/.test(v.report_id)
    && v.data_mode === 'real' && /^87[0-9a-f]{13}$/.test(v.cell_id)
    && Object.hasOwn(effectLabels, v.effect) && Object.hasOwn(attentionLabels, v.attention)
    && ['current', 'expired'].includes(v.validity) && ['evidence_at', 'reviewed_at', 'valid_until'].every(k => date(v[k]))
    && Date.parse(v.evidence_at) <= Date.parse(v.reviewed_at) && Date.parse(v.evidence_at) < Date.parse(v.valid_until)
    && (v.resolved_at === null || date(v.resolved_at)) && (v.attention !== 'resolved' || date(v.resolved_at))
    && Number.isSafeInteger(v.version) && v.version > 0 && v.provisional === true
    && typeof v.review_label === 'string' && typeof v.notice === 'string';
}
