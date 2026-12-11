export type ReportVault = { load: () => Promise<string | null>; save: (token: string) => Promise<void>; remove: () => Promise<void> };
/** The web credential is an HttpOnly API cookie, never localStorage. */
export function reportReceiptVault(_apiUrl: string): ReportVault {
  return { load: async () => null, save: async () => { throw new Error('La credencial web pertenece al servidor.'); }, remove: async () => {} };
}
