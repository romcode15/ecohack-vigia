import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ClockMode, DataMode, Hazard, Horizon, RiskCell, RiskCollection } from '../domain/risk.ts';
import { effectiveClock } from '../domain/risk.ts';
import type { Favorite } from '../domain/favorites.ts';
import { parseFavorites, upsertFavorite } from '../domain/favorites.ts';
import { loadRiskCollection } from '../services/risk-repository';
import type { RiskSource } from '../services/risk-repository';
import { defaultApiUrl } from '../services/api-config';
import { useForegroundRefresh } from './useForegroundRefresh';

type LoadState = {
  key: string; status: 'loading' | 'ready' | 'error'; data: RiskCollection | null; error: string | null;
  source: RiskSource | null; serverUrl: string | null; fallbackReason: string | null;
  refreshing: boolean; updatedAt: string | null;
};
const pending = (key: string): LoadState =>
  ({ key, status: 'loading', data: null, error: null, source: null, serverUrl: null, fallbackReason: null,
    refreshing: false, updatedAt: null });
type AppState = {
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
  saveFavorite: (id: string, label: string) => void;
  removeFavorite: (id: string) => void; focusFavorite: (id: string) => boolean;
};
const Context = createContext<AppState | null>(null);
const STORAGE_KEY = 'vigia-demo:favorites:v1';

export function AppProvider({ children }: { children: ReactNode }) {
  const [hazard, setHazard] = useState<Hazard>('flood');
  const [horizon, setHorizon] = useState<Horizon>(24);
  const [dataMode, setDataMode] = useState<DataMode>(process.env.EXPO_PUBLIC_VIGIA_DATA_MODE === 'bundled' ? 'bundled' : 'api');
  const [apiUrl, setApiUrl] = useState(defaultApiUrl);
  const [clockMode, setClockMode] = useState<ClockMode>('reference');
  const [now, setNow] = useState(new Date().toISOString());
  const [revision, setRevision] = useState(0);
  const [load, setLoad] = useState<LoadState>(pending(''));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const sequence = useRef(0);
  const busy = useRef(false);
  const requestKey = JSON.stringify([dataMode, apiUrl, hazard, horizon]);
  useForegroundRefresh(() => {
    setNow(new Date().toISOString());
    if (!busy.current) setRevision(value => value + 1);
  }, dataMode === 'api');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toISOString()), 30_000);
    return () => clearInterval(timer);
  }, []);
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
    busy.current = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    setLoad(previous => previous.key === requestKey && previous.data
      ? { ...previous, refreshing: true, error: null } : pending(requestKey));
    loadRiskCollection({ mode: dataMode, apiUrl, hazard, horizon, signal: controller.signal })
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
          : error instanceof Error ? error.message : 'No se pudieron leer los datos.';
        setLoad(previous => previous.key === requestKey && previous.data
          ? { ...previous, refreshing: false, error: message }
          : { ...pending(requestKey), status: 'error', error: message });
      })
      .finally(() => { clearTimeout(timeout); if (request === sequence.current) busy.current = false; });
    return () => { ++sequence.current; clearTimeout(timeout); controller.abort(); };
  }, [apiUrl, dataMode, hazard, horizon, revision, requestKey]);

  // Never display the previous combination under the newly selected heading.
  const currentLoad: LoadState = load.key !== requestKey ? pending(requestKey) : load;
  const selected = currentLoad.data?.features.find(cell => cell.id === selectedId) || null;
  const asOf = currentLoad.data ? effectiveClock(currentLoad.data, clockMode, now) : now;
  const value: AppState = {
    hazard, setHazard, horizon, setHorizon, dataMode, setDataMode, apiUrl, setApiUrl,
    clockMode, setClockMode, now, asOf, load: currentLoad,
    riskSource: currentLoad.source, serverUrl: currentLoad.serverUrl,
    reload: () => setRevision(value => value + 1),
    selected, selectCell: setSelectedId, favorites, favoriteError,
    saveFavorite: (id, label) => {
      try {
        const result = upsertFavorite(favorites, { id, label: label.trim(), createdAt: new Date().toISOString() });
        setFavorites(result); setFavoriteError(null);
      } catch (error) { setFavoriteError(error instanceof Error ? error.message : 'No se pudo guardar la zona.'); }
    },
    removeFavorite: id => { setFavorites(items => items.filter(item => item.id !== id)); setFavoriteError(null); },
    focusFavorite: id => {
      const cell = currentLoad.data?.features.find(item => item.properties.subscription_cell === id);
      if (!cell) return false;
      setSelectedId(cell.id); return true;
    },
  };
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
