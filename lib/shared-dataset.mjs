import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { validateRiskCells } from './validate-risk-cells.mjs';

export const DATASET = 'data/datasets/pilot';
const names = ['flood-6h', 'flood-24h', 'landslide-6h', 'landslide-24h'];
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sorted = value => Array.isArray(value) ? value.map(sorted)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
export const canonical = value => JSON.stringify(sorted(value));
const json = bytes => JSON.parse(bytes.toString('utf8'));
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

function local(root, path) {
  requireThat(!isAbsolute(path) && !path.includes('\\'), 'Se requiere ruta relativa con /');
  const resolved = resolve(root, path);
  const rel = relative(realpathSync(root), realpathSync(resolved));
  requireThat(rel && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel), 'Ruta fuera del proyecto');
  return resolved;
}

/** Verifica originales y contrato sin conectarse a una base ni alterar fuentes. */
export function inspectContribution(root, run, capturePath, protocolPath = null) {
  requireThat(/^\d{8}T\d{12}Z$/.test(run), 'ID de ejecución no válido');
  requireThat(/^data\/evidence\/(basin-weather|historical-case)\/[\dTZ-]+$/.test(capturePath), 'Ruta de captura no admitida');
  const folder = `data/evidence/preventive/${run}`;
  const files = {};
  function read(path, expected) {
    const raw = readFileSync(local(root, path));
    const digest = sha(raw);
    if (expected) requireThat(digest === expected, 'Hash incorrecto: ' + path);
    files[path] = digest;
    return raw;
  }
  const manifest = json(read(folder + '/manifest.json'));
  requireThat([manifest.input_sha256, manifest.design_sha256, ...Object.values(manifest.files)]
    .every(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)), 'Manifiesto sin hashes válidos');
  const captureRaw = read(capturePath + '/capture.json');
  const capture = json(captureRaw);
  const inputs = json(read(capturePath + '/inputs.json', manifest.input_sha256));
  requireThat(manifest.run === run && inputs.terrain_run === manifest.terrain_run, 'Ejecución/terreno inconsistentes');
  let inputLink = 'capture_sha256';
  if (inputs.source_capture_sha256) {
    requireThat(inputs.source_capture_sha256 === sha(captureRaw), 'La entrada no corresponde a esta captura');
  } else {
    // El caso H05 anterior al vínculo H04B solo se admite por su catálogo
    // congelado, nunca como captura histórica nueva elegida arbitrariamente.
    const catalog = json(read('data/pilot/reproducible-inputs.json'));
    requireThat(capturePath === catalog.historical_capture && protocolPath === catalog.historical_protocol,
      'Entrada antigua sin vínculo de captura fuera del caso congelado');
    const pinned = json(read(`data/evidence/preventive/${catalog.historical_run}/manifest.json`));
    requireThat(pinned.input_sha256 === manifest.input_sha256 && pinned.design_sha256 === manifest.design_sha256,
      'La entrada histórica difiere del caso congelado');
    inputLink = 'frozen_case_catalog_legacy_inputs_no_capture_hash';
  }
  requireThat(Array.isArray(capture.batches) && capture.batches.length > 0, 'Faltan originales meteorológicos');
  for (const batch of capture.batches) {
    requireThat(/^(batch-\d+|past-\d+|future-\d+)\.json$/.test(batch.file), 'Original no admitido');
    requireThat(typeof batch.sha256 === 'string' && /^[a-f0-9]{64}$/.test(batch.sha256), 'Original sin hash válido');
    read(capturePath + '/' + batch.file, batch.sha256);
  }
  if (capture.protocol_sha256) {
    requireThat(protocolPath && /^data\/validation\/[a-zA-Z0-9.-]+\.json$/.test(protocolPath), 'Falta protocolo histórico');
    read(protocolPath, capture.protocol_sha256);
  } else requireThat(protocolPath === null, 'Esta captura no declara protocolo histórico');
  requireThat(/^[\dTZ:.-]+$/.test(manifest.terrain_run), 'ID de terreno no válido');
  const terrain = `data/evidence/hydrology/${manifest.terrain_run}/manifest.json`;
  const terrainHash = sha(read(terrain));
  const expectedNames = ['design.json', ...names.flatMap(n => [n + '.geojson', n + '.trace.json'])].sort();
  requireThat(canonical(Object.keys(manifest.files).sort()) === canonical(expectedNames), 'Se requieren cuatro capas y sus trazas');
  const documents = [];
  for (const name of expectedNames) {
    const raw = read(folder + '/' + name, manifest.files[name]);
    if (name === 'design.json') requireThat(sha(raw) === manifest.design_sha256, 'Diseño inconsistente');
    if (!name.endsWith('.geojson')) continue;
    const d = validateRiskCells(json(raw));
    const m = d.metadata;
    requireThat(m.run_id === run + '-' + m.hazard + '-' + m.horizon_hours + 'h', 'ID de capa inconsistente');
    requireThat(name === m.hazard + '-' + m.horizon_hours + 'h.geojson', 'Amenaza/horizonte inconsistente');
    requireThat(m.execution_mode === 'historical_replay' && m.sources.every(s => s.nature !== 'synthetic'), 'Solo reconstrucciones con fuentes no sintéticas');
    requireThat(Date.parse(m.reference_time) === Date.parse(inputs.reference_time)
      && Date.parse(m.reference_time) === Date.parse(capture.reference_time), 'Referencias inconsistentes');
    requireThat(m.sources.find(s => s.id === 'weather')?.uri === 'urn:sha256:' + manifest.input_sha256
      && m.sources.find(s => s.id === 'terrain')?.uri === 'urn:sha256:' + terrainHash, 'Procedencia de capa inconsistente');
    documents.push(d);
  }
  // Solo se excluyen los IDs y horas de ejecución. Cambios de fuente, diseño,
  // geometría, calidad o resultado producen una muestra diferente.
  const content = documents.map(document => {
    const copy = structuredClone(document);
    delete copy.metadata.generated_at;
    delete copy.metadata.run_id;
    for (const f of copy.features) delete f.properties.calculated_at;
    copy.features.sort((a, b) => compare(a.id, b.id));
    return copy;
  });
  const sampleId = sha(canonical({ inputs: manifest.input_sha256, design: manifest.design_sha256, terrain: terrainHash, content }));
  const contribution = {
    schema_version: 1, run_id: run, run_path: folder, capture_path: capturePath,
    protocol_path: protocolPath, sample_id: sampleId, inputs_sha256: manifest.input_sha256,
    design_sha256: manifest.design_sha256, reference_time: documents[0].metadata.reference_time,
    execution_mode: 'historical_replay', original_code_version: null, input_capture_link: inputLink, files,
  };
  return { contribution, documents, inputs, capture };
}

