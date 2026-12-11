// Loopback-only static server for the exported test app. Never proxies a real API.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../apps/mobile/dist-citizen-test/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const isFile = async path => { try { return (await stat(path)).isFile(); } catch { return false; } };
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const target = resolve(root, '.' + pathname);
    if (target !== resolve(root) && !target.startsWith(resolve(root) + sep)) { res.writeHead(403); return res.end(); }
    const file = await isFile(target) ? target : await isFile(target + '.html') ? target + '.html' : resolve(root, 'index.html');
    const content = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(content);
  } catch { res.writeHead(500); res.end('Test bundle not available. Run npm run test:citizen:build.'); }
}).listen(18781, '127.0.0.1');
