/** Creates and revokes its own temporary anonymous installation. Never creates citizen reports. */
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { installationRepository } from './load-installation-repository.mjs';
import { defaultInstallationPreferences } from '../apps/mobile/src/domain/installations.ts';
import { normalizeApiUrl } from '../apps/mobile/src/domain/api-url.ts';

const { values } = parseArgs({ options: { 'api-url': { type: 'string', default: 'http://127.0.0.1:8000' } } });
const base = normalizeApiUrl(values['api-url']);
const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url), 'utf8'));
const { InstallationClient } = await installationRepository();
let saved = null, enrolled = false, finalState;
const vault = { load: async () => saved, save: async value => { saved = value; }, remove: async () => { saved = null; } };
const client = new InstallationClient(base, 'android', vault);
try {
  const initial = await client.synchronize([{ id: territory.features[0].id, label: 'Local-only acceptance label' }], defaultInstallationPreferences, true);
  enrolled = true;
  const repeat = await client.synchronize([{ id: territory.features[0].id }], defaultInstallationPreferences);
  assert.equal(repeat.installation_id, initial.installation_id);
  assert.equal(repeat.version, initial.version);
  const rotated = await client.rotate();
  assert.equal(rotated.installation_id, initial.installation_id);
  finalState = await client.synchronize([], { ...defaultInstallationPreferences, preventive_24h: false });
  assert.deepEqual(finalState.subscriptions, []);
  assert.equal(finalState.preferences.preventive_24h, false);
  assert.equal(finalState.push_status, 'not_enabled');
} finally {
  if (enrolled || saved) await client.revoke();
}
assert.equal(saved, null);
const record = { checked_at: new Date().toISOString(), status: 'passed',
  installation_created_and_revoked: true, repeated_sync_idempotent: true, rotation_confirmed: true,
  preferences_saved: true, removal_confirmed: true, citizen_reports_created: 0,
  push_status: finalState.push_status, notice: 'HTTP and mobile repository acceptance; no SecureStore device or cloud acceptance.' };
const folder = new URL('../tmp/f2-local/', import.meta.url);
await mkdir(folder, { recursive: true });
await writeFile(new URL(record.checked_at.replace(/[:.]/g, '-') + '.json', folder), JSON.stringify(record, null, 2) + '\n');
console.log(JSON.stringify(record));
