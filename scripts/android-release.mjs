/** Build inputs and signed APK verification. No owner/API secrets are required. */
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
const config = JSON.parse(await readFile('deploy/android/release.json', 'utf8'));
const app = JSON.parse(await readFile('apps/mobile/app.json', 'utf8')).expo;
if (app.version !== config.version || app.android.package !== config.package || app.android.versionCode !== config.versionCode)
  throw new Error('Android identity/version differ from the reviewed release manifest.');
const command = process.argv[2];
function run(bin, args, options = {}) {
  return new Promise((done, reject) => {
    const child = spawn(bin, args, { windowsHide: true, ...options });
    child.on('error', () => reject(new Error('Android tool could not start.')));
    child.on('exit', code => code === 0 ? done() : reject(new Error('Android tool failed: ' + code)));
  });
}
if (command === 'prepare') {
  const env = { ...process.env, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_VIGIA_CHANNEL: 'publico',
    EXPO_PUBLIC_VIGIA_PUBLIC_MODE: 'true', EXPO_PUBLIC_VIGIA_DATA_MODE: 'api', EXPO_PUBLIC_VIGIA_API_URL: config.apiOrigin };
  await run(process.execPath, ['scripts/sync-mobile-assets.mjs'], { env, stdio: 'inherit' });
  await run(process.execPath, ['node_modules/expo/bin/cli', 'prebuild', '--platform', 'android', '--no-install', '--clean'],
    { cwd: resolve('apps/mobile'), env, stdio: 'inherit' });
} else if (command === 'sign') {
  const revision = process.env.VIGIA_RELEASE_SHA;
  if (!/^[0-9a-f]{40}$/.test(revision || '')) throw new Error('A reviewed source SHA is required.');
  for (const key of ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'])
    if (!process.env[key]) throw new Error('Missing Android signing configuration: ' + key);
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!sdk || !process.env.RUNNER_TEMP) throw new Error('Use the Android CI runner.');
  const versions = (await readdir(resolve(sdk, 'build-tools'))).filter(x => /^\d+\.\d+\.\d+$/.test(x))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  if (!versions.length) throw new Error('Android build-tools are missing.');
  const tool = name => resolve(sdk, 'build-tools', versions[0], name);
  const out = resolve('tmp/android-release'); await mkdir(out, { recursive: true });
  const keyfile = resolve(process.env.RUNNER_TEMP, 'vigia-release-signing.p12');
  await writeFile(keyfile, Buffer.from(process.env.ANDROID_KEYSTORE_BASE64, 'base64'), { mode: 0o600 });
  const capture = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  try {
    const source = resolve('apps/mobile/android/app/build/outputs/apk/release/app-release.apk');
    if (!existsSync(source)) throw new Error('Gradle did not produce the release APK.');
    const aligned = resolve(process.env.RUNNER_TEMP, 'vigia-aligned.apk');
    capture(tool('zipalign'), ['-f', '-p', '4', source, aligned]);
    const apk = resolve(out, config.apk);
    capture(tool('apksigner'), ['sign', '--ks', keyfile, '--ks-key-alias', process.env.ANDROID_KEY_ALIAS,
      '--ks-pass', 'env:ANDROID_KEYSTORE_PASSWORD', '--key-pass', 'env:ANDROID_KEY_PASSWORD', '--out', apk, aligned]);
    const verification = capture(tool('apksigner'), ['verify', '--verbose', '--print-certs', apk]);
    const fingerprint = verification.match(/certificate SHA-256 digest:\s*([a-f0-9:]+)/i)?.[1].replaceAll(':', '').toLowerCase();
    const expected = JSON.parse(await readFile('deploy/android/release-certificate.json', 'utf8')).sha256;
    if (fingerprint !== expected) throw new Error('APK certificate does not match the retained release identity.');
    const badging = capture(tool('aapt'), ['dump', 'badging', apk]);
    if (!badging.includes("name='" + config.package + "'") || !badging.includes("versionCode='" + config.versionCode + "'")
      || !badging.includes("versionName='" + config.version + "'") || /application-debuggable/.test(badging))
      throw new Error('Unexpected or debuggable Android package.');
    const minSdk = Number(badging.match(/sdkVersion:'(\d+)'/)?.[1]);
    if (!Number.isInteger(minSdk) || minSdk < 24) throw new Error('Invalid minimum Android SDK.');
    const bundle = execFileSync('unzip', ['-p', apk, 'assets/index.android.bundle'], { maxBuffer: 80 * 1024 * 1024 });
    if (bundle.length < 10_000 || !bundle.includes(Buffer.from(config.apiOrigin))) throw new Error('Offline JS bundle or public API origin missing.');
    for (const key of ['ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_PASSWORD'])
      if (bundle.includes(Buffer.from(process.env[key]))) throw new Error('Private signing value in JS bundle.');
    if (/github_pat_[A-Za-z0-9_]{40,}|sb_secret_[A-Za-z0-9_-]{15,}/.test(bundle.toString('utf8')))
      throw new Error('Credential-like content in APK.');
    for (const hazard of ['flood', 'landslide']) for (const horizon of [6, 24]) {
      const fixture = JSON.parse(await readFile(`fixtures/risk-cells/${hazard}-${horizon}h.demo.geojson`, 'utf8'));
      if (bundle.includes(Buffer.from(fixture.metadata.run_id))) throw new Error('Canonical synthetic dataset in public APK.');
    }
    const bytes = await readFile(apk), sha256 = createHash('sha256').update(bytes).digest('hex');
    const manifest = { schema_version: 'android-release-1', version: config.version, versionCode: config.versionCode,
      package: config.package, tag: config.tag, apk: config.apk, source_sha: revision, api_origin: config.apiOrigin,
      min_sdk: minSdk, bytes: bytes.length, sha256, certificate_sha256: fingerprint, debuggable: false,
      bundled_javascript: true, channel: 'publico', push_enabled: false,
      architectures: (badging.match(/native-code: (.*)/)?.[1] || '').replaceAll("'", '').split(' ').filter(Boolean) };
    await writeFile(resolve(out, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    await writeFile(resolve(out, 'SHA256SUMS'), sha256 + '  ' + config.apk + '\n');
    console.log(JSON.stringify(manifest));
  } finally { await rm(keyfile, { force: true }); }
} else throw new Error('Use prepare or sign.');
