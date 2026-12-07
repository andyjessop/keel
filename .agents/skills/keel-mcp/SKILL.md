---
name: keel-mcp
description: "Read this when an MCP client should be able to discover and call an operation in a Keel application. It shows how to register a tool with the official TypeScript SDK over Streamable HTTP, publish its input and result schemas and call the same authorised operation as the web API. Use it to decide what a successful tool call or business refusal should return and how to check both through a real MCP client."
---

# Expose an operation through MCP

Read `../keel/SKILL.md` for the application’s pinned conventions.

Notes has this built: `notes_get`, `notes_list` and `notes_rename`, served at `POST /api/mcp` by the Worker. The tools' descriptions and schemas are `keel:apps/notes/packages/contracts/src/notes/mcp/notes-mcp.ts`, the endpoint is `keel:apps/notes/apps/worker/src/modules/mcp/http.ts`, the tools' registration is `keel:apps/notes/apps/worker/src/modules/mcp/server.ts`, and `keel:apps/notes/apps/worker/src/mcp.integration.test.ts` checks all of it with the SDK's own client against the real Worker in workerd. The steps below say why it is shaped that way.

1. Identify the caller, useful task and permitted scopes. Import the shared definition from `../keel-contracts/SKILL.md`. Give each tool a stable name, concise description, object input and object output. Choose annotations based on actual behaviour. In Notes the tool's input is the operation's own input schema (`getInput`, `renameInput`), so HTTP and MCP accept the same command, and the output is an object with one member, `result`, holding the operation's own outcome. Each tool also names the scope it needs (`requiredScope`).
2. Register with the official TypeScript SDK (`@modelcontextprotocol/sdk`, `McpServer.registerTool`, pinned in the Worker's `package.json`). Pass the Zod objects as they are. Use Streamable HTTP: on a Worker that is `WebStandardStreamableHTTPServerTransport`, which takes a `Request` and returns a `Response`. Begin stateless: build one server and one transport per request for the caller that request authenticated, with `sessionIdGenerator: undefined` and `enableJsonResponse: true`, so nothing is stored between calls and one caller's identity can't reach another's request. Answer GET and DELETE with 405, since a stateless server has no stream to open and no session to end. Add session storage only for an interaction that needs it, and then isolate each caller's sessions.
3. Authenticate with `../keel-auth/SKILL.md`. Notes reads `Authorization: Bearer <personal access token>`, looks the token up in D1 on every request (`resolveToken`), and gets back the same `{ userId, name }` actor the HTTP routes use, plus the token's scopes. It never reads the session cookie here. Check the scope before anything else, parse arguments (the SDK does this with the schema you registered), supply the actor and call the same read or write operation as Hono. Return validated structured content and a useful text representation. Use `tool-results.md` for failures.
4. For a mutation pass its commandId to the operation. HTTP and MCP retries share the same semantic operation key, so a command that committed through one entry is answered with the same receipt through the other. The operation re-authorises before reading a receipt, so a person whose access was withdrawn gets a refusal, not their old receipt. After the operation succeeds, announce the change the way the HTTP route does (`announceNote` in `keel:apps/notes/apps/worker/src/modules/notes/announce.ts`), so an open page sees it. Keep private fields and credentials out of results and diagnostics: the SDK would put a thrown error's own message in the result, so the handler catches it, logs it with the request id and returns a fixed sentence.
5. With a real MCP client initialise, list tools, inspect the published schemas, call the feature’s actual tool (read and rename in Notes), repeat any write and attempt it as an unauthorised actor. Observe the result in Keel and capture the redacted discovery, success and refused outputs with `../keel-verify/SKILL.md`. In Notes the test file above does each of these over a real token, and `../keel-verify/SKILL.md` says how to run the Worker and a browser beside a Node script that uses the SDK's `Client` with `StreamableHTTPClientTransport` and an `Authorization` header. A person gets a token from the web client's access tokens page.

## Add a tool for an existing operation

Notes doesn't expose archiving over MCP yet, though the operation exists (`archiveNote` in `keel:apps/notes/apps/worker/src/modules/notes/archive-note.ts`, with `archiveInput` and `archiveOutcome` in the contracts). Adding it would go like this:

1. In `notes-mcp.ts`, define `archiveTool` beside `renameTool`: a stable name such as `notes_archive`, a description that tells a model when to use it and to supply a new `commandId`, `requiredScope: "notes:write"`, the operation's own `archiveInput`, `outputOf(archiveOutcome)`, and annotations that say it changes data (`destructiveHint: false`, because an archived note can still be read and nothing is deleted). Add it to `notesTools` and write its result builder with `build`, as the rename's is written. Add any refusal text it needs to `REFUSALS`.
2. In `server.ts`, register it with `registerTool` the way `renameTool` is registered, call `archiveNote` with the caller's actor, and `announceNote` after a success, as the HTTP route does.
3. Extend `notes-mcp.test.ts` for the tool's schema and results, and `mcp.integration.test.ts` with a call over the real client: a first call, a retry with the same `commandId` that returns the original receipt, a call with a read-only token (`insufficient_scope`) and a call by someone who can't reach the note.
4. Say so in the instructions string in `server.ts`, and update this skill's description of what Notes exposes.

## Review checklist

- Every tool names its scope, and the handler checks it before the operation runs. A tool's annotation is a hint to the client and grants nothing.
- The tool takes and returns the contract's own schemas. A client-visible result is parsed with the output schema before it is returned, so a private field can't leave.
- The endpoint accepts a bearer token and nothing else, ignores cookies, accepts no token on the HTTP API, and refuses a foreign `Origin` header.
- A refusal is a result with `isError` and the public code in `structuredContent`. Invalid arguments are not (see `tool-results.md`).
- The handler holds no permission, receipt or outbox logic of its own.
