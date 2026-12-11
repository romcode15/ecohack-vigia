import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAppearance, colors, darkColors, fs, levelPalettes, lightColors, reportPalettes, textScales, themed,
} from '../apps/mobile/src/theme/index.ts';
import { levelColors, levelTagBackgrounds, levelTextColors } from '../apps/mobile/src/domain/risk.ts';
import { parseAppearance, resolveDark } from '../apps/mobile/src/domain/appearance.ts';

const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = hex => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// Pares texto/fondo que usa la app (componentes en src/components/ui.tsx).
const pairs = [
  ['onBrand', 'brand', 'botones principales'], ['onHeader', 'header', 'título del encabezado'],
  ['brandSoft', 'header', 'región del encabezado'], ['brand', 'background', 'etiqueta superior'],
  ['brand', 'soft', 'botones secundarios'], ['brand', 'paper', 'texto de marca en tarjetas'],
  ['ink', 'background', 'títulos'], ['ink', 'paper', 'texto de tarjetas'], ['ink', 'soft', 'etiquetas'],
  ['ink', 'input', 'texto escrito'], ['onAccent', 'accent', 'etiqueta de demostración'],
  ['muted', 'paper', 'texto secundario'], ['muted', 'background', 'texto secundario en el fondo'],
  ['muted', 'soft', 'opciones no seleccionadas'], ['muted', 'input', 'campos de texto'],
  ['utility', 'paper', 'controles de vista'], ['utility', 'background', 'controles sobre el fondo'],
  ['utility', 'utilitySoft', 'controles de vista abiertos'], ['amberText', 'amber', 'aviso de vencido'],
  ['error', 'paper', 'errores'], ['error', 'errorBg', 'recuadro de error'],
];
for (const [name, palette] of [['claro', lightColors], ['oscuro', darkColors]]) {
  test(`Tema ${name}: todos los textos cumplen contraste >= 4.5:1`, () => {
    for (const [fg, bg, where] of pairs) {
      const ratio = contrast(palette[fg], palette[bg]);
      assert.ok(ratio >= 4.5, `${fg} sobre ${bg} (${where}): ${ratio.toFixed(2)}`);
    }
  });
}

test('Los dos temas tienen exactamente los mismos colores definidos', () => {
  assert.deepEqual(Object.keys(darkColors).sort(), Object.keys(lightColors).sort());
});

for (const palette of ['standard', 'cvd']) for (const theme of ['light', 'dark']) {
  test(`Niveles ${palette}/${theme}: etiquetas y texto legibles`, () => {
    const { text, tag } = levelPalettes[palette][theme];
    const surface = (theme === 'dark' ? darkColors : lightColors).paper;
    for (const level of ['low', 'moderate', 'high', 'unknown']) {
      assert.ok(contrast(text[level], tag[level]) >= 4.5, `${level} sobre su etiqueta`);
      assert.ok(contrast(text[level], surface) >= 4.5, `${level} sobre la tarjeta`);
    }
  });
}

for (const theme of ['light', 'dark']) {
  test(`Categorías de reportes legibles en tema ${theme}`, () => {
    const soft = (theme === 'dark' ? darkColors : lightColors).soft;
    for (const [category, color] of Object.entries(reportPalettes[theme])) assert.ok(contrast(color, soft) >= 4.5, category);
  });
}

// Simulación de daltonismo de Machado, Oliveira y Fernandes (2009), severidad máxima, en RGB lineal.
const machado = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
function lab([r, g, b]) {
  const X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(X / 0.95047), f(Y), f(Z / 1.08883)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function simulated(hex, kind) {
  const v = rgb(hex).map(lin);
  return lab(machado[kind].map(row => Math.min(1, Math.max(0, row[0] * v[0] + row[1] * v[1] + row[2] * v[2]))));
}
const smallestDifference = (fill, kind) => {
  const levels = ['low', 'moderate', 'high'];
  let min = Infinity;
  for (let i = 0; i < levels.length; i++) for (let j = i + 1; j < levels.length; j++)
    min = Math.min(min, Math.hypot(...simulated(fill[levels[i]], kind).map((v, k) => v - simulated(fill[levels[j]], kind)[k])));
  return min;
};

test('Con "Para daltonismo", Bajo, Intermedio y Alto se distinguen con daltonismo protán y deután', () => {
  for (const kind of ['protan', 'deutan']) {
    assert.ok(smallestDifference(levelPalettes.cvd.light.fill, kind) >= 40, kind);
  }
  // La paleta estándar (verde, amarillo, rojo) es la que falla: por eso existe la alternativa.
  assert.ok(smallestDifference(levelPalettes.standard.light.fill, 'protan') < 20);
});

test('Aplicar la apariencia cambia colores, niveles y tamaño de letra, y vuelve al estado inicial', () => {
  const styles = themed(() => ({ box: { color: colors.ink, fontSize: fs(10) } }));
  assert.equal(styles.box.color, lightColors.ink);
  applyAppearance({ dark: true, cvd: true, scale: textScales.xlarge });
  assert.equal(colors.background, darkColors.background);
  assert.equal(levelColors.low, levelPalettes.cvd.dark.fill.low);
  assert.equal(levelTextColors.high, levelPalettes.cvd.dark.text.high);
  assert.equal(levelTagBackgrounds.moderate, levelPalettes.cvd.dark.tag.moderate);
  assert.equal(fs(10), 13);
  assert.equal(styles.box.color, darkColors.ink, 'los estilos se recalculan');
  assert.equal(styles.box.fontSize, 13);
  applyAppearance({ dark: false, cvd: false, scale: 1 });
  assert.equal(colors.background, lightColors.background);
  assert.equal(levelColors.low, levelPalettes.standard.light.fill.low);
  assert.equal(fs(10), 10);
});

test('Las preferencias guardadas se leen con seguridad y la app abre en modo claro', () => {
  assert.deepEqual(parseAppearance(null), { theme: 'light', color: 'standard', text: 'normal' });
  assert.deepEqual(parseAppearance('{"theme":"dark","color":"cvd","text":"xlarge"}'), { theme: 'dark', color: 'cvd', text: 'xlarge' });
  assert.deepEqual(parseAppearance('{"theme":"neón","text":99}'), { theme: 'light', color: 'standard', text: 'normal' });
  assert.deepEqual(parseAppearance('no es json'), { theme: 'light', color: 'standard', text: 'normal' });
});

test('"Automático" sigue al teléfono; Claro y Oscuro lo ignoran', () => {
  assert.equal(resolveDark('system', 'dark'), true);
  assert.equal(resolveDark('system', 'light'), false);
  assert.equal(resolveDark('system', null), false);
  assert.equal(resolveDark('light', 'dark'), false);
  assert.equal(resolveDark('dark', 'light'), true);
});
