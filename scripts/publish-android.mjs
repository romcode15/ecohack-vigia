/** Publish a previously signed artifact; no rebuild or private signing key is needed. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
const config = JSON.parse(await readFile('deploy/android/release.json', 'utf8'));
const cert = JSON.parse(await readFile('deploy/android/release-certificate.json', 'utf8'));
const m = JSON.parse(await readFile('tmp/android-release/release-manifest.json', 'utf8'));
const repo = process.env.GITHUB_REPOSITORY;
if (repo !== 'romcode15/ecohack-vigia' || !/^\d+$/.test(process.env.BUILD_RUN_ID || '')) throw new Error('Unexpected source repository/run.');
const gh = args => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const api = path => JSON.parse(gh(['api', 'repos/' + repo + path]));
for (const key of ['version', 'versionCode', 'package', 'tag', 'apk']) assert.equal(m[key], config[key]);
assert.equal(m.source_sha, process.env.VIGIA_RELEASE_SHA); assert.match(m.source_sha, /^[a-f0-9]{40}$/);
assert.equal(m.certificate_sha256, cert.sha256); assert.equal(m.api_origin, config.apiOrigin);
assert.equal(m.channel, 'publico'); assert.equal(m.debuggable, false); assert.equal(m.bundled_javascript, true);
const run = api('/actions/runs/' + process.env.BUILD_RUN_ID);
assert.equal(run.name, 'Compilar y publicar Android'); assert.equal(run.repository.full_name, repo);
const jobs = api('/actions/runs/' + process.env.BUILD_RUN_ID + '/jobs?filter=all&per_page=100');
assert.ok(jobs.jobs.some(j => j.name === 'build' && j.conclusion === 'success'));
const ci = api('/actions/workflows/dataset.yml/runs?head_sha=' + m.source_sha + '&per_page=30');
assert.ok(ci.workflow_runs.some(r => r.conclusion === 'success'));
// An owner creates this lightweight tag after review. GITHUB_TOKEN cannot be
// granted Workflows:write for tagging revisions whose workflow files differ.
const tag = api('/git/ref/tags/' + config.tag);
assert.equal(tag.object.type, 'commit'); assert.equal(tag.object.sha, m.source_sha);
const bytes = await readFile('tmp/android-release/' + config.apk);
assert.equal(bytes.length, m.bytes); assert.equal(createHash('sha256').update(bytes).digest('hex'), m.sha256);
assert.equal((await readFile('tmp/android-release/SHA256SUMS', 'utf8')).trim(), m.sha256 + '  ' + config.apk);
let exists = false;
try { gh(['release', 'view', config.tag, '--repo', repo]); exists = true; } catch { /* Create only when absent. */ }
if (exists) throw new Error('Published releases are immutable; select a new version.');
const notes = 'Android firmado, con JavaScript incluido y API HTTPS pública.\n\n'
  + 'Prevención delimitada al Damas y gestión provincial de reportes. Avisos dentro de la app; push pendiente. '
  + 'El paquete se verificó con apksigner/aapt y conserva el certificado del proyecto. '
  + 'No acredita todavía instalación física ni exactitud predictiva.\n\nCódigo: ' + m.source_sha + '\n';
await writeFile('tmp/android-release/notes.md', notes);
// Omit target_commitish: the existing tag is checked above and never moved.
// This avoids requesting workflow-write privileges for the Actions token.
execFileSync('gh', ['release', 'create', config.tag, 'tmp/android-release/' + config.apk,
  'tmp/android-release/SHA256SUMS', 'tmp/android-release/release-manifest.json', '--repo', repo,
  '--verify-tag', '--title', 'Vigía ' + config.tag + ' para Android', '--notes-file', 'tmp/android-release/notes.md'], { stdio: 'inherit' });
console.log(JSON.stringify({ published: true, tag: config.tag, source_sha: m.source_sha, certificate_sha256: cert.sha256 }));
