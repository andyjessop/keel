// Component suite completeness gate. Run after Playwright has written its JSON
// report. Fails when:
// - a spec file is not a manifest family (foundation.spec.js excepted),
// - an integrated family has no spec file, or (with --complete) any family lacks one,
// - a spec uses skip, fixme, fail, only, serial mode, waitForTimeout or force: true,
// - the report contains skipped, flaky or failed tests, or no tests,
// - a requirement of an integrated family has no passing case in every required project.
// Writes test-results/browser/requirements-report.json.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "../..");
const complete = process.argv.includes("--complete");
const output = process.env.KEEL_TEST_OUTPUT ?? "test-results/browser";
const manifest = JSON.parse(readFileSync(join(repo, "docs/component-kit/component-manifest.json"), "utf8"));
const status = JSON.parse(readFileSync(join(root, "docs/implementation/status.json"), "utf8"));
const ledger = JSON.parse(readFileSync(join(root, "docs/implementation/requirements.json"), "utf8"));
const families = new Set(manifest.families.map((family) => family.id));
const projects = manifest.requiredBrowserProjects;
const problems = [];

const specDir = join(root, "tests/browser");
const specs = readdirSync(specDir).filter((file) => file.endsWith(".spec.js"));
for (const file of specs) {
  const id = file.slice(0, -".spec.js".length);
  if (id !== "foundation" && !families.has(id)) problems.push(`${file} is not a manifest family`);
  const source = readFileSync(join(specDir, file), "utf8");
  const banned = [
    [/\btest\.(skip|fixme|fail|only)\s*\(/, "skip/fixme/fail/only"],
    [/\.describe\.(skip|fixme|only|serial)\b/, "describe skip/fixme/only/serial"],
    [/mode:\s*["']serial["']/, "serial mode"],
    [/waitForTimeout\s*\(/, "waitForTimeout"],
    [/force:\s*true/, "force: true"],
  ];
  for (const [pattern, name] of banned) if (pattern.test(source)) problems.push(`${file} uses ${name}`);
}

const integrated = Object.entries(status.families)
  .filter(([, entry]) => ["integrated", "verified"].includes(entry.state))
  .map(([id]) => id);
const required = complete ? [...families] : integrated;
for (const id of required) if (!existsSync(join(specDir, `${id}.spec.js`))) problems.push(`${id} has no spec file`);

// Reports: one per engine under <output>/<engine>/report.json (sequential runner),
// or a single <output>/report.json from a direct Playwright run.
const reportPaths = [join(root, output, "report.json"), ...projects.map((p) => join(root, output, p, "report.json"))].filter((p) => existsSync(p));
if (!reportPaths.length) {
  problems.push(`missing Playwright report under ${join(root, output)}`);
} else {
  const report = { suites: reportPaths.flatMap((p) => JSON.parse(readFileSync(p, "utf8")).suites ?? []) };
  const results = [];
  const walk = (suite, file) => {
    const here = suite.file ?? file;
    for (const spec of suite.specs ?? []) {
      for (const run of spec.tests ?? []) {
        const last = run.results?.at(-1);
        results.push({ file: here, title: spec.title, project: run.projectName, status: run.status, outcome: last?.status });
      }
    }
    for (const child of suite.suites ?? []) walk(child, here);
  };
  for (const suite of report.suites ?? []) walk(suite, suite.file);
  if (!results.length) problems.push("the browser suite ran no tests");
  for (const result of results) {
    if (result.status !== "expected") problems.push(`${result.file} [${result.project}] ${result.title}: ${result.status}`);
  }
  const requirementReport = {};
  for (const id of required) {
    const file = `${id}.spec.js`;
    const ids = ledger.requirements.filter((r) => r.familyId === id).map((r) => r.id);
    const cases = results.filter((r) => r.file.endsWith(file));
    const contractIds = new Set(
      cases.map((r) => r.title.match(/^([A-Z][A-Z-]*-\d{3})\b/)?.[1]).filter(Boolean),
    );
    const all = [...new Set([...ids, ...contractIds])];
    requirementReport[id] = {};
    for (const requirement of all) {
      const matching = cases.filter((r) => r.title.startsWith(`${requirement} `));
      const perProject = Object.fromEntries(
        projects.map((project) => {
          const runs = matching.filter((r) => r.project === project);
          return [project, runs.length > 0 && runs.every((r) => r.status === "expected") ? "passed" : runs.length ? "failed" : "missing"];
        }),
      );
      requirementReport[id][requirement] = { cases: [...new Set(matching.map((r) => r.title))], ...perProject };
      for (const [project, outcome] of Object.entries(perProject)) {
        if (outcome !== "passed") problems.push(`${requirement} ${outcome} in ${project}`);
      }
    }
  }
  writeFileSync(join(root, output, "requirements-report.json"), JSON.stringify(requirementReport, null, 2));
}

if (problems.length) {
  process.stderr.write(`Component suite gate failed:\n${problems.map((p) => `  - ${p}`).join("\n")}\n`);
  process.exit(1);
}
process.stdout.write(`Component suite gate passed for ${required.length} families (${specs.length} spec files).\n`);
