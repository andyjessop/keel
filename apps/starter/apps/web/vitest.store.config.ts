import { defineConfig } from "vitest/config";

// Store tests: the production store and router in Node, never a DOM.
export default defineConfig({
  resolve: { conditions: ["@workspace/source", "import", "module", "default"] },
  test: {
    include: ["src/**/*.store.test.ts"],
    environment: "node",
    // Well above the harness's ten-second wait (DEFAULT_TIMEOUT_MS in
    // @keel/test), so a failing expectState ends with its own message.
    testTimeout: 30_000,
  },
});
