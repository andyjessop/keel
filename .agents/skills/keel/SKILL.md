---
name: keel
description: "Read this skill first when you are starting an application with Keel, working in an application built with Keel (a React single-page app whose state lives in Redux, with a Cloudflare Worker and shared contracts), or changing the Keel framework itself. It holds Keel's rules (K-01 to K-27), shows how to find the instructions and examples for the exact Keel version the project uses and where a feature lives in the client, shared contracts and Worker, and routes the task in front of you to the skill that owns it. For a question about how the application fits together, this may be the only skill you need. Not for other React or Redux projects."
metadata:
  keel-version: "0.3"
  keel-commit: local
---

# Keel

## When to use this skill

Load this skill first whenever you work in a Keel application or in the Keel repository, whatever the task. Every other Keel skill assumes you have read it, because it holds the rules they cite by number and explains the `keel:` paths they point at. If the task is only a question about how the app works, this skill and its reference files are enough to answer it.

## Recognise the workspace

There are two places you may be working, and the skills treat them the same way.

**A generated application** is an application root with three workspaces: `apps/web` (the Keel client, which depends on `@keel/core` and has `src/store.ts`, `src/router.ts`, `src/pages.ts` and `src/requirements.ts`), `apps/worker` (a Cloudflare Worker built with Hono) and `packages/contracts` (the Zod shapes both runtimes import). Beside them sit `keel/` (the Keel repository as a git submodule) and the app's own `AGENTS.md`. If you are inside one of these directories, go up to the application root before deciding where something lives. If a project has none of this and doesn't depend on `@keel/core`, stop using Keel skills.

**The Keel framework checkout** has the framework in `packages/` (`core`, `devtools`, `ds`, `form`, `lint`, `live`, `router`, `test`), the starting application in `apps/starter/`, the full-stack reference in `apps/notes/`, the design-system catalogue in `apps/ds-catalogue/`, and these skills in `.agents/skills/`. `apps/starter` and `apps/notes` are each an application root of the shape above, and the checkout's root `package.json` lists their workspaces explicitly. For work in this checkout follow `../keel-framework-change/SKILL.md`.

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

For a skill loaded from Skillfiles, resolve sibling skills and supporting files from the same Keel release. Match the root pin to the release manifest or use the pinned checkout’s .agents/skills directory directly. Skillfiles' per-skill version is distinct from the Keel Git SHA.

## Trace one slice

An action starts in the Keel client, an HTTP or MCP caller, or a subscribed connection. The transport validates its feature contract, establishes an actor and calls the Worker domain operation. Its data owner decides and commits the change, and records any public event in the same commit. The response, or the authorised event or snapshot, travels back through the same public contracts. Redux holds the client's current view and interaction state. Use store tests for deterministic client evidence and the actual running surfaces for a product claim.

In a generated app, look for `apps/web/src/modules/<feature>`, `packages/contracts/src/<feature>/public.ts` and `apps/worker/src/modules/<feature>/public.ts`. The rules below use `src/` within the relevant runtime. Notes follows exactly that layout, so one note can be followed from end to end by searching for `notes`: the client module `keel:apps/notes/apps/web/src/modules/notes`, the contract `keel:apps/notes/packages/contracts/src/notes/public.ts` (imported as `@keel-notes/contracts/notes`) and the Worker module `keel:apps/notes/apps/worker/src/modules/notes/public.ts`. The Worker has one module per feature (`session`, `notes`, `notebooks`, `attachments`, `activity`, `events`, `mcp`, `tokens`), and the web client has the modules that draw them.

## The rules

Other Keel skills cite these by number. The numbers never change.

