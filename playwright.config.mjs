import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser', fullyParallel: false, workers: 1,
  timeout: 45_000, retries: 0,
  outputDir: 'tmp/citizen-browser',
  reporter: [['list'], ['json', { outputFile: 'tmp/citizen-browser-results.json' }]],
  use: { baseURL: 'http://127.0.0.1:18781', viewport: { width: 390, height: 844 },
    channel: process.env.CI ? undefined : 'msedge', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'node scripts/citizen-web-server.mjs', url: 'http://127.0.0.1:18781', reuseExistingServer: false },
});
