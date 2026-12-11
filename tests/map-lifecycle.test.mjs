import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from '../apps/mobile/node_modules/typescript/lib/typescript.js';
import { buildFixture } from '../scripts/generate-fixtures.mjs';

const url = text => 'data:text/javascript,' + encodeURIComponent(text);
async function moduleUrl(path, replacements = {}, jsx = false) {
  let text = await readFile(new URL('../' + path, import.meta.url), 'utf8');
  for (const [from, to] of Object.entries(replacements)) text = text.replaceAll(from, JSON.stringify(to));
  text = ts.transpileModule(text, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
    jsx: jsx ? ts.JsxEmit.ReactJSX : undefined,
  } }).outputText;
  if (jsx) text = text.replaceAll('"react/jsx-runtime"', JSON.stringify(jsxUrl));
  return url(text);
}
const assets = url('export const leafletJs="",leafletCss="";');
const riskDocument = await moduleUrl('apps/mobile/src/features/risk/map-document.ts', {
  "'../../generated/leaflet-assets.ts'": assets,
  "'../../domain/risk.ts'": new URL('../apps/mobile/src/domain/risk.ts', import.meta.url).href,
});
const reportDocument = await moduleUrl('apps/mobile/src/features/reports/report-map-document.ts', {
  "'../../generated/leaflet-assets.ts'": assets,
  "'../../domain/reports.ts'": new URL('../apps/mobile/src/domain/reports.ts', import.meta.url).href,
});
const risk = await import(riskDocument);
const territory = JSON.parse(await readFile(new URL('../data/territory/report-zones.geojson', import.meta.url), 'utf8'));