export function loadContributions(root) {
  const folder = resolve(root, DATASET, 'contributions');
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter(n => n.endsWith('.json')).sort().map(name => {
    const entry = json(readFileSync(resolve(folder, name)));
    requireThat(name === entry.run_id + '.json', 'Nombre de aporte inconsistente');
    return entry;
  });
}

/** Generación determinista: una repetición no añade filas de observaciones. */
export function buildDataset(root, contributions) {
  const samples = new Map(), rainfall = new Map(), checked = [], sourceFiles = {};
  for (const entry of [...contributions].sort((a, b) => compare(a.run_id, b.run_id))) {
    requireThat(!checked.some(e => e.run_id === entry.run_id), 'ID de aporte duplicado');
    const item = inspectContribution(root, entry.run_id, entry.capture_path, entry.protocol_path);
    requireThat(canonical(item.contribution) === canonical(entry), 'Aporte modificado: ' + entry.run_id);
    checked.push(entry);
    Object.assign(sourceFiles, entry.files);
    if (!samples.has(entry.sample_id)) samples.set(entry.sample_id, { ...item, runs: [] });
    samples.get(entry.sample_id).runs.push(entry.run_id);
    if (!rainfall.has(entry.inputs_sha256)) rainfall.set(entry.inputs_sha256, item);
  }
  const riskRows = [], rainRows = [], sampleRows = [];
  for (const [id, item] of [...samples].sort(([a], [b]) => compare(a, b))) {
    const c = item.contribution;
    sampleRows.push({ sample_id: id, reference_time: c.reference_time, inputs_sha256: c.inputs_sha256,
      design_sha256: c.design_sha256, representative_run: c.run_id, runs: item.runs });
    for (const d of item.documents) for (const f of [...d.features].sort((a, b) => compare(a.id, b.id))) {
      const p = f.properties;
      riskRows.push({ sample_id: id, inputs_sha256: c.inputs_sha256, cell_id: f.id,
        reference_time: c.reference_time, hazard: d.metadata.hazard, horizon_hours: d.metadata.horizon_hours,
        index: p.index, level: p.level, quality: p.quality, valid_from: p.valid_from, valid_until: p.valid_until,
        execution_mode: c.execution_mode, model_version: d.metadata.model_version, design_sha256: c.design_sha256 });
    }
  }
  for (const [id, item] of [...rainfall].sort(([a], [b]) => compare(a, b))) {
    for (const [grid, values] of Object.entries(item.inputs.grids).sort(([a], [b]) => compare(a, b))) {
      for (const [window, value] of Object.entries(values.windows).sort(([a], [b]) => compare(a, b))) {
        rainRows.push({ inputs_sha256: id, reference_time: item.contribution.reference_time,
          model_grid: grid, window, total_mm: value.total_mm, quality: value,
          nature: 'captured_model_series', model: item.capture.model, issued_at: item.capture.issued_at ?? null,
          forecast_run: item.capture.forecast_run ?? null, availability_at_reference: 'unverified' });
      }
    }
  }
  const lines = rows => rows.length ? rows.map(canonical).join('\n') + '\n' : '';
  const outputs = { 'risk-cells.jsonl': lines(riskRows), 'model-rainfall.jsonl': lines(rainRows) };
  const index = { schema_version: 1, counts: { contributions: checked.length, unique_samples: samples.size,
    repeated_executions: checked.length - samples.size, risk_rows: riskRows.length, rainfall_rows: rainRows.length },
  samples: sampleRows, files: Object.fromEntries(Object.entries(outputs).map(([name, bytes]) => [name, sha(bytes)])),
  sources: sourceFiles, notice: 'Reconstrucciones exploratorias con fuentes de modelo. Sin etiquetas de incidentes, sin demostraciones ciudadanas ni métricas de precisión. Las repeticiones conservan procedencia y no suman observaciones.' };
  index.version = sha(canonical(index));
  outputs['index.json'] = JSON.stringify(sorted(index), null, 2) + '\n';
  return { outputs, index };
}

