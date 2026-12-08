import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobile = fileURLToPath(new URL('../apps/mobile/', import.meta.url));
const cli = fileURLToPath(new URL('../apps/mobile/node_modules/expo/bin/cli', import.meta.url));
const args = process.argv.slice(2);
const allowed = new Set(['--build-only', '--serve-only']);
if (args.some(arg => !allowed.has(arg)) || args.length > 1) {
  throw new Error('Usa demo, demo -- --build-only o demo -- --serve-only.');
}
if (!existsSync(cli)) {
  throw new Error('Instala las dependencias de apps/mobile con npm --prefix apps/mobile ci.');
}
const env = {
  ...process.env,
  EXPO_PUBLIC_VIGIA_DATA_MODE: 'bundled',
  EXPO_PUBLIC_VIGIA_API_URL: '',
  EXPO_OFFLINE: '1',
  EXPO_NO_TELEMETRY: '1',
  CI: '1',
};
async function expo(...commands) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...commands], {
      cwd: mobile, env, stdio: 'inherit', shell: false,
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error('Expo terminó con ' + (signal || code) + '.'));
    });
  });
}
if (!args.includes('--serve-only')) {
  await import('./sync-mobile-assets.mjs');
  await expo('export', '--platform', 'web', '--output-dir', 'dist', '--max-workers', '1');
}
if (!args.includes('--build-only')) {
  if (!existsSync(new URL('../apps/mobile/dist/index.html', import.meta.url))) {
    throw new Error('Genera la demo primero con npm run demo -- --build-only.');
  }
  const directory = resolve(mobile, 'dist');
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
    '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
  const pages = new Set(['/', '/alerts', '/assistant', '/report', '/favorites', '/_sitemap']);
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const relative = pages.has(path.replace(/\/$/, '') || '/') ? 'index.html' : path.slice(1);
      const file = resolve(directory, relative);
      if (!file.startsWith(directory + sep)) {
        response.writeHead(403).end();
        return;
      }
      const bytes = await readFile(file);
      response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
      response.end(request.method === 'HEAD' ? undefined : bytes);
    } catch (error) {
      response.writeHead(error instanceof URIError ? 400 : 404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(8081, '0.0.0.0', resolve);
  });
  process.stdout.write('\nVigía · Demo con ejemplos incluidos\nComputadora: http://localhost:8081\n');
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family === 'IPv4' && !address.internal) {
        process.stdout.write('Red ' + name + ': http://' + address.address + ':8081\n');
      }
    }
  }
  process.stdout.write('Mantén esta terminal abierta. Detener: Ctrl+C.\n\n');
}
