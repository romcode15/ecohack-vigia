import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, sep } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const cachedUv = join(root, '.cache', 'uv', process.platform === 'win32' ? 'uv.exe' : 'uv');
const uv = process.env.VIGIA_UV_BIN || (existsSync(cachedUv) ? cachedUv : 'uv');
const [command, ...extra] = process.argv.slice(2);
// Las pruebas nunca cargan una base personal desde .env.local.
const localEnv = process.env.VIGIA_ENV_FILE || join(root, 'apps/api/.env.local');
if (process.env.VIGIA_ENV_FILE && !existsSync(localEnv)) throw new Error('No existe el archivo de configuración indicado.');
if (!['setup', 'demo', 'load-demo', 'lint', 'test', 'test-geo', 'test-postgres', 'acceptance'].includes(command) && existsSync(localEnv)) {
  process.loadEnvFile(localEnv);
}
const env = {
  ...process.env,
  UV_CACHE_DIR: join(root, '.cache', 'uv-cache'),
  UV_PYTHON_INSTALL_DIR: join(root, '.cache', 'python'),
  PYTHONIOENCODING: 'utf-8',
  MPLCONFIGDIR: join(root, '.cache', 'matplotlib'),
};
let args;
if (command === 'setup') {
  args = ['sync', '--project', 'apps/api', '--locked', '--python', '3.13', ...extra];
} else {
  const base = ['run', '--project', 'apps/api', '--locked', '--offline'];
  if (command === 'test' || command === 'test-geo' || command === 'test-postgres') {
    if (command === 'test-geo') base.push('--group', 'geo');
    // Integración PostgreSQL (H09): necesita VIGIA_TEST_DATABASE_URL hacia una base vigia_test*.
    if (command === 'test-postgres' || command === 'test-geo' && env.VIGIA_TEST_DATABASE_URL) base.push('--group', 'postgres');
    const temporary = join(root, 'tmp', 'pytest-api-' + Date.now() + '-' + process.pid);
    if (!temporary.startsWith(join(root, 'tmp') + sep) || existsSync(temporary)) {
      throw new Error('La carpeta temporal de pruebas debe ser nueva y estar dentro de tmp/.');
    }
    const targets = command === 'test-postgres'
      ? ['apps/api/tests/test_postgres_schema.py', 'apps/api/tests/test_storage.py',
        'apps/api/tests/test_storage_parity.py']
      : ['apps/api/tests'];
    args = [...base, 'pytest', ...targets, '-c', 'apps/api/pyproject.toml',
      '--basetemp', temporary, '-p', 'no:cacheprovider', ...extra];
  }
  else if (command === 'acceptance') args = [...base, '--group', 'geo', '--group', 'postgres',
    'python', '-m', 'vigia_api.acceptance', ...extra];
  else if (command === 'load-demo') args = [...base, 'python', '-m', 'vigia_api.load_demo', ...extra];
  else if (command === 'moderate') args = [...base, '--group', 'postgres', 'python', '-m', 'vigia_api.moderation', ...extra];
  else if (command === 'bundle') args = [...base, 'python', '-m', 'vigia_api.runtime_bundle', ...extra];
  else if (command === 'lint') args = [...base, 'ruff', 'check',
    'apps/api/src', 'apps/api/tests', '--no-cache', ...extra];
  else {
    const cli = command === 'demo' ? 'serve' : command;
    if (!['serve', 'status', 'seed-demo', 'import-risk', 'fetch-weather',
      'import-weather-evidence', 'terrain-probe', 'inspect-drainage', 'delineate-terrain', 'basin-weather', 'build-indices', 'study-case', 'refresh-pilot', 'migrate-db', 'import-sqlite', 'publish-replay', 'export-dataset', 'create-admin', 'evaluate-alerts'].includes(cli)) {
      process.stderr.write('Comando backend no reconocido.\n');
      process.exit(2);
    }
    if (command === 'demo') env.VIGIA_RISK_MODE = 'demo';
    if (['terrain-probe', 'delineate-terrain', 'basin-weather', 'build-indices', 'study-case', 'refresh-pilot'].includes(command)) base.push('--group', 'geo');
    // Comandos que abren el almacenamiento: con VIGIA_DATABASE_URL necesitan el driver PostgreSQL.
    if (['serve', 'demo', 'status', 'seed-demo', 'import-risk', 'fetch-weather', 'import-weather-evidence', 'migrate-db', 'import-sqlite', 'publish-replay', 'export-dataset', 'refresh-pilot', 'create-admin', 'evaluate-alerts'].includes(command)) base.push('--group', 'postgres');
    args = [...base, 'python', '-m', 'vigia_api.cli', cli, ...extra];
  }
}
const child = spawn(uv, args, { cwd: root, env, stdio: 'inherit', shell: false });
child.on('error', error => {
  process.stderr.write('No se pudo iniciar uv. Consulta apps/api/README.md. ' + error.message + '\n');
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
