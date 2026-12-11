// Preferencias de apariencia guardadas en el teléfono. Sin React, para poder probarlas con node --test.
import type { Appearance, ColorMode, TextSize, ThemeMode } from '../theme/index.ts';

const themes: ThemeMode[] = ['system', 'light', 'dark'];
const palettes: ColorMode[] = ['standard', 'cvd'];
const sizes: TextSize[] = ['normal', 'large', 'xlarge'];

/** Lee lo guardado; cualquier valor desconocido vuelve al predeterminado sin romper la app. */
export function parseAppearance(raw: string | null): Appearance {
  let value: Record<string, unknown> = {};
  try { value = raw ? JSON.parse(raw) : {}; } catch { value = {}; }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) value = {};
  return {
    theme: themes.includes(value.theme as ThemeMode) ? value.theme as ThemeMode : 'light',
    color: palettes.includes(value.color as ColorMode) ? value.color as ColorMode : 'standard',
    text: sizes.includes(value.text as TextSize) ? value.text as TextSize : 'normal',
  };
}

/** Decide si se usa el tema oscuro: la elección de la persona manda; en "Automático" sigue al teléfono. */
export function resolveDark(theme: ThemeMode, system: string | null | undefined): boolean {
  return theme === 'dark' || (theme === 'system' && system === 'dark');
}
