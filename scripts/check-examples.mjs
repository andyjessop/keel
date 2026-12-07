#!/usr/bin/env node
/**
 * Runs the recipes: small, complete pieces of code that skills point at and
 * that no app contains. A recipe that stops passing is a broken lesson.
 *
 * Every folder in `recipes/` is run, so a new recipe needs no entry here. Each
 * one has a `check.ts`; a `tsconfig.json` is typechecked first, and a
 * `check-discovery.mjs` is run after. They resolve their dependencies from the
 * root install, so `npm ci` is all they need.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
const root = path.join(repo, "recipes");
const tsc = path.join(
  path.dirname(
    createRequire(import.meta.url).resolve("typescript/package.json"),
  ),
  "bin",
  "tsc",
);

const recipes = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const problems = [];

/** Runs one command in a recipe's folder. Shows its output only if it fails. */
function run(recipe, label, args) {
  const result = spawnSync(process.execPath, args, {
    cwd: path.join(root, recipe),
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
  problems.push(`recipes/${recipe}: ${label} exited ${result.status}`);
  console.log(`  FAIL ${label}`);
  console.log(result.stdout);
  console.log(result.stderr);
}

const strip = [
  "--experimental-strip-types",
  "--disable-warning=ExperimentalWarning",
];

for (const recipe of recipes) {
  console.log(`recipes/${recipe}`);
  const has = (file) => existsSync(path.join(root, recipe, file));
  if (!has("check.ts")) {
    problems.push(`recipes/${recipe}: has no check.ts`);
    continue;
  }
  if (has("tsconfig.json")) {
    run(recipe, "typecheck", [tsc, "-p", "tsconfig.json"]);
  }
  run(recipe, "check.ts", [...strip, "check.ts"]);
  if (has("check-discovery.mjs")) {
    run(recipe, "check-discovery.mjs", [...strip, "check-discovery.mjs"]);
  }
}

if (recipes.length === 0) {
  problems.push("recipes/ holds no recipe");
}
if (problems.length > 0) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
