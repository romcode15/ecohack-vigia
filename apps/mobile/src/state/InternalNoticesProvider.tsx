import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { normalizeApiUrl } from '../domain/api-url.ts';
import { installationStorageKey } from '../domain/installations.ts';
import { alertNotices, noticeKey, parseNoticeLedger, reportNotices, unseenNotices } from '../domain/internal-notices.ts';
import type { InternalNotice, NoticeLedger } from '../domain/internal-notices.ts';
import type { ReportReceiptPage } from '../domain/report-receipts.ts';
import { ReportReceiptClient } from '../services/report-receipt-client';
import type { ReportAuthorization } from '../services/report-receipt-client';
import { reportReceiptVault } from '../services/report-receipt-vault';
import { useVigia } from './AppProvider';
import { useForegroundRefresh } from './useForegroundRefresh';

type NoticeContext = {
  notice: InternalNotice | null; queued: number; dismiss: () => void;
  reports: ReportReceiptPage | null; reportError: string | null; loading: boolean; tracking: boolean;
  authorization: (signal: AbortSignal) => Promise<ReportAuthorization>;
  reportSent: () => void; refreshReports: () => Promise<void>; forgetReports: () => Promise<void>;
};
const Context = createContext<NoticeContext | null>(null);
type View = { key: string; ready: boolean; tracking: boolean; queue: InternalNotice[];
  reports: ReportReceiptPage | null; reportError: string | null; loading: boolean };

