/** Cluster propio de Vigía; no administra servicios o bases PostgreSQL existentes. */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const folder = join(root, 'data/runtime/local-postgres');
const statePath = join(folder, 'vigia-cluster.json');
const envPath = join(root, 'apps/api/.env.local');
const command = process.argv[2];
if (!['init', 'start', 'stop', 'status'].includes(command)) throw new Error('Usa db:local:init/start/stop/status.');

function run(binary, args, env = process.env) {
  // PostgreSQL en Windows puede heredar los pipes y mantener spawnSync esperando
  // aun después de terminar pg_ctl. El servidor ya escribe su propio log.
  const detachedStart = binary.includes('pg_ctl') && args.includes('start');
  const result = spawnSync(binary, args, { env, encoding: 'utf8', windowsHide: true,
    stdio: detachedStart ? 'ignore' : 'pipe', timeout: 120_000 });
  if (result.error || result.status !== 0) throw new Error('Falló ' + binary.split(/[\\/]/).at(-1) + '. Revisa los logs locales.');
  return result.stdout || '';
}
function locate() {
  if (process.env.VIGIA_PG_BIN) return resolve(process.env.VIGIA_PG_BIN);
  if (process.platform === 'win32') {
    const parent = join(process.env.ProgramFiles || 'C:\\Program Files', 'PostgreSQL');
    if (existsSync(parent)) for (const version of readdirSync(parent).sort((a, b) => Number(b) - Number(a))) {
      const bin = join(parent, version, 'bin');
      if (existsSync(join(bin, 'initdb.exe'))) return bin;
    }
  } else {
    const result = spawnSync('pg_config', ['--bindir'], { encoding: 'utf8' });
    if (result.status === 0) return result.stdout.trim();
  }
  throw new Error('Instala PostgreSQL o define VIGIA_PG_BIN. No se modifica ningún servicio existente.');
}
function binary(state, name) { return join(state.bin, name + (process.platform === 'win32' ? '.exe' : '')); }
function control(state, action) {
  if (state.owner !== 'vigia-local-h09' || resolve(state.data) !== join(folder, 'cluster')) throw new Error('El cluster no pertenece a este proyecto.');
  const args = ['-D', state.data];
  if (action === 'start') args.push('-l', join(folder, 'server.log'), '-o', `-h 127.0.0.1 -p ${state.port}`, '-w', 'start');
  else if (action === 'stop') args.push('-m', 'fast', '-w', 'stop');
  else args.push('status');
  return run(binary(state, 'pg_ctl'), args);
}

if (command === 'init') {
  if (existsSync(statePath) || existsSync(envPath) || existsSync(join(folder, 'cluster'))) throw new Error('Ya existe configuración local. Usa db:local:start; no se sobrescriben datos ni credenciales.');
  const listener = createServer();
  await new Promise((accept, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', accept); });
  const port = listener.address().port;
  await new Promise(accept => listener.close(accept));
  const state = { owner: 'vigia-local-h09', bin: locate(), data: join(folder, 'cluster'), port, database: 'vigia_dev', user: 'vigia_local' };
  mkdirSync(folder, { recursive: true });
  const password = randomBytes(32).toString('hex');
  const passwordFile = join(folder, 'init-password.txt');
  writeFileSync(passwordFile, password, { flag: 'wx', mode: 0o600 });
  try {
    run(binary(state, 'initdb'), ['-D', state.data, '-U', state.user, '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C', '--pwfile=' + passwordFile]);
  } finally { unlinkSync(passwordFile); }
  writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', { flag: 'wx' });
  // Conservar la clave antes del arranque: una interrupción no deja un cluster
  // con contraseña desconocida ni exige recrear sus archivos.
  const url = `postgresql://${state.user}:${password}@127.0.0.1:${port}/${state.database}`;
  writeFileSync(envPath, '# Privado: generado por db:local:init; no subir a Git.\nVIGIA_DATABASE_URL=' + url + '\nVIGIA_OBJECTS_PATH=data/runtime/objects\n', { flag: 'wx', mode: 0o600 });
  control(state, 'start');
  try {
    run(binary(state, 'createdb'), ['-h', '127.0.0.1', '-p', String(port), '-U', state.user, state.database], { ...process.env, PGPASSWORD: password });
  } catch (error) { control(state, 'stop'); throw error; }
  console.log('Base local creada y activa solo en localhost. Credenciales en apps/api/.env.local (ignorado por Git).');
  console.log('Siguiente: npm run api:db:migrate, luego npm run api:serve.');
} else {
  if (!existsSync(statePath)) throw new Error('Primero ejecuta npm run db:local:init.');
  console.log(control(JSON.parse(readFileSync(statePath, 'utf8')), command).trim());
}
