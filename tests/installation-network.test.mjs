import test from 'node:test';
import assert from 'node:assert/strict';
import { installationRepository } from '../scripts/load-installation-repository.mjs';
import { defaultInstallationPreferences as prefs, installationStorageKey } from '../apps/mobile/src/domain/installations.ts';

const { InstallationClient } = await installationRepository();
const first = 'ins_' + 'a'.repeat(43), fresh = 'ins_' + 'b'.repeat(43);
const cell = '8766d3680ffffff';
function vault() {
  let value = null;
  return { load: async () => value && structuredClone(value),
    save: async next => { value = structuredClone(next); }, remove: async () => { value = null; },
    peek: () => value };
}
function server(t, platform = 'android') {
  const model = { linked: false, current: first, pending: null, enrollments: 0, calls: [],
    offline: false, failAfterSubscriptions: false, loseConfirmation: false,
    state: { installation_id: 'inst_' + '1'.repeat(32), platform, version: 0, consent_version: 'zones-v1',
      expires_at: '2027-01-09T16:00:00Z', credential_pending: false, subscriptions: [], preferences: { ...prefs }, push_status: 'not_enabled',
      ...(platform === 'web' ? { csrf_token: 'c'.repeat(64) } : {}) },
  };
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    const path = new URL(url).pathname.replace('/api/v1/installations', '');
    const body = request.body ? JSON.parse(request.body) : undefined;
    model.calls.push({ path, method: request.method, headers: { ...request.headers }, credentials: request.credentials, body });
    if (model.offline) throw new TypeError('offline');
    const snapshot = () => Response.json({ ...model.state, credential_pending: request.headers.Authorization === 'Bearer ' + model.pending });
    if (path === '' && request.method === 'POST') {
      model.enrollments++; model.linked = true;
      return Response.json({ ...model.state, ...(platform === 'web' ? {} : { credential: first }) }, { status: 201 });
    }
    if (!model.linked || (platform !== 'web' && ![model.current, model.pending].some(token => token && request.headers.Authorization === 'Bearer ' + token))) return Response.json({}, { status: 401 });
    if (path === '/me' && request.method === 'GET') return snapshot();
    if (path === '/me' && request.method === 'DELETE') { model.linked = false; return new Response(null, { status: 204 }); }
    if (path === '/me/credential/rotate') { model.pending = fresh; return Response.json({ credential: fresh, confirmation_required: true }); }
    if (path === '/me/credential/confirm') {
      model.current = fresh; model.pending = null;
      if (model.loseConfirmation) { model.loseConfirmation = false; throw new TypeError('response lost'); }
      return new Response(null, { status: 204 });
    }
    const key = path.endsWith('/subscriptions') ? 'subscriptions' : 'preferences';
    if (JSON.stringify(model.state[key]) !== JSON.stringify(body[key])) {
      if (body.version !== model.state.version) return Response.json({}, { status: 409 });
      model.state[key] = body[key]; model.state.version++;
    }
    if (model.failAfterSubscriptions && key === 'subscriptions') {
      model.failAfterSubscriptions = false; throw new TypeError('response lost');
    }
    return snapshot();
  });
  return model;
}

test('No se registra una instalación ni se envían nombres sin autorización', async t => {
  const model = server(t), storage = vault(), client = new InstallationClient('http://local.test:8000', 'android', storage);
  await assert.rejects(client.synchronize([{ id: cell, label: 'Privado' }], prefs), /autorizarla/);
  assert.equal(model.calls.length, 0);
  const state = await client.synchronize([{ id: cell, label: 'Casa de familiar' }], { ...prefs, label: 'Private extra field' }, true);
  assert.equal(state.subscriptions[0], cell);
  assert.equal(model.enrollments, 1);
  assert.ok(storage.peek().current.startsWith('ins_'));
  assert.equal(JSON.stringify(model.calls).includes('Casa de familiar'), false);
  assert.equal(JSON.stringify(model.calls).includes('Private extra field'), false);
  assert.ok(model.calls.every(call => call.credentials === 'omit'));
});

test('Respuesta perdida después de guardar zonas se recupera sin nueva instalación', async t => {
  const model = server(t), storage = vault(), client = new InstallationClient('http://local.test', 'android', storage);
  model.failAfterSubscriptions = true;
  await assert.rejects(client.synchronize([{ id: cell }], prefs, true), /No se confirmó/);
  assert.equal(model.state.subscriptions.length, 1);
  const state = await client.synchronize([{ id: cell }], prefs);
  assert.equal(state.version, 1);
  assert.equal(model.enrollments, 1);
  await client.synchronize([], prefs);
  assert.deepEqual(model.state.subscriptions, []);
});

test('Si falla la persistencia segura, se revoca el registro vacío sin enviar zonas', async t => {
  const model = server(t), storage = vault();
  storage.save = async () => { throw new Error('secure storage failed'); };
  const client = new InstallationClient('http://local.test', 'android', storage);
  await assert.rejects(client.synchronize([{ id: cell }], prefs, true), /forma segura/);
  assert.equal(model.linked, false);
  assert.equal(model.calls.some(call => call.path === '/me/subscriptions'), false);
});

test('Una baja sin red conserva la credencial hasta la confirmación', async t => {
  const model = server(t), storage = vault(), client = new InstallationClient('http://local.test', 'android', storage);
  await client.synchronize([{ id: cell }], prefs, true);
  model.offline = true;
  await assert.rejects(client.revoke(), /No se confirmó/);
  assert.equal(model.linked, true);
  assert.ok(storage.peek());
  model.offline = false;
  await client.revoke();
  assert.equal(model.linked, false);
  assert.equal(storage.peek(), null);
});

test('La rotación confirma después de guardar la credencial pendiente y recupera un acuse perdido', async t => {
  const model = server(t), storage = vault(), client = new InstallationClient('http://local.test', 'android', storage);
  await client.synchronize([], prefs, true);
  model.loseConfirmation = true;
  await assert.rejects(client.rotate(), /No se confirmó/);
  assert.deepEqual(storage.peek(), { current: first, pending: fresh });
  await client.synchronize([{ id: cell }], prefs);
  assert.deepEqual(storage.peek(), { current: fresh });
  assert.equal(model.enrollments, 1);
});

test('La credencial web se administra por cookie y no se guarda en JavaScript', async t => {
  const model = server(t, 'web');
  const forbiddenVault = { load: async () => { throw new Error('web must not load secrets'); }, save: async () => { throw new Error('web must not save secrets'); }, remove: async () => {} };
  const client = new InstallationClient('http://local.test', 'web', forbiddenVault);
  await client.synchronize([{ id: cell }], prefs, true);
  assert.ok(model.calls.every(call => call.credentials === 'include' && !call.headers.Authorization));
  const writes = model.calls.filter(call => call.method === 'PUT');
  assert.ok(writes.every(call => call.headers['X-Vigia-Installation-CSRF'] === 'c'.repeat(64)));
});

test('Cada servidor tiene almacenamiento distinto y las URLs no admiten credenciales', () => {
  assert.notEqual(installationStorageKey('https://a.example'), installationStorageKey('https://b.example'));
  assert.notEqual(installationStorageKey('http://local.test:8000'), installationStorageKey('http://local.test:8001'));
  assert.throws(() => new InstallationClient('https://user:secret@example.test', 'android', vault()));
});
