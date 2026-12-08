export type Favorite = { id: string; label: string; createdAt: string };
export const MAX_FAVORITES = 3;

export function parseFavorites(raw: unknown): Favorite[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.filter((item): item is Favorite => {
    if (typeof item !== 'object' || item === null) return false;
    const value = item as Record<string, unknown>;
    if (typeof value.id !== 'string' || !/^[0-9a-f]{15}$/.test(value.id)
      || typeof value.label !== 'string' || !value.label.trim() || value.label.length > 40
      || typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt))
      || seen.has(value.id)) return false;
    seen.add(value.id);
    return true;
  }).slice(0, MAX_FAVORITES).map(item => ({ id: item.id, label: item.label.trim(), createdAt: item.createdAt }));
}

export function upsertFavorite(current: Favorite[], candidate: Favorite): Favorite[] {
  const clean = parseFavorites([candidate])[0];
  if (!clean) throw new Error('La zona favorita no es válida.');
  const existing = current.some(item => item.id === clean.id);
  if (!existing && current.length >= MAX_FAVORITES) throw new Error('Puedes guardar hasta tres zonas en esta versión.');
  return existing ? current.map(item => item.id === clean.id ? { ...item, label: clean.label } : item)
    : [...current, clean];
}
