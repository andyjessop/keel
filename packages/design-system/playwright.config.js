import { defineConfig } from "@playwright/test";

// The unstyled component conformance suite. One <family>.spec.js per manifest
// family runs in Chromium, Firefox and WebKit. Files run in parallel; cases in
// a file run sequentially on one file-owned page (see tests/browser/support).
const port = Number(process.env.KEEL_TEST_PORT ?? 43117);
const origin = `http://127.0.0.1:${port}`;
const output = process.env.KEEL_TEST_OUTPUT ?? "test-results/browser";

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "*.spec.js",
  fullyParallel: false,
  workers: Number(process.env.KEEL_BROWSER_WORKERS ?? 5),
  retries: 0,
  forbidOnly: true,
  timeout: 20_000,
  expect: { timeout: 3_000 },
  outputDir: `${output}/artifacts`,
  reporter: [
    ["list"],
    ["json", { outputFile: `${output}/report.json` }],
    ["html", { open: "never", outputFolder: `${output}/html` }],
  ],
  use: {
    baseURL: origin,
    contextOptions: {
      viewport: { width: 1280, height: 800 },
      locale: "en-GB",
      timezoneId: "UTC",
      reducedMotion: "reduce",
      serviceWorkers: "block",
    },
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "node tests/browser/support/serve.js",
    url: `${origin}/harness.html`,
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
