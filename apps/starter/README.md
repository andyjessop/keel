# Keel starter

The starting point for a new Keel app, as a copyable application root: every root file of the web client, no feature modules, and the Worker foundation every app needs.

```text
package.json          Application root: workspaces apps/*, packages/*
tsconfig.base.json    Shared TypeScript settings
biome.json            Shared Biome settings
AGENTS.md             What an agent reads first
apps/web              @keel-starter/web: the Keel client
apps/worker           @keel-starter/worker: Cloudflare Worker (Hono), D1 and wrangler.jsonc
packages/contracts    @keel-starter/contracts: shared, browser-safe Zod shapes
```

## Where the words are

`apps/web/src/copy.ts` holds every word a person reads in the web client, except the page title in `index.html`. Each module adds an area to it, and components, Redux messages, requirements and route titles read `copy.<area>.<key>` (rule K-28).

## What the Worker foundation holds

Everything here is product-neutral, and most of it is the same file as in `apps/notes` (`scripts/foundation.mjs` lists them, and `npm run check:foundation` at the repository root fails if a copy drifts). A feature builds on it without writing it again.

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

Run this from a clone of [andyjessop/keel](https://github.com/andyjessop/keel), giving the new app's name and a directory that is missing or empty and outside the clone:

```sh
node scripts/new-app.mjs ../booking --name booking
node scripts/new-app.mjs ../booking --name booking --with-auth   # also sign-up, sign-in and sign-out
```

The new app gets its own copy of everything it runs, so it needs this repository only while it is being made. The script reads the files from the clone's current commit, so uncommitted changes are left out. It copies this folder to the new root and renames the `@keel-starter/*` workspaces to the app's namespace (`@booking/*`). It copies the `@keel/*` packages the app depends on, and the ones those depend on, to `packages/keel-<name>`, keeping their package names so no import changes. It writes `AGENTS.md` (with `CLAUDE.md` linked to it) and `README.md`, both recording the commit and date the app started from, runs `npm install`, applies Biome's fixes and makes the first commit. `--no-install` skips the install and the fixes.

`--with-auth` also copies the session module from `apps/notes` into the web client, the Worker and the contracts, adds `packages/keel-form`, and generates the app's first D1 migration. [EXAMPLE.md](EXAMPLE.md) describes what is in this folder, capability by capability.

## Lockfile policy

This folder is not an npm workspace of the Keel repository. The repository's root `package.json` lists `apps/starter/apps/web`, `apps/starter/apps/worker` and `apps/starter/packages/contracts` explicitly, and the repository's one root `package-lock.json` locks them. Don't run `npm install` in this folder inside the Keel checkout: it would create a second lockfile and a nested `node_modules`. Install and run scripts from the repository root, for example `npm run dev -w @keel-starter/web`.

A generated app is its own npm project. Its `npm install` creates the app's own `package-lock.json`, which is part of the first commit; CI then uses `npm ci`. The `devDependencies` in `package.json` repeat the versions the repository root pins, so a new app starts from the same set.

Keep the `overrides` entry in `package.json`, and change it together with the `vitest` version above it. Vite's optional developer tools ask for any version of Vitest. Without the override, npm 10 (the one bundled with Node 22) resolves the newest one for them and `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`.

The Vitest configs set resolve conditions for both Vite and its SSR environment, so the store tests read the `@keel/*` packages' source and need no built `dist/` folders. That works the same way here, where the packages are the repository's `packages/`, and in a generated app, where they are `packages/keel-*`.
