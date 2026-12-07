/**
 * The files `apps/starter` and `apps/notes` share. Each is the same text in
 * both (apart from the package namespace), so a fix made in one has to be made
 * in the other. Notes proves these files with its tests, and the starter
 * carries them so that every new app starts with the same Worker foundation:
 * the problem contract and its helpers, the request-id and problem-mapping
 * rules in `problem.ts`, the D1 and Drizzle helpers, the Worker test harness,
 * the dev-vars script and the Biome and TypeScript settings.
 *
 * `new-app` copies the starter, so a generated app has these files too. This
 * list is checked by `check:foundation`; a file that drifts fails the check
 * with the first line that differs.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");

export const SHARED_FILES = [
  "biome.json",
  "tsconfig.base.json",
  ".gitignore",
  "apps/web/biome.json",
  "apps/web/tsconfig.json",
  "apps/web/src/hooks.ts",
  "apps/web/src/main.tsx",
  "apps/web/src/test/unit-store.ts",
  "packages/contracts/tsconfig.json",
  "packages/contracts/src/problem/public.ts",
  "packages/contracts/src/problem/problem.test.ts",
  "apps/worker/tsconfig.json",
  "apps/worker/vitest.config.ts",
  "apps/worker/drizzle.config.ts",
  "apps/worker/scripts/ensure-dev-vars.mjs",
  "apps/worker/src/problem.ts",
  "apps/worker/src/database.ts",
  "apps/worker/src/input-hash.ts",
  "apps/worker/src/testing/browser.ts",
  "apps/worker/src/testing/glob.d.ts",
];

/**
 * The text of a file with its package namespace made neutral. Notes' root
 * `biome.json` also says `"root": false`, because Notes sits inside this
 * repository's own Biome root; the starter is the root of a copied app.
 */
function read(app, namespace, file) {
  const full = path.join(repo, "apps", app, file);
  return existsSync(full)
    ? readFileSync(full, "utf8")
        .split(`@keel-${namespace}/`)
        .join("@NS/")
        .replace(/^ {2}"root": false,\n/m, "")
    : undefined;
}

/** One message for each shared file that is missing or differs. */
export function foundationProblems() {
  const problems = [];
  for (const file of SHARED_FILES) {
    const notes = read("notes", "notes", file);
    const starter = read("starter", "starter", file);
    if (notes === undefined || starter === undefined) {
      problems.push(
        `foundation: ${file} is missing from ${notes === undefined ? "apps/notes" : "apps/starter"}`,
      );
    } else if (notes !== starter) {
      const a = notes.split("\n");
      const b = starter.split("\n");
      const line = a.findIndex((text, index) => text !== b[index]);
      problems.push(
        `foundation: ${file} differs between apps/notes and apps/starter at line ${(line === -1 ? Math.min(a.length, b.length) : line) + 1}; they must stay the same (see scripts/foundation.mjs)`,
      );
    }
  }
  return problems;
}
