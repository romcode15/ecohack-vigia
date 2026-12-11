export function validateAndroidRelease(config, manifest, release, certificate) {
  if (release.draft || release.tag_name !== config.tag) throw new Error('The expected public release is unavailable.');
  for (const key of ['version', 'versionCode', 'package', 'tag', 'apk'])
    if (manifest[key] !== config[key]) throw new Error('Release identity mismatch: ' + key);
  if (manifest.schema_version !== 'android-release-1' || manifest.api_origin !== config.apiOrigin
    || manifest.channel !== 'publico' || manifest.debuggable !== false || manifest.bundled_javascript !== true
    || manifest.certificate_sha256 !== certificate.sha256 || !/^[0-9a-f]{64}$/.test(manifest.sha256)
    || !/^[0-9a-f]{40}$/.test(manifest.source_sha) || !Number.isInteger(manifest.min_sdk) || manifest.min_sdk < 24
    || !Number.isSafeInteger(manifest.bytes) || manifest.bytes < 1_000_000)
    throw new Error('Invalid Android release verification.');
  const expected = 'https://github.com/romcode15/ecohack-vigia/releases/download/' + config.tag + '/' + config.apk;
  const asset = release.assets.find(a => a.name === config.apk);
  if (!asset || asset.browser_download_url !== expected || asset.size !== manifest.bytes)
    throw new Error('The APK download is missing or differs from the verified artifact.');
  return { apkUrl: expected, bytes: manifest.bytes, minSdk: manifest.min_sdk, version: manifest.version,
    sourceSha: manifest.source_sha, sha256: manifest.sha256 };
}
