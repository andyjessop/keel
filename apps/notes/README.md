# Keel Notes example

The Keel example app: a complete web client that uses every part of the framework, in the same application-root shape as the starter.

```text
package.json          Application root: workspaces apps/*, packages/*
tsconfig.base.json    Shared TypeScript settings
biome.json            Shared Biome settings
AGENTS.md             What an agent reads first
apps/cli              @keel-notes/cli: the keel-notes command line
apps/web              @keel-notes/web: the Keel client
apps/worker           @keel-notes/worker: Cloudflare Worker (Hono) and wrangler.jsonc
packages/contracts    @keel-notes/contracts: shared, browser-safe Zod shapes
```

## Lockfile policy

This folder is not an npm workspace of the Keel repository. The repository's root `package.json` lists `apps/notes/apps/cli`, `apps/notes/apps/web`, `apps/notes/apps/worker` and `apps/notes/packages/contracts` explicitly, and the repository's one root `package-lock.json` locks them. Don't run `npm install` in this folder inside the Keel checkout: it would create a second lockfile and a nested `node_modules`. Install and run scripts from the repository root, for example `npm run dev -w @keel-notes/web`.

Don't start a new app by copying this whole folder. Make one from the starter with `scripts/new-app.mjs` ([apps/starter/README.md](../starter/README.md)), then copy the capabilities it needs from here, one section of [EXAMPLE.md](EXAMPLE.md) at a time.

## The Worker

`apps/worker` is a real backend: Better Auth sessions (email and password) on D1, notes in notebooks, with idempotent, revision-checked writes, and an OpenAPI document at `/api/openapi.json`. Everyone has a personal notebook, created the first time it is needed. Its owner can share it with another existing account by email, see who belongs to it and remove a member. Members read and write its notes but can't change who belongs. Removing a member takes effect on their very next request: every read and write answers 404, and the notebook leaves their list. D1 is the authority for users, sessions, notes, notebook membership and write receipts, and `apps/worker/migrations/d1/DB/` is its one ordered migration history.

A notebook that someone has shared is also live. `GET /api/notebooks/{notebookId}/live` is a WebSocket that sends the notebook's revision and its first page of notes whenever it changes, to members only. Each notebook has one SQLite-backed Durable Object (`NotebookObject`) that holds its sockets and delivers those snapshots; it holds no notes and no member list of its own, only the decisions it needs to finish a member's removal after a restart (`migrations/` beside `src/modules/notebooks/object.ts`). Removing a member closes their open sockets with close code 4003, and their reconnect is refused. The Worker tells the object about a commit straight after responding, which is only a fast path. Every note change also commits a public CloudEvent (`dev.keel.notes.created.v1`, `renamed.v1`, `archived.v1`, or `attachment.added.v1` when an attachment becomes ready) to a transactional outbox in D1, in the same batch as the change. A dispatcher, run after each commit and by a cron trigger every minute, sends outbox rows to a Cloudflare Queue (`keel-notes-events`), and the Worker's own queue consumer, idempotently, writes one activity line per event and hands the event to the notebook's object, which puts it in each member's next snapshot as `lastEvent`. So a commit whose fast-path notification is lost still reaches an open page, and an event delivered twice adds one activity line. A delivery that is malformed, unknown or has used up its attempts is kept in `event_quarantine`, and an outbox row that could not be sent after eight attempts is left `failed`, for an operator. `GET /api/notebooks/{notebookId}/activity` lists a notebook's newest activity to its members. Membership changes have no event and still rely on the fast path. The web client opens the socket for whichever notebook is open: a shared one named in the URL, or your own on plain `/notes` (its first page comes over HTTP, then the socket takes over), so edits by a member appear without a reload.

### Attachments

A member can attach a file to a note, see a note's attachments and download one. The note's page shows the section; the attachments module (`apps/worker/src/modules/attachments/`) owns who may do what and whether an attachment is ready, and R2 (the `ATTACHMENTS` binding, local in development) owns the bytes, under `attachments/<attachment id>` and never a file name. It is three requests:

