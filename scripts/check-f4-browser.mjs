import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const out = process.env.F4_TEST_OUTPUT, cell = process.env.F4_TEST_CELL;
const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge', headless: true });
let staffPage, citizenPage;
try {
  const staff = await browser.newContext({ viewport: { width: 1100, height: 900 }, timezoneId: 'America/Guayaquil' });
  const citizen = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Guayaquil' });
  await citizen.addInitScript(({ key, cell }) => { localStorage.setItem(key, JSON.stringify([{ id: cell, label: 'Zona de prueba F4', createdAt: new Date().toISOString() }])); }, { key: process.env.F4_TEST_FAVORITES_KEY, cell });
  const app = await citizen.newPage();
  citizenPage = app;
  await app.goto('http://127.0.0.1:18781/favorites');
  await app.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).click();
  await app.getByText('ZONAS SINCRONIZADAS', { exact: true }).waitFor();
  const page = await staff.newPage();
  staffPage = page;
  await page.goto('http://127.0.0.1:18782/admin');
  await page.getByLabel('Usuario', { exact: true }).fill('f4_admin');
  await page.getByLabel('Contraseña', { exact: true }).fill(process.env.F4_TEST_PASSWORD);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await page.getByRole('button', { name: 'Conceder permiso de evidencia a f4_admin', exact: true }).click();
  await page.getByText('Permiso de revisión actualizado.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Activar revisión de reportes', exact: true }).click();
  await page.getByText(/Revisión de reportes: coordinación activa hasta/).waitFor();
  await page.getByLabel('Motivo de la decisión para ' + process.env.F4_TEST_REPORT).fill('Controlled content acceptance; not factual verification');
  await page.getByRole('button', { name: 'Aprobar publicación', exact: true }).click();
  await page.getByText('No hay reportes para esta selección.', { exact: true }).waitFor();
  await page.getByLabel('Estado', { exact: true }).selectOption('approved');
  await page.getByRole('button', { name: 'Evidencia y atención del incidente', exact: true }).click();
  await page.getByLabel('Efecto confirmado en la evidencia', { exact: true }).selectOption('road_closed');
  const at = await page.evaluate(() => {
    const d = new Date(Date.now() - 5 * 60_000), pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  await page.getByLabel('Fecha y hora de la evidencia aceptada', { exact: true }).fill(at);
  await page.getByLabel('Base de la revisión', { exact: true }).selectOption('staff_observation');
  await page.getByLabel('Referencia privada de evidencia', { exact: true }).fill('PRIVATE CONTROLLED acceptance record');
  await page.getByLabel('Información nueva y fundamento privado', { exact: true }).fill('PRIVATE CONTROLLED fixture; not a real closure');
  await page.getByLabel('Motivo de aceptación o renovación', { exact: true }).fill('Controlled human evidence acceptance');
  await page.getByRole('button', { name: 'Aceptar evidencia del incidente', exact: true }).click();
  await page.getByLabel('Estado de atención (no renueva evidencia)', { exact: true }).waitFor();
  await app.getByRole('button', { name: 'Ver mis avisos', exact: true }).click();
  await app.getByText('REPORTE CIUDADANO REVISADO POR COORDINACIÓN', { exact: true }).waitFor();
  await app.getByRole('button', { name: 'Ver aviso y condiciones actuales', exact: true }).click();
  await app.getByText('Estado actual del incidente', { exact: true }).waitFor();
  assert.equal(await app.getByRole('button', { name: 'Condiciones actuales de mis zonas', exact: true }).count(), 0);
  assert.ok(!(await app.locator('body').innerText()).includes('PRIVATE CONTROLLED'));
  await app.screenshot({ path: resolve(out, 'citizen-incident.png'), fullPage: true });
  await page.getByLabel('Estado de atención (no renueva evidencia)', { exact: true }).selectOption('resolved');
  await page.getByLabel('Motivo del cambio de atención', { exact: true }).fill('Controlled resolution, not a safety guarantee');
  await page.getByRole('button', { name: 'Guardar atención', exact: true }).click();
  await page.getByText(/Resolución registrada · Evidencia vigente/).waitFor();
  await app.getByRole('button', { name: 'Actualizar avisos', exact: true }).click();
  await app.getByText('Incidente resuelto', { exact: true }).waitFor();
  await page.getByLabel('Motivo de la decisión para ' + process.env.F4_TEST_REPORT).fill('Controlled withdrawal after acceptance');
  await page.getByRole('button', { name: 'Retirar publicación', exact: true }).click();
  await page.getByText('No hay reportes para esta selección.', { exact: true }).waitFor();
  await app.getByRole('button', { name: 'Actualizar avisos', exact: true }).click();
  await expect(app.getByText('PUBLICACIÓN RETIRADA', { exact: true })).toHaveCount(2);
  assert.equal(await app.getByText('Vía totalmente cerrada', { exact: true }).count(), 0);
  await app.getByRole('button', { name: 'Volver a Mis zonas', exact: true }).click();
  await app.getByRole('button', { name: 'Dejar de compartir mis zonas', exact: true }).click();
  await app.getByRole('button', { name: 'Autorizar y compartir mis zonas', exact: true }).waitFor();
  await writeFile(resolve(out, 'browser-result.json'), JSON.stringify({
    actual_browser: true, actual_api: true, api_mocked: false, explicit_permission: true,
    explicit_coordination: true, content_then_evidence: true, private_evidence_not_published: true,
    separate_incident_detail: true, resolution_in_inbox: true, withdrawn_alerts_redacted: true,
    installation_revoked: true, physical_device_acceptance: false,
  }, null, 2) + '\n');
} catch (error) {
  for (const [label, page] of [['staff', staffPage], ['citizen', citizenPage]]) {
    if (!page) continue;
    await page.screenshot({ path: resolve(out, label + '-failure.png'), fullPage: true }).catch(() => {});
    await writeFile(resolve(out, label + '-failure.txt'), (await page.locator('body').innerText()).replaceAll(process.env.F4_TEST_PASSWORD, '[redacted]')).catch(() => {});
  }
  throw error;
} finally { await browser.close(); }
