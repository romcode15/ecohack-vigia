import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from '../apps/mobile/node_modules/typescript/lib/typescript.js';
import { buildFixture } from '../scripts/generate-fixtures.mjs';
import {
  formatTime, levelTagBackgrounds, levelTextColors,
} from '../apps/mobile/src/domain/risk.ts';
import { parseReportPage, reportColors } from '../apps/mobile/src/domain/reports.ts';
import { colors } from '../apps/mobile/src/theme/index.ts';

async function loadMapModule(relPath, replacements = {}) {
  let src = await readFile(new URL('../' + relPath, import.meta.url), 'utf8');
  for (const [from, to] of Object.entries(replacements)) {
    src = src.replaceAll(from, to);
  }
  const compiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(compiled));
}

const leafletModUrl = 'data:text/javascript,' + encodeURIComponent('export const leafletJs = ""; export const leafletCss = "";');
const riskUrl = new URL('../apps/mobile/src/domain/risk.ts', import.meta.url).href;
const reportsUrl = new URL('../apps/mobile/src/domain/reports.ts', import.meta.url).href;

const riskMapMod = await loadMapModule('apps/mobile/src/features/risk/map-document.ts', {
  "'../../generated/leaflet-assets.ts'": JSON.stringify(leafletModUrl),
  "'../../domain/risk.ts'": JSON.stringify(riskUrl),
});
const reportMapMod = await loadMapModule('apps/mobile/src/features/reports/report-map-document.ts', {
  "'../../generated/leaflet-assets.ts'": JSON.stringify(leafletModUrl),
  "'../../domain/reports.ts'": JSON.stringify(reportsUrl),
});

const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url), 'utf8'));

function luminance(hex) {
  const clean = hex.replace('#', '');
  const rgb = [0, 2, 4]
    .map(i => parseInt(clean.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrastRatio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('Actualización incremental de RiskMap omite colección y valida mensajes de teselas/celda', () => {
  const data = buildFixture('flood', 24);
  const full = riskMapMod.mapPayload(data, data.metadata.reference_time, data.features[0].id, true);
  const update = riskMapMod.mapUpdatePayload(data, data.metadata.reference_time, data.features[1].id, false, { centerSelected: true });
  assert.equal(full.type, 'vigia:render');
  assert.ok('collection' in full);
  assert.equal(update.type, 'vigia:update');
  assert.equal('collection' in update, false);
  assert.equal(update.selectedId, data.features[1].id);
  assert.equal(update.centerSelected, true);
  assert.equal(riskMapMod.selectedCellFromMessage({ type: 'vigia:select', cellId: data.features[2].id }, data), data.features[2].id);
  assert.equal(riskMapMod.selectedCellFromMessage({ type: 'vigia:select', cellId: 'unknown-cell' }, data), null);
  assert.equal(riskMapMod.tileErrorFromMessage({ type: 'vigia:tiles', status: 'error' }), true);
  assert.equal(riskMapMod.tileErrorFromMessage({ type: 'vigia:tiles', status: 'ok' }), false);
  assert.equal(riskMapMod.tileErrorFromMessage({ type: 'other', status: 'error' }), null);
  const doc = riskMapMod.mapDocument(true);
  assert.match(doc, /tileerror/);
  assert.match(doc, /var anim=false;/);
});

test('Actualización incremental de ReportMap omite el territorio provincial y descripciones privadas', () => {
  const row = {
    report_id: 'rep_' + 'a'.repeat(32),
    hazard: 'road',
    cell_id: territory.features[0].id,
    reported_at: '2026-12-08T18:00:00Z',
    received_at: '2026-12-08T18:00:05Z',
    review_status: 'pending',
    data_mode: 'demonstration',
    description: 'Dato privado no permitido en mapa público',
  };
  const markers = reportMapMod.compactReportMarkers([row]);
  assert.equal(markers.length, 1);
  assert.equal('description' in markers[0], false);
  const updateOnlySelect = reportMapMod.reportMapUpdatePayload({ selectedId: row.cell_id, showTiles: true });
  assert.equal('territory' in updateOnlySelect, false);
  assert.equal(updateOnlySelect.reports, undefined);
  assert.equal(updateOnlySelect.selectedId, row.cell_id);
  const doc = reportMapMod.reportMapDocument(false);
  assert.match(doc, /preferCanvas:true/);
  assert.match(doc, /tileerror/);
  assert.match(doc, /textContent=/);
});

test('parseReportPage valida 1 000 reportes sintéticos de demostración y rechaza mezcla de modos o duplicados', () => {
  const reports = Array.from({ length: 1000 }, (_, i) => ({
    report_id: 'rep_' + i.toString(16).padStart(32, '0'),
    hazard: ['flood', 'landslide', 'road'][i % 3],
    cell_id: territory.features[(i * 17) % territory.features.length].id,
    reported_at: '2026-12-08T18:00:00Z',
    received_at: '2026-12-08T18:00:02Z',
    review_status: 'pending',
    data_mode: 'demonstration',
  }));
  const page = {
    reports,
    data_mode: 'demonstration',
    next_cursor: 'cursor-1000',
    generated_at: '2026-12-08T18:05:00Z',
    review_available: false,
  };
  assert.equal(parseReportPage(page, 'demonstration', territory).reports.length, 1000);
  const mixed = structuredClone(page);
  mixed.reports[999].data_mode = 'real';
  assert.throws(() => parseReportPage(mixed, 'demonstration', territory), /contrato|modo/);
  const dup = structuredClone(page);
  dup.reports[500].report_id = dup.reports[0].report_id;
  assert.throws(() => parseReportPage(dup, 'demonstration', territory), /contrato|modo/);
});

test('Los pares de texto y etiquetas de niveles, categorías y errores cumplen contraste >= 4.5:1', () => {
  for (const level of ['low', 'moderate', 'high', 'unknown']) {
    assert.ok(contrastRatio(levelTextColors[level], levelTagBackgrounds[level]) >= 4.5, `${level} badge contrast`);
    assert.ok(contrastRatio(levelTextColors[level], colors.paper) >= 4.5, `${level} paper contrast`);
  }
  for (const cat of ['flood', 'landslide', 'road']) {
    assert.ok(contrastRatio(reportColors[cat], colors.soft) >= 4.5, `${cat} tag contrast`);
  }
  assert.ok(contrastRatio(colors.error, colors.errorBg) >= 4.5);
  assert.ok(contrastRatio(colors.muted, colors.soft) >= 4.5);
  assert.ok(contrastRatio(colors.amberText, colors.amber) >= 4.5);
});

test('formatTime rechaza fechas sin zona horaria y mantiene formato consistente', () => {
  assert.equal(formatTime(null), 'No disponible');
  assert.equal(formatTime('2026-12-08T12:00:00'), 'No disponible');
  const first = formatTime('2026-12-08T18:00:00Z');
  const second = formatTime('2026-12-08T18:00:00Z');
  assert.equal(first, second);
  assert.notEqual(first, 'No disponible');
});
