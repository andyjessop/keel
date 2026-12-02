import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Run from apps/ds-catalogue (`npm run test:audit -w @keel/ds-catalogue`) or
// from the repository root: the root is set here so the spec path resolves
// the same way either way.
export default defineConfig({
  root: fileURLToPath(new URL("../../..", import.meta.url)),
  plugins: [react()],
  test: {
    include: ["docs/audits/state-conflicts/behaviour.spec.tsx"],
    globals: true,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [
        { browser: "chromium" },
        { browser: "firefox" },
        { browser: "webkit" },
      ],
    },
  },
});
