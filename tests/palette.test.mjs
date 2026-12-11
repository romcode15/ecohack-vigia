import test from 'node:test';
import assert from 'node:assert/strict';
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

// [texto, fondo, dónde aparece]
const pairs = [
  ['utility', 'paper', 'controles de vista cerrados sobre tarjeta'],
  ['utility', 'background', 'controles de vista sobre fondo de pantalla'],
  ['utility', 'utilitySoft', 'controles de vista abiertos'],
  ['paper', 'brand', 'título del encabezado, botones y opción seleccionada'],
  ['brandSoft', 'brand', 'región del encabezado'],
  ['brand', 'background', 'etiqueta superior de cada pantalla'],
  ['brand', 'soft', 'botones secundarios'],
  ['brand', 'paper', 'texto de marca sobre tarjetas'],
  ['ink', 'background', 'títulos'],
  ['ink', 'paper', 'texto de tarjetas'],
  ['ink', 'soft', 'etiquetas'],
  ['ink', 'accent', 'etiqueta de demostración'],
  ['muted', 'paper', 'texto secundario en tarjetas'],
  ['muted', 'background', 'texto secundario en el fondo'],
  ['muted', 'soft', 'opciones no seleccionadas'],
  ['muted', 'input', 'campos de texto'],
];

for (const [fg, bg, where] of pairs) {
  test(`Contraste >= 4.5:1: ${fg} sobre ${bg} (${where})`, () => {
    assert.ok(contrast(colors[fg], colors[bg]) >= 4.5, `${colors[fg]} sobre ${colors[bg]}: ${contrast(colors[fg], colors[bg]).toFixed(2)}`);
  });
}

test('La app principal usa el mismo verde de marca que la pantalla de carga', () => {
  assert.equal(colors.brand.toUpperCase(), '#0F6E56');
});
