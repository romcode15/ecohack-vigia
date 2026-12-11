import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { liveLayer, liveDescriptor } from '../helpers/live-model.mjs';
import { selectZone } from '../helpers/select-zone.mjs';
const read = async p => JSON.parse(await readFile(new URL('../../' + p, import.meta.url), 'utf8'));
const inputs = await read('data/pilot/reproducible-inputs.json');
const layer = liveLayer(await read(`data/evidence/preventive/${inputs.basin_run}/flood-24h.geojson`));
async function prepare(page) {
  await page.clock.install({ time: new Date(layer.metadata.generated_at) });
  await page.route('http://127.0.0.1:18782/**', async route => {
    const url = new URL(route.request().url());
    const body = url.pathname.endsWith('/risk/current') ? liveDescriptor(layer)
      : url.pathname.endsWith('risk-cells') ? layer
        : { reports: [], next_cursor: null, data_mode: 'real', generated_at: layer.metadata.reference_time, review_available: true };
    await route.fulfill({ status: 200, json: body, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
}
test('Trusted static web map sends only its real origin as Referer', async ({ page }) => {
  await prepare(page);
  const seen = [];
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z4z8AAAAASUVORK5CYII=', 'base64');
  await page.route('https://tile.openstreetmap.org/**', async route => {
    seen.push((await route.request().allHeaders()).referer);
    await route.fulfill({ status: 200, contentType: 'image/png', body: png });
  });
  await page.goto('/');
  const frame = page.locator('iframe[title="Mapa preventivo por zonas"]');
  await expect(frame).toHaveAttribute('src', '/maps/risk.html');
  await expect(frame).not.toHaveAttribute('srcdoc');
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  expect(seen.every(value => value === 'http://127.0.0.1:18781/')).toBeTruthy();
});
test('A blocked tile removes the broken background and preserves the zone selection', async ({ page }) => {
  await prepare(page);
  await page.route('https://tile.openstreetmap.org/**', r => r.fulfill({ status: 403, body: 'Access blocked' }));
  await page.goto('/');
  await expect(page.getByText('No se pudo cargar el fondo del mapa. Puedes seguir consultando las zonas y sus fichas.', { exact: true })).toBeVisible();
  const frame = page.frameLocator('iframe[title="Mapa preventivo por zonas"]');
  await expect(frame.locator('.leaflet-tile-pane img')).toHaveCount(0);
  await expect(frame.locator('.leaflet-overlay-pane path').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar zona en Favoritas', exact: true })).toHaveCount(0);
  await selectZone(page);
  await expect(page.getByRole('button', { name: 'Guardar zona en Favoritas', exact: true })).toBeEnabled();
});
