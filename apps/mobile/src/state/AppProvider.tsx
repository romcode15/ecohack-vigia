import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ClockMode, DataMode, Hazard, Horizon, RiskCell, RiskCollection } from '../domain/risk.ts';
import { effectiveClock } from '../domain/risk.ts';
import type { Favorite } from '../domain/favorites.ts';
import { parseFavorites, upsertFavorite } from '../domain/favorites.ts';
import { loadRiskCollection } from '../services/risk-repository';
import type { RiskSource } from '../services/risk-repository';
import { defaultApiUrl } from '../services/api-config';
import { useForegroundRefresh } from './useForegroundRefresh';
import { configuredChannel, citizenError } from '../domain/channel.ts';
import type { Channel } from '../domain/channel.ts';
import { useInstallationSync } from './useInstallationSync';
import type { InstallationSync } from './useInstallationSync';

type LoadState = {
  key: string; status: 'loading' | 'ready' | 'error'; data: RiskCollection | null; error: string | null;
  source: RiskSource | null; serverUrl: string | null; fallbackReason: string | null;
  refreshing: boolean; updatedAt: string | null;
};
const pending = (key: string): LoadState =>
  ({ key, status: 'loading', data: null, error: null, source: null, serverUrl: null, fallbackReason: null,
    refreshing: false, updatedAt: null });
type AppState = {
  channel: Channel; configurationError: string | null;
  hazard: Hazard; setHazard: (value: Hazard) => void;
  horizon: Horizon; setHorizon: (value: Horizon) => void;
  dataMode: DataMode; setDataMode: (value: DataMode) => void;
  apiUrl: string; setApiUrl: (value: string) => void;
  clockMode: ClockMode; setClockMode: (value: ClockMode) => void;
  now: string; asOf: string; load: LoadState; reload: () => void;
  /** Origin of the data on screen and the server that answered (for Avisos and Reportar). */
  riskSource: RiskSource | null; serverUrl: string | null;
  selected: RiskCell | null; selectCell: (id: string) => void;
  favorites: Favorite[]; favoriteError: string | null;
  installationSync: InstallationSync;
  saveFavorite: (id: string, label: string) => void;
  removeFavorite: (id: string) => void; focusFavorite: (id: string) => boolean;
};
const Context = createContext<AppState | null>(null);
const STORAGE_KEY = 'vigia-demo:favorites:v1';

