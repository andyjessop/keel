import { defineConfig } from "@playwright/test";

const isolatedPort = process.env.KEEL_PLAYWRIGHT_PORT;
const port = Number(isolatedPort ?? 5186);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError("Invalid Playwright server port");
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  // Keep failure evidence where CI uploads it (apps/ds-catalogue/test-results).
  use: {
    baseURL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !isolatedPort && !process.env.CI,
  },
});
