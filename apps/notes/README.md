# Keel Notes example

The Keel example app: a complete web client that uses every part of the framework, in the same application-root shape as the starter.

```text
package.json          Application root: workspaces apps/*, packages/*, keel/packages/*
tsconfig.base.json    Shared TypeScript settings
biome.json            Shared Biome settings
AGENTS.md             Pointer to Keel's skills
apps/web              @keel-notes/web: the Keel client
apps/worker           @keel-notes/worker: Cloudflare Worker (Hono) and wrangler.jsonc
packages/contracts    @keel-notes/contracts: shared, browser-safe Zod shapes
```

## Lockfile policy

This folder is not an npm workspace of the Keel repository. The repository's root `package.json` lists `apps/notes/apps/web`, `apps/notes/apps/worker` and `apps/notes/packages/contracts` explicitly, and the repository's one root `package-lock.json` locks them. Don't run `npm install` in this folder inside the Keel checkout: it would create a second lockfile and a nested `node_modules`. Install and run scripts from the repository root, for example `npm run dev -w @keel-notes/web`.

A copied app is its own npm project. Copy this folder's contents to the new repository's root, add Keel as the `keel/` submodule, and run `npm install` there. That creates the app's own `package-lock.json`, which you commit; CI then uses `npm ci`. Don't copy the framework's lockfile. The `devDependencies` in `package.json` repeat the versions the framework root pins, so a copied app starts from the same set. The `keel-start-app` skill has the full procedure.

## The Worker

`apps/worker` is a real backend: Better Auth sessions (email and password) on D1, private notes with idempotent, revision-checked writes, and an OpenAPI document at `/api/openapi.json`. D1 is the authority for users, sessions, notes, notebook membership and write receipts, and `apps/worker/migrations/d1/DB/` is its one ordered migration history.

From the Keel repository root:

```sh
npm run dev -w @keel-notes/worker          # makes .dev.vars, migrates local D1, serves http://127.0.0.1:8787
npm run seed -w @keel-notes/worker         # signs up ada@example.com / keel-demo-1 with two notes (needs the Worker running)
npm run db:generate -w @keel-notes/worker -- --name <change>   # after editing a schema.ts
```

Secrets come from `apps/worker/.dev.vars` (ignored by git; `.dev.vars.example` shows the names). `npm run dev` creates it with fresh random secrets if it is missing. For deployment use `wrangler secret put`.

The routes are `GET|POST /api/session`, `POST /api/session/sign-up`, `DELETE /api/session`, and `GET|POST /api/notes`, `GET /api/notes/{noteId}`, `POST /api/notes/{noteId}/rename|archive`. Every unsafe request needs the session cookie `keel_notes_session`, the `x-csrf-token` header from the public session and a same-origin `Origin` header; every note mutation also needs an `idempotency-key` header holding a UUID. Origins other than the Worker's own (for example the Vite dev server) are listed in `TRUSTED_ORIGINS`.

## Running the web client

From the Keel repository root, `npm run dev -w @keel-notes/web` starts Vite at http://localhost:5173 with the in-memory fixture server (`apps/web/dev-server.ts`). Sign in with any email and the password `keel`. The fixture stays until the web client is switched to the Worker.
