/** Bound the wait for a production alias to stop serving the previous revision. */
export async function verifyDeployment(origin, revision, {
  request = fetch, pause = ms => new Promise(done => setTimeout(done, ms)),
  attempts = 20, delayMs = 1500,
} = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const response = await request(origin + '/api/v1/status', { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
    if (response.ok) {
      const status = await response.json();
      if (status.code_revision === revision) {
        if (status.channel !== 'publico' || status.runtime_target !== 'remote') throw new Error('The deployed API has an invalid public configuration.');
        for (const path of ['/', '/health']) {
          const check = await request(origin + path, { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
          if (!check.ok) throw new Error('HTTPS acceptance failed at ' + path + ': ' + check.status);
        }
        return { revision, attempts: attempt };
      }
    }
    if (attempt < attempts) await pause(delayMs);
  }
  throw new Error('The production alias did not serve the reviewed revision within the bounded verification window.');
}
