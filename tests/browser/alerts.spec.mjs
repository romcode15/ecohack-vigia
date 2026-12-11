import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { liveLayer, liveDescriptor } from '../helpers/live-model.mjs';
import { selectZone } from '../helpers/select-zone.mjs';

const read = async path => JSON.parse(await readFile(new URL('../../' + path, import.meta.url), 'utf8'));
const catalog = await read('data/pilot/reproducible-inputs.json');
const layer = liveLayer(await read(`data/evidence/preventive/${catalog.basin_run}/flood-24h.geojson`));
const event = 'evt_' + '1'.repeat(32), episode = 'ep_' + '2'.repeat(32);
const zone = layer.features[0].properties.subscription_cell;

async function setup(page) {
  const state = { installation_id: 'inst_' + '3'.repeat(32), platform: 'web', version: 0,
    consent_version: 'zones-v1', expires_at: '2027-01-10T16:00:00Z', credential_pending: false,
    subscriptions: [], preferences: { enabled: true, preventive_24h: true, yellow_24h: false, updates: true },
    push_status: 'not_enabled', csrf_token: 'c'.repeat(64) };
  const model = { linked: false, offline: false, alertsRead: 0, opened: 0, detailIds: [] };
  const before = new Date(Date.now() - 2 * 3600_000).toISOString(), until = new Date(Date.now() - 3600_000).toISOString();
  const alert = { id: event, episode_id: episode, version: 1, status: 'expired', zones: [zone], opened_at: null,
    original: { title: 'Aviso prioritario', text: 'Texto de prueba del aviso original: nivel alto.', hazard: 'flood', horizon_hours: 6, level: 'high', kind: 'priority', data_mode: 'real', zone_label: 'Sector del río Damas',
      reference_time: before, created_at: before, valid_until: until, run_id: 'controlled-browser', rule_version: 'damas-alerts-1', provisional: true, coverage: 'partial', provenance: 'system_estimate' } };
  const base = { schema_version: 'alerts-1', push_enabled: false, generated_at: new Date().toISOString(), current: [{ zone, hazard: 'flood', horizon_hours: 6, level: 'moderate', estimated_cells: 2, unknown_cells: 1, coverage: 'partial', reference_time: new Date().toISOString(), valid_until: new Date(Date.now() + 3600_000).toISOString(), reason: null }] };
  await page.route('https://tile.openstreetmap.org/**', r => r.abort());
  await page.route('http://127.0.0.1:18782/**', async route => {
    const req = route.request(), url = new URL(req.url());
    const headers = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:18781', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,x-vigia-installation-csrf' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.endsWith('/risk/current')) return route.fulfill({ json: liveDescriptor(layer), headers });
    if (url.pathname.endsWith('/risk-cells')) return route.fulfill({ json: layer, headers });
    if (url.pathname === '/api/v1/installations') {
      model.linked = true;
      return route.fulfill({ status: 201, json: state, headers: { ...headers, 'Set-Cookie': `vigia_installation=ins_${'w'.repeat(43)}; Path=/api/v1; HttpOnly; SameSite=Strict` } });
    }
    if (!model.linked) return route.fulfill({ status: 401, json: {}, headers });
    if (url.pathname.startsWith('/api/v1/installations')) {
      if (req.method() === 'PUT') {
        const body = req.postDataJSON(), key = url.pathname.endsWith('/subscriptions') ? 'subscriptions' : 'preferences';
        state[key] = body[key]; state.version++;
      }
      return route.fulfill({ json: state, headers });
    }
    if (url.pathname.startsWith('/api/v1/alerts')) {
      if (model.offline) return route.abort('internetdisconnected');
      if (url.pathname === '/api/v1/alerts') {
        model.alertsRead++;
        return route.fulfill({ json: { ...base, alerts: [alert], next_cursor: null, emission_status: 'in_app', notice: 'No hay push configurado.' }, headers });
      }
      expect(url.pathname).toMatch(new RegExp('^/api/v1/alerts/' + event + '(/open)?$'));
      model.detailIds.push(event);
      if (req.method() === 'POST') {
        expect((await req.allHeaders())['x-vigia-installation-csrf']).toBe(state.csrf_token);
        model.opened++; alert.opened_at = new Date().toISOString();
      }
      return route.fulfill({ json: { ...base, alert, history: [alert] }, headers });
    }
    return route.fulfill({ status: 404, json: {}, headers });
  });
  await page.goto('/');
  await selectZone(page);
  await page.getByRole('button', { name: 'Guardar zona en Favoritas', exact: true }).click();
  await page.getByRole('tab', { name: /Mis zonas/ }).click();
  return { model, alert };
}

