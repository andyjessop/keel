# Application layout and domain ownership

Organise the application by feature within each runtime. Use the same feature name wherever the same concept appears. An agent tracing a note from the Keel client to its wire contract and on to its Worker operation should be able to search for `notes` in all three places. The app’s npm workspaces have these roles. Paths below are the real shape of `keel:apps/notes`, and a generated app has the same one. Each application root (`apps/starter/` and `apps/notes/` in the Keel repository) keeps its web client, Worker and contracts together. The starter carries the wiring every app needs and no features (the Worker's request id and problem responses, `env.ts`, `database.ts`, the empty D1 migration history, the test harness in `src/testing/` and the problem contract), and `--with-auth` adds the `session` feature to all three runtimes. Notes demonstrates actual features. The contracts package has one folder per feature (`notes`, `session` and `problem` in Notes), each with its own `public.ts` exported as a package subpath such as `@keel-notes/contracts/notes`.

```text
apps/
  web/src/modules/notes/           Keel client module following Keel's layout
  web/src/modules/notebooks/       Which notebooks I belong to, who is in one, and losing access
  worker/
    wrangler.jsonc                 Worker entry point, assets and bindings
    src/index.ts                   Exports the Hono app and the Durable Object class
    src/app.ts                     Composes the app: request id, origin check, feature routes, OpenAPI
    src/modules/notebooks/         Notebooks, members, their receipts; one file per operation
      live.ts                      The WebSocket upgrade route, publishing a change, removing a member in order
      object.ts                    The Durable Object: one per notebook, holds its sockets
      coordinator.ts               The object's ordering rules, with no Cloudflare in it
      object-schema.ts, migrations/ The object's own SQLite tables and their SQL history
    src/modules/attachments/       Reserve, upload (streamed to R2), finalise, list, download and the cron reclaim
      schema.ts, storage.ts        The two tables, the R2 key and the download's disposition header
    src/modules/notes/
      public.ts                    What other server modules may use
      create-note.ts               One operation per file, named for what the caller does
      rename-note.ts
      http.ts                      Hono routes for notes
      schema.ts                    Drizzle definitions for the tables notes owns
      notes.integration.test.ts    The operations against a real local D1
    migrations/d1/DB/              Ordered migration history for the DB binding
packages/
  contracts/src/notebooks/         Browser-safe Zod contracts owned by notebooks
  contracts/src/notes/             Browser-safe Zod contracts owned by notes
    public.ts                      Exported as the contracts package's ./notes entry
    model.ts                       Shared public identities and values
    operations.ts                  Semantic command, result and refusal
    api/notes-api.ts               HTTP binding
    mcp/notes-mcp.ts               MCP tool descriptions, schemas and result builders
    (events/, websocket/)          Added when a feature needs them. The live snapshot shape (`liveNotebook`)
                                   sits in notebooks/operations.ts
```

The Worker serves the built Keel assets and API at one origin, using the same public paths locally (`assets` and `run_worker_first` in `keel:apps/notes/apps/worker/wrangler.jsonc`). Give another Worker its own application workspace when its deployment or workload requires a separate lifetime.

These are placement rules. The rows below that name entries Notes hasn't built (a socket with commands of its own) say where such code goes when a feature needs it. Start a feature with the files its first operation uses. Use kebab-case filenames and name an operation after what the caller does. A small operation can live directly in `public.ts` until a separate file makes it easier to follow. As a file grows, `http.ts` can become `http/` inside the same feature. The feature keeps its public entry point.

| When the feature grows | Where the code goes |
| --- | --- |
| Another way to enter the app | Put `mcp.ts`, `queue.ts` or `live.ts` beside the operation in the feature serving the tool, consuming the message or serving the subscription. Put a Durable Object class in the owning feature’s `object.ts`. Root registration wires these entries to the runtime. Notes has both a `live.ts` and an `object.ts` in `notebooks`, and a `queue.ts` in `notebooks` and in `activity`. Its MCP endpoint is its own module, `modules/mcp/` (`http.ts` for the endpoint and its authentication, `server.ts` for the tools), because it serves a feature that belongs to the notes module and needs the tokens module to say who is calling, and neither of those should import it. The object needs the first page of notes, which the notes module owns, and notes already imports notebooks, so `object.ts` defines an abstract base and `keel:apps/notes/apps/worker/src/index.ts` extends it with the notes module's `firstPageProjection`; that class is the one Wrangler registers. The object's pure ordering rules are in `coordinator.ts` so they can be tested in Node. |
| Storage and migrations | Keep Drizzle tables and their constraints in the owning feature’s `schema.ts`. Put queries beside the operation, extracting `queries.ts` when several operations use them. A D1 migration can touch several features, so it belongs to its database’s ordered history. Keep SQLite migrations for a Durable Object class under its owning module’s `migrations/`. Wrangler’s class migration declarations belong in Worker configuration. If the feature owns files in R2, keep the metadata and the code that reads or writes the bytes with that owner: Notes' `modules/attachments/` has the table, the R2 key (`storage.ts`) and every `get`, `put`, `head` and `delete` of the bucket, and nothing else touches `ATTACHMENTS`. |
| Events and asynchronous work | The producer exports each CloudEvent contract from its feature in `packages/contracts` (Notes: `notes/events/note-events.ts`). The operation that commits the change creates the event and writes its outbox record in the same batch (`keel:apps/notes/apps/worker/src/modules/notes/events.ts`). Delivery code several features share is its own module: Notes has `modules/events/` (the outbox table, the dispatcher, the consumer runner and the quarantine). Each consumer is the `queue.ts` of the module whose effect it is (`modules/activity/queue.ts` writes activity, `modules/notebooks/queue.ts` tells the notebook's object), and `keel:apps/notes/apps/worker/src/queue.ts` at the root only lists them in order, so `index.ts` can register the `queue` and `scheduled` handlers. `../keel-events/SKILL.md` follows one event through all of it. A backend state machine belongs in the owning feature’s `machine.ts`. Put a durable workflow in its `workflow.ts`, and route a scheduled trigger from the Worker entry to the operation that owns the work (`keel:apps/notes/apps/worker/src/queue.ts` runs the outbox sweep and `reclaimAttachments` from one `scheduled` handler, each independent of the other). |
| Reusable package code | Give an independently consumed capability a named workspace under `packages/<capability>/`. Start with `src/public.ts` and declare its public entry points in `package.json` `exports`, following Keel’s package pattern. Keep its implementation and tests together under `src/`. A feature used by one application can stay in that application. |
| Tests, seeds and checks | Keep `*.test.ts` beside the rule it exercises, `*.integration.test.ts` beside an operation that needs a real local binding (`keel:apps/notes/apps/worker/src/modules/notes/notes.integration.test.ts` runs the operations against D1), and Keel’s `*.store.test.ts` beside the client behaviour. Seed data for local exploration is `keel:apps/notes/apps/worker/scripts/seed.mjs`. The root npm workspace keeps the shared TypeScript and Biome settings and exposes the ordinary `npm run check`. The verification skill uses Wrangler and the app’s actual entry points for the live journey. |

Other features import operations through the owner’s `public.ts`. `app.ts` imports each feature's `registerNotes` or `registerSession` from its `public.ts` to register the routes, and migration tooling can read the schema definitions it needs. Within a feature, handlers call domain operations. Domain operations may use private storage and provider code. Those operations have no dependency on Hono or the MCP SDK. Each runtime imports shared contracts through the contracts package’s feature exports. Packages expose documented entry points and have no dependency on an application. Keep Worker bindings, Drizzle rows and server credentials private to server code. These rules also apply when Keel’s full-stack Notes example consumes a reusable package.

On an ordinary feature change the agent can follow the same path again. For a bug it first reproduces the symptom in the running app through the entry point where the user experienced it, narrows it to the store, HTTP boundary or data owner, and leaves a regression test at the cheapest layer that can see it. A storage change starts with an empty binding, runs the declared schema setup and proves the affected read and write (`keel:apps/notes/apps/worker/src/migrations.integration.test.ts` does this for Notes). A deployment-sensitive change gets a preview check with its own bindings. The app’s feature map grows alongside the behaviour, so the next agent can find the relevant journey from the user’s words.

## Fat domain modules and thin handlers

Give each business decision one owner. A fat domain module exposes a small operation such as `renameNote(deps, actor, input)` and carries the knowledge required to perform it correctly. Its implementation can be an ordinary function with private helpers. “Fat” describes the responsibility it owns. File size and class count tell you little about that responsibility.

| Part | Responsibility |
| --- | --- |
| HTTP route, MCP tool or other incoming handler | Authenticate the incoming caller or establish the trusted delivery context. Validate the incoming wire data using its Zod contract, supply the actor and typed input to the operation, and translate its outcome. HTTP maps a revision conflict to Problem Details. MCP maps the same refusal to a tool result. A queue consumer acknowledges or retries according to the outcome. |
| Domain operation | Decide whether this actor may act on this resource, which state transitions are legal, what a repeated command means, which facts must commit together and which events that commit produces. Return an outcome in domain terms. Keep pure calculations and XState transitions here when they help express the rule. Keel’s Redux state continues to own the client interaction. |
| Storage and outgoing adapters | Implement reads, conditional writes, constraints and durable effects using the selected bindings. The domain owner specifies the atomic change. SQL enforces it even when callers race. A small module can use Drizzle directly. Extract a storage or provider adapter when it hides a concrete detail from the operation. |

For a rename, Hono validates the request and the session middleware identifies the editor. `keel:apps/notes/apps/worker/src/modules/notes/rename-note.ts` hands the change to `change-note.ts`, which applies it against the expected revision and writes the receipt in the same D1 batch, and `commit.ts` handles a replay. The HTTP handler can now return the new revision. When publication is added (Notes doesn't publish events yet), the outbox row commits in that same batch. The MCP tool `notes_rename` calls this same operation without learning which table holds notes or how a replay works.

**Use a second entry point to check the boundary.** If adding the MCP tool requires copying a permission check, testing a deadline, opening a transaction or publishing the same business event, move that responsibility into the owning operation. If changing an HTTP status requires editing the domain operation, move that mapping into the HTTP handler. This gives an agent a concrete test for both halves of the convention.

Use `../keel-contracts/contract-layout.md` for the full contracts tree and export conventions.
