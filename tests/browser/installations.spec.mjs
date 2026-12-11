import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { liveLayer, liveDescriptor } from '../helpers/live-model.mjs';
import { selectZone } from '../helpers/select-zone.mjs';

const read = async path => JSON.parse(await readFile(new URL('../../' + path, import.meta.url), 'utf8'));
const catalog = await read('data/pilot/reproducible-inputs.json');
const layer = liveLayer(await read(`data/evidence/preventive/${catalog.basin_run}/flood-24h.geojson`));
const cookieToken = 'ins_' + 'w'.repeat(43);

async function setup(page) {
  const model = { linked: false, offlineDelete: false, registrations: 0, calls: [],
    state: { installation_id: 'inst_' + '1'.repeat(32), platform: 'web', version: 0,
      consent_version: 'zones-v1', expires_at: '2027-01-09T16:00:00Z', credential_pending: false,
      subscriptions: [], preferences: { enabled: true, preventive_24h: true, yellow_24h: false, updates: true },
      push_status: 'not_enabled', csrf_token: 'c'.repeat(64) },
  };
  await page.route('https://*.tile.openstreetmap.org/**', route => route.abort());
  await page.route('http://127.0.0.1:18782/**', async route => {
    const request = route.request(), url = new URL(request.url());
    const headers = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:18781', 'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,x-vigia-installation-csrf' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.endsWith('/risk/current')) return route.fulfill({ json: liveDescriptor(layer), headers });
    if (url.pathname.endsWith('/risk-cells')) return route.fulfill({ json: layer, headers });
    if (!url.pathname.startsWith('/api/v1/installations')) return route.fulfill({ status: 404, json: {}, headers });
    const body = request.postData() ? request.postDataJSON() : null;
    model.calls.push({ method: request.method(), path: url.pathname, body });
    if (url.pathname === '/api/v1/installations') {
      expect(body).toEqual({ platform: 'web', consent: true, consent_version: 'zones-v1' });
      model.registrations++; model.linked = true;
      return route.fulfill({ status: 201, json: model.state, headers: { ...headers,
        'Set-Cookie': `vigia_installation=${cookieToken}; Path=/api/v1; HttpOnly; SameSite=Strict` } });
    }
    if (!model.linked) return route.fulfill({ status: 401, json: {}, headers });
    expect((await request.allHeaders()).cookie).toContain(cookieToken);
    expect((await request.allHeaders()).authorization).toBeUndefined();
    if (request.method() !== 'GET') expect((await request.allHeaders())['x-vigia-installation-csrf']).toBe(model.state.csrf_token);
    if (request.method() === 'GET') return route.fulfill({ json: model.state, headers });
    if (request.method() === 'DELETE') {
      if (model.offlineDelete) return route.abort('internetdisconnected');
      model.linked = false; model.state.subscriptions = [];
      return route.fulfill({ status: 204, headers: { ...headers, 'Set-Cookie': 'vigia_installation=; Max-Age=0; Path=/api/v1' } });
    }
    const key = url.pathname.endsWith('/subscriptions') ? 'subscriptions' : 'preferences';
    if (JSON.stringify(model.state[key]) !== JSON.stringify(body[key])) {
      if (body.version !== model.state.version) return route.fulfill({ status: 409, json: {}, headers });
      model.state[key] = body[key]; model.state.version++;
    }
    return route.fulfill({ json: model.state, headers });
  });
  await page.goto('/');
  await selectZone(page);
  await page.getByRole('button', { name: 'Guardar zona en Favoritas', exact: true }).click();
  await page.getByRole('tab', { name: /Mis zonas/ }).click();
  await expect(page.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true })).toBeEnabled();
  return model;
}

test('F2 consentimiento, nombres locales, preferencias y eliminación de una suscripción', async ({ page }) => {
  const model = await setup(page);
  expect(model.calls).toHaveLength(0);
  await page.getByRole('textbox', { name: 'Nombre de Zona 1', exact: true }).fill('Nombre muy privado');
  await page.getByRole('button', { name: 'Guardar nombre', exact: true }).click();
  expect(model.registrations).toBe(0);
  await page.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).click();
  await expect(page.getByText('ZONAS SINCRONIZADAS', { exact: true })).toBeVisible();
  expect(model.registrations).toBe(1);
  expect(model.state.subscriptions).toEqual([layer.features[0].properties.subscription_cell]);
  expect(JSON.stringify(model.calls)).not.toContain('Nombre muy privado');
  const saved = await page.evaluate(() => Object.values(localStorage).join('\n'));
  expect(saved).not.toContain(cookieToken);
  await page.getByRole('button', { name: 'Preferencias de avisos', exact: true }).click();
  await page.getByRole('switch', { name: 'Incluir avisos preventivos de 24 horas', exact: true }).uncheck();
  await expect.poll(() => model.state.preferences.preventive_24h).toBe(false);
  await page.getByRole('button', { name: 'Eliminar zona', exact: true }).click();
  await expect.poll(() => model.state.subscriptions.length).toBe(0);
  await expect(page.getByText('Aún no hay zonas guardadas.', { exact: true })).toBeVisible();
  expect(model.registrations).toBe(1);
});

test('F2 baja sin red persiste pendiente, recupera y conserva favoritas', async ({ page }) => {
  const model = await setup(page);
  await page.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).click();
  await expect(page.getByText('ZONAS SINCRONIZADAS', { exact: true })).toBeVisible();
  model.offlineDelete = true;
  await page.getByRole('button', { name: 'Dejar de compartir mis zonas', exact: true }).click();
  await expect(page.getByText(/El borrado está pendiente/)).toBeVisible();
  await expect(page.getByText('SIN CONFIRMACIÓN DEL SERVIDOR', { exact: true })).toBeVisible();
  expect(model.linked).toBe(true);
  await page.reload();
  // Wait for React/fonts to mount before asserting that the splash has gone.
  await expect(page.getByRole('heading', { name: 'Lugares que te importan.', exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Vigía. Cargando la información de tu zona.', exact: true })).toHaveCount(0);
  await expect(page.getByText(/El borrado está pendiente/)).toBeVisible();
  await expect(page.getByText('SIN CONFIRMACIÓN DEL SERVIDOR', { exact: true })).toBeVisible();
  expect(model.registrations).toBe(1);
  model.offlineDelete = false;
  await page.getByRole('button', { name: 'Reintentar borrado de la vinculación', exact: true }).click();
  await expect(page.getByText('SOLO EN ESTE DISPOSITIVO', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nombre de Zona 1', exact: true })).toBeVisible();
  expect(model.linked).toBe(false);
  expect(model.registrations).toBe(1);
});
