# Folder structure of a Keel application

A new app is a copy of `keel:apps/starter`, and `keel:apps/notes` is the same layout with working features in it (five client modules and eight Worker features). Each is an application root with three workspaces: `apps/web` (the Keel client, laid out below), `apps/worker` (a Cloudflare Worker built with Hono, which serves the built client as static assets and answers `/api/*`, from one origin) and `packages/contracts` (browser-safe Zod shapes that both runtimes import, one package subpath per feature). The folder layout below, and every `src/...` path in these skills, is relative to `apps/web`. Beside `apps/` and `packages/`, the application root holds `keel/` (the Keel repository as a git submodule, whose packages are npm workspaces) and `AGENTS.md`, the app's own agent instructions.

```text
<app>/apps/web/
  index.html
  vite.config.ts
  vitest.config.ts           Unit tests: src/**/*.test.ts(x), excluding *.store.test.ts
  vitest.store.config.ts     Store tests: src/**/*.store.test.ts, in Node
  src/
    main.tsx                 Boot: devtools, create the store, render <App /> in a Provider
    app.tsx                  RouteView: loading, failed or the page
    store.ts                 createRootReducer and createAppStore: reducers and middleware from modules
    router.ts                The route tree, as data, plus createTestRouter
    pages.ts                 Route name → page component
    requirements.ts          Route name → what the route needs; the resolver
    api.ts                   The app's RTK Query API, created with no endpoints
    hooks.ts                 useAppSelector, useAppDispatch
    recorder.ts              The devtools recorder
    not-found.tsx            The fallback route's page
    test/
      harness.ts             createAppTestHarness, for store tests
      unit-store.ts          createUnitStore, for component tests
    modules/
      <module>/
        redux.ts             Slice, selectors, thunks, middleware, injected endpoints
        react.tsx            The module's pages
        public.ts            What other modules may import
        requirements.ts      Requirements this module offers to routes (optional)
        <module>.css         The module's styles, in @layer app. app.tsx imports it, not the module
        redux/  react/       Folders instead, when there are several slices or screens
        *.store.test.ts      Store tests beside the behaviour they prove
    shared/
      components/            Presentation reused across modules, with no store access
```

## The root files

Every file directly under `src/` is composition. It wires modules into the framework and holds no behaviour of its own. Read each one in `keel:apps/starter/apps/web/src/` for its exact shape.

| File | Holds | Never holds |
| --- | --- | --- |
| `main.tsx` | Installing devtools, creating the store, the first navigation, rendering `<App />`. | Feature logic. |
| `app.tsx` | `RouteView` with the pending and failed panels; layouts that stay mounted across routes. | Data fetching, route-specific branches. |
| `store.ts` | `createRootReducer(router)`, `AppRootState` derived from it, `createAppStore(options)`, `AppDispatch`. | Thunks, `startListening`, reactions. |
| `router.ts` | The route tree, `router`, `createTestRouter`, `selectRouteName`. | Components, data loading. |
| `pages.ts` | One static import per route, typed so every route has a page. | Logic. |
| `requirements.ts` | `defineRequirements`, the `resolver` and `selectRouteResolution`. | The requirement implementations, which belong to modules. |
| `api.ts` | `createApi` with `keelBaseQuery()` and no endpoints. | Endpoints, which modules inject, or imports from modules. |
| `hooks.ts` | Typed `useAppSelector` and `useAppDispatch`. | Anything else. |

`AppRootState` comes from the reducers, not the store, because the store uses the resolver, whose type needs `AppRootState`. Deriving it from the store would be circular.

## The Worker and contracts in Notes

`keel:apps/notes` is the full-stack reference. The starter's Worker has the foundation every app needs and no features: `src/app.ts`, `env.ts`, `problem.ts`, `database.ts`, `input-hash.ts`, `drizzle.config.ts`, an empty `migrations/d1/DB/`, `scripts/ensure-dev-vars.mjs` and the harness in `src/testing/`, most of them the same files as in Notes. `--with-auth` adds the `session` feature below to a generated app. The complete rules for placing code in each runtime are in `../keel-modules/layout-and-domain.md`. Notes' Worker is organised by feature too, so a note can be followed from the client module to its contract to its operation by searching for `notes`:

```text
apps/notes/packages/contracts/src/<feature>/   model.ts, operations.ts, api/<feature>-api.ts, public.ts (a package subpath);
                                               also events/ and mcp/ for notes
apps/notes/apps/worker/
  wrangler.jsonc, drizzle.config.ts, drizzle.object.config.ts, .dev.vars.example
  migrations/d1/DB/                            the one ordered D1 migration history, generated by drizzle-kit
  src/index.ts                                 the Worker's fetch, queue and scheduled handlers and the Durable Object class
  src/app.ts, env.ts, problem.ts               compose the features; RFC 9457 responses
  src/queue.ts                                 which consumers handle a public event, and the cron sweeps
  src/modules/<feature>/
    public.ts   operations and registration other server code may use
    schema.ts   Drizzle tables the feature owns
    http.ts     @hono/zod-openapi routes: authenticate, validate, call one operation, map the outcome
    <operation>.ts  one callable operation: (deps, actor, parsed input) returning a domain outcome
    *.integration.test.ts  runs the operations against a real local D1
  src/testing/                                 the harness the integration tests share (a real D1, R2, queue and object)
```

Notes has eight Worker features:

| Feature | It owns |
| --- | --- |
| `session` | Sign-up and sign-in with Better Auth over Drizzle on D1, the CSRF token and the same-origin guard. The public session body is only the user and a CSRF token derived from the session. |
| `notes` | Notes: create, rename, archive, get and list, with a revision, a command receipt per write and an outbox row for the public event. |
| `notebooks` | Notebooks, their members and the add and remove commands, plus the notebook's Durable Object (`object.ts`, `coordinator.ts`) that holds its live sockets and orders a removal against delivery. Imports from `notes` only through `public.ts`. |
| `attachments` | A file's reservation, upload to R2, finalisation, listing, download and the reclaiming of abandoned reservations. |
| `events` | The outbox table and its dispatcher, the queue consumer, the record of processed deliveries and the quarantine for ones that keep failing. Each feature plugs its own consumer in. |
| `activity` | The activity line for each public event, written by a queue consumer. |
| `tokens` | Personal access tokens: create, list, revoke and resolve a bearer token to the person it acts for. |
| `mcp` | The MCP server over Streamable HTTP. Its tools call the same note operations as the HTTP routes. |

A feature that needs two others is joined at the root of `src/`, not inside one of them: the Durable Object class that needs the notes module's first page is composed in `src/index.ts`, and a test of sharing end to end sits in `keel:apps/notes/apps/worker/src/shared-notebooks.integration.test.ts`. Read `keel:apps/notes/apps/worker/src/modules/notes/create-note.ts` and `change-note.ts` for the guarded write: one D1 batch holds the guarded change, a receipt row keyed by actor, operation and command id, and the outbox row for the event, and the receipt is inserted only from a note row that carries this attempt's event id. Read `keel:apps/notes/apps/worker/src/modules/notes/commit.ts` for replay: the same key with the same input returns the original receipt while the actor still has access, the same key with different input is `command_id_reused`, and a stale revision is `revision_conflict`.
