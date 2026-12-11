import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import ts from '../apps/mobile/node_modules/typescript/lib/typescript.js';

const require = createRequire(import.meta.url);
const React = require('../apps/mobile/node_modules/react');
const { renderToStaticMarkup } = require('../apps/mobile/node_modules/react-dom/server');

const ROOT = new URL('../', import.meta.url);

async function loadTsModule(relPath, replacements = {}) {
  let src = await readFile(new URL(relPath, ROOT), 'utf8');
  for (const [from, to] of Object.entries(replacements)) {
    src = src.replaceAll(from, to);
  }
  const compiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(compiled));
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const p95Idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return {
    min: Number(sorted[0].toFixed(3)),
    median: Number(median.toFixed(3)),
    p95: Number(sorted[p95Idx].toFixed(3)),
    max: Number(sorted[sorted.length - 1].toFixed(3)),
  };
}

export function makeSyntheticReports(territory, count) {
  const categories = ['flood', 'landslide', 'road'];
  const zones = territory.features;
  const baseMs = Date.parse('2026-12-08T12:00:00Z');
  const reports = [];
  for (let i = 0; i < count; i++) {
    const zone = zones[(i * 17) % zones.length];
    reports.push({
      report_id: 'rep_' + i.toString(16).padStart(32, '0'),
      hazard: categories[i % categories.length],
      cell_id: zone.id,
      reported_at: new Date(baseMs + i * 30_000).toISOString(),
      received_at: new Date(baseMs + i * 30_000 + 2_000).toISOString(),
      review_status: 'pending',
      data_mode: 'demonstration',
    });
  }
  return reports;
}

const territory = JSON.parse(await readFile(new URL('data/territory/report-zones.geojson', ROOT), 'utf8'));
const catalog = JSON.parse(await readFile(new URL('data/pilot/reproducible-inputs.json', ROOT), 'utf8'));
const preventive78 = JSON.parse(await readFile(new URL('data/evidence/preventive/' + catalog.basin_run + '/flood-24h.geojson', ROOT), 'utf8'));

const leafletJs = await readFile(new URL('apps/mobile/node_modules/leaflet/dist/leaflet.js', ROOT), 'utf8');
const leafletCss = await readFile(new URL('apps/mobile/node_modules/leaflet/dist/leaflet.css', ROOT), 'utf8');
const leafletModUrl = 'data:text/javascript,' + encodeURIComponent(
  `export const leafletJs = ${JSON.stringify(leafletJs)}; export const leafletCss = ${JSON.stringify(leafletCss)};`,
);

