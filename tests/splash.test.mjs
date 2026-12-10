import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  SPLASH_EXIT_BG_MS, SPLASH_EXIT_MS, SPLASH_EXIT_SHIFT, SPLASH_EXIT_STAGGER_MS,
  SPLASH_MAX_MS, SPLASH_MIN_MS, SPLASH_MIN_REDUCED_MS, splashCanExit, splashMinimum,
} from '../apps/mobile/src/features/splash/splash-timing.ts';
import { colors } from '../apps/mobile/src/theme/index.ts';

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('La pantalla de carga espera el mínimo aunque los datos lleguen antes', () => {
  assert.equal(splashCanExit({ minElapsed: false, maxElapsed: false, status: 'ready' }), false);
  assert.equal(splashCanExit({ minElapsed: true, maxElapsed: false, status: 'ready' }), true);
});

test('Un error de carga también deja entrar: la app muestra su propio aviso', () => {
  assert.equal(splashCanExit({ minElapsed: true, maxElapsed: false, status: 'error' }), true);
});

test('Si el servidor no responde, el tope evita que la persona quede atrapada', () => {
  assert.equal(splashCanExit({ minElapsed: true, maxElapsed: false, status: 'loading' }), false);
  assert.equal(splashCanExit({ minElapsed: true, maxElapsed: true, status: 'loading' }), true);
  assert.ok(SPLASH_MAX_MS > SPLASH_MIN_MS && SPLASH_MAX_MS <= 8000);
});

test('Sin estado de la app no hay nada que esperar después del mínimo', () => {
  assert.equal(splashCanExit({ minElapsed: true, maxElapsed: false, status: undefined }), true);
});

test('Con movimiento reducido la espera mínima es más corta', () => {
  assert.equal(splashMinimum(true), SPLASH_MIN_REDUCED_MS);
  assert.equal(splashMinimum(false), SPLASH_MIN_MS);
  assert.ok(SPLASH_MIN_REDUCED_MS < SPLASH_MIN_MS);
});

test('Los textos de la pantalla de carga cumplen contraste >= 4.5:1 sobre el verde de marca', () => {
  for (const fg of [colors.paper, colors.brandSoft]) {
    assert.ok(contrast(fg, colors.brand) >= 4.5, `${fg} sobre ${colors.brand}`);
  }
});

test('La pantalla nativa es solo el verde de marca: el logo aparece suave en la animada', async () => {
  const app = JSON.parse(await readFile(new URL('../apps/mobile/app.json', import.meta.url), 'utf8'));
  const plugin = app.expo.plugins.find(p => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
  assert.equal(plugin.backgroundColor.toUpperCase(), colors.brand.toUpperCase());
  assert.match(plugin.image, /splash-blank\.png$/);
});

test('La salida es sutil: desplazamiento corto y duración total menor a un segundo', () => {
  assert.ok(SPLASH_EXIT_SHIFT > 0 && SPLASH_EXIT_SHIFT <= 64);
  assert.ok(SPLASH_EXIT_MS + SPLASH_EXIT_STAGGER_MS + SPLASH_EXIT_BG_MS < 1000);
});
