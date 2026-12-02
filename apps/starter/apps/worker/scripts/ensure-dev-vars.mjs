// Creates .dev.vars from .dev.vars.example with fresh random secrets, unless
// it already exists. Every `NAME_SECRET=replace-with-...` line in the example
// gets its own random value. Local development only: deployed secrets come
// from `wrangler secret put`.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const target = new URL("../.dev.vars", import.meta.url);
if (existsSync(target)) {
  console.log(".dev.vars already exists; leaving it alone.");
} else {
  const secret = () => randomBytes(32).toString("base64url");
  const example = readFileSync(
    new URL("../.dev.vars.example", import.meta.url),
    "utf8",
  );
  writeFileSync(
    target,
    example.replace(
      /^([A-Z][A-Z0-9_]*_SECRET)=replace-with.*$/gm,
      (_line, name) => `${name}=${secret()}`,
    ),
  );
  console.log("Created .dev.vars with fresh random secrets.");
}
