import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serviceOrigin, scanArtifact } from '../scripts/cloud-service.mjs';
import { verifyDeployment } from '../scripts/lib/deployment-acceptance.mjs';

test('F5 accepts one exact HTTPS service origin, rejecting embedded credentials and paths', () => {
  assert.equal(serviceOrigin('https://vigia.example/'), 'https://vigia.example');
  for (const value of ['http://vigia.example', 'https://u:password@vigia.example', 'https://vigia.example/api', 'https://vigia.example/?key=private', 'https://*.example']) assert.throws(() => serviceOrigin(value));
});
test('F5 deployment waits for alias propagation and verifies the new public revision', async () => {
  let reads = 0, waits = 0;
  const result = await verifyDeployment('https://vigia.example', 'accepted', {
    request: async url => url.endsWith('/status') ? { ok: true, json: async () => ({ code_revision: ++reads < 3 ? 'previous' : 'accepted', channel: 'publico', runtime_target: 'remote' }) } : { ok: true },
    pause: async () => { waits++; }, attempts: 3,
  });
  assert.deepEqual(result, { revision: 'accepted', attempts: 3 });
  assert.equal(waits, 2);
});
test('F5 deployment never accepts an old revision after its verification window', async () => {
  await assert.rejects(verifyDeployment('https://vigia.example', 'accepted', {
    request: async () => ({ ok: true, json: async () => ({ code_revision: 'previous' }) }),
    pause: async () => {}, attempts: 2,
  }), /did not serve the reviewed revision/);
});
test('F5 deployment rejects a matching SHA with internal channel configuration', async () => {
  await assert.rejects(verifyDeployment('https://vigia.example', 'accepted', {
    request: async () => ({ ok: true, json: async () => ({ code_revision: 'accepted', channel: 'interno', runtime_target: 'local' }) }),
    pause: async () => {},
  }), /invalid public configuration/);
});
test('F5 artifact scanner blocks real credentials in a public bundle and private file names', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'vigia-cloud-'));
  await mkdir(join(folder, 'public'));
  await writeFile(join(folder, 'public/app.js'), 'console.log("private-canary-12345")');
  await assert.rejects(scanArtifact(folder, ['private-canary-12345']), /private value/);
  await writeFile(join(folder, 'public/app.js'), 'console.log("public")');
  assert.deepEqual(await scanArtifact(folder), { files: 1, bytes: 21, private_values_found: false });
  await writeFile(join(folder, '.env.local'), 'SECRET=private');
  await assert.rejects(scanArtifact(folder), /Private file/);
});
