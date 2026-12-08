You can read this file one section at a time: find the capability you need, and read the sections it says it needs first.

# Notes, capability by capability

Notes is a working application: notes in notebooks that people share, with live updates, attachments, access tokens, an MCP endpoint and a command line. [README.md](README.md) describes how it behaves.

## How to copy from Notes

Start from an app made from the [starter](../starter/EXAMPLE.md), then take one capability at a time. Paths below are inside this folder. A capability usually has a folder in up to three places:

| Part | Folder |
| --- | --- |
| Shared shapes | `packages/contracts/src/<name>/` |
| Server | `apps/worker/src/modules/<name>/` |
| Web client | `apps/web/src/modules/<name>/` |

After copying folders, wire them into your app's root files:

- **Contracts:** add `"./<name>"` to `exports` in `packages/contracts/package.json`.
- **Worker:** call the module's `register…(app)` in `src/app.ts`, add its bindings and per-request values to `src/env.ts`, and add its entries to `wrangler.jsonc`.
- **Database:** don't copy `migrations/d1/DB/`. Copy the module's `schema.ts`, then run `npm run db:generate -- --name <what-changed>` in your Worker and read the SQL.
- **Web:** add the module's reducers and middleware to `src/store.ts`, its routes to `router.ts`, its pages to `pages.ts`, what each page needs to `requirements.ts`, its cache tags to `api.ts`, and its stylesheet to `app.tsx`.
- **Words:** a web module's folder doesn't hold its words. Copy its area of `apps/web/src/copy.ts` (`copy.tokens` for `tokens/`) into your app's `copy.ts` as well, and a title in `copy.app.title` for each route you add. The module won't typecheck without them.

In every copied file, replace `@keel-notes/` with your app's scope. Then, and again after every `db:generate`, run `npx --no-install biome check --write` at your app's root: a new scope changes how imports sort, and the JSON Drizzle writes is not in the app's format, so `npm run lint` fails until you do. `npm run format` is not enough, because it doesn't sort imports.

Notes is one connected application, so some modules call others, and each section says which. Where a module you don't want is called, remove the call, and let your app's typecheck show you every place.

The contracts folders import from each other too. Most of it is small shared definitions in `notes/` (`commandId`, `commandHeaders`, `IDEMPOTENCY_HEADER`), which `tokens`, `notebooks` and `attachments` all use. If you take one of those without `notes`, move the definitions it needs into your own contracts.

The tests are wired to Notes too. The Worker's helpers in `apps/worker/src/testing/` create Notes' people, notes and bindings. Start from the starter's smaller helpers and add what your tests need from Notes'. The web tests import `apps/web/src/test/fixtures.ts`, which a new app doesn't have: write one with the few values your tests use (for tokens and the command line, `session` and `problem`). A section's "Copied tests" bullet, where it has one, says what else to change.

## Accounts and sign-in

Sign-up, sign-in and sign-out with Better Auth (email and password) on D1, a session cookie, a CSRF token on every unsafe request and an Origin check.

