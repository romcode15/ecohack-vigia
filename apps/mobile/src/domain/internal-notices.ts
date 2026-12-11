import type { Alert } from './alerts.ts';
import type { ReportReceipt } from './report-receipts.ts';

export type InternalNotice = { id: string; source: 'risk' | 'report'; revision: number; entity: string;
  title: string; text: string; expires: string | null; created: string };
export type NoticeLedger = Record<string, { revision: number; at: string }>;
export function alertNotices(alerts: Alert[], now: string): InternalNotice[] {
  return alerts.filter(a => a.status === 'active' && a.opened_at === null && Date.parse(a.original.valid_until) > Date.parse(now)
    && Date.parse(a.original.created_at) <= Date.parse(now)).map(a => ({ id: a.id, source: 'risk', revision: a.version,
      entity: a.id, title: a.original.title, text: a.original.text, expires: a.original.valid_until, created: a.original.created_at }));
}
export function reportNotices(reports: ReportReceipt[]): InternalNotice[] {
  return reports.filter(r => r.publication_status !== 'pending').map(r => ({ id: r.report_id + ':' + r.version,
    source: 'report', entity: r.report_id, revision: r.version, created: r.decided_at || r.received_at, expires: null,
    title: r.publication_status === 'approved' ? 'Tu reporte fue publicado' : r.publication_status === 'rejected' ? 'Tu reporte fue rechazado' : 'Tu reporte fue retirado',
    text: r.publication_status === 'approved' ? 'Ya puede consultarse en los reportes de la provincia. La aprobación revisa contenido, no confirma el incidente.' : r.reason,
  }));
}
export function noticeKey(n: InternalNotice) { return n.source + ':' + n.entity; }
export function unseenNotices(items: InternalNotice[], ledger: NoticeLedger, queue: InternalNotice[], now: string) {
  return items.filter(n => (!n.expires || Date.parse(n.expires) > Date.parse(now))
    && (ledger[noticeKey(n)]?.revision ?? -1) < n.revision
    && !queue.some(q => noticeKey(q) === noticeKey(n) && q.revision >= n.revision));
}
export function parseNoticeLedger(raw: string | null): NoticeLedger {
  if (!raw) return {};
  const value = JSON.parse(raw);
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('Historial de avisos no válido.');
  const entries = Object.entries(value).filter(([key, v]: [string, any]) => /^(risk:evt_|report:rep_)[a-f0-9]{32}$/.test(key)
    && v && Number.isSafeInteger(v.revision) && v.revision >= 0 && typeof v.at === 'string' && Number.isFinite(Date.parse(v.at)));
  return Object.fromEntries(entries.sort((a: any, b: any) => Date.parse(b[1].at) - Date.parse(a[1].at)).slice(0, 512)) as NoticeLedger;
}
