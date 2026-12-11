// Textos en lenguaje sencillo para la ficha de una zona. Sin React, para poder probarlos con node --test.
import type { Hazard, Level } from './risk.ts';

const hazardNoun: Record<Hazard, string> = { flood: 'inundación', landslide: 'deslizamiento' };

/** Frase principal: lo primero que lee la persona. */
export function levelHeadline(level: Level, hazard: Hazard): string {
  if (level === 'unknown') return 'Sin información suficiente';
  const name = { low: 'bajo', moderate: 'intermedio', high: 'alto' }[level];
  return `Riesgo ${name} de ${hazardNoun[hazard]}`;
}

/** Qué hacer, en una o dos frases cortas. No promete seguridad. */
export function levelAdvice(level: Level, hazard: Hazard): string {
  if (level === 'unknown') return 'No pudimos estimar esta zona ahora. Esto no significa que sea segura.';
  if (level === 'low') return 'Por ahora no se esperan problemas en esta zona. Si llueve fuerte, vuelve a revisar.';
  if (hazard === 'flood') {
    return level === 'moderate'
      ? 'Mantente atento. Si llueve fuerte, aléjate de las orillas del río y de las quebradas.'
      : 'Evita acercarte al río y a las quebradas. Si el agua sube o ves peligro, ve a un lugar alto y llama al ECU 911.';
  }
  return level === 'moderate'
    ? 'Mantente atento. Si llueve fuerte, evita laderas y taludes, y fíjate si hay grietas o caída de piedras.'
    : 'Evita laderas, taludes y vías con riesgo de derrumbe. Si ves grietas o caída de piedras, aléjate y llama al ECU 911.';
}

/** Para cuándo aplica la estimación, dicho de forma natural. */
export function periodText(hours: number, operational: boolean): string {
  return operational ? `En las próximas ${hours} horas.` : `Durante las ${hours} horas del registro consultado.`;
}

/** Por qué no hay estimación, sin jerga técnica. */
export const plainReasons: Record<string, string> = {
  unresolved_drainage: 'el sistema no pudo calcular hacia dónde corre el agua en esta zona',
  incomplete_upstream_basin: 'falta información de la parte alta del río',
  unsupported_terrain: 'el método no puede representar este tipo de terreno',
  missing_rainfall: 'falta el dato de lluvia',
  stale_rainfall: 'el dato de lluvia está desactualizado',
  source_unavailable: 'una fuente de datos no respondió',
  incomplete_coverage: 'solo hay datos de una parte de la zona',
  essential_variable_missing: 'falta un dato necesario para el cálculo',
  outside_model_scope: 'la zona está fuera de lo que cubre el cálculo',
};

export function plainReasonText(codes: string[]): string {
  const reasons = [...new Set(codes.map(code => plainReasons[code]).filter(Boolean))];
  if (!reasons.length) return '';
  const text = reasons.join('; ');
  return 'Motivo: ' + text + '.';
}

/** Qué significa cada nivel, para la explicación "¿Qué muestra esta zona?". */
export function levelMeaning(level: Level, hazard: Hazard): string {
  const noun = hazardNoun[hazard];
  if (level === 'low') return 'Bajo quiere decir que, por ahora, las condiciones no muestran señales de problemas.';
  if (level === 'moderate') return `Intermedio quiere decir que hay condiciones que podrían causar ${noun} si llueve más de lo esperado.`;
  if (level === 'high') return `Alto quiere decir que las condiciones son favorables para que ocurra ${noun}. Toma precauciones.`;
  return 'No hay datos suficientes para estimar esta zona. Eso no significa que sea segura.';
}

/** Explicación completa en palabras simples. Cada línea es un párrafo corto. */
export function plainExplanation(input: {
  level: Level; hazard: Hazard; hours: number; operational: boolean; partial: boolean; reasons: string[];
}): string[] {
  const { level, hazard, hours, operational, partial, reasons } = input;
  const when = operational ? `en las próximas ${hours} horas` : `durante las ${hours} horas del registro consultado`;
  const lines = [level === 'unknown'
    ? `Vigía no pudo estimar el riesgo de ${hazardNoun[hazard]} en esta zona ${when}.`
    : `Vigía estima un riesgo ${({ low: 'bajo', moderate: 'intermedio', high: 'alto' })[level]} de ${hazardNoun[hazard]} en esta zona ${when}.`,
  levelMeaning(level, hazard)];
  const reason = level === 'unknown' ? plainReasonText(reasons) : '';
  if (reason) lines.push(reason);
  if (partial) lines.push('Solo hay datos de una parte de la zona; en el resto no sabemos el nivel.');
  lines.push('Para calcularlo, Vigía combina la forma del terreno con la lluvia que pronostican los modelos del clima. No usa estaciones de lluvia en la zona.');
  lines.push('Es una estimación, no una predicción exacta, y no garantiza seguridad. Si hay peligro, llama al ECU 911.');
  return lines;
}

/** Explicación de fuentes y vigencia en palabras simples. */
export function plainSources(providers: string[], validUntil: string | null, formatted: (iso: string) => string): string[] {
  return [
    providers.length ? 'Datos usados: ' + providers.join(' · ') + '.' : 'No hay fuentes suficientes para esta zona.',
    'El terreno viene de mapas satelitales y de OpenStreetMap; la lluvia, de pronósticos meteorológicos.',
    validUntil ? `Este cálculo sirve hasta: ${formatted(validUntil)}. Después se reemplaza por uno nuevo.` : 'No sabemos hasta cuándo sirve este cálculo.',
  ];
}
