#!/usr/bin/env node
/**
 * Checks the skills in .agents/skills: frontmatter, references between
 * skills, files within a skill, `keel:` paths into this repository, rule
 * numbers, and that every skill is reachable from the root `keel` skill.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
const root = path.join(repo, ".agents", "skills");
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const problems = [];
const fail = (message) => problems.push(message);

const skills = readdirSync(root)
  .filter((name) => statSync(path.join(root, name)).isDirectory())
  .sort();
const edges = new Map();
const rules = new Set(
  [
    ...readFileSync(path.join(root, "keel", "SKILL.md"), "utf8").matchAll(
      /\*\*(K-\d{2})\*\*/g,
    ),
  ].map((m) => m[1]),
);

for (const skill of skills) {
  const dir = path.join(root, skill);
  const files = readdirSync(dir).filter((file) =>
    statSync(path.join(dir, file)).isFile(),
  );
  const skillMd = existsSync(path.join(dir, "SKILL.md"))
    ? readFileSync(path.join(dir, "SKILL.md"), "utf8")
    : null;
  if (skillMd === null) {
    fail(`${skill}: has no SKILL.md`);
    continue;
  }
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
  if (skill !== "keel" && !skillMd.includes("../keel/SKILL.md")) {
    fail(`${skill}: doesn't point to ../keel/SKILL.md`);
  }

  edges.set(skill, new Set());
  for (const file of files) {
    const text = readFileSync(path.join(dir, file), "utf8");
    for (const [, target, ref] of text.matchAll(
      /\.\.\/([a-z0-9-]+)\/([A-Za-z0-9._-]+\.md)/g,
    )) {
      if (!existsSync(path.join(root, target, ref))) {
        fail(`${skill}/${file}: broken reference ../${target}/${ref}`);
      }
      if (target === skill) {
        fail(`${skill}/${file}: refers to its own skill with ../ (${ref})`);
      }
      edges.get(skill).add(target);
    }
    for (const [, ref] of text.matchAll(/(?<![/\w.:-])`([a-z0-9-]+\.md)`/g)) {
      if (ref !== "SKILL.md" && !existsSync(path.join(dir, ref))) {
        fail(`${skill}/${file}: broken in-skill reference ${ref}`);
      }
    }
    for (const [, ref] of text.matchAll(
      /keel:([A-Za-z0-9._/-]*[A-Za-z0-9_/-])/g,
    )) {
      if (!existsSync(path.join(repo, ref))) {
        fail(`${skill}/${file}: keel:${ref} doesn't exist in this repository`);
      }
    }
    for (const [rule] of text.matchAll(/K-\d{2}/g)) {
      if (!rules.has(rule)) {
        fail(
          `${skill}/${file}: cites ${rule}, which keel/SKILL.md doesn't define`,
        );
      }
    }
  }
  for (const file of files) {
    if (file !== "SKILL.md" && !skillMd.includes(`\`${file}\``)) {
      fail(`${skill}: ${file} isn't referenced from SKILL.md`);
    }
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
  `check-skills: ${skills.length} skills, ${problems.length} problem${problems.length === 1 ? "" : "s"}.`,
);
process.exit(problems.length > 0 ? 1 : 0);
