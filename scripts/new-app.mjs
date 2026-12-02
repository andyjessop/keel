#!/usr/bin/env node
/**
 * Creates a new Keel application outside this checkout, deterministically:
 *
 *   node scripts/new-app.mjs <directory> --name booking
 *
 * The directory must be missing or empty. The script initialises a git
 * repository there, adds this repository as the `keel/` submodule pinned to
 * one commit, copies that commit's `apps/starter` to the new root (so the app
 * starts from exactly the starter its Keel version describes), gives the
 * workspaces the app's own namespace, links the app's agent entry to Keel's
 * skills, installs dependencies (which writes the app's own lockfile) and
 * formats the renamed files. It never commits; the caller does that.
 *
 * Options:
 *   --name <app>        Required. Lowercase letters, digits and hyphens.
 *   --scope <@scope>    npm namespace of the three workspaces. Default: @<app>.
 *   --title <text>      Page title and heading. Default: the name, capitalised.
 *   --keel-url <url>    Where the submodule is cloned from. Default: this
 *                       checkout's `origin` remote, or its path if it has none.
 *   --keel-commit <sha> The Keel commit to pin. Default: this checkout's HEAD.
 *   --no-install        Skip `npm install` and formatting.
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const keelRoot = path.resolve(import.meta.dirname, "..");

function fail(message) {
  console.error(`new-app: ${message}`);
  process.exit(1);
}

function run(cwd, command, args) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: "string" },
    scope: { type: "string" },
    title: { type: "string" },
    "keel-url": { type: "string" },
    "keel-commit": { type: "string" },
    "no-install": { type: "boolean", default: false },
  },
});

if (positionals.length !== 1 || values.name === undefined) {
  fail("usage: node scripts/new-app.mjs <directory> --name <app> [options]");
}
const target = path.resolve(positionals[0]);
const name = values.name;
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
  fail(`--name "${name}" must be lowercase letters, digits and single hyphens`);
}
const scope = values.scope ?? `@${name}`;
if (!/^@[a-z][a-z0-9-]*$/.test(scope)) {
  fail(`--scope "${scope}" must look like @booking`);
}
const title =
  values.title ??
  name
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

if (existsSync(target) && readdirSync(target).length > 0) {
  fail(`${target} is not empty`);
}
if (`${target}${path.sep}`.startsWith(`${keelRoot}${path.sep}`)) {
  fail("the new app must live outside the Keel checkout");
}

const commit = run(keelRoot, "git", [
  "rev-parse",
  values["keel-commit"] ?? "HEAD",
]);
if (
  values["keel-commit"] === undefined &&
  run(keelRoot, "git", ["status", "--porcelain", "--", "apps/starter"]).length >
    0
) {
  console.warn(
    "new-app: apps/starter has uncommitted changes. The app is copied from the committed starter at the pinned commit, not from your working tree.",
  );
}
let keelUrl = values["keel-url"];
if (keelUrl === undefined) {
  try {
    keelUrl = run(keelRoot, "git", ["remote", "get-url", "origin"]);
  } catch {
    keelUrl = keelRoot;
  }
}
const isLocal = !/^[a-z+]+:\/\/|^[^/]+@[^/]+:/.test(keelUrl);

// 1. Repository, with Keel pinned as the `keel/` submodule.
mkdirSync(target, { recursive: true });
run(target, "git", ["init", "--quiet", "--initial-branch=main"]);
run(target, "git", [
  ...(isLocal ? ["-c", "protocol.file.allow=always"] : []),
  "submodule",
  "add",
  "--quiet",
  keelUrl,
  "keel",
]);
run(target, "git", ["-C", "keel", "checkout", "--quiet", commit]);
// The submodule was added at the clone's default branch; stage the pin.
run(target, "git", ["add", "keel"]);

// 2. The starter of that commit becomes the application root.
const SKIP = new Set(["node_modules", "dist", ".wrangler", "coverage"]);
cpSync(path.join(target, "keel", "apps", "starter"), target, {
  recursive: true,
  filter: (source) => {
    const base = path.basename(source);
    return (
      !SKIP.has(base) &&
      base !== "package-lock.json" &&
      !base.endsWith(".tsbuildinfo")
    );
  },
});

// 3. Names. Every replacement must find its text, so a change to the starter
// that this script doesn't know about fails here instead of leaving a copy
// that is quietly half renamed.
function edit(file, replacements) {
  const full = path.join(target, file);
  let text = readFileSync(full, "utf8");
  for (const [from, to] of replacements) {
    if (!text.includes(from)) {
      fail(
        `${file} no longer contains ${JSON.stringify(from)}; update new-app`,
      );
    }
    text = text.split(from).join(to);
  }
  writeFileSync(full, text);
}

function editJson(file, change) {
  const full = path.join(target, file);
  const json = JSON.parse(readFileSync(full, "utf8"));
  change(json);
  writeFileSync(full, `${JSON.stringify(json, null, 2)}\n`);
}

function everyTextFile(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.name === ".git" || entry.name === "keel") {
      continue;
    }
    if (entry.isDirectory()) {
      found.push(...everyTextFile(full));
    } else if (entry.isFile()) {
      found.push(full);
    }
  }
  return found;
}

for (const file of everyTextFile(target)) {
  const text = readFileSync(file, "utf8");
  if (text.includes("@keel-starter/")) {
    writeFileSync(file, text.split("@keel-starter/").join(`${scope}/`));
  }
}

editJson("package.json", (json) => {
  json.name = name;
  json.description = `${title}: a Keel application with a web client, a Cloudflare Worker and shared contracts.`;
});
editJson("apps/web/package.json", (json) => {
  json.description = `The ${title} web client.`;
});
editJson("apps/worker/package.json", (json) => {
  json.description = `The ${title} Cloudflare Worker: Hono routes under /api and the built web client as static assets.`;
});
editJson("packages/contracts/package.json", (json) => {
  json.description = `Browser-safe Zod shapes that the ${title} web client and Worker share: public wire contracts only.`;
});
edit("packages/contracts/README.md", [
  ["the starter web client", `the ${title} web client`],
]);
edit("apps/worker/wrangler.jsonc", [
  ['"name": "keel-starter"', `"name": "${name}"`],
]);
edit("apps/web/index.html", [
  ["<title>App</title>", `<title>${title}</title>`],
]);
edit("apps/web/src/recorder.ts", [['"app-recorder"', `"${name}-recorder"`]]);

edit("AGENTS.md", [
  ["# Keel starter agent instructions", `# ${title} agent instructions`],
  [
    " Inside the Keel framework checkout, where this folder is `apps/starter`, the same skills are at `../../.agents/skills/keel/SKILL.md`.",
    " `keel/` is the Keel framework as a git submodule, pinned to one commit; that commit is this app's Keel version. `.agents/skills` and `.claude/skills` link to its skills.",
  ],
  ["Run `npm run check` at this folder", "Run `npm run check` at this root"],
]);
writeFileSync(
  path.join(target, "README.md"),
  `# ${title}

A Keel application: a React/Redux web client, a Cloudflare Worker and shared contracts, with Keel itself pinned as the \`keel/\` git submodule.

\`\`\`text
package.json          Application root: workspaces apps/*, packages/*, keel/packages/*
tsconfig.base.json    Shared TypeScript settings
biome.json            Shared Biome settings
AGENTS.md             Agent instructions; points at Keel's skills in keel/.agents/skills
apps/web              ${scope}/web: the Keel client
apps/worker           ${scope}/worker: Cloudflare Worker (Hono) and wrangler.jsonc
packages/contracts    ${scope}/contracts: shared, browser-safe Zod shapes
keel                  The Keel framework (git submodule, pinned)
\`\`\`

## Working here

\`\`\`sh
git clone --recurse-submodules <this repository>   # or: git submodule update --init
npm ci
npm run check            # lint, typecheck, test and build every workspace
npm run dev:worker       # the Worker, serving the built client and /api from one origin
\`\`\`

Build the web client first (\`npm run build -w apps/web\`) so the Worker has assets to serve. \`npm run dev\` starts the Vite dev server for the client alone.

This is its own npm project with its own \`package-lock.json\`; commit it. To move to a newer Keel, check out another commit in \`keel/\`, run \`npm install\` and follow that commit's skills (\`keel-maintain\`).
`,
);

// 4. Agent discovery: one instruction file, and Keel's skills through links.
symlinkSync("AGENTS.md", path.join(target, "CLAUDE.md"));
for (const folder of [".agents", ".claude"]) {
  mkdirSync(path.join(target, folder), { recursive: true });
  symlinkSync("../keel/.agents/skills", path.join(target, folder, "skills"));
}
if (!lstatSync(path.join(target, "CLAUDE.md")).isSymbolicLink()) {
  fail("CLAUDE.md should be a link to AGENTS.md");
}

// 5. Install: the app's own lockfile. Then format, because a shorter
// namespace changes where Biome wraps long import lines.
if (!values["no-install"]) {
  run(target, "npm", ["install", "--no-audit", "--no-fund"]);
  run(target, "npm", ["run", "format"]);
}
run(target, "git", ["add", "--all"]);

console.log(`Created ${target}
  Keel pinned at ${commit} (${isLocal ? "local path, replace the url in .gitmodules before sharing" : keelUrl})
  Workspaces ${scope}/web, ${scope}/worker, ${scope}/contracts

Next, in ${target}:
  npm run check     lint, typecheck, test and build
  git commit        the files, .gitmodules, the keel pin and package-lock.json`);
