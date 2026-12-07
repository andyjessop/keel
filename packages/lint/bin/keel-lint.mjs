#!/usr/bin/env node
/**
 * Usage: keel-lint [--runtime web|worker|contracts] <src folder>
 * The runtime defaults to web. Exits 1 and lists each violation when any rule fails.
 */
import path from "node:path";

import { lint, runtimeRules } from "../src/rules.mjs";

const args = process.argv.slice(2);
let runtime = "web";
const runtimeAt = args.indexOf("--runtime");
if (runtimeAt !== -1) {
  runtime = args.splice(runtimeAt, 2)[1] ?? "";
}
if (!Object.hasOwn(runtimeRules, runtime)) {
  console.error(
    `keel-lint: unknown runtime "${runtime}"; use one of ${Object.keys(runtimeRules).join(", ")}.`,
  );
  process.exit(2);
}

const src = path.resolve(args[0] ?? "src");
const violations = await lint(src, runtime);
for (const v of violations) {
  console.error(
    `${v.rule}: ${path.join(path.relative(process.cwd(), src), v.file)}${v.line ? `:${v.line}` : ""}: ${v.message}`,
  );
}
if (violations.length > 0) {
  console.error(
    `\nkeel-lint: ${violations.length} problem${violations.length === 1 ? "" : "s"}.`,
  );
  process.exit(1);
}
