// Reglas de la pantalla de carga. Sin dependencias de React para poder probarlas con node --test.

/** Tiempo mínimo para que la animación se vea completa y no parpadee. */
export const SPLASH_MIN_MS = 1800;
/** Con movimiento reducido no hay animación que mostrar: basta un instante. */
export const SPLASH_MIN_REDUCED_MS = 700;
/** Tope: aunque el servidor no responda, la persona entra a la app (el mapa muestra su propio estado). */
export const SPLASH_MAX_MS = 6000;
/** Entrada: el logo y el nombre aparecen suaves. */
export const SPLASH_ENTER_MS = 700;
/** Salida: logo y nombre se deslizan a la derecha mientras se desvanecen. */
export const SPLASH_EXIT_MS = 450;
/** El nombre sale un poco después del logo. */
export const SPLASH_EXIT_STAGGER_MS = 90;
/** Desplazamiento sutil hacia la derecha, en puntos. */
export const SPLASH_EXIT_SHIFT = 48;
/** Al final se funde el fondo verde con la app. */
export const SPLASH_EXIT_BG_MS = 280;

export type SplashLoadStatus = 'loading' | 'ready' | 'error' | undefined;

export function splashMinimum(reducedMotion: boolean): number {
  return reducedMotion ? SPLASH_MIN_REDUCED_MS : SPLASH_MIN_MS;
}

/**
 * La pantalla de carga se retira cuando ya pasó el tiempo mínimo y la primera carga terminó
 * (bien o con error), o cuando se alcanza el tope. Sin estado de la app (status undefined) no hay nada que esperar.
 */
export function splashCanExit(state: { minElapsed: boolean; maxElapsed: boolean; status: SplashLoadStatus }): boolean {
  if (state.maxElapsed) return true;
  if (!state.minElapsed) return false;
  return state.status !== 'loading';
}
