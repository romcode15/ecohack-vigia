import { test, expect } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import { liveLayer, liveDescriptor } from '../helpers/live-model.mjs';
import { selectZone } from '../helpers/select-zone.mjs';

const read = async path => JSON.parse(await readFile(new URL('../../' + path, import.meta.url), 'utf8'));
const catalog = await read('data/pilot/reproducible-inputs.json');
const layers = {};
for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
  layers[hazard + ':' + horizon] = liveLayer(await read(`data/evidence/preventive/${catalog.basin_run}/${hazard}-${horizon}h.geojson`));
}

test('CAN-04 bundle público no contiene los cuatro datasets sintéticos canónicos', async () => {
  const folder = new URL('../../apps/mobile/dist-citizen-test/_expo/static/js/web/', import.meta.url);
  const scripts = (await readdir(folder)).filter(name => name.endsWith('.js'));
  const bundle = (await Promise.all(scripts.map(name => readFile(new URL(name, folder), 'utf8')))).join('\n');
  for (const hazard of ['flood', 'landslide']) for (const hours of [6, 24]) {
    const fixture = await read(`fixtures/risk-cells/${hazard}-${hours}h.demo.geojson`);
    expect(bundle).not.toContain(fixture.metadata.run_id);
  }
});

async function api(page, options = {}) {
  const calls = [], submissions = [];
  await page.clock.install({ time: new Date(layers['flood:24'].metadata.generated_at) });
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.route('http://127.0.0.1:18782/**', async route => {
    const request = route.request(), url = new URL(request.url());
    calls.push(url.href);
    if (options.offline) return route.abort('internetdisconnected');
    const headers = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:18781', 'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,x-vigia-report-csrf' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let body;
    if (url.pathname.endsWith('/risk/current')) body = liveDescriptor(layers['flood:24']);
    else if (url.pathname.endsWith('risk-cells')) body = layers[url.searchParams.get('hazard') + ':' + url.searchParams.get('horizon_hours')];
    else if (url.pathname.endsWith('/reports/receipt')) return route.fulfill({ json: { schema_version: 'report-receipt-1', csrf_token: 'd'.repeat(64) },
      headers: { ...headers, 'Set-Cookie': `vigia_report_receipt=rpt_${'r'.repeat(43)}; Path=/api/v1/reports; HttpOnly; SameSite=Strict` } });
    else if (url.pathname.endsWith('/reports/mine')) body = { schema_version: 'report-receipts-1', retention_days: 30,
      generated_at: layers['flood:24'].metadata.reference_time, reports: submissions.length ? [{ report_id: 'rep_' + 'a'.repeat(32),
        hazard: submissions[0].hazard, cell_id: submissions[0].cell_id, received_at: submissions[0].reported_at,
        publication_status: options.decision || 'pending', version: options.decision ? 1 : 0,
        reason: options.decision === 'rejected' ? 'Publicidad o contenido no relacionado con el reporte.' : '',
        decided_at: options.decision ? layers['flood:24'].metadata.reference_time : null }] : [] };
    else if (url.pathname.endsWith('/reports') && request.method() === 'POST') {
      submissions.push(request.postDataJSON());
      if (options.loseFirstResponse && submissions.length === 1) return route.abort('connectionreset');
      body = { report_id: 'rep_' + 'a'.repeat(32), status: 'received', data_mode: 'real', publication_status: 'pending', receipt_tracking: true };
    } else if (url.pathname.endsWith('/reports')) body = { reports: [], next_cursor: null, data_mode: 'real', generated_at: layers['flood:24'].metadata.reference_time, review_available: true };
    else return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ status: 200, json: body, headers });
  });
  return { calls, submissions };
}