1. `POST /api/notes/{noteId}/attachments` reserves room. It takes the file name, its media type, its size (at most 10 MiB) and its SHA-256, and a command id in `idempotency-key`, and answers with the new attachment's id and the path to send the bytes to. Nothing is visible to other members yet. A note holds at most 25 attachments.
2. `PUT /api/attachments/{attachmentId}/content` takes the bytes as `application/octet-stream`. The request must declare the reserved size in `Content-Length`, and the Worker streams the body straight into R2 with the reserved SHA-256 for R2 to check as it writes, then reads the stored object's size and checksum back. A body of another size or hash is refused with 422 and nothing is kept. Only the person who reserved it may send it, and sending the same bytes again is harmless.
3. `POST /api/attachments/{attachmentId}/finalise` checks the stored bytes once more and makes the attachment ready, in one D1 batch with a rise in the notebook's revision, the command's receipt and the public event `dev.keel.notes.attachment.added.v1`. Replaying the command returns the same receipt.

`GET /api/notes/{noteId}/attachments` lists the ready attachments and `GET /api/attachments/{attachmentId}/content` streams one, with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and a sandboxing `Content-Security-Policy`. Access is the membership of the note's notebook, checked in D1 on every request, so an outsider and a removed member both get 404, exactly as for an id that doesn't exist, and a reserved attachment can't be read by anyone. A reservation lasts an hour (`ATTACHMENT_RESERVATION_TTL_MS`); the cron sweep deletes the ones that ran out, with any bytes they left in R2, and never touches a ready attachment. `.dev.vars.example` lists the two switches (`FAULT_ATTACHMENT_FAIL_BEFORE_FINALISE`, `FAULT_ATTACHMENT_LOSE_FINALISE_REPLY`) that interrupt one attachment's finalise once, so a retry can be watched; leave them unset.

On the web, the note's page lists its attachments with a Download link for each and a file control. A chosen file starts at once and shows which step it is on. A step that fails says why and offers "Try again", which keeps the same command ids when the outcome was uncertain and starts a new attempt when the server refused. `docs/evidence/attachments.md` records a run.

### The MCP endpoint

`POST /api/mcp` is a Model Context Protocol server (Streamable HTTP, stateless, one JSON body per request) built on the official TypeScript SDK. It offers three tools, `notes_get`, `notes_list` and `notes_rename`, whose descriptions and input and output schemas are `packages/contracts/src/notes/mcp/notes-mcp.ts`. They call the same operations the HTTP routes call, so a rename over MCP and over HTTP share one receipt per `commandId`, and an open page sees the change.

The caller is authenticated by a personal access token, not by the browser's cookie. A signed-in person creates one on the web client's Access tokens page (`/access-tokens`), choosing a name, whether it may only read or also rename, and how long it lasts (7, 30 or 90 days). Its secret (`keel_pat_` and 43 characters) is shown once; D1 keeps only its SHA-256. Send it as `Authorization: Bearer <token>`. The token works at `/api/mcp` only and nowhere else in the API, and the routes that create, list and revoke tokens (`GET|POST /api/access-tokens`, `POST /api/access-tokens/{tokenId}/revoke`) take the session cookie alone. Revoking a token, or its expiry, takes effect on the next request, because every request looks the token up. A read-only token can call `notes_get` and `notes_list`; `notes_rename` needs the write scope and otherwise returns an error result naming `insufficient_scope`.

A refusal such as `not_found` or `revision_conflict` comes back as an MCP result with `isError: true` and the public code in `structuredContent`; a missing, malformed, expired or revoked token is an HTTP 401 with `www-authenticate: Bearer`; GET and DELETE are 405. A request may leave out `Origin`, as a program does, but one that names another site is refused with 403. The endpoint is not in `/api/openapi.json`, which documents the routes a browser uses; the token routes are.

```sh
# a throwaway client, with a token you made in the web client
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:8787/api/mcp --transport http \
  --header "Authorization: Bearer $TOKEN" --method tools/list
```

From the Keel repository root:

```sh
npm run dev -w @keel-notes/worker          # makes .dev.vars, migrates local D1, serves http://127.0.0.1:8787
npm run seed -w @keel-notes/worker         # signs up ada@example.com / keel-demo-1 with two notes (needs the Worker running)
npm run db:generate -w @keel-notes/worker -- --name <change>   # after editing a schema.ts
npm run db:generate:object -w @keel-notes/worker -- --name <change>   # after editing notebooks/object-schema.ts
```

