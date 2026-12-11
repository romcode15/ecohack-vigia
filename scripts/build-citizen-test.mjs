// Isolated PUBLIC test bundle. Does not change .env.local or a deployment configuration.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { mobileSourceHash } from './mobile-source-hash.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
function run(args, cwd, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error('Build failed: ' + code)));
  });
}
await run(['scripts/sync-mobile-assets.mjs'], root, { ...process.env, EXPO_PUBLIC_VIGIA_CHANNEL: 'publico' });
await run(['node_modules/expo/bin/cli', 'export', '--platform', 'web', '--output-dir', 'dist-citizen-test', '--max-workers', '1'],
  fileURLToPath(new URL('../apps/mobile', import.meta.url)), { ...process.env,
    EXPO_OFFLINE: '1', EXPO_PUBLIC_VIGIA_CHANNEL: 'publico', EXPO_PUBLIC_VIGIA_PUBLIC_MODE: 'true',
    EXPO_PUBLIC_VIGIA_DATA_MODE: 'api', EXPO_PUBLIC_VIGIA_API_URL: 'http://127.0.0.1:18782',
  });
await writeFile(new URL('../apps/mobile/dist-citizen-test/vigia-build.json', import.meta.url), JSON.stringify({
  schema_version: 'citizen-test-build-1', source_sha256: await mobileSourceHash(root),
  api_url: 'http://127.0.0.1:18782', channel: 'publico', built_at: new Date().toISOString(),
}, null, 2) + '\n');
