import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { validateRiskCells } from '../lib/validate-risk-cells.mjs';
import { FIXTURE_DIR } from './generate-fixtures.mjs';

const schemaPath = fileURLToPath(new URL('../contracts/risk-cells.schema.json', import.meta.url));
const allowedOrigins = new Set((process.env.VIGIA_DEV_ORIGINS || '')
  .split(',').map(value => value.trim()).filter(Boolean));

function send(response, status, body, head = false, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Vigia-Execution-Mode': 'demo',
    ...extraHeaders,
  });
  response.end(head ? undefined : payload);
}

export function createFixtureServer() {
  return createServer(async (request, response) => {
    const origin = request.headers.origin;
    const cors = origin && allowedOrigins.has(origin)
      ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    const head = request.method === 'HEAD';
    try {
      if (!['GET', 'HEAD'].includes(request.method)) {
        send(response, 405, { error: 'read_only', message: 'Servidor de ejemplos: solo GET y HEAD.' },
          head, { ...cors, Allow: 'GET, HEAD' });
        return;
      }
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/health') {
        send(response, 200, {
          status: 'ok', execution_mode: 'demo',
          service: 'fixture-server', has_real_risk_estimates: false,
        }, head, cors);
        return;
      }
      if (url.pathname === '/contracts/risk-cells.schema.json') {
        send(response, 200, JSON.parse(await readFile(schemaPath, 'utf8')), head, cors);
        return;
      }
      if (url.pathname !== '/api/v1/risk-cells') {
        send(response, 404, { error: 'not_found' }, head, cors);
        return;
      }
      if ([...url.searchParams.keys()].some(key => !['hazard', 'horizon_hours'].includes(key))
        || url.searchParams.getAll('hazard').length !== 1
        || url.searchParams.getAll('horizon_hours').length !== 1) {
        send(response, 400, { error: 'invalid_query', message: 'Se requieren hazard y horizon_hours, sin duplicados.' }, head, cors);
        return;
      }
      const hazard = url.searchParams.get('hazard');
      const horizon = url.searchParams.get('horizon_hours');
      if (!['flood', 'landslide'].includes(hazard) || !['6', '24'].includes(horizon)) {
        send(response, 400, { error: 'unsupported_combination' }, head, cors);
        return;
      }
      const path = resolve(FIXTURE_DIR, hazard + '-' + horizon + 'h.demo.geojson');
      const document = validateRiskCells(JSON.parse(await readFile(path, 'utf8')));
      if (document.metadata.execution_mode !== 'demo'
        || document.metadata.hazard !== hazard
        || String(document.metadata.horizon_hours) !== horizon) {
        throw new Error('El archivo de ejemplo no corresponde a la petición.');
      }
      send(response, 200, document, head, {
        ...cors, 'Content-Type': 'application/geo+json; charset=utf-8',
      });
    } catch (error) {
      process.stderr.write('Error al servir ejemplo: ' + error.message + '\n');
      send(response, 500, { error: 'invalid_fixture' }, head, cors);
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8765);
  const server = createFixtureServer();
  server.on('error', error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });
  server.listen(port, host, () => {
    process.stdout.write('DEMOSTRACIÓN: servidor de archivos de ejemplo, no motor preventivo.\n');
    process.stdout.write('http://' + host + ':' + port + '/api/v1/risk-cells?hazard=flood&horizon_hours=24\n');
  });
}
