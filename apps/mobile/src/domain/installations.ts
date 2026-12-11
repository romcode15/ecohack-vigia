export type InstallationPreferences = {
  enabled: boolean; preventive_24h: boolean; yellow_24h: boolean; updates: boolean;
};
export const defaultInstallationPreferences: InstallationPreferences = {
  enabled: true, preventive_24h: true, yellow_24h: false, updates: true,
};
export type InstallationSnapshot = {
  installation_id: string; platform: 'android' | 'ios' | 'web'; version: number;
  consent_version: 'zones-v1'; expires_at: string; credential_pending: boolean;
  subscriptions: string[]; preferences: InstallationPreferences; push_status: 'not_enabled';
  csrf_token?: string;
};
export type InstallationCredential = { current: string; pending?: string };
export const isInstallationCredential = (value: unknown): value is string =>
  typeof value === 'string' && /^ins_[A-Za-z0-9_-]{43}$/.test(value);

export function installationPreferences(value: any): InstallationPreferences {
  if (!value || ['enabled', 'preventive_24h', 'yellow_24h', 'updates'].some(key => typeof value[key] !== 'boolean')
    || (value.yellow_24h && !value.preventive_24h)) throw new Error('Las preferencias no son válidas.');
  return { enabled: value.enabled, preventive_24h: value.preventive_24h, yellow_24h: value.yellow_24h, updates: value.updates };
}

export function subscriptionCells(favorites: { id: string }[]): string[] {
  const result = [...new Set(favorites.map(favorite => favorite.id))].sort();
  if (result.length > 3 || result.some(cell => !/^87[0-9a-f]{13}$/.test(cell))) {
    throw new Error('Las favoritas deben ser zonas aproximadas de la provincia.');
  }
  return result;
}

export function parseInstallationSnapshot(value: any): InstallationSnapshot {
  if (!value || !/^inst_[a-f0-9]{32}$/.test(value.installation_id)
    || !['android', 'ios', 'web'].includes(value.platform)
    || !Number.isSafeInteger(value.version) || value.version < 0
    || value.consent_version !== 'zones-v1' || typeof value.credential_pending !== 'boolean'
    || typeof value.expires_at !== 'string' || !Number.isFinite(Date.parse(value.expires_at))
    || !Array.isArray(value.subscriptions) || value.subscriptions.length > 3
    || new Set(value.subscriptions).size !== value.subscriptions.length
    || value.subscriptions.some((cell: unknown) => typeof cell !== 'string' || !/^87[0-9a-f]{13}$/.test(cell))
    || !value.preferences || ['enabled', 'preventive_24h', 'yellow_24h', 'updates'].some(key => typeof value.preferences[key] !== 'boolean')
    || (value.preferences.yellow_24h && !value.preferences.preventive_24h)
    || value.push_status !== 'not_enabled'
    || (value.platform === 'web' && (typeof value.csrf_token !== 'string' || !/^[a-f0-9]{64}$/.test(value.csrf_token)))) {
    throw new Error('No se pudo comprobar la vinculación con el servidor.');
  }
  return value as InstallationSnapshot;
}

/** Unambiguous per-server key: changing a server never reuses another server's capability. */
export function installationStorageKey(apiUrl: string): string {
  return 'vigia.installation.' + Array.from(apiUrl).map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
}