- **K-01** Meaningful client state lives in the store. React holds only interaction state with no meaning outside the component (hover, focus, pointer position, drag pixels, animation frames, sampled scroll position), plus effects that wrap a third-party widget.
- **K-02** A component that needs store data selects it itself. Store data is never passed through a component that doesn't use it.
- **K-03** Props carry identity (ids), configuration (variant, size, label) and content (`children`, slots). Components dispatch their own actions rather than receiving callbacks, except shared presentation components, which have no store access.
- **K-04** Client code is organised by business module under `src/modules/<name>/`, each with a Redux side and a React side, laid out as the `module-layout` lint rule requires.
- **K-05** Modules import each other only through `public.ts`, and imports between modules never form a cycle.
- **K-06** Thunks and listener middleware live in the module that owns the state. `store.ts` and the other root files only compose.
- **K-07** There is one router, `@keel/router`. Navigation is a dispatched action, the route tree is data, each route has one page in `pages.ts`, and app code never touches `window.location`. Leaving the app with a full document load (to an external or app-scheme URL, a download, or a fresh copy of the app) is `router.leave`.
- **K-08** What a route needs before its page renders is declared in `requirements.ts`, and the app renders from the resolver's `select`. Router guards are used only for decisions that need no data, such as confirming unsaved changes.
- **K-09** A complete authoritative list can settle whether a resource exists. For a partial, paginated or filtered list, use the authorised lookup, whose 404 means missing or deliberately concealed. A network failure never establishes absence: it is a load failure the user can retry, never "not found".
- **K-10** Each endpoint is injected by the module that owns it and parses its response with a Zod schema. Data from outside the app is never cast to a type.
- **K-11** Forms use `@keel/form`, and each field component selects its own state.
- **K-12** Error text shown to users goes through `appFailure` or `userFacingDetail` with a fallback specific to the journey. Internal codes never reach the UI, and tests assert the text a user sees.
- **K-13** Every design value is a CSS custom property. Product CSS is in `@layer app`, themes are in `@layer themes`, nothing is unlayered or `!important`, and design values are never set through React's `style`.
- **K-14** Client behaviour is built in Redux and exercised with store tests before React. Start client state fixes with a failing store case. Verify the product through its real entry.
- **K-15** The browser holds no secrets. Session state in the store is a cache of what the server said, not a permission. Every mutation carries an idempotency key, which a retry reuses.
- **K-16** Deliver one user-visible outcome across the layers it touches. Use the same feature name throughout and verify it against the PRD.
- **K-17** Model data and invariants first. Define every shared public format before either runtime implements it. Zod schemas own public types, including envelope and data. Validate structured runtime, configuration, provider and persistence-version boundaries.
- **K-18** Give every invariant one authoritative owner. Keep its domain operation deep and its handlers thin. Supply bindings explicitly. Cross-module imports use public entries and form no cycles.
- **K-19** Use Drizzle for application SQL. Choose D1 or SQLite-backed Durable Objects from invariants and required reads. R2 owns bytes. Bound growing reads with opaque cursors and deterministic order. Prove the declared schema can be created on empty storage.
- **K-20** Authenticate at each entry. Authorise the actor on the actual resource inside the owning operation, including retries, stream resume and fan-out. Project private data before publication.
- **K-21** Mutations carry a stable command key. Atomically enforce concurrency, compare replay input and record the outcome and required durable effects with the commit.
- **K-22** Publish committed facts as typed CloudEvents, validate envelope and data, write the outbox atomically and consume idempotently. Keep event identity separate from resource revision.
- **K-23** Use Hono and @hono/zod-openapi on public HTTP routes. Generate OpenAPI from their validated contracts. Map failures to RFC 9457 Problem Details with a public code and request ID.
- **K-24** Favour an explicit state machine for state-dependent or recoverable async behaviour. Use XState on the backend, persist necessary state and effects, and express client state transitions in Redux.
- **K-25** Use the official MCP TypeScript SDK and Streamable HTTP for remote MCP. Its tools call the same authorised operations and validate both arguments and public results.
- **K-26** Validate changed PRD behaviour in an isolated running environment through the real entry. State what was observed, which dependencies were simulated and what remains unobserved.
- **K-27** Ship a convention with an owner, maintained implementation, a public contract and proof at the same Keel pin. Cloudflare instructions have a recorded upstream revision.

## Find your way around

Use these paths through the code instead of guessing where something lives:

- **From a URL:** find the route in `src/router.ts`. Its name gives the page in `src/pages.ts`, which is imported from the owning module, and the route's requirements in `src/requirements.ts`.
- **From state:** find the slice key in `createRootReducer` in `src/store.ts`. The reducer it uses is imported from the owning module.
- **From server data:** find the endpoint name. It is injected with `api.injectEndpoints` in the owning module's `redux.ts` or a file under its `redux/` folder.
- **From behaviour that "just happens":** look in the modules' listener middleware, the `createXMiddleware()` functions listed in `src/store.ts`.
- **From one module to another:** what a module offers others is exactly what its `public.ts` exports.
- **From a component on screen:** search for its visible text in the modules' `react.tsx` and `react/` files.

On the Worker, the same questions have these answers:

