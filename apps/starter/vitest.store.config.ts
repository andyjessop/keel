import { defineConfig } from "vitest/config";

// Store tests: the production store and router in Node, never a DOM.
export default defineConfig({
  resolve: { conditions: ["@workspace/source", "import", "module", "default"] },
  test: { include: ["src/**/*.store.test.ts"], environment: "node" },
});
