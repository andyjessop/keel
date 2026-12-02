# Keel starter

The starting point for a new Keel app, as a copyable application root: every root file of the web client, no modules.

```text
package.json          Application root: workspaces apps/*, packages/*, keel/packages/*
tsconfig.base.json    Shared TypeScript settings
biome.json            Shared Biome settings
AGENTS.md             Pointer to Keel's skills
apps/web              @keel-starter/web: the Keel client
apps/worker           @keel-starter/worker: Cloudflare Worker (Hono) and wrangler.jsonc
packages/contracts    @keel-starter/contracts: shared, browser-safe Zod shapes
```

## Starting an app from it

Run this from the Keel checkout, giving the new app's name and a directory that is missing or empty and outside the checkout:

```sh
node scripts/new-app.mjs ../booking --name booking
```

The script initialises a git repository there, adds Keel as the `keel/` submodule pinned to the checkout's commit, copies this folder from that commit to the new root, renames the `@keel-starter/*` workspaces to the app's namespace (`@booking/*`), links `CLAUDE.md`, `.agents/skills` and `.claude/skills` to the app's agent instructions and Keel's skills, runs `npm install` and formats the result. It stages everything and commits nothing. The `keel-start-app` skill has the whole procedure, including the manual equivalent.

## Lockfile policy

This folder is not an npm workspace of the Keel repository. The repository's root `package.json` lists `apps/starter/apps/web`, `apps/starter/apps/worker` and `apps/starter/packages/contracts` explicitly, and the repository's one root `package-lock.json` locks them. Don't run `npm install` in this folder inside the Keel checkout: it would create a second lockfile and a nested `node_modules`. Install and run scripts from the repository root, for example `npm run dev -w @keel-starter/web`.

A copied app is its own npm project. Its `npm install` creates the app's own `package-lock.json`, which you commit; CI then uses `npm ci`. The framework's lockfile is never copied. The `devDependencies` in `package.json` repeat the versions the framework root pins, so a copied app starts from the same set.

Two files differ in a generated app because of where they sit. `biome.json` is the root Biome configuration here too: the workspaces' own `biome.json` files extend it, and it excludes `keel/`. The Vitest configs set resolve conditions for both Vite and its SSR environment, so the store tests read `@keel/*` source from the `keel/` submodule and need no built `dist/` folders.
