#!/usr/bin/env node
/**
 * Checks the Keel skills against this checkout:
 *
 *   node scripts/check-skill-paths.mjs <skills folder>
 *
 * The skills live in a skill library, not in this repository, so the folder
 * can be anywhere: a library clone, or edited skills unpacked before they are
 * written back. It holds one folder per skill; only `keel` and `keel-*` are
 * read. The checks are frontmatter, references between skills, files within a
 * skill, every `keel:` path existing in this checkout, rule numbers K-01 to
 * K-27 defined once, and every skill being reachable from `keel`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEEL_SKILL = /^keel(-|$)/;
const RULES = Array.from(
  { length: 27 },
  (_, index) => `K-${String(index + 1).padStart(2, "0")}`,
);

const args = process.argv.slice(2);
if (args.length !== 1) {
  console.error("usage: node scripts/check-skill-paths.mjs <skills folder>");
  process.exit(2);
}
// `npm run` moves to the repository root; a relative folder means relative to
// where the command was typed.
// biome-ignore lint/style/noProcessEnv: npm sets INIT_CWD to that directory.
const root = path.resolve(process.env.INIT_CWD ?? process.cwd(), args[0]);
if (!existsSync(path.join(root, "keel", "SKILL.md"))) {
  console.error(`check-skill-paths: ${root} has no keel/SKILL.md`);
  process.exit(2);
}

const problems = [];
const fail = (message) => problems.push(message);

/**
 * Every text file under a skill, as paths relative to the skill folder, in
 * nested folders too. Dependencies and generated lockfiles are not
 * documentation, so they are skipped.
 */
function listFiles(dir, prefix = "") {
  const found = [];
  for (const entry of readdirSync(path.join(dir, prefix), {
    withFileTypes: true,
  })) {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") {
        found.push(...listFiles(dir, relative));
      }
    } else if (entry.isFile() && entry.name !== "package-lock.json") {
      found.push(relative);
    }
  }
  return found.sort();
}

function checkFrontmatter(skill, skillMd) {
  const front = /^---\n([\s\S]*?)\n---\n/.exec(skillMd)?.[1] ?? "";
  const name = /^name: (.*)$/m.exec(front)?.[1]?.trim();
  const description = /^description: (.*)$/m.exec(front)?.[1]?.trim() ?? "";
  if (name !== skill) {
    fail(`${skill}: frontmatter name "${name}" must equal the folder name`);
  }
  if (!NAME.test(skill) || skill.length > 64) {
    fail(
      `${skill}: name must be 1 to 64 lowercase letters, digits and single hyphens`,
    );
  }
  if (description.length === 0) {
    fail(`${skill}: has no description`);
  }
  if (description.length > 1024) {
    fail(
      `${skill}: description is ${description.length} characters; the limit is 1024`,
    );
  }
  if (
    skill !== "keel" &&
    !skillMd.includes("../keel/SKILL.md") &&
    !skillMd.includes("skill://global/keel/SKILL.md")
  ) {
    fail(`${skill}: doesn't point to the keel skill`);
  }
}

/** References to other skills, written `../name/file.md` or `skill://global/name/file`. */
function checkSkillReferences(skill, file, text, edges) {
  const relative = text.matchAll(/\.\.\/([a-z0-9-]+)\/([A-Za-z0-9._-]+\.md)/g);
  for (const [, target, ref] of relative) {
    if (!existsSync(path.join(root, target, ref))) {
      fail(`${skill}/${file}: broken reference ../${target}/${ref}`);
    }
    if (target === skill) {
      fail(`${skill}/${file}: refers to its own skill with ../ (${ref})`);
    }
    edges.add(target);
  }
  const addressed = text.matchAll(
    /skill:\/\/global\/(keel[a-z0-9-]*)\/([A-Za-z0-9._/-]*[A-Za-z0-9_-])/g,
  );
  for (const [, target, ref] of addressed) {
    if (!existsSync(path.join(root, target, ref))) {
      fail(
        `${skill}/${file}: broken reference skill://global/${target}/${ref}`,
      );
    }
    edges.add(target);
  }
}

