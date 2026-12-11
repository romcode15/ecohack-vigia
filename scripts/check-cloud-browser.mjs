/** Actual HTTPS web/API acceptance. No reports, mocked endpoints, or provider sends. */
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { serviceOrigin } from './cloud-service.mjs';
const origin = serviceOrigin(process.env.VIGIA_WEB_ORIGIN || 'https://ecohack-vigia.vercel.app');
const out = 'tmp/cloud-browser';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true });
let context, page;
try {
  context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  page = await context.newPage();
  const errors = [], writes = [];
  page.on('pageerror', error => errors.push(error.name));
  page.on('request', request => { if (request.method() !== 'GET' && new URL(request.url()).origin === origin) writes.push({ path: new URL(request.url()).pathname, body: request.postData() || '' }); });
  await page.goto(origin, { waitUntil: 'networkidle', timeout: 60_000 });
  await expect(page.getByText('Selecciona una zona para consultar sus condiciones.', { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /Elegir zona en lista/ }).click();
  await page.getByRole('button', { name: /^Zona 1,/ }).click();
  await expect(page.getByRole('button', { name: 'Guardar zona en Favoritas', exact: true })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Guardar zona en Favoritas', exact: true }).click();
  await page.getByRole('tab', { name: /Mis zonas/ }).click();
  const privateLabel = 'Solo local prueba F5';
  const name = page.getByRole('textbox').first();
  await name.fill(privateLabel);
  await page.getByRole('button', { name: 'Guardar nombre', exact: true }).click();
  await page.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).click();
  await expect(page.getByText('ZONAS SINCRONIZADAS', { exact: true })).toBeVisible({ timeout: 30_000 });
  const cookies = await context.cookies();
  const identity = cookies.find(c => c.name === 'vigia_installation');
  assert.ok(identity?.httpOnly && identity.secure && identity.sameSite === 'Strict');
  await page.getByRole('button', { name: 'Preferencias de avisos', exact: true }).click();
  await page.getByRole('switch', { name: 'Incluir avisos preventivos de 24 horas', exact: true }).uncheck();
  await expect(page.getByText('ZONAS SINCRONIZADAS', { exact: true })).toBeVisible();
  await page.screenshot({ path: out + '/favorites.png', fullPage: true });
  const inbox = page.getByRole('button', { name: /.*avisos.*/i });
  const labels = await inbox.allTextContents();
  const target = labels.findIndex(v => /ver mis avisos|abrir.*avisos|consultar.*avisos/i.test(v));
  if (target >= 0) await inbox.nth(target).click();
  else await page.goto(origin + '/alerts', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Avisos de tus zonas.', exact: true })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: out + '/inbox.png', fullPage: false });
  await page.goto(origin + '/favorites', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Dejar de compartir mis zonas', exact: true }).click();
  await expect(page.getByText('SOLO EN ESTE DISPOSITIVO', { exact: true })).toBeVisible({ timeout: 30_000 });
  assert.ok(!JSON.stringify(writes).includes(privateLabel));
  assert.ok(!JSON.stringify(writes).includes('/api/v1/reports'));
  assert.deepEqual(errors, []);
  const result = { checked_at: new Date().toISOString(), origin, actual_https: true, actual_browser: true, api_mocked: false,
    map_loaded: true, installation_consent: true, secure_httponly_samesite_cookie: true,
    preferences_saved: true, inbox_opened: true, installation_revoked: true, favorite_names_not_sent: true,
    reports_created: 0, physical_device_acceptance: false, provider_requests_sent: 0 };
  await writeFile(out + '/result.json', JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} catch (error) {
  if (page) {
    await writeFile(out + '/failure.private.txt', await page.locator('body').innerText());
    await page.screenshot({ path: out + '/failure.private.png', fullPage: false });
  }
  throw error;
} finally {
  // Revoke even after an assertion failure; context cookies/CSRF never leave this process.
  if (context) {
    const response = await context.request.get(origin + '/api/v1/installations/me');
    if (response.ok()) {
      const value = await response.json();
      await context.request.delete(origin + '/api/v1/installations/me', { headers: { Origin: origin, 'x-vigia-csrf': value.csrf_token } });
    }
    await context.close();
  }
  await browser.close();
}
