---
name: keel
description: Entry point for any work in a Keel application, a React single-page app whose state lives in Redux and which is built on the @keel/* packages. Holds Keel's rules (K-01 to K-15), how to read the framework's own files at the right commit, how to find your way around a Keel app, and which Keel skill fits the task. Load it first for any task in a project that depends on @keel/core, or in the Keel repository itself, including answering questions about how the app works. Not for other React or Redux projects.
metadata:
  keel-version: "0.2"
  keel-commit: local
---

# Keel

## When to use this skill

Load this skill first whenever you work in a Keel application or in the Keel repository, whatever the task. Every other Keel skill assumes you have read it, because it holds the rules they cite by number and explains the `keel:` paths they point at. If the task is only a question about how the app works, this skill and its reference files are enough to answer it.

## Is this a Keel application?

It is if its `package.json` depends on `@keel/core` and its `src/` folder has `store.ts`, `router.ts`, `pages.ts` and `requirements.ts`. If it doesn't, stop using Keel skills.

## Reading the framework's own files

Keel skills point at framework files with paths like `keel:packages/form/src/index.ts`. A `keel:` path is a file in the Keel repository (`https://github.com/andyjessop/keel`), read at one exact commit: the `keel-commit` in this skill's frontmatter. That commit is the version of Keel these skills describe, so the code and the instructions always match. Read `keel:` files only when a skill tells you to, and only the ones it names.

Find the file this way, in order:

1. **`keel-commit` is `local`:** these skills are the copy inside a Keel repository checkout, at the same commit as its code. Read `<path>` from the root of that checkout.
2. **You are in an app that has Keel as a git submodule at `keel/`:** run `git -C keel rev-parse HEAD`. If it equals `keel-commit`, read `keel/<path>`.
3. **Otherwise:** check out that commit once, then read from it:

   ```sh
   D="${TMPDIR:-/tmp}/keel/<keel-commit>"
   [ -d "$D" ] || { git clone --quiet https://github.com/andyjessop/keel "$D" && git -C "$D" checkout --quiet <keel-commit>; }
   ```

   Then `keel:<path>` is `$D/<path>`.

If the app's Keel commit (step 2) differs from `keel-commit`, tell the user before relying on any code shape here, because names and signatures may have changed. The skills that match the app are the ones in its own Keel checkout, at `keel/.agents/skills/`.

## What Keel is, in one paragraph

Everything the application knows lives in the Redux store, and React only draws it. Routes, form values, open dialogs, filters, server data and whether a page is ready all live in the store. Components select the small pieces they draw and dispatch the user's intentions back as actions. Because all behaviour lives in the store, the whole app can be tested in Node through the real store, and those store tests are the main evidence that anything works. Read `overview.md` for the full picture, including how one page load flows through the app.

## The rules

Other Keel skills cite these by number. The numbers never change.

- **K-01** Meaningful state lives in the store. React holds only interaction state with no meaning outside the component (hover, focus, pointer position, drag pixels, animation frames, sampled scroll position), plus effects that wrap a third-party widget.
- **K-02** A component that needs store data selects it itself. Store data is never passed through a component that doesn't use it.
- **K-03** Props carry identity (ids), configuration (variant, size, label) and content (`children`, slots). Components dispatch their own actions rather than receiving callbacks, except shared presentation components, which have no store access.
- **K-04** Code is organised by business module under `src/modules/<name>/`, each with a Redux side and a React side, laid out as the `module-layout` lint rule requires.
- **K-05** Modules import each other only through `public.ts`, and imports between modules never form a cycle.
- **K-06** Thunks and listener middleware live in the module that owns the state. `store.ts` and the other root files only compose.
- **K-07** There is one router, `@keel/router`. Navigation is a dispatched action, the route tree is data, each route has one page in `pages.ts`, and app code never touches `window.location`. Leaving the app with a full document load (to an external or app-scheme URL, a download, or a fresh copy of the app) is `router.leave`.
- **K-08** What a route needs before its page renders is declared in `requirements.ts`, and the app renders from the resolver's `select`. Router guards are used only for decisions that need no data, such as confirming unsaved changes.
- **K-09** A complete authoritative list can settle whether a resource exists. For a partial, paginated or filtered list, use the authorised lookup, whose 404 means missing or deliberately concealed. A network failure never establishes absence: it is a load failure the user can retry, never "not found".
- **K-10** Each endpoint is injected by the module that owns it and parses its response with a Zod schema. Data from outside the app is never cast to a type.
- **K-11** Forms use `@keel/form`, and each field component selects its own state.
- **K-12** Error text shown to users goes through `appFailure` or `userFacingDetail` with a fallback specific to the journey. Internal codes never reach the UI, and tests assert the text a user sees.
- **K-13** Every design value is a CSS custom property. Product CSS is in `@layer app`, themes are in `@layer themes`, nothing is unlayered or `!important`, and design values are never set through React's `style`.
- **K-14** Behaviour is built in Redux first and proved by store tests before React is written. A bug fix starts with a failing store test.
- **K-15** The browser holds no secrets. Session state in the store is a cache of what the server said, not a permission. Every mutation carries an idempotency key, which a retry reuses.

## Find your way around

Use these paths through the code instead of guessing where something lives:

- **From a URL:** find the route in `src/router.ts`. Its name gives the page in `src/pages.ts`, which is imported from the owning module, and the route's requirements in `src/requirements.ts`.
- **From state:** find the slice key in `createRootReducer` in `src/store.ts`. The reducer it uses is imported from the owning module.
- **From server data:** find the endpoint name. It is injected with `api.injectEndpoints` in the owning module's `redux.ts` or a file under its `redux/` folder.
- **From behaviour that "just happens":** look in the modules' listener middleware, the `createXMiddleware()` functions listed in `src/store.ts`.
- **From one module to another:** what a module offers others is exactly what its `public.ts` exports.
- **From a component on screen:** search for its visible text in the modules' `react.tsx` and `react/` files.

The notes example, `keel:apps/notes` (its client is `keel:apps/notes/apps/web`; every `src/...` path above is relative to the client), is a complete Keel app that uses every part of the framework, and its tests prove each code shape these skills teach. When a skill says "as in the notes example", read the file it names there.

## Choose the skill for the task

| The task | Load |
| --- | --- |
| Explain how something works, or find where it lives | This skill is enough. Read `overview.md` and `structure.md` as needed. |
| Create a new Keel application | `../keel-start-app/SKILL.md` |
| Add something a user can do or see, or change what an existing feature does | `../keel-build-feature/SKILL.md` |
| Decide what the client and the Worker exchange: a request, result, refusal or shared schema | `../keel-contracts/SKILL.md` |
| Save data on the Worker: tables, constraints, replay of a retried write, paging | `../keel-storage/SKILL.md` |
| Sign-in, sessions, CSRF, or who may act on what | `../keel-auth/SKILL.md` |
| Let an MCP client discover and call an existing operation, authenticated by a personal access token | `../keel-mcp/SKILL.md` |
| Tell another module or an open screen that a committed change happened: a public event, the outbox, a queue consumer | `../keel-events/SKILL.md` |
| Something behaves wrongly, shows the wrong data or error, or crashes | `../keel-fix-bug/SKILL.md` |
| Only the look or layout changes, not behaviour | `../keel-change-presentation/SKILL.md` |
| Add store tests to behaviour that has none | `../keel-add-tests/SKILL.md` |
| Restructure code without changing behaviour | `../keel-refactor/SKILL.md` |
| Something is slow or re-renders too much | `../keel-fix-performance/SKILL.md` |
| Review a change or pull request | `../keel-review/SKILL.md` |
| Upgrade dependencies or Keel, fix failing gates or lint, keep docs current | `../keel-maintain/SKILL.md` |
| Use an existing `@keel/ds` control or composition in a screen | `../keel-ds-use/SKILL.md` |
| Change a shared `@keel/ds` control, composition, theme or export | `../keel-ds-contribute/SKILL.md` |
| Review event ordering and who remembers what inside a `@keel/ds` control | `../keel-ds-state-machines/SKILL.md` |
| Change a `@keel/*` package, or these skills | `../keel-framework-change/SKILL.md` |

If two seem to fit, ask: will a user be able to do or see something new (build), is something wrong (fix a bug), or will only the look change (presentation)?

## Reference files in this skill

| File | Read it when |
| --- | --- |
| `overview.md` | You are new to Keel, or need to explain how the parts work together. |
| `structure.md` | You are creating files, or need to know what a root file is for. |
| `packages.md` | You are choosing what to import, adding a dependency, or looking for a package's own docs. |
