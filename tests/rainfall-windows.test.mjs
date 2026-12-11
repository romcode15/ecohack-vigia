import test from 'node:test';
import assert from 'node:assert/strict';
import { rainfallWindow } from '../lib/rainfall-windows.mjs';

function source(values = [99, 1, 2, 3]) {
  return {
    utc_offset_seconds: 0,
    hourly_units: { precipitation: 'mm' },
    hourly: {
      time: ['2025-03-10T00:00', '2025-03-10T01:00', '2025-03-10T02:00', '2025-03-10T03:00'],
      precipitation: values,
    },
  };
}
test('Usa la etiqueta de fin de hora, sin incluir lluvia anterior a la ventana', () => {
  const result = rainfallWindow(source(), '2025-03-10T00:00Z', '2025-03-10T03:00Z');
  assert.equal(result.total_mm, 6);
  assert.equal(result.expected_samples, 3);
});
test('Un nulo no se convierte en cero ni produce un total completo', () => {
  const result = rainfallWindow(source([0, 1, null, 3]), '2025-03-10T00:00Z', '2025-03-10T03:00Z');
  assert.equal(result.status, 'incomplete');
  assert.equal(result.total_mm, null);
  assert.deepEqual(result.missing_timestamps, ['2025-03-10T02:00:00.000Z']);
});
test('Un hueco temporal también deja la ventana incompleta', () => {
  const input = source();
  input.hourly.time.splice(2, 1);
  input.hourly.precipitation.splice(2, 1);
  assert.equal(rainfallWindow(input, '2025-03-10T00:00Z', '2025-03-10T03:00Z').total_mm, null);
});
test('No acepta unidades distintas ni una zona horaria implícita distinta', () => {
  const input = source();
  input.utc_offset_seconds = -18000;
  assert.throws(() => rainfallWindow(input, '2025-03-10T00:00Z', '2025-03-10T03:00Z'), /UTC/);
});
test('Rechaza duplicados en lugar de sobrescribirlos silenciosamente', () => {
  const input = source();
  input.hourly.time[2] = input.hourly.time[1];
  assert.throws(() => rainfallWindow(input, '2025-03-10T00:00Z', '2025-03-10T03:00Z'), /repetidos/);
});
test('No interpola intervalos parciales sin un método acordado', () => {
  assert.throws(() => rainfallWindow(source(), '2025-03-10T00:30Z', '2025-03-10T03:00Z'), /alineados/);
});