test('INT-01 aviso global con la app activa, pausa al ocultarla y sin duplicados', async ({ page }) => {
  await page.clock.install({ time: new Date() });
  const { model, alert } = await setup(page);
  await page.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).click();
  await expect(page.getByText('ZONAS SINCRONIZADAS', { exact: true })).toBeVisible();
  await expect.poll(() => model.alertsRead).toBeGreaterThan(0);
  await page.getByRole('tab', { name: /Reportar/ }).click();
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  const before = model.alertsRead;
  alert.status = 'active';
  alert.original.title = 'Aviso preventivo disponible';
  alert.original.created_at = new Date().toISOString();
  alert.original.valid_until = new Date(Date.now() + 4 * 3600_000).toISOString();
  await page.clock.runFor(120_000);
  expect(model.alertsRead).toBe(before);
  await expect(page.getByRole('heading', { name: 'Aviso preventivo disponible', exact: true })).toHaveCount(0);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByRole('heading', { name: 'Aviso preventivo disponible', exact: true })).toBeVisible();
  await page.screenshot({ path: 'tmp/internal-notice-risk.png', fullPage: true });
  await page.getByRole('button', { name: 'Cerrar aviso', exact: true }).click();
  await page.clock.runFor(61_000);
  await expect(page.getByRole('heading', { name: 'Aviso preventivo disponible', exact: true })).toHaveCount(0);
});

test('F3 bandeja privada distingue aviso original, condiciones actuales y apertura explícita', async ({ page }) => {
  const { model } = await setup(page);
  await page.getByRole('button', { name: 'Ver mis avisos', exact: true }).click();
  await expect(page.getByText('Vincula tus zonas para consultar los avisos.', { exact: true })).toBeVisible();
  expect(model.alertsRead).toBe(0);
  await page.getByRole('button', { name: 'Volver a Mis zonas', exact: true }).click();
  await page.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).click();
  await expect(page.getByText('ZONAS SINCRONIZADAS', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ver mis avisos', exact: true }).click();
  await expect(page.getByText('VENCIDO · CONSERVADO EN HISTORIAL', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ver aviso y condiciones actuales', exact: true }).click();
  await expect(page.getByText('Lo que se comunicó', { exact: true })).toBeVisible();
  expect(model.opened).toBe(0);
  await page.getByRole('button', { name: 'Condiciones actuales de mis zonas', exact: true }).click();
  await expect(page.getByText('Intermedio · 2 celdas con estimación.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Registrar que abrí este aviso', exact: true }).click();
  await expect(page.getByText('Apertura registrada. Esto no confirma lectura ni atención.', { exact: true })).toBeVisible();
  expect(model.opened).toBe(1);
  await page.screenshot({ path: 'tmp/citizen-browser-f3-inbox.png', fullPage: true });
});

test('F3 error de consulta permite reintentar sin afirmar que no hay avisos', async ({ page }) => {
  const { model } = await setup(page);
  await page.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).click();
  await expect(page.getByText('ZONAS SINCRONIZADAS', { exact: true })).toBeVisible();
  model.offline = true;
  await page.getByRole('button', { name: 'Ver mis avisos', exact: true }).click();
  await expect(page.getByText(/No se pudieron confirmar las condiciones actuales/)).toBeVisible();
  await expect(page.getByText('Todavía no hay avisos guardados.', { exact: true })).toHaveCount(0);
  model.offline = false;
  await page.getByRole('button', { name: 'Actualizar avisos', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ver aviso y condiciones actuales', exact: true })).toBeVisible();
});