test('El render del mapa actualiza cobertura y etiqueta con IDs estables y trata la etiqueta como texto', () => {
  const layers = [];
  const map = { setView() { return this; }, fitBounds() {}, invalidateSize() {}, removeLayer() {} };
  const context = {
    window: { parent: { postMessage() {} }, addEventListener() {} },
    document: { createElement: () => ({ textContent: '' }) },
    L: { map: () => map, control: { zoom: () => ({ addTo() {} }) }, geoJSON(collection, options) {
      for (const feature of collection.features) {
        const layer = { feature, style: options.style(feature),
          setStyle(value) { this.style = value; }, on() {},
          bindTooltip(value) { this.tip = { content: value, setContent(value) { this.content = value; } }; },
          getTooltip() { return this.tip; },
        };
        layers.push(layer); options.onEachFeature(feature, layer);
      }
      return { addTo() { return this; }, getBounds: () => ({ isValid: () => true }) };
    } },
  };
  const script = [...risk.mapDocument(true).matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  vm.runInNewContext(script, context);
  const initial = buildFixture('flood', 24);
  const asOf = initial.metadata.reference_time;
  context.window.vigiaRender(risk.mapPayload(initial, asOf, null, false));
  const next = structuredClone(initial);
  next.features[0].properties.quality = { status: 'partial', valid_area_fraction: 0.4, reason_codes: ['unresolved_drainage'] };
  next.features[0].properties.label = '<img src=x onerror=alert(1)> etiqueta literal';
  context.window.vigiaRender(risk.mapPayload(next, asOf, null, false));
  assert.equal(layers.length, initial.features.length);
  assert.equal(layers[0].feature.properties.quality.status, 'partial');
  assert.equal(layers[0].style.fillOpacity, 0.35);
  assert.equal(layers[0].style.dashArray, '6 4');
  assert.equal(layers[0].tip.content.textContent, next.features[0].properties.label);
  assert.equal(typeof layers[0].tip.content, 'object');
  context.window.vigiaRender(risk.mapPayload(initial, asOf, null, false));
  assert.equal(layers[0].style.fillOpacity, 0.64);
  assert.equal(layers[0].style.dashArray, null);
});

// Ejecuta los adaptadores reales con hooks y puentes controlados. No simula
// accesibilidad física ni Leaflet/GPU: comprueba entrega tras recarga y selección.
const HOST = Symbol.for('vigia:test-map-hooks');
const hooksUrl = url(`export const memo=f=>f;${['useRef', 'useState', 'useMemo', 'useEffect'].map(name => `export const ${name}=(...a)=>globalThis[Symbol.for('vigia:test-map-hooks')].${name}(...a);`).join('')}`);
const jsxUrl = url('export const jsx=(type,props)=>({type,props});export const jsxs=jsx;');
const nativeUrl = url('export const View="View";export const Linking={openURL(){}};');
const webviewUrl = url('export const WebView="WebView";');

function harness(component, props, web) {
  const slots = []; let cursor = 0, queue = [], dirty = false, tree;
  const messages = [], listeners = new Set();
  const target = web ? { postMessage: value => messages.push(value) }
    : { injectJavaScript: text => messages.push(JSON.parse(text.slice(text.indexOf('(') + 1, text.lastIndexOf(');true;')))) };
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const host = {
    useRef(value) { const i = cursor++; return slots[i] ||= { current: value }; },
    useState(value) {
      const i = cursor++; slots[i] ||= { value };
      return [slots[i].value, next => {
        next = typeof next === 'function' ? next(slots[i].value) : next;
        if (!Object.is(next, slots[i].value)) { slots[i].value = next; dirty = true; }
      }];
    },
    useMemo(callback, deps) {
      const i = cursor++;
      if (!same(slots[i]?.deps, deps)) slots[i] = { deps, value: callback() };
      return slots[i].value;
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!same(slots[i]?.deps, deps)) {
        const previous = slots[i]; slots[i] = { deps };
        queue.push(() => { previous?.cleanup?.(); slots[i].cleanup = callback(); });
      }
    },
  };
  globalThis[HOST] = host;
  if (web) globalThis.window = { addEventListener: (type, fn) => listeners.add(fn), removeEventListener: (type, fn) => listeners.delete(fn) };
  function attach(node) {
    if (!node || typeof node !== 'object') return;
    if (node.props?.ref) node.props.ref.current = web ? { contentWindow: target } : target;
    const children = node.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) attach(child);
  }
  function render(changes = {}) {
    props = { ...props, ...changes };
    do { dirty = false; cursor = 0; queue = []; tree = component(props); attach(tree); for (const effect of queue) effect(); } while (dirty);
  }
  function ready() {
    if (web) for (const fn of [...listeners]) fn({ source: target, data: { type: 'vigia:ready' } });
    else tree.props.children.props.onMessage({ nativeEvent: { data: '{"type":"vigia:ready"}' } });
    render();
  }
  function close() { for (const slot of slots) slot?.cleanup?.(); delete globalThis[HOST]; if (web) delete globalThis.window; }
  render();
  return { messages, ready, render, close };
}

for (const kind of ['risk', 'reports']) for (const web of [false, true]) {
  test(`${kind} ${web ? 'web' : 'nativo'} reenvía geometría al recargar o cambiar movimiento reducido`, async t => {
    const name = kind === 'risk' ? 'RiskMap' : 'ReportMap';
    const path = `apps/mobile/src/features/${kind}/${name}${web ? '.web' : ''}.tsx`;
    const component = (await import(await moduleUrl(path, {
      "'react'": hooksUrl, "'react-native'": nativeUrl, "'react-native-webview'": webviewUrl,
      "'./map-document'": riskDocument, "'../risk/map-document'": riskDocument,
      "'./report-map-document'": reportDocument,
    }, true))).default;
    const data = buildFixture('flood', 24), reports = [];
    const h = harness(component, kind === 'risk'
      ? { data, asOf: data.metadata.reference_time, selectedId: null, onSelect() {}, showTiles: false }
      : { territory, reports, selectedId: null, onMessage() {}, showTiles: false }, web);
    t.after(h.close);
    const geometry = kind === 'risk' ? 'collection' : 'territory';
    assert.equal(h.messages.length, 0);
    h.ready(); assert.ok(geometry in h.messages.at(-1));
    h.render({ selectedId: kind === 'risk' ? data.features[0].id : territory.features[0].id });
    assert.equal(geometry in h.messages.at(-1), false);
    h.ready(); assert.ok(geometry in h.messages.at(-1));
    h.render({ reducedMotion: true });
    h.ready(); assert.ok(geometry in h.messages.at(-1));
  });
}
