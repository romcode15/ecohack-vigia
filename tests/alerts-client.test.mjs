import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installationRepository } from '../scripts/load-installation-repository.mjs';
import { parseAlertPage, parseAlertDetail } from '../apps/mobile/src/domain/alerts.ts';

const { InstallationClient } = await installationRepository();
const event = 'evt_' + '1'.repeat(32), other = 'evt_' + '2'.repeat(32);
const zone = '8766d3680ffffff', token = 'ins_' + 's'.repeat(43);
const original = { title: 'Aviso prioritario', text: 'Texto controlado de prueba', hazard: 'flood', horizon_hours: 6, level: 'high', kind: 'priority', data_mode: 'real', zone_label: 'Sector del río Damas',
  reference_time: '2026-12-10T16:00:00Z', created_at: '2026-12-10T16:03:00Z', valid_until: '2026-12-10T17:00:00Z', run_id: 'controlled-test', rule_version: 'damas-alerts-1', provisional: true, coverage: 'partial', provenance: 'system_estimate' };
const alert = { id: event, episode_id: 'ep_' + '3'.repeat(32), version: 1, status: 'expired', opened_at: null, zones: [zone], original };
const base = { schema_version: 'alerts-1', push_enabled: false, current: [], generated_at: '2026-12-10T17:10:00Z' };
const page = { ...base, alerts: [alert], next_cursor: null, emission_status: 'in_app', notice: 'No es evidencia de seguridad.' };
const detail = { ...base, alert, history: [alert] };
const snapshot = platform => ({ installation_id: 'inst_' + '4'.repeat(32), platform, version: 1, consent_version: 'zones-v1', expires_at: '2027-01-10T16:00:00Z', credential_pending: false, subscriptions: [zone], preferences: { enabled: true, preventive_24h: true, yellow_24h: false, updates: true }, push_status: 'not_enabled', ...(platform === 'web' ? { csrf_token: 'c'.repeat(64) } : {}) });
const vault = value => ({ load: async () => value, save: async () => { throw new Error('Must not enroll'); }, remove: async () => {} });

test('F3 valida versiones, procedencia, fechas y separación entre original y actual', () => {
  assert.equal(parseAlertPage(page).alerts[0].original.level, 'high');
  assert.equal(parseAlertDetail(detail).alert.status, 'expired');
  for (const change of [{ data_mode: 'demonstration' }, { level: 'safe' }, { provisional: false }, { valid_until: 'bad' }]) {
    assert.throws(() => parseAlertPage({ ...page, alerts: [{ ...alert, original: { ...original, ...change } }] }));
  }
  assert.throws(() => parseAlertPage({ ...page, push_enabled: true }));
  assert.throws(() => parseAlertDetail({ ...detail, history: [{ ...alert, episode_id: 'ep_' + '5'.repeat(32) }] }));
});

test('F3 consultar sin identidad nunca registra una instalación', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; throw new Error('Should not request'); });
  const client = new InstallationClient('http://127.0.0.1:8000', 'android', vault(null));
  await assert.rejects(client.alerts(), /Vincula/);
  assert.equal(calls, 0);
});

test('F3 nativo usa credencial privada, pagina y rechaza detalle de otro aviso', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    assert.equal(options.headers.Authorization, 'Bearer ' + token);
    assert.equal(options.credentials, 'omit');
    return Response.json(url.endsWith('/me') ? snapshot('android') : url.includes(event) && !url.includes('cursor=') ? { ...detail, alert: { ...alert, id: other } } : page);
  });
  const client = new InstallationClient('http://127.0.0.1:8000', 'android', vault({ current: token }));
  await client.alerts(event);
  assert.ok(calls.some(c => c.url.endsWith('/api/v1/alerts?cursor=' + event)));
  await assert.rejects(client.alert(event), /otro aviso/);
  const count = calls.length;
  await assert.rejects(client.alert('https://attacker.invalid'), /no es válido/);
  assert.equal(calls.length, count);
});

test('F3 web usa cookie y CSRF al registrar apertura, sin credencial en JS', async t => {
  let opens = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'include');
    assert.equal(options.headers.Authorization, undefined);
    if (url.endsWith('/me')) return Response.json(snapshot('web'));
    assert.ok(url.endsWith('/api/v1/alerts/' + event + '/open'));
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['X-Vigia-Installation-CSRF'], 'c'.repeat(64));
    opens++;
    return Response.json(detail);
  });
  const client = new InstallationClient('http://127.0.0.1:8000', 'web', vault(null));
  await client.alert(event, true);
  assert.equal(opens, 1);
});