- **Get it:** `node scripts/new-app.mjs <dir> --name <app> --with-auth` does all of the copying and wiring below for a new app. Prefer that.
- **Files:** `session/` in contracts, Worker and web, and `copy.session` from the web client's `src/copy.ts`. Of the Worker folder, `plugins.ts` and `device-code.ts` belong to [the command line](#cli-and-device-sign-in): without it, have `authPlugins` return no plugins and drop the `deviceCode` export from `schema.ts`.
- **Needs:** nothing else from Notes.
- **Depends on:** `better-auth`, `drizzle-orm`; on the web, `@keel/form`.
- **Environment:** `BETTER_AUTH_SECRET`, `CSRF_SECRET`, `TRUSTED_ORIGINS` (see `apps/worker/.dev.vars.example`).
- **Wire in:** `app.use("/api/*", sameOriginGuard)` before any route, `registerSession(app)`, and the security schemes in `src/app.ts`.
- **Rename:** `SESSION_COOKIE` (`session/api/session-api.ts` in contracts), `appName` (`session/auth.ts`), the CSRF purpose label (`session/csrf.ts`), and `PUBLIC_UNSAFE` (`session/middleware.ts`), which lists `/api/mcp` and the command line's two `/api/session/device/` paths: remove those you don't have.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/app.integration.test.ts src/modules/session` and `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts session`

## HTTP API

A feature's whole path: a Zod contract that describes each route, Hono routes generated from it into OpenAPI, domain operations that check permission, and RTK Query endpoints that parse each response.

- **Smallest example:** the `tokens` module (list, create, revoke). It needs only accounts and sign-in, and the command definitions it imports from the `notes` contracts.
- **Fullest example:** the `notes` module (create, read, list with cursors, rename, archive). Every note belongs to a notebook and every change writes an event, so the Worker module needs [sharing](#sharing-a-resource) and [background events](#background-events). The web module also shows [attachments](#file-uploads) and the notebook's activity feed (`activity/` in contracts).
- **Files:** `tokens/` or `notes/` in contracts, Worker and web, and the same area of the web client's `src/copy.ts`.
- **Depends on:** the [Worker and HTTP foundation](../starter/EXAMPLE.md#worker-and-http-foundation), `@keel/core`.
- **Rename:** the paths in the contract's route definitions, and the cache tags.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/modules/tokens src/modules/notes`

## Writes that can be retried

A client sends a command id with each write. The Worker stores a receipt in the same D1 batch as the change, so a repeat returns the original result, and the same id with different input is refused. An expected revision stops two editors overwriting each other.

- **Files:** `apps/worker/src/modules/notes/commit.ts`, `change-note.ts`, `rename-note.ts`, `receipts.ts` and `schema.ts`; `database.ts` and `input-hash.ts` (the starter already has these two); `apps/web/src/modules/notes/redux/editor.ts` for what the client does with a conflict or an uncertain outcome.
- **Needs:** read these as a pattern; they are written against notes and notebooks.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/modules/notes/notes.integration.test.ts` and `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts notes.store`

## Pages and what they need

Typed routes, and for each one a list of things that must be true before it renders: a signed-in person, loaded data, access to the thing in the URL. The page shows loading, redirect, not-found or failure states without each component handling them.

- **Files:** `apps/web/src/router.ts`, `requirements.ts`, `pages.ts`, `app.tsx`, `copy.ts` (route titles and the failure panel are `copy.app`), and each module's `requirements.ts`.
- **Depends on:** `@keel/router`, `@keel/core/resolve` and `@keel/core/react`.
- **Test:** `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts not-found session`

## Forms

Field values, errors and submission as Redux state with `@keel/form`.

- **Files:** `apps/web/src/modules/session/redux.ts` and `react.tsx` (the simplest), `tokens/redux/creation.ts` with `tokens/react/token-form.tsx`, `notes/redux/editor.ts` with `notes/react/note-editor.tsx` (editing something that already exists). Their labels and validation messages are in `apps/web/src/copy.ts`.
- **Depends on:** `@keel/form`, `@keel/ds`.
- **Test:** `npm exec -w @keel-notes/web -- vitest run src/modules/session src/modules/notes/react/note-editor`

## Sharing a resource

An owner shares a notebook with another account by email, sees the members and removes one. Membership is checked in D1 on every request, so a removed member gets 404 at once.

- **Files:** `notebooks/` in contracts, Worker and web, and `copy.notebooks` from the web client's `src/copy.ts`.
- **Needs:** accounts and sign-in. The Worker module as it stands also holds the [live updates](#live-updates) object and a queue consumer, so it needs [background events](#background-events). To take sharing alone, leave out `object.ts`, `object-schema.ts`, `coordinator.ts`, `live.ts`, `queue.ts` and `migrations/`. Then in `http.ts` drop `registerLive` and `publishChange` and call `removeMember` where it calls `removeMemberInOrder`, and in `public.ts` drop `publishChange` and `liveConsumer`. This trimmed form has not been built or tested.
- **Rename:** "notebook" is the shared thing; rename it to yours throughout, including the sentences in `copy.notebooks`.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/shared-notebooks.integration.test.ts` and `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts shared-notebooks`

## Live updates

