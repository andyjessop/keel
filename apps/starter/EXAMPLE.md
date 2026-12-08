You can read this file one section at a time: find the capability you need and ignore the rest.

# The starter

A new application with every root file and no features: a web client, a Cloudflare Worker and a package of shared contracts. Don't copy it by hand. Make the app with the generator, from a clone of this repository:

```sh
node scripts/new-app.mjs ../booking --name booking
node scripts/new-app.mjs ../booking --name booking --with-auth
```

The sections below say what you get, and which files to take if you are adding one of these pieces to an app that already exists. In every file you copy, replace `@keel-starter/` with your app's scope.

## A new application

The generator copies this folder and the `@keel/*` packages it needs into an empty directory, renames the workspaces, writes the app's `AGENTS.md` and `README.md` with the commit it started from, installs, and makes the first commit.

- **Files:** all of this folder, plus `packages/keel-*`. The generator chooses them.
- **Options:** `--with-auth` adds [sign-up, sign-in and sign-out](../notes/EXAMPLE.md#accounts-and-sign-in), copied from Notes, and a home page that needs a signed-in person.
- **Check:** `npm run check` in the new app. In this repository, `npm run test -w @keel-starter/web -w @keel-starter/worker -w @keel-starter/contracts`.

## Web client

A React single-page app whose state lives in Redux: the store, the typed router, one RTK Query `api`, route requirements, a not-found page, the Redux recorder, and `src/copy.ts`, which holds every word a person reads.

- **Files:** `apps/web/`. The ones a feature touches are `src/store.ts`, `router.ts`, `pages.ts`, `requirements.ts`, `api.ts`, `copy.ts` and `app.tsx`; features go in `src/modules/<name>/`.
- **Depends on:** `@keel/core`, `router`, `live`, `devtools`, `ds`, with `lint` and `test` for development.
- **Rename:** the title in `index.html`, and the words in `src/copy.ts`.
- **Test:** `npm run test -w @keel-starter/web`

### An app with no web client

For a service that is only an HTTP API or an MCP server, delete `apps/web` after generating, then:

1. In the root `package.json`, take `-w apps/web` out of every script and `npm run build -w apps/web &&` out of `build`, and delete the `dev` script.
2. In `apps/worker/wrangler.jsonc`, delete the `assets` block.
3. Delete `packages/keel-core`, `keel-router`, `keel-devtools`, `keel-ds`, `keel-test` and `keel-live` (and `keel-form`, if you used `--with-auth`). Keep `keel-lint`.
4. Remove the web-only entries from the root `devDependencies` (React and React Redux and their types, Redux and Redux Toolkit, Vite and its React plugin, testing-library, happy-dom and uplot), then run `npm install` and `npm run check`. Keep `vitest` and the `overrides` entry.

These steps were followed on an app generated without sign-in, which then passed `npm run check`. With `--with-auth` the Worker keeps the sign-in routes, but that case has not been tried. To add [live updates](../notes/EXAMPLE.md#live-updates) later, put back `keel-live`, `keel-core` and `keel-router`.

## Worker and HTTP foundation

A Hono app with a request id on every response, errors as RFC 9457 problem bodies that never echo input, a generated OpenAPI document at `/api/openapi.json`, D1 with Drizzle migrations, and a test harness that runs against local D1 and real workerd. The table in [README.md](README.md#what-the-worker-foundation-holds) describes each file.

- **Files:** `apps/worker/`, and `packages/contracts/src/problem/`.
- **Depends on:** `hono`, `@hono/zod-openapi`, `drizzle-orm`; `wrangler` and `drizzle-kit` for development.
- **Rename:** `name`, `database_name` and, before deploying, `database_id` in `wrangler.jsonc`; the title and description in `src/app.ts`.
- **Test:** `npm run test -w @keel-starter/worker`

## Shared contracts

A browser-safe package of Zod schemas that the client and the Worker both import, so neither can drift from the other. The starter has only the error body; each feature adds a folder with its own `public.ts` and an entry in `exports`.

- **Files:** `packages/contracts/`.
- **Depends on:** `zod`.
- **Test:** `npm run test -w @keel-starter/contracts`
