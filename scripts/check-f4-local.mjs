import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mobileSourceHash } from './mobile-source-hash.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!process.env.CI && existsSync(resolve(root, 'apps/api/.env.local'))) process.loadEnvFile(resolve(root, 'apps/api/.env.local'));
const env = { ...process.env, UV_CACHE_DIR: resolve(root, '.cache/uv-cache'), UV_PYTHON_INSTALL_DIR: resolve(root, '.cache/python'), PYTHONIOENCODING: 'utf-8' };
function run(binary, args) {
  return new Promise((done, reject) => {
    const child = spawn(binary, args, { cwd: root, env, stdio: 'inherit', windowsHide: true });
    child.on('error', () => reject(new Error('Could not start the acceptance tool.')));
    child.on('exit', code => code === 0 ? done() : reject(new Error('F4 acceptance failed; check the private tmp/f4-local logs.')));
  });
}
let current = null;
try { current = JSON.parse(await readFile(resolve(root, 'apps/mobile/dist-citizen-test/vigia-build.json'), 'utf8')); } catch {}
if (current?.source_sha256 !== await mobileSourceHash(root)) await run(process.execPath, ['scripts/build-citizen-test.mjs']);
const uv = process.env.VIGIA_UV_BIN || (existsSync(resolve(root, '.cache/uv/uv.exe')) ? resolve(root, '.cache/uv/uv.exe') : 'uv');
await run(uv, ['run', '--project', 'apps/api', '--locked', '--offline', '--group', 'postgres', 'python', 'scripts/f4-acceptance.py']);
