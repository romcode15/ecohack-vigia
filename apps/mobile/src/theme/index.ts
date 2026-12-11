// Apariencia de Vigía: tema claro u oscuro, colores para daltonismo y tamaño de letra.
// Contraste WCAG 2.2 (texto normal AA >= 4.5:1). Todo par usado se verifica en tests/palette.test.mjs y
// tests/appearance.test.mjs; los colores de nivel para daltonismo se validan con simulación protán y deután.
import { levelColors, levelTagBackgrounds, levelTextColors } from '../domain/risk.ts';
import { reportColors } from '../domain/reports.ts';

/** Tema claro (paleta v2): el verde del logo es el color principal de encabezado, botones y selección. */
export const lightColors = {
  background: '#EDF5F0', paper: '#FFFFFF', ink: '#183D32', muted: '#46594F',
  line: '#CFE2D7', accent: '#D6F175', soft: '#DFF0E7', input: '#F5FAF7',
  brand: '#0F6E56', brandSoft: '#CFE9DE',
  // Controles de vista: azul grisáceo, separado del verde de las acciones principales.
  utility: '#405F78', utilitySoft: '#EAF0F5',
  amber: '#FBF0D6', amberText: '#7A5C1E', error: '#9A4137', errorBg: '#FBECEB',
  // Encabezado y pantalla de carga: el mismo verde y texto blanco en ambos temas.
  header: '#0F6E56', onHeader: '#FFFFFF',
  /** Texto sobre botones de color de marca. */
  onBrand: '#FFFFFF',
  /** Texto sobre la etiqueta lima de demostración. */
  onAccent: '#183D32',
};

export type Colors = typeof lightColors;

/** Tema oscuro: superficies verde muy oscuro; la marca se aclara para leerse sobre fondo oscuro. */
export const darkColors: Colors = {
  background: '#0E1915', paper: '#16241F', ink: '#E3EEE8', muted: '#A7BBB1',
  line: '#2E4239', accent: '#D6F175', soft: '#1F3129', input: '#122019',
  brand: '#5FD0A5', brandSoft: '#CFE9DE',
  utility: '#A3BED4', utilitySoft: '#1D2B36',
  amber: '#3A2F14', amberText: '#F2CF7A', error: '#F29A90', errorBg: '#3B1F1C',
  header: '#0F6E56', onHeader: '#FFFFFF',
  onBrand: '#0E1915',
  onAccent: '#183D32',
};

type LevelPalette = { fill: Record<string, string>; text: Record<string, string>; tag: Record<string, string> };
/** Colores de nivel (relleno del mapa, texto y fondo de etiqueta) por combinación de tema y paleta. */
export const levelPalettes: Record<'standard' | 'cvd', Record<'light' | 'dark', LevelPalette>> = {
  standard: {
    light: {
      fill: { low: '#2C805B', moderate: '#D6A229', high: '#C95445', unknown: '#8A9690' },
      text: { low: '#1F5E42', moderate: '#7A5C1E', high: '#9A3227', unknown: '#4A5E55' },
      tag: { low: '#E4F2EC', moderate: '#FBF0D6', high: '#FCEAE8', unknown: '#E8F0E4' },
    },
    dark: {
      fill: { low: '#2C805B', moderate: '#D6A229', high: '#C95445', unknown: '#8A9690' },
      text: { low: '#8FD9B2', moderate: '#F2CF7A', high: '#F4A39A', unknown: '#B8C4BE' },
      tag: { low: '#173A2B', moderate: '#3A2F14', high: '#3E1F1C', unknown: '#26302C' },
    },
  },
  // Azul, amarillo y carmesí: se distinguen con daltonismo protán y deután (el verde y el rojo no).
  cvd: {
    light: {
      fill: { low: '#2F6DB5', moderate: '#E6C229', high: '#A50F15', unknown: '#8A9690' },
      text: { low: '#1F4E85', moderate: '#6B4E00', high: '#8E0F14', unknown: '#4A5E55' },
      tag: { low: '#E3EDF8', moderate: '#FBF3D3', high: '#FBE6E7', unknown: '#E8F0E4' },
    },
    dark: {
      fill: { low: '#2F6DB5', moderate: '#E6C229', high: '#A50F15', unknown: '#8A9690' },
      text: { low: '#9CC3F0', moderate: '#F2D46B', high: '#F5A3A8', unknown: '#B8C4BE' },
      tag: { low: '#1A2C42', moderate: '#3A3214', high: '#40191B', unknown: '#26302C' },
    },
  },
};

/** Colores de las categorías de reportes como texto, por tema. */
export const reportPalettes: Record<'light' | 'dark', Record<string, string>> = {
  light: { flood: '#246BA0', landslide: '#7954A1', road: '#886039', sinkhole: '#A33A5B', other: '#56636E' },
  dark: { flood: '#8DBFF0', landslide: '#C9A9EE', road: '#E2BC8C', sinkhole: '#F0A3BC', other: '#C2CCD4' },
};

export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorMode = 'standard' | 'cvd';
export type TextSize = 'normal' | 'large' | 'xlarge';
export type Appearance = { theme: ThemeMode; color: ColorMode; text: TextSize };
// La app abre en modo claro; "Automático" (seguir al teléfono) es una opción que la persona elige.
export const defaultAppearance: Appearance = { theme: 'light', color: 'standard', text: 'normal' };
/** Se suma al tamaño que el teléfono ya aplica por su cuenta. */
export const textScales: Record<TextSize, number> = { normal: 1, large: 1.15, xlarge: 1.3 };

/**
 * Colores vigentes. Es un objeto vivo: applyAppearance cambia sus valores, de modo que todo lo que lee
 * `colors.x` al dibujar toma el tema actual.
 */
export const colors: Colors = { ...lightColors };

const current = { dark: false, cvd: false, scale: 1, version: 0 };

/** Aplica tema, paleta y tamaño de letra. Devuelve un número de versión que cambia en cada aplicación. */
export function applyAppearance(options: { dark: boolean; cvd: boolean; scale: number }): number {
  const changed = options.dark !== current.dark || options.cvd !== current.cvd || options.scale !== current.scale;
  if (!changed) return current.version;
  Object.assign(colors, options.dark ? darkColors : lightColors);
  const levels = levelPalettes[options.cvd ? 'cvd' : 'standard'][options.dark ? 'dark' : 'light'];
  Object.assign(levelColors, levels.fill);
  Object.assign(levelTextColors, levels.text);
  Object.assign(levelTagBackgrounds, levels.tag);
  Object.assign(reportColors, reportPalettes[options.dark ? 'dark' : 'light']);
  Object.assign(current, options, { version: current.version + 1 });
  return current.version;
}

export function appearanceVersion(): number { return current.version; }
export function isDarkTheme(): boolean { return current.dark; }

/** Tamaño de letra ajustado a la preferencia de la persona. */
export function fs(size: number): number {
  return Math.round(size * current.scale * 10) / 10;
}

/**
 * Estilos que dependen del tema: la fábrica se vuelve a evaluar cuando cambia la apariencia.
 * Se usa igual que un StyleSheet (`s.card`), pero siempre devuelve los valores del tema actual.
 */
export function themed<T extends Record<string, object>>(factory: () => T): T {
  let version = -1;
  let cache = {} as T;
  return new Proxy({} as T, {
    get(_target, key) {
      if (version !== current.version) { cache = factory(); version = current.version; }
      return cache[key as keyof T];
    },
  });
}
