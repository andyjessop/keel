#!/usr/bin/env node
/** Usage: keel-lint <src folder>. Exits 1 and lists each violation when any rule fails. */
import path from "node:path";

import { lint } from "../src/rules.mjs";

const src = path.resolve(process.argv[2] ?? "src");
const violations = await lint(src);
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
