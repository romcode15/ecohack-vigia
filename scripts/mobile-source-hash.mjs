import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';

/** A cached acceptance bundle is reusable only for the same app sources and build script. */
export async function mobileSourceHash(root) {
  const files = [];
  async function walk(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = resolve(folder, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) files.push(path);
      else throw new Error('Acceptance sources must not contain links.');
    }
  }
  for (const name of ['app', 'src', 'assets']) await walk(resolve(root, 'apps/mobile', name));
  for (const name of ['package.json', 'package-lock.json', 'app.json']) files.push(resolve(root, 'apps/mobile', name));
  for (const name of ['build-citizen-test.mjs', 'sync-mobile-assets.mjs', 'generate-map-pages.mjs', 'mobile-source-hash.mjs']) files.push(resolve(root, 'scripts', name));
  const hash = createHash('sha256');
  for (const path of files.sort()) { hash.update(relative(root, path).split(sep).join('/')); hash.update(await readFile(path)); }
  return hash.digest('hex');
}
