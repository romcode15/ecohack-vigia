import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from '../apps/mobile/node_modules/typescript/lib/typescript.js';

// Minimal hook host: executes the production effect with a controlled native lifecycle.
const react = 'data:text/javascript,' + encodeURIComponent('export function useRef(value){return {current:value}};export function useEffect(effect){globalThis.__vigiaCleanup=effect()}');
const native = 'data:text/javascript,' + encodeURIComponent('export const AppState={currentState:"active",addEventListener(_,listener){globalThis.__vigiaListener=listener;return {remove(){globalThis.__vigiaListener=null}}}}');
const source = (await readFile(new URL('../apps/mobile/src/state/useForegroundRefresh.ts', import.meta.url), 'utf8'))
  .replace("'react'", JSON.stringify(react)).replace("'react-native'", JSON.stringify(native));
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { useForegroundRefresh } = await import('data:text/javascript,' + encodeURIComponent(compiled));

test('Consulta en primer plano, se detiene en segundo plano y consulta al regresar', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let calls = 0;
  useForegroundRefresh(() => calls++, true);
  t.after(() => globalThis.__vigiaCleanup?.());
  t.mock.timers.tick(60_000);
  assert.equal(calls, 1);
  globalThis.__vigiaListener('background');
  t.mock.timers.tick(120_000);
  assert.equal(calls, 1);
  globalThis.__vigiaListener('active');
  assert.equal(calls, 2);
  globalThis.__vigiaCleanup();
  assert.equal(globalThis.__vigiaListener, null);
  t.mock.timers.tick(60_000);
  assert.equal(calls, 2);
});
test('Los ejemplos incluidos no activan consultas periódicas', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let calls = 0;
  useForegroundRefresh(() => calls++, false);
  t.mock.timers.tick(120_000);
  assert.equal(calls, 0);
  assert.equal(globalThis.__vigiaCleanup, undefined);
});

test('El mapa espera cinco minutos, pausa las consultas en segundo plano y consulta al regresar', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let calls = 0;
  useForegroundRefresh(() => calls++, true, 5 * 60_000);
  t.after(() => globalThis.__vigiaCleanup?.());
  t.mock.timers.tick(60_000);
  assert.equal(calls, 0);
  t.mock.timers.tick(239_999);
  assert.equal(calls, 0);
  t.mock.timers.tick(1);
  assert.equal(calls, 1);
  t.mock.timers.tick(300_000);
  assert.equal(calls, 2);
  globalThis.__vigiaListener('background');
  t.mock.timers.tick(600_000);
  assert.equal(calls, 2);
  globalThis.__vigiaListener('active');
  assert.equal(calls, 3);
  globalThis.__vigiaCleanup();
  t.mock.timers.tick(300_000);
  assert.equal(calls, 3);
});