Secrets come from `apps/worker/.dev.vars` (ignored by git; `.dev.vars.example` shows the names). `npm run dev` creates it with fresh random secrets if it is missing. For deployment use `wrangler secret put`. `.dev.vars.example` also lists three test-only failure switches (`FAULT_CRASH_AFTER_SEND`, `FAULT_SKIP_LIVE_NOTIFY`, `FAULT_SKIP_AFTER_COMMIT_DISPATCH`) for watching the event pipeline recover, and two for attachments; leave them unset.

The routes are `GET|POST /api/session`, `POST /api/session/sign-up`, `DELETE /api/session`, `POST /api/session/device/code|token|check|approve|deny` ([the command line's sign-in](EXAMPLE.md#cli-and-device-sign-in)), `GET|POST /api/access-tokens`, `POST /api/access-tokens/{tokenId}/revoke`, `POST /api/mcp` (bearer token, described above), `GET|POST /api/notes` (your personal notebook), `GET /api/notes/{noteId}`, `POST /api/notes/{noteId}/rename|archive`, `GET|POST /api/notes/{noteId}/attachments`, `PUT|GET /api/attachments/{attachmentId}/content`, `POST /api/attachments/{attachmentId}/finalise`, `GET /api/notebooks`, `GET|POST /api/notebooks/{notebookId}/notes`, `GET|POST /api/notebooks/{notebookId}/members`, `GET /api/notebooks/{notebookId}/activity`, `POST /api/notebooks/{notebookId}/members/{userId}/remove` and the WebSocket `GET /api/notebooks/{notebookId}/live` (it needs the session cookie and a same-origin `Origin`, and answers refusals with a close code, 4001 or 4003, rather than an HTTP status). Every unsafe request, apart from sign-up, sign-in and the command line's `device/code` and `device/token`, needs the session cookie `keel_notes_session` (or the bearer token of a command line the person approved), the `x-csrf-token` header from the public session and a same-origin `Origin` header; every note mutation (and an attachment's reserve and finalise) also needs an `idempotency-key` header holding a UUID. Origins other than the Worker's own (for example the Vite dev server) are listed in `TRUSTED_ORIGINS`.

## Running the web client

The client is a real client of that Worker. There is no in-memory server.

**With Vite, for everyday work.** From the Keel repository root, start the Worker, then the client:

```sh
npm run dev -w @keel-notes/worker    # http://127.0.0.1:8787
npm run dev -w @keel-notes/web       # http://127.0.0.1:5173
```

Open http://127.0.0.1:5173 and create an account on the sign-up page (name, email, a password of at least eight characters). Or run `npm run seed -w @keel-notes/worker` and sign in as `ada@example.com` with the password `keel-demo-1`. Vite forwards every `/api` request, including the live WebSocket, to the Worker. Set `NOTES_WORKER_PORT` if the Worker listens elsewhere (`wrangler dev --port 0` picks a free port and prints it). The browser still sends `Origin: http://127.0.0.1:5173`, so that origin must be in the Worker's `TRUSTED_ORIGINS`; the generated `.dev.vars` has it.

**At one origin, as deployed.** Build the client, then run only the Worker. It serves `apps/web/dist` and the API from the same origin, which is where the session cookie, the CSRF token and the Origin check behave as they do in production:

```sh
npm run build -w @keel-notes/web
npm run dev -w @keel-notes/worker    # http://127.0.0.1:8787
```

For an isolated run (fresh database, free port) use Wrangler's own flags from `apps/worker`: `wrangler d1 migrations apply DB --local --persist-to <dir>`, then `wrangler dev --local --port 0 --persist-to <dir>`, and read the address from its `Ready on` line.

## Driving the store without a browser

`createAppStore` takes its `origin`, `fetch`, `router` and, for live notebooks, a `live` client (it opens real WebSockets by default), and nothing in its import graph needs a DOM or a bundler (the module styles are imported by `src/app.tsx`, not by the modules). So the same actions the UI dispatches can run in Node against a running Worker, with a `fetch` that keeps cookies, because Node's has no cookie jar:

```ts
const store = createAppStore({ origin, fetch: cookieJarFetch, router: createTestRouter() });
await store.dispatch(router.navigate("signUp"));
store.dispatch(signUpForm.actions.fieldChanged("email", "ada@example.com"));
// ... then submit, wait on the store with subscribe, and read it with selectors.
```

Run such a script with `tsx --conditions=@workspace/source` from `apps/web`. The wrapper must send the `Origin` header a browser would, because the Worker refuses unsafe requests without it.
