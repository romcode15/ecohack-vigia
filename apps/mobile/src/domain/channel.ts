/** Distribution policy only; authorization always belongs to the server. */
export type Channel = 'interno' | 'publico';

export function resolveChannel(value?: string, legacyPublic?: string): Channel {
  if (legacyPublic === 'true') return 'publico';
  if (value === undefined || value === '' || value === 'interno') return 'interno';
  if (value === 'publico') return value;
  throw new Error('La configuración de Vigía no es válida. Contacta al equipo.');
}

export function configuredChannel(): Channel {
  return resolveChannel(process.env.EXPO_PUBLIC_VIGIA_CHANNEL, process.env.EXPO_PUBLIC_VIGIA_PUBLIC_MODE);
}

export function assertReportChannel(mode: string, channel = configuredChannel()): void {
  if (channel === 'publico' && mode !== 'real') throw new Error('Este canal solo admite reportes reales.');
}

export function citizenError(error: unknown): string {
  const text = error instanceof Error ? error.message : '';
  if (text.includes('configuración') || text.includes('configurada')) return text;
  return 'No se pudo actualizar la información. Revisa tu conexión y vuelve a intentar. Los datos conservan su fecha original.';
}
