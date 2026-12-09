import type { ReportCategory, ReportMode } from './reports.ts';

type ReportDraft = { hazard: ReportCategory; description: string; cell_id: string; data_mode: ReportMode };
export type PendingReport = { server: string; fingerprint: string; body: ReportDraft & { reported_at: string; submission_key: string } };

/** Identificador de deduplicación; no es una credencial ni acredita identidad. */
function submissionKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const n = Math.floor(Math.random() * 16);
    return (character === 'x' ? n : (n & 3) | 8).toString(16);
  });
}

/** Conservar clave y fecha tras una respuesta perdida; un cambio de contenido crea otro envío. */
export function prepareReport(previous: PendingReport | null, server: string, draft: ReportDraft,
  now = new Date().toISOString()): PendingReport {
  const fingerprint = JSON.stringify([draft.hazard, draft.description, draft.cell_id, draft.data_mode]);
  if (previous?.server === server && previous.fingerprint === fingerprint) return previous;
  return { server, fingerprint, body: { ...draft, reported_at: now, submission_key: submissionKey() } };
}
