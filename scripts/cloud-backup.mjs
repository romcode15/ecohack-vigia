/** Operator backup: explicit cloud owner profile; restore only into an owned local test DB. */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs, parseEnv } from 'node:util';
const { values } = parseArgs({ options: { profile: { type: 'string', default: 'apps/api/.env.supabase.local' } } });
const cloud = parseEnv(readFileSync(values.profile, 'utf8'));
const local = parseEnv(readFileSync('apps/api/.env.local', 'utf8'));
if (!cloud.VIGIA_DATABASE_URL || !local.VIGIA_DATABASE_URL) throw new Error('Configure the cloud owner and owned local PostgreSQL profiles first.');
const env = { ...process.env, ...cloud, VIGIA_LOCAL_RESTORE_URL: local.VIGIA_DATABASE_URL,
  UV_CACHE_DIR: resolve('.cache/uv-cache'), UV_PYTHON_INSTALL_DIR: resolve('.cache/python'), PYTHONIOENCODING: 'utf-8' };
const uv = process.env.VIGIA_UV_BIN || (existsSync('.cache/uv/uv.exe') ? resolve('.cache/uv/uv.exe') : 'uv');
await mkdir('tmp', { recursive: true });
await new Promise((done, reject) => {
  const child = spawn(uv, ['run', '--project', 'apps/api', '--locked', '--offline', '--no-dev', '--group', 'postgres', 'python', 'scripts/cloud-backup.py'], { env, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
  const output = [], errors = [];
  child.stdout.on('data', data => output.push(data)); child.stderr.on('data', data => errors.push(data));
  child.on('error', () => reject(new Error('Could not start the backup tool.')));
  child.on('exit', async code => {
    await writeFile('tmp/cloud-backup.private.log', Buffer.concat(errors));
    if (code !== 0) reject(new Error('Backup/restore failed; inspect the private local log. No source data was overwritten.'));
    else { process.stdout.write(Buffer.concat(output)); done(); }
  });
});