export function InternalNoticesProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const app = useVigia();
  const [active, setActive] = useState(AppState.currentState == null || AppState.currentState === 'active');
  useEffect(() => { const sub = AppState.addEventListener('change', value => setActive(value === 'active')); return () => sub.remove(); }, []);
  const session = useMemo(() => {
    try {
      const base = normalizeApiUrl(app.apiUrl), key = installationStorageKey(base) + '.internal';
      return { key, client: new ReportReceiptClient(base, Platform.OS === 'web' ? 'web' : Platform.OS === 'ios' ? 'ios' : 'android', reportReceiptVault(base)),
        active: true, epoch: 0, ledger: {} as NoticeLedger, queue: [] as InternalNotice[], ready: false,
        riskBusy: false, riskAgain: false, reportBusy: false, reportAgain: false, reportEpoch: 0, tracking: false,
        saving: Promise.resolve() as Promise<unknown> };
    } catch { return null; }
  }, [app.apiUrl]);
  const [view, setView] = useState<View>({ key: '', ready: false, tracking: false, queue: [], reports: null, reportError: null, loading: false });
  const current = view.key === session?.key ? view : { key: session?.key || '', ready: false, tracking: false, queue: [], reports: null, reportError: null, loading: false };
  const available = enabled && active && app.dataMode === 'api' && !app.configurationError;
  const riskEnabled = available && app.installationSync.enabled && !app.installationSync.revocationPending
    && app.installationSync.status === 'synced' && app.installationSync.preferences.enabled;
  const latest = useRef({ available, riskEnabled, sync: app.installationSync });
  latest.current = { available, riskEnabled, sync: app.installationSync };
  const update = useCallback((changes: Partial<View>) => {
    if (session?.active) setView(v => v.key === session.key ? { ...v, ...changes } : v);
  }, [session]);
  const enqueue = useCallback((items: InternalNotice[], source: 'risk' | 'report') => {
    if (!session?.active || !latest.current.available || !session.ready) return;
    session.queue = session.queue.filter(n => n.source !== source || items.some(item => item.id === n.id && item.revision === n.revision));
    const fresh = unseenNotices(items, session.ledger, session.queue, new Date().toISOString());
    for (const item of fresh) {
      session.queue = session.queue.filter(old => noticeKey(old) !== noticeKey(item));
      session.queue.push(item);
    }
    session.queue = session.queue.filter(n => !n.expires || Date.parse(n.expires) > Date.now()).slice(-20);
    update({ queue: [...session.queue] });
  }, [session, update]);
  useEffect(() => {
    if (!session) return;
    session.active = true; const epoch = ++session.epoch;
    setView({ key: session.key, ready: false, tracking: false, queue: [], reports: null, reportError: null, loading: false });
    Promise.all([AsyncStorage.getItem(session.key + '.seen'), AsyncStorage.getItem(session.key + '.tracking')])
      .then(([raw, flag]) => {
        if (!session.active || epoch !== session.epoch) return;
        try { session.ledger = parseNoticeLedger(raw); } catch { session.ledger = {}; }
        session.ready = true; session.tracking = flag === '1'; update({ ready: true, tracking: flag === '1' });
      }).catch(() => { if (session.active && epoch === session.epoch) { session.ready = true; update({ ready: true, reportError: 'No se pudo leer el seguimiento guardado en este dispositivo.' }); } });
    return () => { session.active = false; session.epoch++; };
  }, [session, update]);
  const refreshReports = useCallback(async (): Promise<void> => {
    if (!session?.active || !session.ready || !session.tracking || !latest.current.available) return;
    if (session.reportBusy) { session.reportAgain = true; return; }
    const epoch = session.reportEpoch;
    session.reportBusy = true; update({ loading: true });
    try {
      const page = await session.client.mine();
      if (!session.active || !latest.current.available || epoch !== session.reportEpoch || !session.tracking) return;
      update({ reports: page, reportError: null }); enqueue(reportNotices(page.reports), 'report');
    } catch { if (session.active && latest.current.available && epoch === session.reportEpoch && session.tracking) update({ reportError: 'No se pudo confirmar el estado de tus reportes. Se conserva la última consulta.' }); }
    finally { session.reportBusy = false; update({ loading: false });
      if (session.reportAgain) { session.reportAgain = false; void refreshReports(); } }
  }, [session, update, enqueue]);
  const refreshRisk = useCallback(async (): Promise<void> => {
    if (!session?.active || !session.ready || !latest.current.riskEnabled) return;
    if (session.riskBusy) { session.riskAgain = true; return; }
    session.riskBusy = true;
    try {
      const page = await latest.current.sync.loadAlerts();
      if (session.active && latest.current.riskEnabled) enqueue(alertNotices(page.alerts, new Date().toISOString()), 'risk');
    } catch { /* Existing inbox exposes retrieval errors; never manufacture a risk notice. */ }
    finally { session.riskBusy = false; if (session.riskAgain) { session.riskAgain = false; void refreshRisk(); } }
  }, [session, enqueue]);
  useEffect(() => { if (riskEnabled && current.ready) void refreshRisk(); }, [riskEnabled, current.ready, refreshRisk]);
  useEffect(() => { if (available && current.ready && current.tracking) void refreshReports(); }, [available, current.ready, current.tracking, refreshReports]);
  useForegroundRefresh(() => { void refreshRisk(); }, riskEnabled && current.ready, 60_000);
  const pending = current.reports?.reports.some(r => r.publication_status === 'pending') ?? false;
  useForegroundRefresh(() => { void refreshReports(); }, available && current.ready && current.tracking && pending, 15_000);
  useEffect(() => {
    if (riskEnabled || !session) return;
    session.queue = session.queue.filter(n => n.source !== 'risk'); update({ queue: [...session.queue] });
  }, [riskEnabled, session, update]);
  const notice = available ? current.queue.find(n => (!n.expires || Date.parse(n.expires) > Date.now()) && (n.source !== 'risk' || riskEnabled)) || null : null;
  useEffect(() => {
    if (!session || !notice || (session.ledger[noticeKey(notice)]?.revision ?? -1) >= notice.revision) return;
    session.ledger = parseNoticeLedger(JSON.stringify({ ...session.ledger, [noticeKey(notice)]: { revision: notice.revision, at: new Date().toISOString() } }));
    const raw = JSON.stringify(session.ledger);
    session.saving = session.saving.catch(() => {}).then(() => AsyncStorage.setItem(session.key + '.seen', raw));
    void session.saving.catch(() => {});
  }, [session, notice]);
  const value: NoticeContext = {
    notice, queued: current.queue.length, reports: current.reports, reportError: current.reportError,
    loading: current.loading, tracking: current.tracking,
    dismiss() { if (!session || !notice) return; session.queue = session.queue.filter(n => n.id !== notice.id); update({ queue: [...session.queue] }); },
    async authorization(signal) {
      if (!session?.active || !session.ready) throw new Error('El seguimiento todavía no está listo. Vuelve a intentar.');
      const auth = await session.client.authorization(signal);
      await AsyncStorage.setItem(session.key + '.tracking', '1'); session.tracking = true; update({ tracking: true }); return auth;
    },
    reportSent() { void refreshReports(); }, refreshReports,
    async forgetReports() {
      if (!session) return;
      session.reportEpoch++;
      await session.client.forget(); await AsyncStorage.removeItem(session.key + '.tracking');
      session.tracking = false;
      session.queue = session.queue.filter(n => n.source !== 'report');
      update({ tracking: false, reports: null, queue: [...session.queue], reportError: null });
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useInternalNotices() {
  const value = useContext(Context);
  if (!value) throw new Error('Los avisos internos necesitan su proveedor.');
  return value;
}
