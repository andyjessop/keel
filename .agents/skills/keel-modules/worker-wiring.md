# Wire Worker dependencies

Start with the call the feature's caller should make. For example, renaming a note takes a signed-in actor and a rename command. The notes module owns the access check, the revision check and the atomic write, so the caller can ask for a rename without knowing their order.

- **Wire dependencies where their lifetime begins.** In a Hono handler, take the bindings the feature uses from `c.env`. A Durable Object builds its Drizzle client from its own storage (`drizzle(ctx.storage)` in `keel:apps/notes/apps/worker/src/modules/notebooks/object.ts`, for the object's own tables) and from the Worker's D1 binding for the notebook's data (`drizzle(env.DB)`), so the same operations a route calls, such as `removeMember`, run unchanged inside the object. Keep the Hono context and the full Worker environment at the entry point. Keep request-specific state local to the call.
- **Distinguish dependencies from inputs.** A database, a clock and an id generator are dependencies. The actor and the command belong to this call. Take the actor from the authenticated session, and validate the incoming command with the shared Zod contract at the transport boundary. Keep dependency types on the server.
- **Use the smallest shape that works.** For one operation, an ordinary function with explicit parameters is enough. When several operations share dependencies, one small interface can carry them. Import pure functions directly. Use an existing client type where it fits. Add an adapter when it hides a concrete detail the caller would otherwise have to understand.

Notes' attachments module takes its bucket the same way: `AttachmentsDeps` (`keel:apps/notes/apps/worker/src/modules/attachments/deps.ts`) holds the Drizzle database, the R2 bucket, the clock, the id generators, the reservation lifetime and the test-only failure switches, built per request from `c.env` by `systemDeps(db, env)`, so a test can give an operation a bucket without the Hono context.

Notes does this with one interface, `NotesDeps`, in `keel:apps/notes/apps/worker/src/modules/notes/deps.ts`: the Drizzle database, `now`, `newNoteId` and `newEventId`. The notebooks module has `NotebooksDeps` (`db`, `now`, `newEventId`), which `NotesDeps` satisfies, so one set of dependencies serves both. `systemDeps(db)` supplies the real clock and random ids, and a test supplies fixed ones. Every operation has the same shape, `(deps, actor, input) => outcome`. In a route (`keel:apps/notes/apps/worker/src/modules/notes/http.ts`), after the session middleware and the shared validation have run:

```ts
const deps = (c: Context<AppEnv>): NotesDeps => systemDeps(drizzle(c.env.DB));

const outcome = renameOutcome.parse(
  await renameNote(deps(c), c.get("actor"), renameFromHttp(c.req.valid("param"), c.req.valid("header"), c.req.valid("json"))),
);
```

The route maps the outcome to HTTP. The Durable Object is a second caller of one operation today: the owner's remove-member request goes through the notebook's object, which calls the same `removeMember` the route would. The MCP endpoint is a third: the `notes_rename` tool (`keel:apps/notes/apps/worker/src/modules/mcp/server.ts`) calls the same `renameNote` with the actor its bearer token resolved to and the input the SDK validated against the same `renameInput`, builds its own `NotesDeps` from `c.env.DB` in the same way, and so gets the same access, revision and replay rules without a line of them of its own.

A generated app already has the wiring this skill assumes. `keel:apps/starter/apps/worker/src/env.ts` declares `Bindings` (the D1 binding `DB`), `Variables` (the request id) and `AppEnv`, and a module that needs another binding or a per-request value adds it there. `keel:apps/starter/apps/worker/src/app.ts` is where each module's `register...` function is called, after the request-id middleware, and `keel:apps/starter/apps/worker/src/database.ts` gives an operation `runBatch`, which sends a guarded change and its receipt to D1 as one batch. With `--with-auth` the session module's `register...`, `sameOriginGuard` and the session bindings are added to those same files (`../keel-start-app/SKILL.md`).

**Check the result.** Follow one real call from the entry point to the owner. Every dependency should be visible where it is supplied. If a caller has to fetch a row, check the revision and then tell the module to rename, move that decision into the module. Exercise the outcome through the running app with the normal local bindings.
