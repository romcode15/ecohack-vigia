/** Resolve public release assets before enabling a download button. */
import { readFile, appendFile, writeFile } from 'node:fs/promises';
import { validateAndroidRelease } from './lib/distribution.mjs';
const config = JSON.parse(await readFile('deploy/android/release.json', 'utf8'));
const certificate = JSON.parse(await readFile('deploy/android/release-certificate.json', 'utf8'));
const response = await fetch('https://api.github.com/repos/romcode15/ecohack-vigia/releases/tags/' + config.tag,
  { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error('The Android release is not published yet; download stays disabled.');
const release = await response.json();
const asset = release.assets.find(a => a.name === 'release-manifest.json');
const expectedManifest = 'https://github.com/romcode15/ecohack-vigia/releases/download/' + config.tag + '/release-manifest.json';
if (!asset || asset.browser_download_url !== expectedManifest || asset.size > 20_000) throw new Error('Invalid release manifest asset.');
const metadata = await fetch(expectedManifest, { signal: AbortSignal.timeout(30_000) });
if (!metadata.ok) throw new Error('Could not read the published Android manifest.');
const manifest = await metadata.json();
const verified = validateAndroidRelease(config, manifest, release, certificate);
const download = await fetch(verified.apkUrl, { method: 'HEAD', signal: AbortSignal.timeout(30_000) });
if (!download.ok) throw new Error('The real APK download does not respond.');
const android = { 24: '7.0', 25: '7.1', 26: '8.0', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16' };
const values = { PUBLIC_APK_AVAILABLE: 'true', PUBLIC_APK_SIZE: (verified.bytes / 1024 / 1024).toFixed(1) + ' MB',
  PUBLIC_ANDROID_MIN: android[verified.minSdk] ? 'Android ' + android[verified.minSdk] + ' o superior' : 'Android API ' + verified.minSdk + ' o superior',
  PUBLIC_SITE_URL: config.landingOrigin, PUBLIC_WEB_APP_URL: config.apiOrigin,
  PUBLIC_APK_SOURCE_SHA: verified.sourceSha };
if (process.env.GITHUB_ENV) await appendFile(process.env.GITHUB_ENV, Object.entries(values).map(([k, v]) => k + '=' + v).join('\n') + '\n');
else await writeFile('tmp/landing-release.env', Object.entries(values).map(([k, v]) => k + '=' + v).join('\n') + '\n');
console.log(JSON.stringify({ verified: true, ...verified }));