- **From an API path:** `src/app.ts` registers each feature's routes, and the feature's `http.ts` authenticates, validates with the shared schema, calls one operation and maps the outcome to a response.
- **From a rule about the data:** the operation that owns it (`create-note.ts`, `change-note.ts`, `remove-member.ts` and so on in the feature's folder). Its tables are in the feature's `schema.ts`.
- **From a change that "just happens" later:** the outbox and its consumers (`src/modules/events`, `src/queue.ts`) and the notebook's Durable Object (`src/modules/notebooks/object.ts`).
- **From an MCP tool:** `src/modules/mcp/server.ts`, which calls the same operations as the HTTP routes.

The Notes example, `keel:apps/notes` (its client is `keel:apps/notes/apps/web`, its Worker `keel:apps/notes/apps/worker`, its contracts `keel:apps/notes/packages/contracts`; every `src/...` path above is relative to the workspace being discussed), is a complete Keel application that uses every part of the framework, and its tests prove each code shape these skills teach. `docs/evidence/*.md` records what was observed when each capability was exercised for real. The design-system catalogue (`keel:apps/ds-catalogue`) exercises the UI package across a wider range of controls than Notes uses. When a skill says "as in the notes example", read the file it names there.

## Choose the skill for the task

| The task | Load |
| --- | --- |
| Explain how something works, or find where it lives | This skill is enough. Read `overview.md` and `structure.md` as needed. |
| Create a new Keel application | `../keel-start-app/SKILL.md` |
| Decide how a piece of behaviour should work before building it (who owns the data, what races or retries, what the user observes), or run the product interview | `../keel-plan-slice/SKILL.md` |
| Add something a user can do or see, or change what an existing feature does (for example, add a field to a note, or add a timed hold to a booking, which begins with the plan above) | `../keel-build-feature/SKILL.md` |
| Something behaves wrongly, shows the wrong data or error, or crashes (a removed member still sees updates; an upload fails halfway) | `../keel-fix-bug/SKILL.md`, which sends you on to the owner of the first wrong step |
| Only the look or layout changes, not behaviour | `../keel-change-presentation/SKILL.md` |
| Add tests to behaviour that has none | `../keel-add-tests/SKILL.md` |
| Restructure code without changing behaviour | `../keel-refactor/SKILL.md` |
| Something is slow or re-renders too much | `../keel-fix-performance/SKILL.md` |
| Review a change or pull request | `../keel-review/SKILL.md` |
| Fix failing gates or lint, upgrade dependencies or Keel, keep bindings and docs current | `../keel-maintain/SKILL.md` |
| Turn a bug report or recording into a repeatable failure, without fixing it | `../keel-reproduce/SKILL.md` |
| Check what a change really does in a running environment | `../keel-verify/SKILL.md` |
| Propose a convention that came out of real work in an app | `../keel-propose-convention/SKILL.md` |
| Change a `@keel/*` package, the starter, Notes, or these skills | `../keel-framework-change/SKILL.md` |

If two seem to fit, ask: will a user be able to do or see something new (build), is something wrong (fix a bug), or will only the look change (presentation)?

## Capability owners

The task skills above load these as the work needs them. Open one directly when the question is only about its subject.

| Change | Open |
| --- | --- |
| The data that crosses the client/Worker boundary: request, result, refusal, event, tool arguments | `../keel-contracts/SKILL.md` |
| Where code belongs, a module's public interface and the Worker's wiring | `../keel-modules/SKILL.md` |
| SQL, files, concurrency, retries and migrations | `../keel-storage/SKILL.md` |
| Credentials, sessions, CSRF, permissions, access tokens and revocation | `../keel-auth/SKILL.md` |
| A server lifecycle that must remember history and survive a restart (a hold that expires) | `../keel-backend-state/SKILL.md` |
| Committed facts: CloudEvents, the outbox, queue delivery | `../keel-events/SKILL.md` |
| A Hono/OpenAPI route and the RTK Query endpoint that calls it | `../keel-endpoints/SKILL.md` |
| How a refusal or failure reaches the caller and the user | `../keel-errors/SKILL.md` |
| A resource that updates while the page is open (WebSockets, Durable Objects, reconnect, removal) | `../keel-live/SKILL.md` |
| An operation an MCP client can discover and call (expose archive over MCP) | `../keel-mcp/SKILL.md` |
| What the client remembers about an interaction: slices, selectors, thunks, listeners | `../keel-state/SKILL.md` |
| Components, forms, routes, route requirements | `../keel-components/SKILL.md`, `../keel-forms/SKILL.md`, `../keel-routing/SKILL.md`, `../keel-requirements/SKILL.md` |
| CSS, themes and tables | `../keel-styling/SKILL.md`, `../keel-tables/SKILL.md` |
| Tests of client behaviour through the store | `../keel-store-tests/SKILL.md` |
| Use an existing design-system control in a screen | `../keel-ds-use/SKILL.md` |
| Change a shared control, composition, theme or public export (change a DS control) | `../keel-ds-contribute/SKILL.md` |
| Review event ordering and local interaction ownership inside a DS control | `../keel-ds-state-machines/SKILL.md` |

## Reference files in this skill

| File | Read it when |
| --- | --- |
| `overview.md` | You are new to Keel, or need to explain how the parts work together. |
| `structure.md` | You are creating files, or need to know what a root file is for. |
| `packages.md` | You are choosing what to import, adding a dependency, or looking for a package's own docs. |
