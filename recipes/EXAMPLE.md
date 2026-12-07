You can read this file one section at a time: each section is one recipe and stands alone.

# Recipes

Small, complete pieces of code for shapes that the example apps don't show. Each folder has a `check.ts` that proves it. `npm run check:examples` at the repository root runs them all, and `npm run check` includes it.

Copy the folder's source files into your app; `check.ts` shows how they are meant to behave and can become your test. They are not workspaces or packages.

## A lifecycle the server owns

A timed hold: a person takes something for a while, renews or confirms it, and loses it at the deadline. A pure XState machine decides, a guarded SQL write enforces the same rules, and the checks cover restarts, stale timers and two writers racing.

- **Files:** `backend-state/machine.ts`, `store.ts`, `table.ts`. [backend-state/README.md](backend-state/README.md) explains each.
- **Depends on:** `xstate`, `zod`. `store.ts` uses `node:sqlite` to stand in for D1: write the same statements against D1 in a Worker.
- **Rename:** "hold" and its states to your own lifecycle.
- **Test:** `node --experimental-strip-types --disable-warning=ExperimentalWarning recipes/backend-state/check.ts`

## Contracts for several transports

One note read and renamed over HTTP, a two-way WebSocket, CloudEvents and MCP, all from one set of Zod schemas.

- **Files:** `contracts/src/`. [contracts/README.md](contracts/README.md) walks through them and says which parts Notes really builds.
- **Depends on:** `zod`, `@hono/zod-openapi`, `@modelcontextprotocol/sdk`.
- **Rename:** the note, its paths, the cookie name and the event source.
- **Test:** `npm run check:examples`, or copy `contracts/` out of the repository and run `npm ci && npm run check` there.

## The live wire format on its own

The frames `@keel/live` sends, as one file with no dependency on the package, for a client or server that can't use it.

- **Files:** `live-protocol/wire.ts`.
- **Depends on:** `zod`.
- **Test:** `node --experimental-strip-types live-protocol/check.ts` from `recipes/`. The check also compares it with `packages/live`, so that half needs this repository.

## Choosing a storage design

A mechanical comparison of candidate designs: it eliminates those that break a stated guarantee, and says when an unknown must be settled first.

- **Files:** `plan-slice/decide.ts`. [plan-slice/README.md](plan-slice/README.md) explains the inputs.
- **Depends on:** `zod`.
- **Test:** `node --experimental-strip-types plan-slice/check.ts` from `recipes/`