test('NAV-01 público: tres pestañas, selección antes del resultado y rutas internas bloqueadas', async ({ page }) => {
  await api(page);
  await page.goto('/');
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(page.getByRole('tab', { name: /Inicio/ })).toBeVisible();
  await expect(page.getByText('Selecciona una zona para consultar sus condiciones.', { exact: true })).toBeVisible();
  await expect(page.getByText('ESTIMACIÓN DE LA ZONA', { exact: true })).toHaveCount(0);
  await selectZone(page);
  // Arriba, lenguaje simple: nivel, periodo y qué hacer. Lo técnico queda en "Ver datos del cálculo".
  await expect(page.getByText(/^(Riesgo (bajo|intermedio|alto) de (inundación|deslizamiento)|Sin información suficiente)$/)).toBeVisible();
  await expect(page.getByText(/^En las próximas \d+ horas\.$/)).toBeVisible();
  await expect(page.getByText('Es una estimación automática con lluvia pronosticada. No garantiza seguridad.', { exact: true })).toBeVisible();
  await expect(page.getByText(/Hora de emisión meteorológica desconocida/)).toHaveCount(0);
  await expect(page.getByText('PARÁMETROS PROVISIONALES', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Consulta automática cada|Última consulta completada|Hora de consulta:/)).toHaveCount(0);
  await expect(page.getByText(/Válido hasta:/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actualizar ahora', exact: true })).toBeEnabled();
  const details = page.getByRole('button', { name: 'Ver datos del cálculo', exact: true });
  await expect(details).toHaveAttribute('aria-expanded', 'false');
  await details.click();
  await expect(page.getByText(/Hora de emisión meteorológica desconocida/)).toBeVisible();
  await expect(page.getByText('PARÁMETROS PROVISIONALES', { exact: true })).toBeVisible();
  await expect(page.getByText(/Lluvia estimada por modelos, no medición local de estación/)).toBeVisible();
  await expect(page.getByText(/Código de zona: [0-9a-f]{15}/)).toBeVisible();
  await page.getByRole('tab', { name: /Mis zonas/ }).click();
  await expect(page.getByRole('button', { name: 'Herramientas internas', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Acceso para personal de moderación', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gestión de publicaciones.', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Volver a Mis zonas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lugares que te importan.', exact: true })).toBeVisible();
  await page.goto('/internal');
  await expect(page.getByRole('heading', { name: 'Conoce tu zona.' })).toBeVisible();
  await page.goto('/assistant');
  await expect(page.getByRole('heading', { name: 'Conoce tu zona.' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Vigía. Cargando la información de tu zona.', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'tmp/citizen-browser-inicio.png', fullPage: true });
});

test('REP-01/04 formulario conserva borrador y reintenta la misma identidad sin falsa recepción', async ({ page }) => {
  const { submissions } = await api(page, { loseFirstResponse: true });
  await page.goto('/report');
  await expect(page.getByRole('radio', { name: 'Demostración', exact: true })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Nuevo reporte', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar con ubicación', exact: true }).click();
  await page.getByRole('button', { name: 'Elegir zona en lista accesible', exact: true }).click();
  await page.getByRole('button', { name: 'Zona provincial 20', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar con descripción', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enviar reporte', exact: true })).toBeDisabled();
  const description = page.getByRole('textbox', { name: 'Descripción sin datos personales', exact: true });
  await description.fill('Prueba aislada del formulario, no es un incidente real.');
  await page.getByRole('button', { name: 'Volver a ubicación', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar con descripción', exact: true }).click();
  await expect(description).toHaveValue('Prueba aislada del formulario, no es un incidente real.');
  await page.getByRole('button', { name: 'Enviar reporte', exact: true }).click();
  await expect(page.getByText(/No se pudo conectar con el servidor para enviar/)).toBeVisible();
  await expect(page.getByText('REPORTE REAL RECIBIDO', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Enviar reporte', exact: true }).click();
  await expect(page.getByText(/Recibido para moderación. Aún no aparece públicamente/)).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[0]).toEqual(submissions[1]);
  expect(Object.keys(submissions[1]).sort()).toEqual(['cell_id', 'data_mode', 'description', 'hazard', 'reported_at', 'submission_key']);
  await page.screenshot({ path: 'tmp/citizen-browser-recibo.png', fullPage: true });
});

for (const decision of ['approved', 'rejected']) test(`INT-02 ${decision}: resultado privado en otra pantalla y sin repetición`, async ({ page }) => {
  const options = {};
  const model = await api(page, options);
  await page.goto('/report');
  await page.getByRole('radio', { name: 'Nuevo reporte', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar con ubicación', exact: true }).click();
  await page.getByRole('button', { name: 'Elegir zona en lista accesible', exact: true }).click();
  await page.getByRole('button', { name: 'Zona provincial 20', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar con descripción', exact: true }).click();
  await page.getByRole('textbox', { name: 'Descripción sin datos personales', exact: true }).fill('Prueba aislada del seguimiento privado.');
  await page.getByRole('button', { name: 'Enviar reporte', exact: true }).click();
  await expect(page.getByText('REPORTE REAL RECIBIDO', { exact: true })).toBeVisible();
  await expect.poll(() => model.calls.filter(c => c.includes('/reports/mine')).length).toBeGreaterThan(0);
  await page.getByRole('tab', { name: /Inicio/ }).click();
  options.decision = decision;
  await page.clock.runFor(16_000);
  const title = decision === 'approved' ? 'Tu reporte fue publicado' : 'Tu reporte fue rechazado';
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  if (decision === 'rejected') await expect(page.getByText('Publicidad o contenido no relacionado con el reporte.', { exact: true })).toBeVisible();
  await page.screenshot({ path: `tmp/internal-notice-${decision}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Ver mis reportes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mis reportes.', exact: true })).toBeVisible();
  await expect(page.getByText(decision === 'approved' ? 'PUBLICADO' : 'RECHAZADO', { exact: true })).toBeVisible();
  const credentialsInJs = await page.evaluate(() => JSON.stringify({ storage: { ...localStorage }, cookie: document.cookie }));
  expect(credentialsInJs).not.toContain('rpt_' + 'r'.repeat(43));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mis reportes.', exact: true })).toBeVisible();
  await expect(page.getByText(decision === 'approved' ? 'PUBLICADO' : 'RECHAZADO', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
});

test('CAN-02 error público no muestra demo ni comandos ni un estado bajo', async ({ page }) => {
  const options = { offline: true };
  const { calls } = await api(page, options);
  await page.goto('/');
  await expect(page.getByText('No hay información disponible', { exact: true })).toBeVisible();
  await expect(page.getByText(/api:serve|api:refresh|HTTP 503|DEMOSTRACIÓN/)).toHaveCount(0);
  expect(calls.every(url => new URL(url).port === '18782')).toBeTruthy();
  options.offline = false;
  await page.getByRole('button', { name: 'Volver a intentar', exact: true }).click();
  await selectZone(page);
  await expect(page.getByText('Es una estimación automática con lluvia pronosticada. No garantiza seguridad.', { exact: true })).toBeVisible();
});

test('DAT-04 favoritas y explicación conservan contexto al cambiar amenaza y horizonte', async ({ page }) => {
  await api(page);
  await page.goto('/');
  await selectZone(page);
  await page.getByRole('button', { name: '¿Qué muestra esta zona?', exact: true }).click();
  await page.getByRole('radio', { name: 'Deslizamiento', exact: true }).click();
  await page.getByRole('radio', { name: 'Próximas 6 horas', exact: true }).click();
  await expect(page.getByText('OTRA SELECCIÓN · RESPUESTA ANTERIOR', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar zona en Favoritas', exact: true }).click();
  await page.getByRole('tab', { name: /Mis zonas/ }).click();
  await expect(page.getByText('Deslizamiento · Próximas 6 horas', { exact: true })).toBeVisible();
  await expect(page.getByText(/no toda la favorita/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Nombre de Zona 1', exact: true }).fill('Referencia privada');
  await page.getByRole('button', { name: 'Guardar nombre', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Nombre de Referencia privada', exact: true })).toHaveValue('Referencia privada');
});

test('ZON-01 pregunta primero y conserva la zona elegida entre amenazas, periodos y recargas', async ({ page }) => {
  await api(page); await page.goto('/');
  await expect(page.getByText('Selecciona una zona para consultar sus condiciones.', { exact: true })).toBeVisible();
  await expect(page.getByText('ESTIMACIÓN DE LA ZONA', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Mapa base en línea', exact: true })).toHaveCount(0);
  await expect(page.getByText(/piloto|Periodo evaluado desde la referencia/i)).toHaveCount(0);
  await expect(page.getByRole('progressbar', { name: 'Vigía. Cargando la información de tu zona.', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'tmp/zone-initial-390.png', fullPage: true });
  await page.getByRole('radio', { name: 'Próximas 6 horas', exact: true }).click();
  await expect(page.getByText('Selecciona una zona para consultar sus condiciones.', { exact: true })).toBeVisible();
  await expect(page.getByText('ESTIMACIÓN DE LA ZONA', { exact: true })).toHaveCount(0);
  await selectZone(page, 43);
  await expect(page.getByText('Aprox. 4 km al sur de Alluriquín', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Deslizamiento', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Zona 43', exact: true })).toBeVisible();
  await expect(page.getByText(/^(Riesgo (bajo|intermedio|alto) de deslizamiento|Sin información suficiente)$/)).toBeVisible();
  await expect(page.getByText('En las próximas 6 horas.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Actualizar ahora', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Zona 43', exact: true })).toBeVisible();
  await expect(page.getByText('Aprox. 4 km al sur de Alluriquín', { exact: true })).toBeVisible();
});

test('ZON-02 tocar el mapa revela la ficha debajo del selector sin un resultado previo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await api(page); await page.goto('/');
  await expect(page.getByRole('progressbar', { name: 'Vigía. Cargando la información de tu zona.', exact: true })).toHaveCount(0);
  const map = page.frameLocator('iframe[title="Mapa preventivo por zonas"]');
  await expect(map.locator('path.leaflet-interactive')).toHaveCount(78);
  // The installed clock also pauses Leaflet's initial fitBounds animation.
  await page.clock.runFor(1000);
  await map.locator('path.leaflet-interactive').nth(42).click();
  await page.clock.runFor(1000);
  const heading = page.getByRole('heading', { name: 'Zona 43', exact: true });
  await expect(heading).toBeInViewport();
  const positions = await page.evaluate(() => ({
    map: document.querySelector('iframe[title="Mapa preventivo por zonas"]').getBoundingClientRect().top,
    result: [...document.querySelectorAll('[role="heading"]')].find(el => el.textContent === 'Zona 43').getBoundingClientRect().top,
  }));
  expect(positions.result).toBeGreaterThan(positions.map);
  await page.screenshot({ path: 'tmp/zone-selected-390.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: 'tmp/zone-selected-1280.png', fullPage: true });
});

test('DAT-02/03 captura parcial que vence durante un fallo queda gris y conserva su fecha', async ({ page }) => {
  const options = { offline: false };
  await api(page, options);
  await page.goto('/');
  await selectZone(page);
  await expect(page.getByText('ESTIMACIÓN PARCIAL', { exact: true })).toBeVisible();
  const cell = layers['flood:24'].features[0];
  await page.clock.setSystemTime(new Date(Date.parse(cell.properties.valid_until) + 1));
  options.offline = true;
  await page.getByRole('button', { name: 'Actualizar ahora', exact: true }).click();
  await expect(page.getByText('ESTIMACIÓN VENCIDA · NO ES UN NIVEL ACTUAL', { exact: true })).toBeVisible();
  await expect(page.getByText(/No hay estimación vigente suficiente/).first()).toBeVisible();
  await expect(page.getByText(/Se conserva la captura anterior con su vigencia original/)).toBeVisible();
});

test('A11Y-01 web estrecha: teclado, encabezados, zoom y lista alternativa', async ({ page }) => {
  await api(page);
  await page.goto('/report');
  await expect(page.getByRole('progressbar', { name: 'Vigía. Cargando la información de tu zona.', exact: true })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Nuevo reporte', exact: true }).focus();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Continuar con ubicación', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Paso 2 de 3/ })).toBeFocused();
  await page.getByRole('button', { name: 'Ocultar mapa interactivo', exact: true }).click();
  await page.getByRole('button', { name: 'Elegir zona en lista accesible', exact: true }).click();
  await page.getByRole('button', { name: 'Más zonas', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zona provincial 26', exact: true })).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  await page.getByRole('button', { name: 'Zona provincial 26', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar con descripción', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Descripción sin datos personales', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    { message: 'El formulario ampliado debe caber después de completar el cambio de paso.' }).toBeLessThanOrEqual(1)
    .catch(async error => {
      console.error('Zoom layout diagnostic:', await page.evaluate(() => ({
        viewport: window.innerWidth, documentWidth: document.documentElement.scrollWidth,
        elements: [...document.querySelectorAll('[role="heading"],[role="button"],[role="tablist"],input,textarea')]
          .map(element => ({ tag: element.tagName, label: (element.getAttribute('aria-label') || element.textContent || '').slice(0, 70),
            left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right }))
          .filter(element => element.right > window.innerWidth + 1 || element.left < -1).slice(0, 20),
      })));
      throw error;
    });
});

test('A11Y-02 apariencia: botón de tema en el encabezado y bolita de accesibilidad con daltonismo y letra grande', async ({ page }) => {
  await api(page);
  await page.goto('/favorites');
  await expect(page.getByRole('progressbar', { name: 'Vigía. Cargando la información de tu zona.', exact: true })).toHaveCount(0);
  const title = page.getByRole('heading', { name: 'Lugares que te importan.', exact: true });
  const sizeBefore = await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  // Botón del encabezado: luna para oscuro, sol para claro.
  await page.getByRole('button', { name: 'Cambiar a modo oscuro', exact: true }).click();
  await expect(title).toHaveCSS('color', 'rgb(227, 238, 232)');
  await expect(page.getByRole('button', { name: 'Cambiar a modo claro', exact: true })).toBeVisible();
  // Bolita flotante: abre el panel con las opciones.
  await page.getByRole('button', { name: 'Abrir opciones de accesibilidad', exact: true }).click();
  await page.getByRole('radio', { name: 'Para daltonismo', exact: true }).click();
  await page.getByRole('radio', { name: 'Muy grande', exact: true }).click();
  await page.screenshot({ path: 'tmp/citizen-browser-accesibilidad.png' });
  await page.getByRole('button', { name: 'Listo', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Para daltonismo', exact: true })).toHaveCount(0);
  await expect.poll(() => title.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(sizeBefore * 1.25);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cambiar a modo claro', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Abrir opciones de accesibilidad', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Oscuro', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Para daltonismo', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Muy grande', exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Claro', exact: true }).click();
  await page.getByRole('button', { name: 'Listo', exact: true }).click();
  await expect(title).toHaveCSS('color', 'rgb(24, 61, 50)');
});
