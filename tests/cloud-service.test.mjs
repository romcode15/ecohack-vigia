import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serviceOrigin, scanArtifact } from '../scripts/cloud-service.mjs';

test('F5 accepts one exact HTTPS service origin, rejecting embedded credentials and paths', () => {
  assert.equal(serviceOrigin('https://vigia.example/'), 'https://vigia.example');
  for (const value of ['http://vigia.example', 'https://u:password@vigia.example', 'https://vigia.example/api', 'https://vigia.example/?key=private', 'https://*.example']) assert.throws(() => serviceOrigin(value));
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
