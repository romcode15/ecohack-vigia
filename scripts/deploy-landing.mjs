import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { scanArtifact, serviceOrigin } from './cloud-service.mjs';
const config = JSON.parse(await readFile('deploy/android/release.json', 'utf8'));
const folder = resolve('apps/landing/dist');
const origin = serviceOrigin(config.landingOrigin);
const html = await readFile(resolve(folder, 'index.html'), 'utf8');
if (!process.env.VERCEL_TOKEN || !process.env.VERCEL_ORG_ID || !process.env.VERCEL_PROJECT_ID)
  throw new Error('Missing private landing deployment configuration.');
const revision = process.env.PUBLIC_RELEASE_REVISION;
if (!/^[a-f0-9]{40}$/.test(revision || '') || !html.includes(revision) || !html.includes(config.apiOrigin)
  || !html.includes('/releases/download/' + config.tag + '/' + config.apk)) throw new Error('The landing does not describe the verified release.');
await writeFile(resolve(folder, 'vercel.json'), JSON.stringify({ version: 2, framework: null, cleanUrls: true,
  headers: [{ source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }] }] }));
await scanArtifact(folder, [process.env.VERCEL_TOKEN]);
await new Promise((done, reject) => {
  const child = spawn('vercel', ['deploy', folder, '--yes', '--prod', '--token', process.env.VERCEL_TOKEN], { stdio: 'inherit', windowsHide: true });
  child.on('error', () => reject(new Error('Could not start Vercel CLI.')));
  child.on('exit', code => code === 0 ? done() : reject(new Error('Landing deployment failed.')));
});
let accepted = false;
for (let attempt = 0; attempt < 24; attempt++) {
  try {
    const response = await fetch(origin, { signal: AbortSignal.timeout(10_000) });
    const body = await response.text();
    if (response.ok && body.includes(revision) && body.includes(config.apiOrigin) && body.includes('/releases/download/' + config.tag + '/' + config.apk)) { accepted = true; break; }
  } catch { /* Bounded domain/alias propagation wait. */ }
  await new Promise(done => setTimeout(done, 5000));
}
if (!accepted) throw new Error('The public landing did not confirm this revision within the verification window.');
console.log(JSON.stringify({ deployed: true, origin, revision, apk: config.apk, secrets_in_artifact: false }));
