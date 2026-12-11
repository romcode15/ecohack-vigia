import { reportLabels } from './reports.ts';
import type { ReportCategory } from './reports.ts';

export type ReportReceipt = { report_id: string; hazard: ReportCategory; cell_id: string;
  received_at: string; publication_status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  version: number; decided_at: string | null; reason: string };
export type ReportReceiptPage = { schema_version: 'report-receipts-1'; reports: ReportReceipt[];
  generated_at: string; retention_days: 30 };
export const receiptLabels = { pending: 'En revisión', approved: 'Publicado', rejected: 'Rechazado', withdrawn: 'Retirado' };
export const isReportCredential = (v: unknown): v is string => typeof v === 'string' && /^rpt_[A-Za-z0-9_-]{43}$/.test(v);
const date = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
export function parseReportReceipts(v: any): ReportReceiptPage {
  if (!v || v.schema_version !== 'report-receipts-1' || v.retention_days !== 30 || !date(v.generated_at)
    || !Array.isArray(v.reports) || v.reports.length > 50 || !v.reports.every((r: any) => r
      && /^rep_[a-f0-9]{32}$/.test(r.report_id) && Object.hasOwn(reportLabels, r.hazard)
      && /^[0-9a-f]{15}$/.test(r.cell_id) && date(r.received_at) && Object.hasOwn(receiptLabels, r.publication_status)
      && Number.isSafeInteger(r.version) && r.version >= 0 && (r.decided_at === null || date(r.decided_at))
      && typeof r.reason === 'string' && r.reason.length <= 600)
    || new Set(v.reports.map((r: any) => r.report_id)).size !== v.reports.length) throw new Error('No se pudo comprobar el estado de tus reportes.');
  return v;
}
