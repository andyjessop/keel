// Run the component suite one engine at a time (Chromium, then Firefox, then
// WebKit), each with the configured worker pool, writing each engine's report
// to <output>/<engine>/. Running engines concurrently made WebKit lose
// synthesised pointer input (decision D-048); running them in sequence keeps
// every engine's input reliable. Every engine runs even if an earlier one
// fails; the exit status is non-zero if any engine failed. Extra arguments are
// passed to Playwright (for example a spec path).
import { spawnSync } from "node:child_process";

const output = process.env.KEEL_TEST_OUTPUT ?? "test-results/browser";
const engines = (process.env.KEEL_BROWSER_PROJECTS ?? "chromium,firefox,webkit").split(",");
const extra = process.argv.slice(2);
let failed = false;
for (const engine of engines) {
  process.stdout.write(`\n== ${engine} ==\n`);
  const result = spawnSync("npx", ["playwright", "test", "-c", "playwright.config.js", `--project=${engine}`, ...extra], {
    stdio: "inherit",
    env: { ...process.env, KEEL_TEST_OUTPUT: `${output}/${engine}` },
  });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