An open page sees other people's changes without reloading. One Durable Object per notebook holds the WebSockets and sends the revision and first page of notes to members only. A removed member's socket is closed.

- **Files:** `apps/worker/src/modules/notebooks/object.ts`, `object-schema.ts`, `coordinator.ts`, `live.ts` and `migrations/`; `drizzle.object.config.ts`; the `NotebookObject` class in `apps/worker/src/index.ts`; the `liveNotebook` schema and path in `packages/contracts/src/notebooks/operations.ts`; `liveQuery` in `apps/web/src/modules/notes/redux/catalogue.ts`; the `live` client in `apps/web/src/store.ts`.
- **Needs:** sharing, and something to send (Notes supplies `firstPageProjection` from the notes module).
- **Depends on:** `@keel/live`.
- **Environment:** in `wrangler.jsonc`, `durable_objects` and `migrations` (the class history). In Vite's proxy, `ws: true`.
- **Rename:** the class and binding names, and the socket path.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/modules/notebooks src/notebook-object.integration.test.ts src/live-notifications.integration.test.ts` and `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts live-notebooks`

## Background events

A change and its public CloudEvent are committed together to an outbox table. A dispatcher sends the rows to a Cloudflare Queue, straight after the commit and from a cron sweep. Consumers ignore a repeated delivery, and a delivery that keeps failing is quarantined.

- **Files:** `apps/worker/src/modules/events/`, `src/queue.ts`, the `queue` and `scheduled` handlers in `src/index.ts`; for what publishes and consumes, `modules/notes/events.ts` and `modules/activity/`; the event schemas in `packages/contracts/src/notes/events/`.
- **Needs:** `events/` calls no other module, but it parses Notes' event schema (`publicNoteEvent`), which you replace with yours. The activity consumer needs sharing.
- **Environment:** `queues` and `triggers` in `wrangler.jsonc`; the `EVENTS` binding; `EVENTS_LEASE_MS` is optional.
- **Rename:** the queue name, the event source `urn:keel:notes` and the event types `dev.keel.notes.*`.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/outbox.integration.test.ts src/dispatcher.integration.test.ts src/note-events.integration.test.ts`

## File uploads

A file is attached to a note in three requests: reserve, send the bytes, finalise. R2 holds the bytes and checks their hash; D1 decides who may read them. Unfinished reservations are swept up.

- **Files:** `attachments/` in contracts, Worker and web; `copy.attachments` from the web client's `src/copy.ts`; `reclaimAttachments` in `src/queue.ts`'s `scheduled`.
- **Needs:** accounts and sign-in, plus something to attach to. Here that is a note, so the module calls `notes`, and it publishes an event through `events`.
- **Environment:** the `ATTACHMENTS` R2 binding and a cron trigger; `ATTACHMENT_RESERVATION_TTL_MS` is optional.
- **Rename:** the bucket name; the note in paths, schema and `copy.attachments` becomes your own record.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/attachments.integration.test.ts` and `npm exec -w @keel-notes/web -- vitest run attachments` and `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts attachments`

## Access tokens

A signed-in person creates a token for a program, chooses what it may do and when it expires, and can revoke it. The secret is shown once and D1 keeps only its hash.

- **Files:** `tokens/` in contracts, Worker and web, and `copy.tokens` from the web client's `src/copy.ts`.
- **Needs:** accounts and sign-in.
- **Depends on:** `drizzle-orm`; on the web, `@keel/form` and `@keel/ds`.
- **Wire in:** in the Worker, `registerTokens(app)` after `registerSession(app)`, then generate the migration. In the web client, the `accessTokens` route, requiring `signedIn` and `tokensLoaded`; its page, `AccessTokensPage`; the `tokenForm` (`tokenForm.reducer`), `tokenReveal` (`revealReducer`) and `revocation` (`revocationReducer`) reducers; `tokenFormTarget.middleware` and `createTokensMiddleware()`; the `Tokens` cache tag in `api.ts`; and `tokens.css`.
- **Rename:** in contracts, `TOKEN_PREFIX` and the pattern in `tokenSecret` (`tokens/model.ts`), `TOKEN_AUDIENCE`, and the scopes, which are named after notes; in the Worker, the prefix in `modules/tokens/deps.ts`. In the web module, the scopes in `ACCESS_SCOPES` (`redux/creation.ts`), the scope the row checks (`react/token-row.tsx`) and the page's `router.href("notes")` link (`react.tsx`). In `copy.tokens`, the choices (`form.access`), the row's labels, the page's sentence about notes and the link's words.
- **Copied tests:** all four name Notes' scopes and `keel_pat_`: `tokens.test.ts` in contracts, `tokens.integration.test.ts` in the Worker, and `tokens.store.test.ts` and `react/tokens.test.tsx` on the web, the last of which also expects Notes' labels. In `tokens.store.test.ts`, the case that leaves the page goes to the `notes` route and stubs `/api/notebooks` and `/api/notes`: send it to a route of yours and stub what that page loads.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/modules/tokens` and `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts tokens`

