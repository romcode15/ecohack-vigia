import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { normalizeApiUrl } from '../domain/api-url.ts';
import { defaultInstallationPreferences, installationPreferences, installationStorageKey } from '../domain/installations.ts';
import type { InstallationPreferences, InstallationSnapshot } from '../domain/installations.ts';
import type { AlertPage, AlertDetail } from '../domain/alerts.ts';
import { InstallationClient, InstallationError } from '../services/installation-repository';
import { installationVault } from '../services/installation-vault';

type Intent = { enabled: boolean; enrolled: boolean; revocationPending: boolean; preferences: InstallationPreferences };
const initialIntent = (): Intent => ({ enabled: false, enrolled: false, revocationPending: false, preferences: { ...defaultInstallationPreferences } });
export type InstallationSync = {
  status: 'loading' | 'local' | 'syncing' | 'synced' | 'error' | 'paused'; enabled: boolean;
  canConnect: boolean;
  revocationPending: boolean; preferences: InstallationPreferences; error: string | null;
  connect: () => void; disconnect: () => void; retry: () => void;
  setPreferences: (value: Partial<InstallationPreferences>) => void;
  loadAlerts: (cursor?: string) => Promise<AlertPage>;
  loadAlert: (id: string, opened?: boolean) => Promise<AlertDetail>;
};

