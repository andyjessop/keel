# Keel starter

The starting point for a new Keel app, as a copyable application root: every root file of the web client, no feature modules, and the Worker foundation every app needs.

```text
package.json          Application root: workspaces apps/*, packages/*, keel/packages/*
tsconfig.base.json    Shared TypeScript settings
biome.json            Shared Biome settings
AGENTS.md             Pointer to Keel's skills
apps/web              @keel-starter/web: the Keel client
apps/worker           @keel-starter/worker: Cloudflare Worker (Hono), D1 and wrangler.jsonc
packages/contracts    @keel-starter/contracts: shared, browser-safe Zod shapes
```

## What the Worker foundation holds

Everything here is product-neutral, and most of it is the same file as in `apps/notes` (`scripts/foundation.mjs` lists them, and `npm run check:skills` fails if a copy drifts). A feature builds on it without writing it again.

| File | What it gives a feature |
| --- | --- |
| `packages/contracts/src/problem/public.ts` | The RFC 9457 problem body with a required `requestId`, `REQUEST_ID_HEADER`, and the helpers a route contract uses to say which failures it can return: `problemOf`, `failure`, `success` and `commonProblems`. |
| `apps/worker/src/app.ts` | `createApp()`: a request id on every request and response, `no-store` on `/api`, validation failures as 400 problems that never echo the input, an unknown route as a 404 problem, an unexpected error as a 500 problem that hides the cause, and `/api/openapi.json`. Modules register their routes here. |
| `apps/worker/src/problem.ts` | `problem(c, status, code, detail)` builds every error response, and `declaredProblem` types one for a route that declares it. |
| `apps/worker/src/env.ts` | `Bindings` (the D1 binding), `Variables` (the request id) and `AppEnv`. A module that needs a binding or a per-request value adds it here. |
| `apps/worker/src/database.ts` | `runBatch`: several statements, including raw `sql` templates, as one atomic D1 batch. |
| `apps/worker/src/input-hash.ts` | `inputHash`: the stable hash a command receipt keeps, so a retry with the same command id and a different input is recognisable. |
| `apps/worker/drizzle.config.ts`, `migrations/d1/DB/` | Drizzle generates the ordered D1 migration history from every module's `schema.ts` (`npm run db:generate -- --name <what-changed>`). The history starts empty. |
| `apps/worker/scripts/ensure-dev-vars.mjs`, `.dev.vars.example` | `npm run dev:vars` creates the ignored `.dev.vars` with a fresh random value for every `NAME_SECRET=replace-with-...` line in the example. `npm run dev` runs it, applies the migrations to the local database and starts Wrangler. |
| `apps/worker/src/testing/` | The Worker test harness. `createTestDatabase()` starts a real local D1 through Wrangler's `getPlatformProxy` and applies the migration files; `TestBrowser` is a browser-shaped client over `app.request` that keeps cookies and sends the Origin and CSRF headers a browser would; `startTestWorker()` starts the whole Worker in workerd with Wrangler's `unstable_startWorker` and a state directory a test can restart on. |

There is no sign-in. Add it with `--with-auth` (below), or by building it yourself with `keel-auth`.

## Starting an app from it

Run this from the Keel checkout, giving the new app's name and a directory that is missing or empty and outside the checkout:

```sh
node scripts/new-app.mjs ../booking --name booking
node scripts/new-app.mjs ../booking --name booking --with-auth   # also sign-up, sign-in and sign-out
```

The script initialises a git repository there, adds Keel as the `keel/` submodule pinned to the checkout's commit (and stops with a message if that commit isn't reachable from the submodule URL, which happens when it hasn't been pushed), copies this folder from that commit to the new root, renames the `@keel-starter/*` workspaces to the app's namespace (`@booking/*`), links `CLAUDE.md`, `.agents/skills` and `.claude/skills` to the app's agent instructions and Keel's skills, runs `npm install` and applies Biome's fixes. It stages everything and commits nothing. The `keel-start-app` skill has the whole procedure, including the manual equivalent and what `--with-auth` adds.

## Lockfile policy

This folder is not an npm workspace of the Keel repository. The repository's root `package.json` lists `apps/starter/apps/web`, `apps/starter/apps/worker` and `apps/starter/packages/contracts` explicitly, and the repository's one root `package-lock.json` locks them. Don't run `npm install` in this folder inside the Keel checkout: it would create a second lockfile and a nested `node_modules`. Install and run scripts from the repository root, for example `npm run dev -w @keel-starter/web`.

A copied app is its own npm project. Its `npm install` creates the app's own `package-lock.json`, which you commit; CI then uses `npm ci`. The framework's lockfile is never copied. The `devDependencies` in `package.json` repeat the versions the framework root pins, so a copied app starts from the same set.

Two files differ in a generated app because of where they sit. `biome.json` is the root Biome configuration here too: the workspaces' own `biome.json` files extend it, and it excludes `keel/`. The Vitest configs set resolve conditions for both Vite and its SSR environment, so the store tests read `@keel/*` source from the `keel/` submodule and need no built `dist/` folders.
