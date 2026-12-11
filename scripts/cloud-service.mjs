/** Build the exact public web + lightweight API artifact. No database writes or deploy. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
export function serviceOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/'
    || url.search || url.hash || !url.hostname || url.hostname.includes('*')) throw new Error('Use one exact HTTPS origin.');
  return url.origin;
}
function run(binary, args, env, cwd = root) {
  return new Promise((done, reject) => {
    const child = spawn(binary, args, { cwd, env, stdio: 'inherit', windowsHide: true });
    child.on('error', () => reject(new Error('Could not start a deployment build tool.')));
    child.on('exit', code => code === 0 ? done() : reject(new Error('Service build failed: ' + code)));
  });
}
async function filesIn(folder) {
  const files = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const name = resolve(folder, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Links are not allowed in the artifact.');
    if (entry.isDirectory()) files.push(...await filesIn(name));
    else if (entry.isFile()) files.push(name);
  }
  return files;
}
export async function scanArtifact(folder, forbidden = []) {
  const files = await filesIn(folder);
  let bytes = 0;
  for (const file of files) {
    const name = relative(folder, file).split(sep).join('/');
    if (/(^|\/)\.env(?:\.|$)|(^|\/)\.git\/|\.(?:sqlite3|dump|pem|key)$/.test(name)) throw new Error('Private file in artifact: ' + name);
    const raw = await readFile(file); bytes += raw.length;
    if (/gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|sb_secret_[A-Za-z0-9_-]{15,}/.test(raw.toString('utf8'))) throw new Error('Credential-like content in artifact: ' + name);
    for (const value of forbidden) if (value.length >= 12 && raw.includes(Buffer.from(value))) throw new Error('A private value is present in artifact: ' + name);
  }
  return { files: files.length, bytes, private_values_found: false };
}
export async function buildService({ origin, output, revision }) {
  origin = serviceOrigin(origin);
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('A full reviewed Git SHA is required.');
  output = resolve(root, output);
  if (!output.startsWith(resolve(root, 'tmp') + sep) || existsSync(output)) throw new Error('Use a new output folder inside tmp/.');
  const env = { ...process.env, UV_CACHE_DIR: resolve(root, '.cache/uv-cache'), UV_PYTHON_INSTALL_DIR: resolve(root, '.cache/python') };
  const uv = process.env.VIGIA_UV_BIN || (existsSync(resolve(root, '.cache/uv/uv.exe')) ? resolve(root, '.cache/uv/uv.exe') : 'uv');
  await mkdir(dirname(output), { recursive: true });
  const archive = output + '.zip';
  await run(uv, ['run', '--project', 'apps/api', '--locked', '--offline', '--no-dev', '--group', 'postgres', 'python', '-m', 'vigia_api.runtime_bundle', 'build', '--profile', 'api', '--output', archive], env);
  const digest = createHash('sha256').update(await readFile(archive)).digest('hex');
  await run(uv, ['run', '--project', 'apps/api', '--locked', '--offline', '--no-dev', '--group', 'postgres', 'python', '-m', 'vigia_api.runtime_bundle', 'restore', '--archive', archive, '--destination', output, '--sha256', digest], env);
  // Web build receives only OS/tooling configuration and explicitly public app values.
  const webEnv = {};
  for (const key of ['PATH', 'Path', 'HOME', 'USERPROFILE', 'TEMP', 'TMP', 'SystemRoot', 'ComSpec', 'APPDATA', 'LOCALAPPDATA', 'CI']) if (process.env[key]) webEnv[key] = process.env[key];
  Object.assign(webEnv, { EXPO_OFFLINE: '1', EXPO_PUBLIC_VIGIA_CHANNEL: 'publico', EXPO_PUBLIC_VIGIA_PUBLIC_MODE: 'true', EXPO_PUBLIC_VIGIA_DATA_MODE: 'api', EXPO_PUBLIC_VIGIA_API_URL: origin });
  await run(process.execPath, ['scripts/sync-mobile-assets.mjs'], webEnv);
  await run(process.execPath, [resolve(root, 'apps/mobile/node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', resolve(output, 'public'), '--max-workers', '1'], webEnv, resolve(root, 'apps/mobile'));
  await cp(resolve(root, 'deploy/vercel/app.py'), resolve(output, 'app.py'));
  await cp(resolve(root, 'deploy/vercel/vercel.json'), resolve(output, 'vercel.json'));
  const certUrl = 'https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt';
  const response = await fetch(certUrl, { signal: AbortSignal.timeout(20_000), redirect: 'error' });
  if (!response.ok) throw new Error('Could not obtain the official database CA.');
  const cert = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(cert).digest('hex') !== '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7') throw new Error('Official CA changed; review before trusting a replacement.');
  await mkdir(resolve(output, 'certs')); await writeFile(resolve(output, 'certs/supabase-ca.crt'), cert);
  const project = await readFile(resolve(output, 'pyproject.toml'), 'utf8');
  await writeFile(resolve(output, 'pyproject.toml'), project + '\n[tool.uv]\ndefault-groups = ["postgres"]\n[tool.vercel]\nentrypoint = "app:app"\n');
  const release = { schema_version: 'service-release-1', revision, origin, risk_contract: '0.1.3', inbox_contract: 'alerts-2', channel: 'publico', notification_transport: 'test_only' };
  await writeFile(resolve(output, 'release.json'), JSON.stringify(release, null, 2) + '\n');
  const forbidden = [];
  for (const name of ['.env.local', '.env.supabase.local', '.env.supabase.runtime.local', '.env.vercel.local']) {
    const file = resolve(root, 'apps/api', name);
    if (existsSync(file)) for (const [key, value] of Object.entries(parseEnv(readFileSync(file, 'utf8')))) if (/KEY|TOKEN|PASSWORD|DATABASE_URL/.test(key) && value) {
      forbidden.push(value);
      if (key.includes('DATABASE_URL')) { const secret = new URL(value).password; if (secret) forbidden.push(secret, decodeURIComponent(secret)); }
    }
  }
  const check = await scanArtifact(output, forbidden);
  await writeFile(output + '-evidence.json', JSON.stringify({ ...release, artifact: check, api_bundle_sha256: digest }, null, 2) + '\n');
  return { output: relative(root, output).split(sep).join('/'), ...check, revision, origin };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { origin: { type: 'string' }, output: { type: 'string' }, revision: { type: 'string' } } });
  if (!values.origin || !values.output || !values.revision) throw new Error('Provide --origin, --output and --revision.');
  console.log(JSON.stringify(await buildService(values)));
}