function checkFilesWithin(skill, file, text) {
  const dir = path.join(root, skill);
  // A backticked file name is relative to the skill folder, or to the folder
  // the file itself is in when the file is nested.
  const here = path.dirname(file);
  for (const [, ref] of text.matchAll(/(?<![/\w.:-])`([a-z0-9-]+\.md)`/g)) {
    if (
      ref !== "SKILL.md" &&
      !existsSync(path.join(dir, ref)) &&
      !existsSync(path.join(dir, here, ref))
    ) {
      fail(`${skill}/${file}: broken in-skill reference ${ref}`);
    }
  }
  // A Markdown link to a relative path must resolve from the file.
  for (const [, ref] of text.matchAll(/\]\(([^)\s#]+)(?:#[^)\s]*)?\)/g)) {
    if (
      !/^[a-z][a-z0-9+.-]*:/i.test(ref) &&
      !existsSync(path.resolve(dir, here, ref))
    ) {
      fail(`${skill}/${file}: broken link ${ref}`);
    }
  }
}

function checkKeelPaths(skill, file, text) {
  // A URN such as `urn:keel:notes` is not a path into this repository.
  for (const [, ref] of text.matchAll(
    /(?<!urn:)keel:([A-Za-z0-9._/-]*[A-Za-z0-9_/-])/g,
  )) {
    if (!existsSync(path.join(repo, ref))) {
      fail(`${skill}/${file}: keel:${ref} doesn't exist in this repository`);
    }
  }
}

function checkCitedRules(skill, file, text) {
  for (const [rule] of text.matchAll(/K-\d{2}/g)) {
    if (!RULES.includes(rule)) {
      fail(`${skill}/${file}: cites ${rule}, which isn't one of K-01 to K-27`);
    }
  }
}

/** A file nobody names is a file an agent never opens. */
function checkFilesNamed(skill, files, skillMd) {
  for (const file of files.filter((f) => f !== "SKILL.md")) {
    // A nested file belongs to the folder it sits in, which SKILL.md names as
    // `folder/`; a top-level file is named by itself.
    const [folder] = file.split("/");
    const nested = file.includes("/");
    const named = nested
      ? skillMd.includes(`\`${folder}/`)
      : skillMd.includes(`\`${file}\``) ||
        skillMd.includes(`/${skill}/${file}`);
    if (!named) {
      fail(
        nested
          ? `${skill}: ${file} is in ${folder}/, which SKILL.md doesn't name as \`${folder}/\``
          : `${skill}: ${file} isn't referenced from SKILL.md`,
      );
    }
  }
}

const skills = readdirSync(root)
  .filter(
    (name) =>
      KEEL_SKILL.test(name) && statSync(path.join(root, name)).isDirectory(),
  )
  .sort();
const edges = new Map();

for (const skill of skills) {
  const dir = path.join(root, skill);
  if (!existsSync(path.join(dir, "SKILL.md"))) {
    fail(`${skill}: has no SKILL.md`);
    continue;
  }
  const skillMd = readFileSync(path.join(dir, "SKILL.md"), "utf8");
  const files = listFiles(dir);
  checkFrontmatter(skill, skillMd);
  edges.set(skill, new Set());
  for (const file of files) {
    const text = readFileSync(path.join(dir, file), "utf8");
    checkSkillReferences(skill, file, text, edges.get(skill));
    checkFilesWithin(skill, file, text);
    checkKeelPaths(skill, file, text);
    checkCitedRules(skill, file, text);
  }
  checkFilesNamed(skill, files, skillMd);
}

// The rules are defined in the root skill; other skills restate and cite them.
const definitions = [
  ...readFileSync(path.join(root, "keel", "SKILL.md"), "utf8").matchAll(
    /\*\*(K-\d{2})\*\*/g,
  ),
].map((match) => match[1]);
for (const rule of RULES) {
  const count = definitions.filter((defined) => defined === rule).length;
  if (count !== 1) {
    fail(`keel/SKILL.md: ${rule} is defined ${count} times; it must be once`);
  }
}

const seen = new Set(["keel"]);
const queue = ["keel"];
while (queue.length > 0) {
  for (const next of edges.get(queue.shift()) ?? []) {
    if (!seen.has(next)) {
      seen.add(next);
      queue.push(next);
    }
  }
}
for (const skill of skills) {
  if (!seen.has(skill)) {
    fail(`${skill}: isn't reachable from keel`);
  }
}

for (const problem of problems) {
  console.error(problem);
}
console.log(
  `check-skill-paths: ${skills.length} skills, ${problems.length} problem${problems.length === 1 ? "" : "s"}.`,
);
process.exit(problems.length > 0 ? 1 : 0);