export function useInstallationSync(apiUrl: string, favorites: { id: string }[], available: boolean): InstallationSync {
  const session = useMemo(() => {
    let base: string;
    try { base = normalizeApiUrl(apiUrl); } catch { return null; }
    return { key: installationStorageKey(base) + '.intent', active: true, epoch: 0,
      client: new InstallationClient(base, Platform.OS === 'web' ? 'web' : Platform.OS === 'ios' ? 'ios' : 'android', installationVault(base)),
      intent: initialIntent(), saving: Promise.resolve() as Promise<unknown>, jobs: Promise.resolve() as Promise<unknown>, applied: '', conflicted: false,
    };
  }, [apiUrl]);
  const [view, setView] = useState<{ key: string; intent: Intent; status: InstallationSync['status']; error: string | null }>({ key: '', intent: initialIntent(), status: 'loading', error: null });
  const latest = useRef({ favorites, available });
  latest.current = { favorites, available };
  const actions = useRef({ run: (_force = false, _manual = false) => {} });

  const show = (status: InstallationSync['status'], error: string | null = null) => {
    if (session?.active) setView({ key: session.key, intent: { ...session.intent }, status, error });
  };
  const persist = (next: Intent) => {
    if (!session) return Promise.reject(new Error('No hay un servidor válido configurado.'));
    session.intent = next;
    session.saving = session.saving.catch(() => {}).then(() => AsyncStorage.setItem(session.key, JSON.stringify(next)));
    return session.saving;
  };
  const run = (force = false, manual = false) => {
    if (!session) return;
    session.jobs = session.jobs.catch(() => {}).then(async () => {
      if (!session.active) return;
      try {
        await session.saving;
        if (session.conflicted && !manual && !session.intent.revocationPending) return;
        if (session.intent.revocationPending) {
          show('syncing');
          await session.client.revoke();
          await persist({ ...session.intent, enabled: false, enrolled: false, revocationPending: false });
          session.applied = ''; show('local'); return;
        }
        if (!session.intent.enabled || !latest.current.available) return;
        const cells = latest.current.favorites.map(item => ({ id: item.id }));
        const preferences = { ...session.intent.preferences };
        const signature = JSON.stringify([cells.map(item => item.id).sort(), preferences]);
        if (!force && signature === session.applied) return;
        show('syncing');
        const state: InstallationSnapshot = await session.client.synchronize(cells, preferences, !session.intent.enrolled);
        session.conflicted = false;
        if (!session.active) return;
        if (!session.intent.revocationPending) {
          await persist({ ...session.intent, enrolled: true });
          session.applied = signature;
          const current = JSON.stringify([latest.current.favorites.map(item => item.id).sort(), session.intent.preferences]);
          show(current === signature && state.subscriptions.length === cells.length ? 'synced' : 'syncing');
        }
      } catch (error) {
        if (!session.active) return;
        if (error instanceof InstallationError && error.status === 409) session.conflicted = true;
        if (error instanceof InstallationError && error.status === 401 && !session.intent.revocationPending) {
          await persist({ ...session.intent, enabled: false, enrolled: false }).catch(() => {});
        }
        show('error', error instanceof Error ? error.message : 'No se pudo sincronizar.');
      }
    });
  };
  actions.current.run = run;

  useEffect(() => {
    if (!session) return;
    session.active = true;
    const epoch = ++session.epoch;
    AsyncStorage.getItem(session.key).then(raw => {
      if (!session.active || epoch !== session.epoch) return;
      const value = raw ? JSON.parse(raw) : initialIntent();
      const prefs = value?.preferences;
      if (typeof value?.enabled !== 'boolean' || typeof value?.enrolled !== 'boolean'
        || typeof value?.revocationPending !== 'boolean'
        || !prefs || ['enabled', 'preventive_24h', 'yellow_24h', 'updates'].some(key => typeof prefs[key] !== 'boolean')
        || (prefs.yellow_24h && !prefs.preventive_24h)) throw new Error('Las preferencias guardadas no son válidas.');
      const clean: Intent = { enabled: value.enabled, enrolled: value.enrolled, revocationPending: value.revocationPending,
        preferences: installationPreferences(prefs) };
      session.intent = clean; setView({ key: session.key, intent: clean, status: 'local', error: null });
      actions.current.run();
    }).catch(() => { if (session.active) setView({ key: session.key, intent: initialIntent(), status: 'error', error: 'No se pudieron leer las preferencias de sincronización.' }); });
    const listener = AppState.addEventListener('change', state => { if (state === 'active' && session.active) actions.current.run(true); });
    return () => { session.active = false; listener.remove(); };
  }, [session]);
  const cellsKey = favorites.map(item => item.id).sort().join(',');
  const current = view.key === session?.key ? view : { intent: initialIntent(), status: 'loading' as const, error: null };
  const prefsKey = JSON.stringify(current.intent.preferences);
  useEffect(() => {
    if (!available || current.status === 'loading') return;
    const timer = setTimeout(() => actions.current.run(), 400);
    return () => clearTimeout(timer);
  }, [session, cellsKey, prefsKey, available, current.intent.enabled, current.intent.revocationPending, current.status === 'loading']);

  const dirty = session?.intent.enabled && session.applied !== JSON.stringify([favorites.map(item => item.id).sort(), session.intent.preferences]);
  return { status: !session ? 'local' : current.status !== 'loading' && current.intent.enabled && !available ? 'paused'
    : current.status === 'synced' && dirty ? 'syncing' : current.status, enabled: current.intent.enabled, revocationPending: current.intent.revocationPending,
    canConnect: !!session && available,
    loadAlerts(cursor) {
      if (!session || !session.intent.enabled || session.intent.revocationPending || !available) return Promise.reject(new Error('Vincula tus zonas para consultar la bandeja.'));
      return session.client.alerts(cursor);
    },
    loadAlert(id, opened) {
      if (!session || !session.intent.enabled || session.intent.revocationPending || !available) return Promise.reject(new Error('La vinculación no está disponible.'));
      return session.client.alert(id, opened);
    },
    preferences: current.intent.preferences, error: session ? current.error : 'Configura un servidor válido para compartir las zonas. Las favoritas siguen disponibles aquí.',
    connect() {
      if (!session || !available) return;
      persist({ ...session.intent, enabled: true, revocationPending: false }).then(() => { show('syncing'); run(true, true); })
        .catch(() => show('error', 'No se pudo guardar tu elección. No se confirmó una vinculación.'));
    },
    disconnect() {
      if (!session) return;
      persist({ ...session.intent, revocationPending: true }).then(() => { show('syncing'); run(true); })
        .catch(() => show('error', 'No se pudo guardar la solicitud de desvinculación.'));
    },
    retry() { run(true, true); },
    setPreferences(changes) {
      if (!session) return;
      const preferences = { ...session.intent.preferences, ...changes };
      persist({ ...session.intent, preferences }).then(() => { show(session.intent.enabled ? 'syncing' : 'local'); run(false, true); })
        .catch(() => show('error', 'No se pudieron guardar las preferencias.'));
    },
  };
}
