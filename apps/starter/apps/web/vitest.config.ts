import { defineConfig } from "vitest/config";

const conditions = ["@workspace/source", "import", "module", "default"];

// Unit tests. Component tests opt into a DOM with `// @vitest-environment happy-dom`.
export default defineConfig({
  // Keel's packages export their TypeScript source under the @workspace/source
  // condition. Vitest runs in Vite's SSR environment, which reads conditions
  // from ssr.resolve, so both are set: tests then need no prebuilt dist/.
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["src/**/*.store.test.ts"],
    environment: "node",
  },
});
