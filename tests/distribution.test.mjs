import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateAndroidRelease } from '../scripts/lib/distribution.mjs';
const config = JSON.parse(await readFile(new URL('../deploy/android/release.json', import.meta.url), 'utf8'));
const cert = JSON.parse(await readFile(new URL('../deploy/android/release-certificate.json', import.meta.url), 'utf8'));
const manifest = { schema_version: 'android-release-1', ...config, api_origin: config.apiOrigin, channel: 'publico',
  debuggable: false, bundled_javascript: true, certificate_sha256: cert.sha256, sha256: 'a'.repeat(64),
  source_sha: 'b'.repeat(40), min_sdk: 26, bytes: 12345678 };
const release = { draft: false, tag_name: config.tag, assets: [{ name: config.apk, size: manifest.bytes,
  browser_download_url: `https://github.com/romcode15/ecohack-vigia/releases/download/${config.tag}/${config.apk}` }] };
test('Android identity and version agree with the release configuration', async () => {
  const app = JSON.parse(await readFile(new URL('../apps/mobile/app.json', import.meta.url), 'utf8')).expo;
  assert.equal(app.android.package, config.package); assert.equal(app.version, config.version);
  assert.equal(app.android.versionCode, config.versionCode); assert.match(cert.sha256, /^[a-f0-9]{64}$/);
});
test('Landing enables a download only for the exact signed public artifact', () => {
  assert.equal(validateAndroidRelease(config, manifest, release, cert).bytes, manifest.bytes);
  for (const changes of [{ package: 'another.app' }, { certificate_sha256: 'c'.repeat(64) }, { debuggable: true },
    { bundled_javascript: false }, { api_origin: 'http://localhost:8000' }, { channel: 'interno' }, { bytes: 1 }, { source_sha: 'main' }])
    assert.throws(() => validateAndroidRelease(config, { ...manifest, ...changes }, release, cert));
});
test('Missing, private, redirected or differently sized APKs cannot be advertised', () => {
  for (const bad of [{ ...release, draft: true }, { ...release, assets: [] },
    { ...release, assets: [{ ...release.assets[0], size: manifest.bytes + 1 }] },
    { ...release, assets: [{ ...release.assets[0], browser_download_url: 'https://untrusted.example/app.apk' }] }])
    assert.throws(() => validateAndroidRelease(config, manifest, bad, cert));
});