function writeOutputs(root, outputs) {
  const folder = resolve(root, DATASET);
  mkdirSync(folder, { recursive: true });
  for (const [name, bytes] of Object.entries(outputs)) writeFileSync(resolve(folder, name), bytes, 'utf8');
}

export function addContribution(root, run, capturePath, protocolPath = null) {
  const entry = inspectContribution(root, run, capturePath, protocolPath).contribution;
  const entries = loadContributions(root);
  const existing = entries.find(e => e.run_id === run);
  if (existing) requireThat(canonical(existing) === canonical(entry), 'No se sobrescribe un aporte diferente');
  else entries.push(entry);
  const built = buildDataset(root, entries); // Todos los insumos se validan antes de escribir.
  const path = resolve(root, DATASET, 'contributions', run + '.json');
  mkdirSync(dirname(path), { recursive: true });
  if (!existing) writeFileSync(path, JSON.stringify(sorted(entry), null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  writeOutputs(root, built.outputs);
  return built.index;
}

export function rebuildDataset(root, check = false) {
  const built = buildDataset(root, loadContributions(root));
  requireThat(built.index.counts.contributions > 0, 'No hay aportes');
  if (check) {
    for (const [name, bytes] of Object.entries(built.outputs)) {
      requireThat(readFileSync(resolve(root, DATASET, name), 'utf8') === bytes, 'Dataset desactualizado: ' + name);
    }
  } else writeOutputs(root, built.outputs);
  return built.index;
}
