import test from 'node:test';
import assert from 'node:assert/strict';
import { levelAdvice, levelHeadline, periodText, plainReasonText, plainReasons } from '../apps/mobile/src/domain/zone-summary.ts';
import { reasonLabels } from '../apps/mobile/src/domain/risk.ts';

test('La frase principal dice el nivel y la amenaza en palabras simples', () => {
  assert.equal(levelHeadline('moderate', 'flood'), 'Riesgo intermedio de inundación');
  assert.equal(levelHeadline('high', 'landslide'), 'Riesgo alto de deslizamiento');
  assert.equal(levelHeadline('unknown', 'flood'), 'Sin información suficiente');
});

test('Cada nivel y amenaza tiene una recomendación, y ninguna promete seguridad', () => {
  for (const level of ['low', 'moderate', 'high', 'unknown']) for (const hazard of ['flood', 'landslide']) {
    const advice = levelAdvice(level, hazard);
    assert.ok(advice.length > 20, `${level}/${hazard}`);
    assert.doesNotMatch(advice, /estás a salvo|es seguro|sin peligro/i);
  }
  assert.match(levelAdvice('unknown', 'flood'), /no significa que sea segura/);
  assert.match(levelAdvice('high', 'flood'), /ECU 911/);
  assert.match(levelAdvice('high', 'landslide'), /ECU 911/);
});

test('El periodo distingue el pronóstico actual de un registro consultado', () => {
  assert.equal(periodText(24, true), 'En las próximas 24 horas.');
  assert.equal(periodText(6, false), 'Durante las 6 horas del registro consultado.');
});

test('Todo motivo técnico tiene una explicación simple', () => {
  for (const code of Object.keys(reasonLabels)) assert.ok(plainReasons[code], code);
  assert.equal(plainReasonText(['missing_rainfall', 'missing_rainfall']), 'Motivo: falta el dato de lluvia.');
  assert.equal(plainReasonText([]), '');
});

import { levelMeaning, plainExplanation, plainSources } from '../apps/mobile/src/domain/zone-summary.ts';

test('La explicación de la zona usa frases simples y termina recordando el ECU 911', () => {
  const lines = plainExplanation({ level: 'moderate', hazard: 'flood', hours: 24, operational: true, partial: true, reasons: [] });
  assert.equal(lines[0], 'Vigía estima un riesgo intermedio de inundación en esta zona en las próximas 24 horas.');
  assert.match(lines.join(' '), /Solo hay datos de una parte de la zona/);
  assert.match(lines.at(-1), /ECU 911/);
  for (const line of lines) assert.doesNotMatch(line, /índice|celda|H3|ejecución|ECMWF/i);
  const unknown = plainExplanation({ level: 'unknown', hazard: 'landslide', hours: 6, operational: true, partial: false, reasons: ['missing_rainfall'] });
  assert.match(unknown[0], /no pudo estimar el riesgo de deslizamiento/);
  assert.ok(unknown.includes('Motivo: falta el dato de lluvia.'));
  assert.match(levelMeaning('unknown', 'flood'), /no significa que sea segura/);
});

test('Las fuentes se explican sin jerga y con la vigencia del cálculo', () => {
  const lines = plainSources(['Open-Meteo'], '2026-12-11T16:00:00Z', () => '11 dic, 11:00');
  assert.equal(lines[0], 'Datos usados: Open-Meteo.');
  assert.match(lines[2], /sirve hasta: 11 dic, 11:00/);
  assert.match(plainSources([], null, String)[2], /No sabemos hasta cuándo/);
});
