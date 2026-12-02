#!/usr/bin/env node
/**
 * Runs the executable examples that live inside skills. Each one is
 * documentation that must keep working: a skill teaches a code shape by
 * pointing at the example, so an example that stops passing is a broken
 * lesson.
 *
 * They run from the repository root and resolve their dependencies from the
 * root install (`xstate`, `zod`, `typescript` and, for the contracts
 * example, Hono and the MCP SDK, which the Notes Worker already brings), so
 * `npm ci` is all they need. Each example's own README says how to run it on
 * its own, outside the repository, with its own install.
 *
 * Add an example here when you add one to a skill. `check:skills` doesn't
 * discover them, so an example missing from this list is never run.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
const tsc = path.join(
  path.dirname(
    createRequire(import.meta.url).resolve("typescript/package.json"),
  ),
  "bin",
  "tsc",
);

/** Every example: where it lives, what to typecheck and what to run. */
const examples = [
  {
    name: "keel-backend-state: timed hold, machine and SQL",
    dir: ".agents/skills/keel-backend-state/examples",
    typecheck: true,
    scripts: ["check.ts"],
  },
  {
    name: "keel-contracts: notes contract and discovery",
    dir: ".agents/skills/keel-contracts/examples",
    typecheck: true,
    scripts: ["check.ts", "check-discovery.mjs"],
  },
  {
    name: "keel-plan-slice: decision evaluator",
    dir: ".agents/skills/keel-plan-slice/evaluator",
    typecheck: false,
    scripts: ["check.ts"],
  },
];

const problems = [];

/** Runs one command in an example's folder. Shows its output only if it fails. */
function run(example, label, args) {
  const result = spawnSync(process.execPath, args, {
    cwd: path.join(repo, example.dir),
    encoding: "utf8",
  });
  if (result.status === 0) {
    // node:test prints a summary of counts; the other checks print one line.
    const lines = `${result.stdout}${result.stderr}`.trim().split("\n");
    const counts = lines.filter((line) => /^# (tests|pass|fail) /.test(line));
    const summary = counts.length > 0 ? counts.join(", ") : lines.at(-1);
    console.log(`  ok  ${label}${summary ? `: ${summary}` : ""}`);
    return;
  }
  problems.push(`${example.name}: ${label} exited ${result.status}`);
  console.log(`  FAIL ${label}`);
  console.log(result.stdout);
  console.log(result.stderr);
}

for (const example of examples) {
  console.log(example.name);
  if (example.typecheck) {
    run(example, "typecheck", [tsc, "-p", "tsconfig.json"]);
  }
  for (const script of example.scripts) {
    run(example, script, [
      "--experimental-strip-types",
      "--disable-warning=ExperimentalWarning",
      script,
    ]);
  }
}

if (problems.length > 0) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
