import type { CredentialVault } from './installation-repository';

/** Web identity is an API-origin HttpOnly cookie; JavaScript never persists its credential. */
export function installationVault(_apiUrl: string): CredentialVault {
  return { load: async () => null, save: async () => { throw new Error('La credencial web no se guarda en JavaScript.'); }, remove: async () => {} };
}