## MCP server

`POST /api/mcp` is a Model Context Protocol server (Streamable HTTP, stateless) built on the official SDK. Its tools call the same operations as the HTTP routes, and its callers present an access token, never a cookie.

Every tool has a `title` and sets `readOnlyHint`, `destructiveHint` and `openWorldHint`, and the server gives its own title, website and icon.

**Making the server public.** As it stands, this server is for a person's own programs: they paste an access token into their client. A server that strangers will find and connect needs more. It needs OAuth sign-in, because OpenAI's plugin directory has no access-token option (December 2026). The `mcp-agent-discovery` skill makes a product and its server findable and checkable by an agent from its own domain, and `mcp-directory-listings` gets it into registries and directories. Notes has none of those files, because it is an example and not a product.

- **Files:** `apps/worker/src/modules/mcp/`; the tool schemas in `packages/contracts/src/notes/mcp/`; the icon, `apps/web/public/icon.svg`.
- **Needs:** [access tokens](#access-tokens), and operations for the tools to call (here, `notes`).
- **Depends on:** `@modelcontextprotocol/sdk`.
- **Wire in:** `registerMcp(app)`, and `"/api/mcp"` in `PUBLIC_UNSAFE` in `session/middleware.ts`. An app generated with `--with-auth` doesn't have that entry, and without it a program that sends no `Origin` header is refused with 403.
- **Rename:** the tools, the server name, title, icon and instructions in `server.ts`, and the realm in `http.ts`. Without a web client to serve the icon, leave `icons` out.
- **Test:** `npm exec -w @keel-notes/worker -- vitest run src/mcp.integration.test.ts`

## CLI and device sign-in

`keel-notes` is a command-line client with `login`, `logout`, `whoami`, `notes list` and `notes create`. It signs in with the OAuth device authorisation flow (RFC 8628), through Better Auth, so the person types their password only into the web app.

A sign-in goes like this. `login` asks the Worker for a pair of codes and prints a link to `/device` with the short one. The person opens it, signs in if they need to, checks that the page shows the code their terminal shows, and presses Approve. Meanwhile the command line polls with the long code, which nobody sees, and once the approval is recorded the Worker answers with a new session token. The command line saves it in a file only its owner can read, and sends it as `authorization: Bearer <token>`, only to the server that issued it.

To try it from the Keel repository root, build the web client so that the Worker can serve the approval page, and start the Worker:

```sh
npm run build -w @keel-notes/web
npm run dev -w @keel-notes/worker
```

Then, in a second terminal, add Ada and two notes, and sign in as the command line:

```sh
npm run seed -w @keel-notes/worker
npm run cli -w @keel-notes/cli -- login
npm run cli -w @keel-notes/cli -- notes list
```

**What a command-line sign-in can do.** It is a full session, not a scoped token. Better Auth's `bearer()` plugin makes every route that reads the session accept the token, so the command line can do whatever the person can, including creating access tokens, sharing notebooks and approving another device. The CSRF and Origin checks still apply to its writes, which is why it reads the CSRF token from `GET /api/session` and sends the server's own origin. Signing out ends the session. Where a program should have less than the whole account, give it an [access token](#access-tokens) instead.

**Before you deploy it.** Put a rate limit on `/api/session/device/code`, `/token` and `/check`. These routes call Better Auth's server API, so Better Auth's own rate limit doesn't apply to them, and nothing in this example adds one. A code that nobody finishes also stays in the `device_code` table until you delete it.

- **Files:** `apps/cli/`; `device/` in contracts, Worker and web; `copy.device` from the web client's `src/copy.ts`; `apps/worker/src/modules/session/plugins.ts` and `device-code.ts`; `apps/worker/src/cli.integration.test.ts`.
- **Needs:** [accounts and sign-in](#accounts-and-sign-in). The `notes` commands need Notes' API: replace `apps/cli/src/notes.ts`, `src/notes.test.ts` and `src/commands/notes/` with commands for your own. The `keel-cli` skill says how to add one, test it and try it.
- **Depends on:** `@oclif/core`, `@clack/prompts`, and Node 22.18 or later, which runs the TypeScript sources as they are, with no build step. To publish the command line to npm you would have to add a build, because Node doesn't strip types from files under `node_modules`.
- **Environment:** the command line reads `KEEL_NOTES_URL` (or `--url`) and `KEEL_NOTES_CLI_CONFIG_DIR`. The Worker needs nothing new.
- **Wire in:** in the Worker, `plugins: authPlugins()` in `session/auth.ts`, the `deviceCode` export in `session/schema.ts` (then generate the migration), the `authFor` export in `session/public.ts`, the two device paths in `PUBLIC_UNSAFE`, and `registerDevice(app)` after `registerSession(app)`. In the web client, the `device` route with its `user_code` query, requiring `signedIn`; its page; the `deviceForm` and `device` reducers; `deviceFormTarget.middleware` and `createDeviceMiddleware()`; and `device.css`. In your root `package.json`, add `-w apps/cli` to the `format`, `lint`, `test` and `typecheck` scripts, and describe `apps/cli` in your `AGENTS.md` and `README.md`.
- **Rename:** `DEVICE_CLIENT_ID` (`device/model.ts` in contracts); in the command line, the `keel-notes` command name (`bin` and `oclif.bin` in `package.json`, and the messages that quote it), the `KEEL_NOTES_` variables, the settings folder name (`src/store.ts`), `DEFAULT_URL` (`src/server.ts`), the package's `description` and the `notes` entry in `oclif.topics`, the `NotesCommand` class and its `--url` description (`src/command.ts`), and "Sign in to Notes" (`src/commands/login.ts`). In the web client, the `router.href("notes")` link in `device/react.tsx` and its words, `copy.device.page.notesLink`.
- **Copied tests:** in the command line, `account.test.ts` expects the client id `keel-notes-cli`, and `local.test.ts` the `keel-notes` folder and `KEEL_NOTES_CLI_CONFIG_DIR`. In the Worker, `device.integration.test.ts` shows that the session can write by posting to `/api/notes` and reading it back: use a write of your own. `cli.integration.test.ts` runs Notes' seed script and notes commands: have it sign up its own account, make its own data through the API and run your commands. On the web, `device.store.test.ts` leaves the page by going to `accessTokens`: without access tokens, go to another route of yours and stub what it loads.
- **Test:** `npm run test -w @keel-notes/cli`, `npm exec -w @keel-notes/worker -- vitest run src/modules/device src/cli.integration.test.ts` and `npm exec -w @keel-notes/web -- vitest run --config vitest.store.config.ts device`
- **Try it in your app:** give the command line `--url` with your Worker's origin and set `<APP>_CLI_CONFIG_DIR` to a temporary folder. Without the folder, `login` saves a session in the person's real settings and replaces whatever sign-in was there.

## Tests

Three kinds: store tests that run the real client store in Node with scripted replies, component tests, and Worker tests against local D1 or a whole Worker in workerd.

- **Files:** `apps/web/src/test/`, `apps/web/vitest.config.ts` and `vitest.store.config.ts`; `apps/worker/src/testing/` and `vitest.config.ts`.
- **Depends on:** `@keel/test`.
- **Test:** `npm run test -w @keel-notes/web -w @keel-notes/worker -w @keel-notes/contracts -w @keel-notes/cli`
