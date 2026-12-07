#!/usr/bin/env node
/** Fails when a file `apps/starter` and `apps/notes` share has drifted. */
import { foundationProblems, SHARED_FILES } from "./foundation.mjs";

const problems = foundationProblems();
for (const problem of problems) {
  console.error(problem);
}
console.log(
  `check-foundation: ${SHARED_FILES.length} shared files, ${problems.length} problem${problems.length === 1 ? "" : "s"}.`,
);
process.exit(problems.length > 0 ? 1 : 0);
