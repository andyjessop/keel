# Evidence: rename a note over MCP with a personal access token

Run on 2 December 2026 against commit `b4eddab` on `keel/shared-notes`. Everything ran locally; nothing was deployed.

The change: the Notes Worker serves a stateless Streamable HTTP MCP endpoint at `POST /api/mcp`, built on the official TypeScript SDK (`@modelcontextprotocol/sdk` 1.32.2). Its tools, `notes_get`, `notes_list` and `notes_rename`, take the operations' own input schemas and call the same `getNote`, `listNotes` and `renameNote` the HTTP routes call. The caller is a personal access token that a signed-in person creates on a new Access tokens page (name, read or read-and-rename, 7, 30 or 90 days, audience `/api/mcp`). Its secret is shown once, and D1 stores only a SHA-256 of it (migration `0003_access_tokens.sql`). The endpoint looks the token up on every request.

## Environment

- Built client (`npm run build -w @keel-notes/web`) served with the API at one origin by `wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh dir>` (Wrangler 4.170.0, Node 22.22.2), after `wrangler d1 migrations apply DB --local` applied all four D1 migrations to empty storage. The Worker was stopped by PID afterwards (the Wrangler process and its one workerd child), and nothing was left running for that state directory.
- One Playwright 1.65.1 Chromium context (headless), Ada, signing up and working through the real pages. It created her note, made her tokens and revoked one in the UI, and stayed open on `/notes` while a separate process used MCP.
- The MCP client was a standalone Node script outside the repository that imports the SDK's own `Client` and `StreamableHTTPClientTransport` from the repository's `node_modules` and sends `Authorization: Bearer <token>`. It has no cookie and sends no `Origin`. The secret was copied from the page into a file with mode 0600 for the script to read; it is not in any output below.
- Real: workerd, local D1, the notebook's Durable Object, the local Queue with the Worker's own consumer, Better Auth sessions, the Notes web client, real WebSockets, the SDK's server and client. Nothing was mocked.
- The built client has no `keel.actions()` or `keel.state()`: `installDevtoolsGlobal` runs only in a Vite development build. The store was read through the page (what it shows) and the API requests it made, not through the recorder.

## Observations

