import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    conditions: ["@workspace/source", "import", "module", "node", "default"],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Integration tests start a real local D1 through workerd.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
