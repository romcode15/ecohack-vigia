import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import type { ReactNode } from 'react';
import { parseAppearance, resolveDark } from '../domain/appearance.ts';
import { applyAppearance, defaultAppearance, textScales } from '../theme';
import type { Appearance } from '../theme';

const STORAGE_KEY = 'vigia:appearance:v1';

type AppearanceState = {
  appearance: Appearance;
  setAppearance: (change: Partial<Appearance>) => void;
  dark: boolean;
  /** Cambia cada vez que se aplica otra apariencia; sirve para volver a dibujar. */
  version: number;
};

const Context = createContext<AppearanceState>({
  appearance: defaultAppearance, setAppearance: () => {}, dark: false, version: 0,
});

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance, setState] = useState<Appearance>(defaultAppearance);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => { if (active) setState(parseAppearance(raw)); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const setAppearance = useCallback((change: Partial<Appearance>) => {
    setState(previous => {
      const next = { ...previous, ...change };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const dark = resolveDark(appearance.theme, system);
  // Se aplica antes de dibujar a los hijos, para que todos lean los colores nuevos en este mismo render.
  const version = useMemo(
    () => applyAppearance({ dark, cvd: appearance.color === 'cvd', scale: textScales[appearance.text] }),
    [dark, appearance.color, appearance.text],
  );
  const value = useMemo(() => ({ appearance, setAppearance, dark, version }), [appearance, setAppearance, dark, version]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Suscribe el componente a la apariencia: se vuelve a dibujar cuando cambia el tema, la paleta o la letra. */
export function useAppearance() {
  return useContext(Context);
}
