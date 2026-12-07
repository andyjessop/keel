import { defineConfig } from "vitest/config";

// Unit tests. Component tests opt into a DOM with `// @vitest-environment happy-dom`.
export default defineConfig({
  resolve: { conditions: ["@workspace/source", "import", "module", "default"] },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["src/**/*.store.test.ts"],
    environment: "node",
  },
});
