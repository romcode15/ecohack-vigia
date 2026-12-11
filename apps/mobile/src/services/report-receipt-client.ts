import { normalizeApiUrl } from '../domain/api-url.ts';
import { isReportCredential, parseReportReceipts } from '../domain/report-receipts.ts';
import type { ReportVault } from './report-receipt-vault';

export type ReportAuthorization = { headers: Record<string, string>; credentials: 'include' | 'omit' };
export class ReportReceiptClient {
  private token: string | null = null;
  private csrf: string | null = null;
  private base: string;
  private platform: 'web' | 'android' | 'ios';
  private vault: ReportVault;
  constructor(base: string, platform: 'web' | 'android' | 'ios', vault: ReportVault) {
    this.base = normalizeApiUrl(base); this.platform = platform; this.vault = vault;
  }
  private async restore() { if (this.platform !== 'web' && !this.token) this.token = await this.vault.load(); }
  private auth(): ReportAuthorization {
    return { headers: this.platform === 'web' ? (this.csrf ? { 'X-Vigia-Report-CSRF': this.csrf } : {})
      : this.token ? { Authorization: 'Bearer ' + this.token } : {}, credentials: this.platform === 'web' ? 'include' : 'omit' };
  }
  private async request(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<any> {
    const controller = new AbortController(), cancel = () => controller.abort();
    const timer = setTimeout(cancel, 10_000);
    signal?.addEventListener('abort', cancel, { once: true }); if (signal?.aborted) cancel();
    try {
      const auth = this.auth();
      const response = await fetch(this.base + '/api/v1/reports' + path, { ...auth, method,
        headers: { ...auth.headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        signal: controller.signal, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      if (!response.ok) throw new Error(response.status === 401 ? 'No está disponible el comprobante de este dispositivo.'
        : response.status === 429 ? 'Espera un momento antes de consultar tus reportes.' : 'No se pudo confirmar el estado de tus reportes.');
      return response.status === 204 ? null : await response.json();
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
  }
  async authorization(signal?: AbortSignal): Promise<ReportAuthorization> {
    await this.restore();
    const result = await this.request('/receipt', 'POST', { platform: this.platform }, signal);
    if (result?.schema_version !== 'report-receipt-1') throw new Error('No se pudo preparar el comprobante del reporte.');
    if (this.platform === 'web') {
      if (!/^[a-f0-9]{64}$/.test(result.csrf_token) || result.credential !== undefined) throw new Error('El comprobante web no es válido.');
      this.csrf = result.csrf_token;
    } else {
      if (!isReportCredential(result.credential)) throw new Error('El comprobante del dispositivo no es válido.');
      await this.vault.save(result.credential); this.token = result.credential;
    }
    return this.auth();
  }
  async mine() { await this.restore(); return parseReportReceipts(await this.request('/mine')); }
  async forget() { await this.authorization(); await this.request('/receipt', 'DELETE'); await this.vault.remove(); this.token = null; this.csrf = null; }
}
