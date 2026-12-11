export function normalizeApiUrl(value: string): string {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || url.search || url.hash) throw new Error('Usa una dirección HTTP o HTTPS sin credenciales ni parámetros.');
  return url.toString().replace(/\/$/, '');
}
