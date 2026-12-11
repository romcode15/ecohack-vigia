import { readFile } from 'node:fs/promises';
import ts from '../apps/mobile/node_modules/typescript/lib/typescript.js';

export async function installationRepository() {
  let source = await readFile(new URL('../apps/mobile/src/services/installation-repository.ts', import.meta.url), 'utf8');
  for (const name of ['api-url', 'installations', 'alerts']) source = source.replaceAll(`'../domain/${name}.ts'`,
    JSON.stringify(new URL(`../apps/mobile/src/domain/${name}.ts`, import.meta.url).href));
  const result = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import('data:text/javascript,' + encodeURIComponent(result.outputText));
}
