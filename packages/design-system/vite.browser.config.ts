import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

/**
 * Plain browser build of the DOM-only component graph for the Playwright
 * conformance suite and the registration smoke test. No React plugin, no CSS.
 * Every element and behaviour entry is built together, so shared runtime
 * modules have one identity in the page.
 */
const root = fileURLToPath(new URL(".", import.meta.url));
const nonEntries = new Set(["base.ts", "lifecycle.ts", "register.ts"]);

function entries(): Record<string, string> {
  const input: Record<string, string> = {};
  // Test-support entries: every module in src/testing (not exported by the package).
  for (const file of readdirSync(`${root}src/testing`)) {
    if (file.endsWith(".ts")) input[`testing/${file.slice(0, -3)}`] = `${root}src/testing/${file}`;
  }
  for (const file of readdirSync(`${root}src/elements`)) {
    if (file.endsWith(".ts") && !nonEntries.has(file)) {
      input[`elements/${file.slice(0, -3)}`] = `${root}src/elements/${file}`;
    }
  }
  for (const name of readdirSync(`${root}src/behaviours`)) {
    const index = `${root}src/behaviours/${name}/index.ts`;
    if (existsSync(index)) input[`behaviours/${name}`] = index;
  }
  return input;
}

const forbidden =
  /(^|[\\/])node_modules[\\/](react|react-dom|react-aria|react-aria-components|react-stately|@react-aria|@react-stately|@react-types|react-redux|redux|@reduxjs)([\\/]|$)/;

/** Fails the build when the DOM-only graph reaches React, Redux or any stylesheet. */
export function importBoundary(): Plugin {
  return {
    name: "keel-dom-import-boundary",
    enforce: "pre",
    load(id) {
      const path = id.split("?")[0] ?? id;
      if (forbidden.test(path)) this.error(`DOM-only graph imports a forbidden framework module: ${path}`);
      if (/\.(css|scss|sass|less)$/.test(path)) this.error(`DOM-only graph imports a stylesheet: ${path}`);
      return null;
    },
    generateBundle(_options, bundle) {
      for (const name of Object.keys(bundle)) {
        if (name.endsWith(".css")) this.error(`DOM-only build emitted a stylesheet: ${name}`);
      }
    },
  };
}

export default defineConfig({
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  plugins: [importBoundary()],
  build: {
    outDir: `${root}tests/browser/build`,
    emptyOutDir: true,
    target: "es2022",
    minify: false,
    sourcemap: true,
    modulePreload: false,
    copyPublicDir: false,
    rollupOptions: {
      input: entries(),
      preserveEntrySignatures: "strict",
      output: {
        format: "es",
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
});
