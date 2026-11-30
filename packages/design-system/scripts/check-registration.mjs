// Production registration smoke test.
//
// For every element entry exported by the package, bundle a consumer that only
// side-effect imports `@keel/design-system/elements/<name>` in production mode
// with minification and tree-shaking. The bundle must keep the registration
// (package `sideEffects` metadata), must not reach React, Redux or a stylesheet,
// and is written to tests/browser/build/consumers/<name>.js so the foundation
// spec can load it and observe the definition in a real browser.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { importBoundary } from "../vite.browser.config.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const elements = Object.keys(manifest.exports)
  .filter((key) => key.startsWith("./elements/"))
  .map((key) => key.slice("./elements/".length));
const out = join(root, "tests/browser/build/consumers");
const scratch = join(root, "tests/browser/build/consumer-src");
mkdirSync(out, { recursive: true });
mkdirSync(scratch, { recursive: true });

const results = [];
for (const name of elements) {
  const entry = join(scratch, `${name}.js`);
  writeFileSync(entry, `import "@keel/design-system/elements/${name}";\n`);
  const output = await build({
    configFile: false,
    logLevel: "error",
    root,
    plugins: [importBoundary()],
    resolve: { conditions: ["@workspace/source", "import", "module", "default"] },
    build: {
      write: false,
      minify: true,
      target: "es2022",
      modulePreload: false,
      rollupOptions: { input: entry, output: { format: "es", entryFileNames: `${name}.js` } },
    },
  });
  const chunk = [output].flat()[0].output.find((item) => item.type === "chunk" && item.isEntry);
  const kept = chunk.code.includes("customElements");
  writeFileSync(join(out, `${name}.js`), chunk.code);
  results.push({ name, bytes: chunk.code.length, kept });
}
const missing = results.filter((result) => !result.kept);
for (const result of results) process.stdout.write(`${result.kept ? "ok  " : "FAIL"} elements/${result.name} ${result.bytes} bytes\n`);
writeFileSync(join(out, "index.json"), JSON.stringify(results, null, 2));
if (missing.length) {
  process.stderr.write(`Registration was removed by tree-shaking for: ${missing.map((m) => m.name).join(", ")}\n`);
  process.exit(1);
}