export function AppProvider({ children }: { children: ReactNode }) {
  const configuration = useMemo(() => {
    try { return { channel: configuredChannel(), error: null }; }
    catch (error) { return { channel: 'publico' as Channel, error: citizenError(error) }; }
  }, []);
  const { channel, error: configurationError } = configuration;
  const [hazard, setHazard] = useState<Hazard>('flood');
  const [horizon, setHorizon] = useState<Horizon>(24);
  const [dataModeState, setDataModeState] = useState<DataMode>(channel === 'interno' && process.env.EXPO_PUBLIC_VIGIA_DATA_MODE === 'bundled' ? 'bundled' : 'api');
  const dataMode = channel === 'publico' ? 'api' : dataModeState;
  const setDataMode = useCallback((value: DataMode) => { if (channel === 'interno') setDataModeState(value); }, [channel]);
  const [apiUrl, setApiUrlState] = useState(() => configurationError ? '' : defaultApiUrl());
  const setApiUrl = useCallback((value: string) => { if (channel === 'interno') setApiUrlState(value); }, [channel]);
  const [clockMode, setClockModeState] = useState<ClockMode>('reference');
  const [now, setNow] = useState(() => new Date().toISOString());
  const [revision, setRevision] = useState(0);
  const [load, setLoad] = useState<LoadState>(pending(''));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const installationSync = useInstallationSync(apiUrl, favorites, favoritesLoaded && dataMode === 'api' && !configurationError);
  const sequence = useRef(0);
  const busy = useRef(false);
  const requestKey = JSON.stringify([dataMode, apiUrl, hazard, horizon]);
  const setClockMode = useCallback((value: ClockMode) => {
    setNow(new Date().toISOString());
    setClockModeState(value);
  }, []);
  useForegroundRefresh(() => {
    setNow(new Date().toISOString());
    if (!busy.current) setRevision(value => value + 1);
  }, dataMode === 'api', 5 * 60_000);

  // Never trigger periodic whole-tree re-renders when the effective clock is fixed to the synthetic reference time.
  const currentLoad: LoadState = load.key !== requestKey ? pending(requestKey) : load;
  const syntheticFixedClock = clockMode === 'reference' && currentLoad.data?.metadata.execution_mode === 'demo'
    && currentLoad.data.metadata.sources.every(source => source.nature === 'synthetic');
  useEffect(() => {
    if (syntheticFixedClock) return;
    const timer = setInterval(() => setNow(new Date().toISOString()), 30_000);
    return () => clearInterval(timer);
  }, [syntheticFixedClock]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY).then(raw => {
      if (!active) return;
      try { setFavorites(parseFavorites(raw ? JSON.parse(raw) : [])); }
      catch { setFavoriteError('No se pudieron leer las favoritas guardadas.'); }
    }).catch(() => { if (active) setFavoriteError('El almacenamiento local no está disponible.'); })
      .finally(() => { if (active) setFavoritesLoaded(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!favoritesLoaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(favorites))
      .catch(() => setFavoriteError('No se pudieron guardar los cambios en este dispositivo.'));
  }, [favorites, favoritesLoaded]);
  useEffect(() => {
    const request = ++sequence.current;
    if (configurationError || (channel === 'publico' && !apiUrl.trim())) {
      setLoad({ ...pending(requestKey), status: 'error', error: configurationError || 'La dirección del servicio no está configurada. Contacta al equipo.' });
      return;
    }
    busy.current = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    setLoad(previous => previous.key === requestKey && previous.data
      ? { ...previous, refreshing: true, error: null } : pending(requestKey));
    loadRiskCollection({ mode: dataMode, apiUrl, hazard, horizon, signal: controller.signal, channel })
      .then(({ data, source, serverUrl, fallbackReason }) => {
        if (controller.signal.aborted || request !== sequence.current) return;
        setLoad({ key: requestKey, status: 'ready', data, error: null, source, serverUrl, fallbackReason,
          refreshing: false, updatedAt: new Date().toISOString() });
        setSelectedId(previous => data.features.some(cell => cell.id === previous) ? previous : data.features[0].id);
      })
      .catch(error => {
        if (request !== sequence.current) return;
        const message = controller.signal.aborted
          ? 'La consulta tardó demasiado. Revisa la conexión y vuelve a intentar.'
          : channel === 'publico' ? citizenError(error) : error instanceof Error ? error.message : 'No se pudieron leer los datos.';
        setLoad(previous => previous.key === requestKey && previous.data
          ? { ...previous, refreshing: false, error: message }
          : { ...pending(requestKey), status: 'error', error: message });
      })
      .finally(() => { clearTimeout(timeout); if (request === sequence.current) busy.current = false; });
    return () => { ++sequence.current; clearTimeout(timeout); controller.abort(); };
  }, [apiUrl, dataMode, hazard, horizon, revision, requestKey, channel, configurationError]);

  const selected = useMemo(
    () => currentLoad.data?.features.find(cell => cell.id === selectedId) || null,
    [currentLoad.data, selectedId],
  );
  const asOf = currentLoad.data ? effectiveClock(currentLoad.data, clockMode, now) : now;
  const reload = useCallback(() => {
    setNow(new Date().toISOString());
    setRevision(value => value + 1);
  }, []);
  const saveFavorite = useCallback((id: string, label: string) => {
    setFavorites(current => {
      try {
        const result = upsertFavorite(current, { id, label: label.trim(), createdAt: new Date().toISOString() });
        setFavoriteError(null);
        return result;
      } catch (error) {
        setFavoriteError(error instanceof Error ? error.message : 'No se pudo guardar la zona.');
        return current;
      }
    });
  }, []);
  const removeFavorite = useCallback((id: string) => {
    setFavorites(items => items.filter(item => item.id !== id));
    setFavoriteError(null);
  }, []);
  const focusFavorite = useCallback((id: string) => {
    const cell = currentLoad.data?.features.find(item => item.properties.subscription_cell === id);
    if (!cell) return false;
    setSelectedId(cell.id);
    return true;
  }, [currentLoad.data]);

  const value = useMemo<AppState>(() => ({
    channel, configurationError,
    hazard, setHazard, horizon, setHorizon, dataMode, setDataMode, apiUrl, setApiUrl,
    clockMode, setClockMode, now, asOf, load: currentLoad,
    riskSource: currentLoad.source, serverUrl: currentLoad.serverUrl,
    reload, selected, selectCell: setSelectedId, favorites, favoriteError,
    saveFavorite, removeFavorite, focusFavorite, installationSync,
  }), [
    channel, configurationError, hazard, horizon, dataMode, setDataMode, apiUrl, setApiUrl, clockMode, setClockMode, now, asOf, currentLoad,
    reload, selected, favorites, favoriteError, saveFavorite, removeFavorite, focusFavorite, installationSync,
  ]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** For shared components that may render outside the provider. */
export function useOptionalVigia() {
  return useContext(Context);
}

export function useVigia() {
  const value = useContext(Context);
  if (!value) throw new Error('useVigia necesita AppProvider.');
  return value;
}
