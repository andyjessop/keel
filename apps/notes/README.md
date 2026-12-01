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

## Running the web client

From the Keel repository root, `npm run dev -w @keel-notes/web` starts Vite at http://localhost:5173 with the in-memory fixture server (`apps/web/dev-server.ts`). Sign in with any email and the password `keel`. The fixture stays until the Notes Worker replaces it.