| Actor | Action | Expected | Observed |
| --- | --- | --- | --- |
| Ada | Sign up, create "Meeting notes" in the UI | A note at revision 1 | The page showed "Meeting notes" and its body. Notebook "Live: notebook revision 1" |
| Ada | Open Access tokens from the notes page | An empty list that says so | "No access tokens" |
| Ada | Create "Read only probe" (Read notes), then dismiss its secret, then create "Evidence writer" (Read and rename notes) | Each secret is shown once | Each secret appeared in a copy control with "It won't be shown again". It is `keel_pat_` and 43 characters, 52 in all. The list showed both tokens with "Read only" and "Read and write", the last four characters of each (`…EcBg`, `…Afl0`) and "Expires Jan 1, 2027" |
| Ada | Dismiss the second secret and reload the page | The secret is gone | The page's HTML did not contain the secret after the reload |
| Ada's page | Open the notes list and leave it open | A live list | "Meeting notes", "Live: notebook revision 1" |
| SDK client, writer token | `initialize`, `tools/list` | Server, capabilities, three tools with input and output schemas | Server `keel-notes` 0.1.0, capability `tools`, the instructions string. Tools `notes_get` (required `noteId`), `notes_list` (no required input), `notes_rename` (required `noteId`, `commandId`, `expectedRevision`, `title`). Every input schema has `additionalProperties: false`, every tool has an output schema with one member, `result`, and annotations: reads `readOnlyHint` true, rename `readOnlyHint` false, `idempotentHint` true. `commandId` is `format: uuid`, `expectedRevision` an integer from 0, `title` 1 to 200 characters |
| SDK client | `notes_list`, `notes_get` | Ada's note, at revision 1, with its body | `notes_list`: the one note. `notes_get`: `{ ok: true, snapshot: { note: { id, title, body, archived: false, updatedAt }, revision: 1 } }`, nothing else, and a text line with the title, revision and body |
| SDK client | `notes_rename` to "Renamed over MCP", revision 1, new commandId `3b08591f-…f00a` | A receipt at revision 2 | `isError` false, `structuredContent.result` `{ ok: true, receipt: { commandId: 3b08591f-…, eventId: 06231a20-…, revision: 2 } }`, text "Note renamed. It is now at revision 2." The whole client run took 200 ms |
| SDK client | The same call again, same commandId | The original receipt | The same receipt, field for field, with the same event id |
| SDK client | Rename at the stale revision 1, new commandId | A domain refusal | `isError` true, `structuredContent.result` `{ ok: false, refusal: { code: "revision_conflict" } }`, text telling it to read the note again |
| SDK client | Rename an id that doesn't exist | A refusal | `isError` true, `refusal.code` `not_found`, text "That note doesn't exist, or you can't reach it." |
| SDK client | Rename with `commandId: "nope"` | An error that is not a refusal | `isError` true, **no** `structuredContent`, text `MCP error -32602: Input validation error: Invalid arguments for tool notes_rename: Invalid UUID at commandId`. SDK 1.32.2 reports invalid arguments as a tool error, not a JSON-RPC error |
| Ada's page | Look at it again, with no reload | The new title and the activity line | The list showed "Renamed over MCP" and "Live: notebook revision 2". The activity panel showed "Ada renamed “Renamed over MCP”", 484 ms after the client started |
| Ada's page | `POST /api/notes/{id}/rename` with the SDK client's commandId as `idempotency-key`, her cookie and CSRF token, and the revision the client had read (1) | The same receipt | 200, `{"commandId":"3b08591f-…","eventId":"06231a20-…","revision":2}`, identical to the receipt MCP returned, and a read afterwards showed the title and revision 2 |
| D1 | Look at the rows for that commandId and note | One effect | `command_receipt`: 1 row for the commandId. `event_outbox`: `created` revision 1 and `renamed` revision 2, both `sent`. `activity_event`: 2 rows (`created`, `renamed`) |
| SDK client, read-only token | `notes_get`, then `notes_rename` | Read works, rename refused | `notes_get` succeeded. `notes_rename` returned `isError` true and `{ ok: false, refusal: { code: "insufficient_scope", requiredScope: "notes:write" } }`. The note did not change |
| Ada | Revoke "Evidence writer" in the UI | Gone from the list | The row went; "Read only probe" remained |
| SDK client, the revoked writer token | Connect | Refused | The `initialize` request failed with HTTP 401 and the problem body `code: unauthenticated`, so `connect` threw with `code` 401 |
| Ivy (second account, her own write token) | `notes_list`, `notes_get` on Ada's note id | Nothing of Ada's | `notes_list`: no items. `notes_get`: `isError` true, `refusal.code` `not_found`, the same text as for a note that doesn't exist |

### What D1 holds

`access_token` held two rows after the run: id, name, `hint` (last four characters), `scopes` (`notes:read` and `notes:read notes:write`), `audience` `/api/mcp`, a 64-character hex `token_hash`, and `revoked_at` set only on the revoked one. Neither secret appears in any file under the state directory (a fixed-string search of every file, including the write-ahead logs, found none).

### The official MCP Inspector CLI

`npx @modelcontextprotocol/inspector --cli <origin>/api/mcp --transport http --header "Authorization: Bearer <token>" ...` (Inspector 2.13.0, run from an empty directory outside the repository) worked non-interactively:

- `--method tools/list` with the read-only token returned the three tools with their input and output schemas.
- `--method tools/call --tool-name notes_get --tool-arg noteId=<id>` returned the structured snapshot at revision 2.
- `tools/call notes_rename` with the read-only token printed the `insufficient_scope` result and then `tool_is_error`.
- With the revoked token it did not show the 401. It printed `auth_required` ("Interactive OAuth requires a TTY on stdin or stderr ... use --stored-auth-only"), because it reads a 401 as an OAuth challenge. The SDK client above is what showed the 401.

## Supporting evidence

