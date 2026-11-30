import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.KEEL_TEST_PORT ?? 43117);
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './specs',
  testMatch: '**/*.spec.js',
  fullyParallel: false,
  workers: Number(process.env.KEEL_BROWSER_WORKERS ?? 5),
  retries: 0,
  forbidOnly: true,
  timeout: 15_000,
  expect: { timeout: 3_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: origin,
    contextOptions: {
      viewport: { width: 1280, height: 800 },
      locale: 'en-GB',
      timezoneId: 'UTC',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    },
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'node testing/serve.js',
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    url: `${origin}/testing/harness.html`,
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
