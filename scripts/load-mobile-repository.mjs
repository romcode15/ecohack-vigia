// Test adapter: load the production Expo repository in Node without its generated module import.
import { readFile } from 'node:fs/promises';
import ts from '../apps/mobile/node_modules/typescript/lib/typescript.js';

export async function mobileRepository() {
  const fixtures = {};
  for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
    fixtures[hazard + ':' + horizon] = JSON.parse(await readFile(
      new URL(`../fixtures/risk-cells/${hazard}-${horizon}h.demo.geojson`, import.meta.url), 'utf8'));
  }
  const fixtureModule = 'data:text/javascript,' + encodeURIComponent('export const bundledFixtures = ' + JSON.stringify(fixtures));
  let source = (await readFile(new URL('../apps/mobile/src/services/risk-repository.ts', import.meta.url), 'utf8'))
    .replace("'../generated/risk-fixtures'", JSON.stringify(fixtureModule));
  for (const name of ['risk', 'reports', 'channel', 'api-url']) {
    source = source.replaceAll(`'../domain/${name}.ts'`, JSON.stringify(new URL(`../apps/mobile/src/domain/${name}.ts`, import.meta.url).href));
  }
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(compiled));
}
