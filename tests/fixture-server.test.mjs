import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createFixtureServer } from '../scripts/serve-fixtures.mjs';

test('API de integración: combinaciones, modo demo y rechazos', async t => {
  const server = createFixtureServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.closeAllConnections();
    server.close(resolve);
  }));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const hazard of ['flood', 'landslide']) {
    for (const horizon of [6, 24]) {
      const response = await fetch(base + '/api/v1/risk-cells?hazard=' + hazard + '&horizon_hours=' + horizon);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('x-vigia-execution-mode'), 'demo');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.match(response.headers.get('content-type'), /^application\/geo\+json/);
      const body = await response.json();
      assert.equal(body.metadata.hazard, hazard);
      assert.equal(body.metadata.horizon_hours, horizon);
      assert.equal(body.metadata.execution_mode, 'demo');
    }
  }
  for (const query of [
    '', '?hazard=flood', '?hazard=flood&horizon_hours=48',
    '?hazard=../secret&horizon_hours=24',
    '?hazard=flood&hazard=landslide&horizon_hours=24',
    '?hazard=flood&horizon_hours=24&is_demo=false',
  ]) {
    assert.equal((await fetch(base + '/api/v1/risk-cells' + query)).status, 400);
  }
  assert.equal((await fetch(base + '/api/v1/risk-cells', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/private')).status, 404);
  const head = await fetch(base + '/api/v1/risk-cells?hazard=flood&horizon_hours=24', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});
