import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { contractsImports, lint, rules, runtimeBoundary } from "./rules.mjs";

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
    'import { copy } from "../../copy.ts";\nexport const Page = () => <p className="notes">{copy.notes.failed}</p>;\n',
  "copy.ts":
    'export const copy = { notes: { failed: "Notes could not be loaded." } };\n',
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

  it("copy-in-one-file refuses words written in a component", async () => {
    const check = rule("copy-in-one-file");
    const words = async (source) =>
      (await check({ "a.tsx": source })).map(
        (message) => /words (".*") in src/.exec(message)?.[1],
      );

    expect(await words("<p>\n  Save your note\n</p>")).toEqual([
      '"Save your note"',
    ]);
    expect(await words('<p>{"Save"}</p>')).toEqual(['"Save"']);
    expect(await words('<>{busy ? "Saving" : copy.save}</>')).toEqual([
      '"Saving"',
    ]);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test.
    expect(await words("<p>{name && `Welcome, ${name}`}</p>")).toEqual([
      '"Welcome,"',
    ]);
    expect(await words('<p>{copy.name ?? "Someone"}</p>')).toEqual([
      '"Someone"',
    ]);
    for (const attribute of [
      "title",
      "description",
      "label",
      "aria-label",
      "placeholder",
      "alt",
    ]) {
      expect(await words(`<X ${attribute}="Notes" />`), attribute).toEqual([
        '"Notes"',
      ]);
      expect(
        await words(`<X ${attribute}={\`Archive \${title}\`} />`),
        attribute,
      ).toEqual(['"Archive"']);
    }
    // Words inside an element passed as a prop are found too.
    expect(await words("<X action={<a href={h}>Your notes</a>} />")).toEqual([
      '"Your notes"',
    ]);
  });

  it("copy-in-one-file names the line the words are on", async () => {
    const violations = await rules["copy-in-one-file"](
      await app({
        "a.tsx": "export const A = () => (\n  <p>\n    Hello\n  </p>\n);",
      }),
    );
    expect(violations).toEqual([
      expect.objectContaining({ file: "a.tsx", line: 3 }),
    ]);
  });

  it("copy-in-one-file allows copy, code values and punctuation", async () => {
    const check = rule("copy-in-one-file");
    expect(
      await check({
        "a.tsx": [
          '<Stack className="notes-page" role="region" aria-label={copy.a}>',
          '  <input type="email" autoComplete="username" name="email" />',
          '  <span aria-hidden="true">×</span>&nbsp;…: {copy.b(name)} “{title}”',
          '  {status === "loading" ? copy.c : copy.labels["not-found"]}',
          '  <img alt="" src="/icon.svg" />',
          "</Stack>",
        ].join("\n"),
        "a.test.tsx": "<p>Written in a test</p>",
        "redux.ts": 'export const kind = "created";',
      }),
    ).toEqual([]);
  });

  it("copy-in-one-file refuses a literal route title", async () => {
    const check = rule("copy-in-one-file");
    expect(
      await check({
        "router.ts": 'route("/notes", { title: "Notes" });',
      }),
    ).toEqual([expect.stringContaining('"Notes"')]);
    expect(
      await check({
        "router.ts": 'route("/notes", { title: copy.app.title.notes });',
        "modules/a/redux.ts": 'export const wire = { title: "untitled" };',
      }),
    ).toEqual([]);
  });

  it("runtime-boundary stops the web client importing the Worker", async () => {
    const check = async (files) =>
      (await runtimeBoundary(await app(files), "web")).map((v) => v.message);
    expect(
      await check({
        "store.ts": 'import { createApp } from "@keel-notes/worker";',
      }),
    ).toEqual([
      expect.stringContaining("must not import the worker workspace"),
    ]);
    expect(
      await check({
        "modules/a/redux.ts":
          'import { createApp } from "../../../worker/src/app.ts";',
      }),
    ).toEqual([
      expect.stringContaining("must not import the worker workspace"),
    ]);
    expect(await check({ "a.ts": 'import { Hono } from "hono";' })).toEqual([
      "hono is Worker-only; keep it out of the web client.",
    ]);
    expect(
      await check({
        "a.ts": 'import type { D1Database } from "@cloudflare/workers-types";',
      }),
    ).toHaveLength(1);
    expect(
      await check({
        "a.ts":
          'import { problemSchema } from "@keel-notes/contracts/problem";',
      }),
    ).toEqual([]);
  });

  it("runtime-boundary stops the Worker importing the web client", async () => {
    const check = async (files) =>
      (await runtimeBoundary(await app(files), "worker")).map((v) => v.message);
    expect(
      await check({ "index.ts": 'import { store } from "@keel-notes/web";' }),
    ).toEqual([expect.stringContaining("must not import the web workspace")]);
    expect(
      await check({
        "modules/a/http.ts":
          'import { store } from "../../../web/src/store.ts";',
      }),
    ).toHaveLength(1);
    expect(
      await check({ "a.ts": 'import { useSelector } from "react-redux";' }),
    ).toEqual([
      "react-redux belongs to the web client; keep it out of the Worker.",
    ]);
    expect(
      await check({
        "a.ts":
          'import { Hono } from "hono";\nimport { problemSchema } from "@keel-notes/contracts/problem";',
      }),
    ).toEqual([]);
  });

  it("module-boundaries applies to the Worker too", async () => {
    expect(
      await lint(
        await app({
          "modules/notes/http.ts": 'import { x } from "../session/store.ts";',
          "modules/session/store.ts": "",
        }),
        "worker",
      ),
    ).toEqual([
      expect.objectContaining({
        rule: "module-boundaries",
        message:
          "Import the session module through modules/session/public.ts, not store.ts.",
      }),
    ]);
  });

  it("contracts-imports", async () => {
    const check = async (files) =>
      (await contractsImports(await app(files))).map((v) => v.message);
    expect(
      await check({
        "notes/public.ts":
          'import { z } from "zod";\nexport { x } from "./model.ts";',
        "notes/model.ts": 'import { y } from "../shared/id.ts";',
        "shared/id.ts": "",
      }),
    ).toEqual([]);
    for (const specifier of [
      "hono",
      "hono/cors",
      "@hono/zod-openapi",
      "drizzle-orm",
      "drizzle-orm/d1",
      "wrangler",
      "@cloudflare/workers-types",
      "cloudflare:workers",
    ]) {
      expect(
        await check({ "a.ts": `import x from "${specifier}";` }),
        specifier,
      ).toEqual([expect.stringContaining("is Worker-only")]);
    }
    for (const specifier of [
      "react",
      "react-dom/client",
      "redux",
      "@reduxjs/toolkit",
      "react-redux",
    ]) {
      expect(
        await check({ "a.ts": `import x from "${specifier}";` }),
        specifier,
      ).toEqual([expect.stringContaining("belongs to the web client")]);
    }
    for (const specifier of ["xstate", "@xstate/store"]) {
      expect(
        await check({ "a.ts": `import x from "${specifier}";` }),
        specifier,
      ).toEqual([expect.stringContaining("state machines")]);
    }
    expect(
      await check({ "a.ts": 'import { readFile } from "node:fs";' }),
    ).toEqual(["node:fs is not available in the browser."]);
    expect(
      await check({ "a.ts": 'export * from "@keel-notes/worker/src/app.ts";' }),
    ).toEqual([expect.stringContaining("web or Worker workspace")]);
    expect(
      await check({
        "a.ts": 'import x from "../../../apps/web/src/store.ts";',
      }),
    ).toEqual([expect.stringContaining("web or Worker workspace")]);
    expect(
      await check({ "a.ts": 'const m = await import("../elsewhere/x.ts");' }),
    ).toEqual(["../elsewhere/x.ts leaves the contracts package's src folder."]);
  });

  it("lint picks the rules for each runtime", async () => {
    const files = {
      "a.ts": 'import { Hono } from "hono";\nimport { z } from "zod";',
    };
    expect(
      (await lint(await app(files), "contracts")).map((v) => v.rule),
    ).toEqual(["contracts-imports"]);
    expect((await lint(await app(files), "web")).map((v) => v.rule)).toEqual([
      "runtime-boundary",
    ]);
    expect(await lint(await app(files), "worker")).toEqual([]);
  });
});