const riskUrl = 'data:text/javascript,' + encodeURIComponent(
  ts.transpileModule(await readFile(new URL('apps/mobile/src/domain/risk.ts', ROOT), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText,
);
const reportsUrl = 'data:text/javascript,' + encodeURIComponent(
  ts.transpileModule(await readFile(new URL('apps/mobile/src/domain/reports.ts', ROOT), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText,
);

const riskMod = await import(riskUrl);
const reportsMod = await import(reportsUrl);
const riskMapDocMod = await loadTsModule('apps/mobile/src/features/risk/map-document.ts', {
  "'../../generated/leaflet-assets.ts'": JSON.stringify(leafletModUrl),
  "'../../domain/risk.ts'": JSON.stringify(riskUrl),
});
const reportMapDocMod = await loadTsModule('apps/mobile/src/features/reports/report-map-document.ts', {
  "'../../generated/leaflet-assets.ts'": JSON.stringify(leafletModUrl),
  "'../../domain/reports.ts'": JSON.stringify(reportsUrl),
});

const zoneById = new Map(territory.features.map(z => [z.id, z]));
const INITIAL_RENDER_WINDOW = 12;

function renderReportWindow(reports, selectedZoneId, formatTimeFn) {
  const visible = selectedZoneId ? reports.filter(r => r.cell_id === selectedZoneId) : reports;
  const slice = visible.slice(0, INITIAL_RENDER_WINDOW);
  const children = slice.map(report => {
    const zoneLabel = zoneById.get(report.cell_id)?.properties.label || report.cell_id;
    return React.createElement(
      'div',
      { key: report.report_id, className: 'card' },
      React.createElement('span', { style: { color: reportsMod.reportColors[report.hazard] } },
        reportsMod.reportLabels[report.hazard] + ' · DEMOSTRACIÓN'),
      React.createElement('p', null, zoneLabel + ' · Sin revisar (código H3 ' + report.cell_id + ')'),
      React.createElement('p', null, 'Reportado: ' + formatTimeFn(report.reported_at) + '\nRecibido: ' + formatTimeFn(report.received_at)),
    );
  });
  return renderToStaticMarkup(React.createElement('div', null, children));
}

console.log('=== AFTER OPTIMIZATION BENCHMARKS (H08) ===');
console.log('Territory features:', territory.features.length, '| Preventive cells:', preventive78.features.length);

// 1. RiskMap incremental selection update (78 cells)
const riskInitBytes = Buffer.byteLength(JSON.stringify(
  riskMapDocMod.mapPayload(preventive78, preventive78.metadata.reference_time, preventive78.features[0].id, true),
), 'utf8');
const riskUpdateTimes = [];
let riskUpdateBytes = 0;
for (let i = 0; i < 30; i++) {
  const cell = preventive78.features[i % preventive78.features.length];
  const t0 = performance.now();
  const payload = riskMapDocMod.mapUpdatePayload(preventive78, preventive78.metadata.reference_time, cell.id, true);
  const json = JSON.stringify(payload);
  const t1 = performance.now();
  if (i >= 5) riskUpdateTimes.push(t1 - t0);
  riskUpdateBytes = Buffer.byteLength(json, 'utf8');
}
console.log('RiskMap (78 cells): initBytes=' + riskInitBytes + ' | updateBytes=' + riskUpdateBytes, stats(riskUpdateTimes));

// 2. Report sets: 10, 100, 500, 1000
for (const count of [10, 100, 500, 1000]) {
  const reports = makeSyntheticReports(territory, count);
  const page = {
    reports,
    data_mode: 'demonstration',
    next_cursor: null,
    generated_at: '2026-12-08T18:00:00Z',
    review_available: false,
  };

  const parseTimes = [];
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    reportsMod.parseReportPage(page, 'demonstration', territory);
    const t1 = performance.now();
    if (i >= 5) parseTimes.push(t1 - t0);
  }

  const initBytes = Buffer.byteLength(JSON.stringify(
    reportMapDocMod.reportMapInitPayload(territory, reports, null, true),
  ), 'utf8');

  // Selection-only update (reports omitted, territory omitted)
  const selectMapTimes = [];
  let selectBytes = 0;
  for (let i = 0; i < 30; i++) {
    const selectedId = territory.features[(i * 11) % territory.features.length].id;
    const t0 = performance.now();
    const payload = reportMapDocMod.reportMapUpdatePayload({ selectedId, showTiles: true });
    const json = JSON.stringify(payload);
    const t1 = performance.now();
    if (i >= 5) selectMapTimes.push(t1 - t0);
    selectBytes = Buffer.byteLength(json, 'utf8');
  }

  // Reports-refresh update (territory omitted, compact markers sent)
  const refreshMapTimes = [];
  let refreshBytes = 0;
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    const payload = reportMapDocMod.reportMapUpdatePayload({ reports, selectedId: null, showTiles: true });
    const json = JSON.stringify(payload);
    const t1 = performance.now();
    if (i >= 5) refreshMapTimes.push(t1 - t0);
    refreshBytes = Buffer.byteLength(json, 'utf8');
  }

  // Filter + O(1) zone lookup + virtualized 12-card window render
  const coldStart = performance.now();
  const html = renderReportWindow(reports, null, riskMod.formatTime);
  const coldMs = Number((performance.now() - coldStart).toFixed(3));
  const warmRenderTimes = [];
  for (let i = 0; i < 25; i++) {
    const filterZone = i % 2 === 0 ? territory.features[0].id : null;
    const t0 = performance.now();
    renderReportWindow(reports, filterZone, riskMod.formatTime);
    warmRenderTimes.push(performance.now() - t0);
  }

  if (global.gc) global.gc();
  const heapBefore = process.memoryUsage().heapUsed;
  for (let c = 0; c < 10; c++) {
    renderReportWindow(reports, null, riskMod.formatTime);
    JSON.stringify(reportMapDocMod.reportMapUpdatePayload({ reports, selectedId: null, showTiles: true }));
  }
  if (global.gc) global.gc();
  const heapAfter = process.memoryUsage().heapUsed;

  console.log(`\nDataset ${count} reports:`);
  console.log('  parseReportPage (ms):', stats(parseTimes));
  console.log('  ReportMap initBytes=' + initBytes + ' | selectUpdateBytes=' + selectBytes, stats(selectMapTimes));
  console.log('  ReportMap refreshUpdateBytes=' + refreshBytes, stats(refreshMapTimes));
  console.log(`  Virtualized window (${INITIAL_RENDER_WINDOW} cards) + O(1) lookup: cold=${coldMs}ms | warm=${JSON.stringify(stats(warmRenderTimes))} | htmlBytes=${html.length} | heapDelta10Cycles=${((heapAfter - heapBefore) / 1024).toFixed(1)}KB`);
}
