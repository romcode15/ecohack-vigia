import { normalizeApiUrl } from '../domain/api-url.ts';
import { alertId, parseAlertPage, parseAlertDetail } from '../domain/alerts.ts';
import { installationPreferences, isInstallationCredential, parseInstallationSnapshot, subscriptionCells } from '../domain/installations.ts';
import type { InstallationCredential, InstallationPreferences, InstallationSnapshot } from '../domain/installations.ts';

export type CredentialVault = {
  load: () => Promise<InstallationCredential | null>;
  save: (value: InstallationCredential) => Promise<void>;
  remove: () => Promise<void>;
};
export class InstallationError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const queues = new Map<string, Promise<unknown>>();

export class InstallationClient {
  private base: string;
  private credential: string | null = null;
  private csrf: string | null = null;
  constructor(apiUrl: string, private platform: 'web' | 'android' | 'ios', private vault: CredentialVault) {
    this.base = normalizeApiUrl(apiUrl);
  }
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const key = this.platform + ':' + this.base;
    const result = (queues.get(key) || Promise.resolve()).catch(() => {}).then(work);
    queues.set(key, result);
    void result.finally(() => { if (queues.get(key) === result) queues.delete(key); }).catch(() => {});
    return result;
  }
  private async request(path: string, method = 'GET', body?: unknown, override?: string, prefix = '/api/v1/installations'): Promise<any> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = override || this.credential;
    if (this.platform !== 'web' && token) headers.Authorization = 'Bearer ' + token;
    if (this.platform === 'web' && this.csrf && method !== 'GET') headers['X-Vigia-Installation-CSRF'] = this.csrf;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(this.base + prefix + path, {
        method, headers, credentials: this.platform === 'web' ? 'include' : 'omit',
        signal: controller.signal, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        const message = response.status === 401 ? 'La vinculación venció o fue revocada. Vuelve a autorizarla.'
          : response.status === 409 ? 'Las zonas o preferencias cambiaron. Revisa y vuelve a sincronizar.'
            : response.status === 429 ? 'Espera un momento antes de volver a vincular o sincronizar.'
              : 'El servidor no pudo guardar la vinculación. Intenta nuevamente.';
        throw new InstallationError(response.status, message);
      }
      return response.status === 204 ? null : await response.json();
    } catch (error) {
      if (error instanceof InstallationError) throw error;
      throw new Error('No se pudo conectar para sincronizar. No se confirmó el cambio en el servidor.');
    } finally { clearTimeout(timer); }
  }
  private accept(value: unknown): InstallationSnapshot {
    const state = parseInstallationSnapshot(value);
    if (state.platform !== this.platform) throw new Error('La vinculación corresponde a otra plataforma.');
    this.csrf = state.csrf_token || null;
    return state;
  }
  private async recover(): Promise<void> {
    if (this.platform === 'web') return;
    const saved = await this.vault.load();
    this.credential = saved?.current || null;
    if (saved?.pending) {
      try {
        await this.request('/me/credential/confirm', 'POST', undefined, saved.pending);
        this.credential = saved.pending;
        await this.vault.save({ current: saved.pending });
      } catch (error) {
        if (!(error instanceof InstallationError) || error.status !== 401) throw error;
        // Pending rotation expired: the previous credential was never revoked.
        await this.vault.save({ current: saved.current });
      }
    }
  }
  private async read(): Promise<InstallationSnapshot | null> {
    if (this.platform !== 'web' && !this.credential) return null;
    let state: InstallationSnapshot;
    try { state = this.accept(await this.request('/me')); }
    catch (error) { if (error instanceof InstallationError && error.status === 401) return null; throw error; }
    if (this.platform === 'web' && state.credential_pending) {
      await this.request('/me/credential/confirm', 'POST');
      state = this.accept(await this.request('/me'));
    }
    return state;
  }
  private async enroll(): Promise<InstallationSnapshot> {
    const result = await this.request('', 'POST', { platform: this.platform, consent: true, consent_version: 'zones-v1' });
    const state = this.accept(result);
    if (this.platform !== 'web') {
      if (!isInstallationCredential(result.credential)) throw new Error('No se recibió una credencial de instalación válida.');
      this.credential = result.credential;
      try { await this.vault.save({ current: result.credential }); }
      catch {
        // Enrollment has no zones yet. Revoke it if local secure persistence failed.
        try { await this.request('/me', 'DELETE'); } catch { /* empty record expires server-side */ }
        this.credential = null;
        throw new Error('No se pudo guardar la vinculación de forma segura. Las favoritas siguen en el dispositivo.');
      }
    }
    return state;
  }
  synchronize(favorites: { id: string }[], preferences: InstallationPreferences, allowEnrollment = false) {
    const cells = subscriptionCells(favorites), prefs = installationPreferences(preferences);
    return this.serial(async () => {
      await this.recover();
      let state = await this.read();
      if (!state && allowEnrollment) state = await this.enroll();
      if (!state) throw new InstallationError(401, 'La vinculación venció o fue revocada. Vuelve a autorizarla.');
      state = this.accept(await this.request('/me/subscriptions', 'PUT', { version: state.version, subscriptions: cells }));
      return this.accept(await this.request('/me/preferences', 'PUT', { version: state.version, preferences: prefs }));
    });
  }
  revoke() {
    return this.serial(async () => {
      await this.recover();
      if (!await this.read()) throw new InstallationError(401, 'No se pudo autorizar el borrado de esta vinculación.');
      await this.request('/me', 'DELETE');
      this.credential = null; this.csrf = null;
      try { await this.vault.remove(); } catch { /* The retained credential is already revoked. */ }
    });
  }
  rotate() {
    return this.serial(async () => {
      await this.recover();
      if (!await this.read()) throw new InstallationError(401, 'La vinculación no está activa.');
      const result = await this.request('/me/credential/rotate', 'POST');
      if (this.platform !== 'web') {
        if (!this.credential || !isInstallationCredential(result.credential)) throw new Error('Rotación incompleta.');
        await this.vault.save({ current: this.credential, pending: result.credential });
        await this.recover();
      }
      return this.read();
    });
  }
  alerts(cursor?: string) {
    return this.serial(async () => {
      await this.recover();
      if (!await this.read()) throw new InstallationError(401, 'Vincula tus zonas para consultar tus avisos.');
      return parseAlertPage(await this.request(cursor ? '?cursor=' + encodeURIComponent(alertId(cursor)) : '', 'GET', undefined, undefined, '/api/v1/alerts'));
    });
  }
  async alert(event: string, opened = false) {
    const safeId = alertId(event);
    return this.serial(async () => {
      await this.recover();
      if (!await this.read()) throw new InstallationError(401, 'La vinculación ya no está activa.');
      const value = parseAlertDetail(await this.request('/' + safeId + (opened ? '/open' : ''), opened ? 'POST' : 'GET', undefined, undefined, '/api/v1/alerts'));
      if (value.alert.id !== safeId) throw new Error('El detalle recibido corresponde a otro aviso.');
      return value;
    });
  }
}
