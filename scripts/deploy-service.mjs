/** CI deployment. Only the Vercel CLI sees its private token; no shell expansion. */
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { serviceOrigin } from './cloud-service.mjs';
const { values } = parseArgs({ options: { directory: { type: 'string' } } });
const directory = resolve(values.directory || '');
if (!directory.startsWith(resolve('tmp') + sep) || !process.env.VERCEL_TOKEN || !process.env.VERCEL_ORG_ID || !process.env.VERCEL_PROJECT_ID) throw new Error('Configure the reviewed artifact and private Vercel environment first.');
const origin = serviceOrigin(process.env.VIGIA_WEB_ORIGIN);
const release = JSON.parse(await readFile(resolve(directory, 'release.json'), 'utf8'));
if (release.origin !== origin || !/^[a-f0-9]{40}$/.test(release.revision)) throw new Error('Artifact origin/revision mismatch.');
const configured = await fetch('https://api.vercel.com/v10/projects/' + encodeURIComponent(process.env.VERCEL_PROJECT_ID)
  + '/env?upsert=true&teamId=' + encodeURIComponent(process.env.VERCEL_ORG_ID), {
  method: 'POST', headers: { Authorization: 'Bearer ' + process.env.VERCEL_TOKEN, 'Content-Type': 'application/json' },
  body: JSON.stringify([{ key: 'VIGIA_CODE_REVISION', value: release.revision, type: 'encrypted', target: ['production'] }]),
  signal: AbortSignal.timeout(30_000), redirect: 'error',
});
if (!configured.ok) throw new Error('Could not configure the deployment revision: HTTP ' + configured.status);
await new Promise((done, reject) => {
  const child = spawn('vercel', ['deploy', directory, '--yes', '--prod', '--token', process.env.VERCEL_TOKEN], { stdio: 'inherit', windowsHide: true });
  child.on('error', () => reject(new Error('Could not start Vercel CLI.')));
  child.on('exit', code => code === 0 ? done() : reject(new Error('The deployment failed.')));
});
for (const path of ['/', '/health', '/api/v1/status']) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error('HTTPS acceptance failed at ' + path + ': ' + response.status);
  if (path === '/api/v1/status') {
    const status = await response.json();
    if (status.code_revision !== release.revision || status.channel !== 'publico' || status.runtime_target !== 'remote') throw new Error('The deployed API does not match the reviewed revision/configuration.');
  }
}
console.log(JSON.stringify({ deployed: true, origin, notification_provider_enabled: false }));
