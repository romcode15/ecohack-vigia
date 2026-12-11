/** Actual public download + landing browser acceptance, without creating reports. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { chromium, expect } from '@playwright/test';
import { validateAndroidRelease } from './lib/distribution.mjs';
const config = JSON.parse(await readFile('deploy/android/release.json', 'utf8'));
const certificate = JSON.parse(await readFile('deploy/android/release-certificate.json', 'utf8'));
const folder = 'tmp/distribution-acceptance-' + Date.now(); await mkdir(folder, { recursive: true });
const releaseResponse = await fetch('https://api.github.com/repos/romcode15/ecohack-vigia/releases/tags/' + config.tag);
assert.equal(releaseResponse.status, 200);
const release = await releaseResponse.json();
const assetRoot = 'https://github.com/romcode15/ecohack-vigia/releases/download/' + config.tag + '/';
const metadata = await fetch(assetRoot + 'release-manifest.json'); assert.equal(metadata.status, 200);
const manifest = await metadata.json(); const verified = validateAndroidRelease(config, manifest, release, certificate);
const checksum = await fetch(assetRoot + 'SHA256SUMS'); assert.equal(checksum.status, 200);
assert.equal((await checksum.text()).trim(), verified.sha256 + '  ' + config.apk);
const apk = await fetch(verified.apkUrl, { signal: AbortSignal.timeout(180_000) }); assert.equal(apk.status, 200);
const hash = createHash('sha256'); let bytes = 0;
await pipeline(Readable.fromWeb(apk.body), new Transform({ transform(chunk, encoding, done) {
  bytes += chunk.length; hash.update(chunk); done(null, chunk);
} }), createWriteStream(folder + '/' + config.apk, { flags: 'wx' }));
assert.equal(bytes, verified.bytes); assert.equal(hash.digest('hex'), verified.sha256);
const browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(config.landingOrigin, { waitUntil: 'networkidle', timeout: 60_000 });
    const buttons = page.getByRole('link', { name: /Descargar para Android/ }); await expect(buttons).toHaveCount(2);
    for (const button of await buttons.all()) await expect(button).toHaveAttribute('href', verified.apkUrl);
    await expect(page.getByText(/Descarga Android en preparación/)).toHaveCount(0);
    const web = page.getByRole('link', { name: /Abrir versión web/ }); await expect(web).toHaveCount(2);
    for (const link of await web.all()) await expect(link).toHaveAttribute('href', config.apiOrigin);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), config.landingOrigin);
    assert.match(await page.locator('meta[name="vigia:revision"]').getAttribute('content'), /^[a-f0-9]{40}$/);
    for (const img of await page.locator('img[loading=lazy]').all()) {
      await img.scrollIntoViewIfNeeded(); await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth > 0)).toBeTruthy();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: folder + '/landing-' + width + '.png', fullPage: true });
    await web.first().click(); await expect(page).toHaveURL(new RegExp('^' + config.apiOrigin.replaceAll('.', '\\.') + '/?'));
    await page.close();
  }
} finally { await browser.close(); }
const result = { checked_at: new Date().toISOString(), landing: config.landingOrigin, web: config.apiOrigin,
  apk: verified, real_public_download: true, full_download_hash_verified: true, widths: [390, 1280],
  api_mocked: false, reports_created: 0, physical_android_acceptance: false, physical_ios_acceptance: false };
await writeFile(folder + '/result.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ ...result, evidence: folder + '/result.json' }));