- `npm run check` exit 0 at `b4eddab`: lint, typecheck, layer and state-machine checks, every test and build, and `check:skills` (34 skills, 0 problems). Worker 158 tests in 15 files, web 96 store tests and 29 component tests, contracts 44.
- `apps/notes/apps/worker/src/mcp.integration.test.ts` (23 tests; the real Worker, D1, Durable Object and WebSockets in workerd started by `unstable_startWorker`, the SDK's own client over Streamable HTTP, nothing mocked). It initialises, lists the tools and checks their schemas and annotations; reads, renames and gets a receipt; replays the commandId over HTTP and gets the same receipt and one outbox row; does the reverse (a command that committed over HTTP, repeated over MCP); refuses a reused commandId for different input and a stale revision as domain refusals; pages a list and refuses a bad cursor; shows an open socket of another member the renamed title through the same announcement the HTTP route makes; answers an outsider as for a missing note and changes nothing; refuses a removed member on the next call, including a replay of their own earlier command; refuses a rename from a read-only token and a read from a write-only token, changing nothing; refuses a revoked token on the next call from an already connected client and from a new one; answers four malformed argument sets and an unknown tool as tool errors with no `structuredContent`, writing nothing; answers 401 with a `www-authenticate` challenge for no token, a malformed one, an unknown one and a Basic credential; ignores a session cookie; opens none of the HTTP API to a token, and refuses a token creating a token; refuses a foreign `Origin` with a good token; allows only POST; returns a secret once, stores only its SHA-256 and never lists it; refuses a repeated create and makes no second token; checks CSRF, Origin and the request's shape on create; lets only the owner revoke, and answers a second revoke with the same time; shows each person only their own tokens.
- `apps/notes/apps/worker/src/modules/tokens/tokens.integration.test.ts` (real D1, a clock the test moves): a token resolves while current and stops at its expiry to the millisecond, and is then listed as expired; stops resolving when revoked; is refused for another audience and for anything that isn't a secret; goes with its owner's account; the 100-token limit holds, counts only unrevoked tokens, and a command id can't be reused even across people.
- Contracts tests (`notes-mcp.test.ts`, `tokens.test.ts`): a result carrying a field the contract doesn't name is refused before it can be returned; a refusal carries the public code and a sentence without it; the scope refusal is part of each tool's output schema; a token listing refuses a secret or a hash. Web store tests (`tokens.store.test.ts`): the scopes, lifetime and key sent; the secret held in one slice, absent from the API cache, and dropped on dismiss, on leaving the page and on sign-out; no retry offered when a create's answer is lost (its secret couldn't be shown again); a revoke replayed with the same key; a list that carries a secret or a hash refused.
- Mutation checks, each reverted afterwards: skipping the scope check failed the two scope tests; leaving out the announcement after an MCP rename failed the open-socket test (after its 15 s wait); resolving revoked tokens failed the revocation test.

## Not observed

- A deployed environment. Streamable HTTP over a real network path, and Workers' own limits on a request.
- A real MCP host (Claude Desktop, Claude Code, an IDE). The clients were the SDK's and the Inspector's.
- A token expiring on a real clock. The page offers 7, 30 and 90 days, so the live run could not reach an expiry; the integration test moves a clock instead.
- Server-sent streams. The endpoint is stateless and answers each request with one JSON body, and answers GET with 405. The SDK client connected and worked regardless; nothing exercised a client that insists on a stream.
- A token created through the browser while the answer is lost. The refusal to replay it is covered by a store test and an integration test, not by cutting a connection by hand.
- Firefox and WebKit, and `keel.actions()` (a development build only).
- Better Auth's API-key plugin was not tried, so "it would not fit" is a judgement from its shape, not a measurement.

## Found while doing it

- SDK 1.32.2 turns invalid arguments, an unknown tool, and anything a tool handler throws into a result with `isError: true` and text, not a JSON-RPC error. For a thrown error the text is the error's own message, which could name a table or a column. The tool handler therefore catches everything, logs it with the request id and returns a fixed sentence. The bundle's skill text says to check the installed version's behaviour; `keel-mcp/tool-results.md` now records what 1.32.2 does.
- Root `npm run format` rewrites nine files outside this work (skill examples, `keel-live`, `keel-plan-slice` and one audit spec) that Biome would format differently. It is not a no-op on a clean tree. I reverted those before committing.
- The first live script failed twice on ambiguous locators ("Notes" and "Access tokens" each matched a heading and a loading placeholder, and `getByLabel("Access")` also matched the table whose label is "Your access tokens"). Those were script mistakes, not product faults, and the page was not changed for them.
