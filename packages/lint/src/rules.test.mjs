import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { lint, rules } from "./rules.mjs";

async function app(files) {
  const src = await mkdtemp(path.join(tmpdir(), "keel-lint-"));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(src, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  return src;
}

const clean = {
  "store.ts":
    'import { notesReducer } from "./modules/notes/redux.ts";\nexport const store = notesReducer;\n',
  "modules/notes/redux.ts":
    'import { createAsyncThunk } from "@reduxjs/toolkit";\nimport { selectUser } from "../session/public.ts";\nexport const load = createAsyncThunk("x", () => selectUser);\nexport const notesReducer = 1;\n',
  "modules/notes/react.tsx":
    'export const Page = () => <p className="notes">Notes could not be loaded.</p>;\n',
  "modules/notes/react/note-row.tsx": "export const Row = () => null;\n",
  "modules/session/public.ts": 'export { selectUser } from "./redux.ts";\n',
  "modules/session/redux.ts": "export const selectUser = 1;\n",
  "shared/components/page-header.tsx":
    "export const PageHeader = () => null;\n",
};

const rule = (name) => async (files) =>
  (await rules[name](await app(files))).map((v) => v.message);

describe("keel-lint", () => {
  it("passes a clean app", async () => {
    expect(await lint(await app(clean))).toEqual([]);
  });

  it("module-layout", async () => {
    const check = rule("module-layout");
    expect(await check({ "modules/a/detail-react.tsx": "" })).toContain(
      "Don't put the layer in a file name; use redux/ or react/.",
    );
    expect(
      await check({ "modules/a/redux.ts": "", "modules/a/redux/b.ts": "" }),
    ).toContain(
      "Use either redux.ts (one slice) or redux/ (several slices), not both.",
    );
    expect(await check({ "modules/a/widget.tsx": "" })).toContain(
      "Only react.tsx may be a .tsx file at the module root; move it under react/.",
    );
    expect(await check({ "modules/a/NoteRow.ts": "" })).toContain(
      "Use a kebab-case file name.",
    );
  });

  it("modular-effects", async () => {
    expect(
      await rule("modular-effects")({
        "store.ts": "listeners.startListening({})",
      }),
    ).toEqual(["startListening belongs in the module that owns the state."]);
  });

  it("module-boundaries", async () => {
    const check = rule("module-boundaries");
    expect(
      await check({
        ...clean,
        "modules/notes/redux.ts": 'import { x } from "../session/redux.ts";',
      }),
    ).toEqual([
      "Import the session module through modules/session/public.ts, not redux.ts.",
    ]);
    expect(
      await check({
        "modules/a/public.ts": 'import { b } from "../b/public.ts";',
        "modules/b/public.ts": 'import { a } from "../a/public.ts";',
      }),
    ).toEqual(["Modules import each other in a cycle: a → b → a."]);
    expect(
      await check({
        "shared/components/x.tsx":
          'import { a } from "../../modules/a/public.ts";',
        "modules/a/public.ts": "",
      }),
    ).toEqual(["Shared presentation must not import the a module."]);
  });

  it("no-inline-theme-style", async () => {
    expect(
      await rule("no-inline-theme-style")({
        "a.tsx": '<Stack style={{ "--ui-stack-gap": "1rem" }} />',
      }),
    ).toHaveLength(1);
    expect(
      await rule("no-inline-theme-style")({
        "a.tsx": "<div style={{ left: x }} />",
      }),
    ).toEqual([]);
  });

  it("no-internal-ui-labels", async () => {
    expect(
      await rule("no-internal-ui-labels")({
        "a.tsx": '<p>{"REQUEST_FAILED"}</p>',
      }),
    ).toHaveLength(1);
    expect(
      await rule("no-internal-ui-labels")({ "a.test.tsx": '"REQUEST_FAILED"' }),
    ).toEqual([]);
  });

  it("no-location-navigation", async () => {
    const check = rule("no-location-navigation");
    expect(
      await check({ "a.ts": 'window.location.assign("/x");' }),
    ).toHaveLength(1);
    expect(await check({ "a.ts": 'window.location.href = "/x";' })).toEqual([
      expect.stringContaining("router.leave"),
    ]);
    expect(
      await check({
        "a.ts": "const o = window.location.origin; if (location.href === o) {}",
      }),
    ).toEqual([]);
  });
});
