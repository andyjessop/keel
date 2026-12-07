import { defineConfig } from "vitest/config";

const conditions = ["@workspace/source", "import", "module", "default"];

// Store tests: the production store and router in Node, never a DOM.
export default defineConfig({
  // Keel's packages export their TypeScript source under the @workspace/source
  // condition. Vitest runs in Vite's SSR environment, which reads conditions
  // from ssr.resolve, so both are set: tests then need no prebuilt dist/.
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: {
    include: ["src/**/*.store.test.ts"],
    environment: "node",
    // Well above the harness's ten-second wait (DEFAULT_TIMEOUT_MS in
    // @keel/test), so a failing expectState ends with its own message.
    testTimeout: 30_000,
  },
});
