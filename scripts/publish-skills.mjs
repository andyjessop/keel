#!/usr/bin/env node
/**
 * Writes a copy of the skills to dist/skills with `keel-commit` set to the
 * current commit, ready to upload to a skill library. The skills' `keel:`
 * paths are then read at exactly that commit. Refuses to run with
 * uncommitted changes, because the commit wouldn't contain what is copied.
 */
import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
const git = (...args) =>
  execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();

if (git("status", "--porcelain").length > 0) {
  console.error(
    "publish-skills: commit or stash your changes first, so the published skills match a commit.",
  );
  process.exit(1);
}
const commit = git("rev-parse", "HEAD");
const out = path.join(repo, "dist", "skills");
rmSync(out, { recursive: true, force: true });
// Copies every skill's whole tree, nested folders included (such as
// keel-contracts/examples), without any dependencies installed beside them.
cpSync(path.join(repo, ".agents", "skills"), out, {
  recursive: true,
  filter: (source) => path.basename(source) !== "node_modules",
});

const rootSkill = path.join(out, "keel", "SKILL.md");
const text = readFileSync(rootSkill, "utf8");
if (!/^ {2}keel-commit: local$/m.test(text)) {
  console.error(
    "publish-skills: keel/SKILL.md must have `keel-commit: local` in its metadata.",
  );
  process.exit(1);
}
writeFileSync(
  rootSkill,
  text.replace(/^ {2}keel-commit: local$/m, `  keel-commit: "${commit}"`),
);
console.log(`publish-skills: wrote dist/skills at ${commit}.`);
