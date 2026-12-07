import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Component specs live beside the package they test, and the state-conflict
// audit lives at the repository root, so the globs reach outside this app.
export default defineConfig({
  plugins: [react()],
  test: {
    include: [
      "../../packages/ds/src/**/*.spec.{ts,tsx}",
      "../../docs/audits/state-conflicts/behaviour.spec.tsx",
    ],
    globals: true,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
    },
  },
});
