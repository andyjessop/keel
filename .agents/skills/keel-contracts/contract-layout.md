# Contracts workspace and public exports

This is `keel:apps/notes/packages/contracts`, the package `@keel-notes/contracts`:

```text
packages/contracts/src/
  problem/public.ts              the RFC 9457 problem body and helpers every feature uses
  session/
    model.ts                     user, session and CSRF token, sign-in and sign-up input
    api/session-api.ts           session cookie and CSRF header names, routes, problems
    public.ts                    explicit public exports
  notebooks/
    model.ts                     notebook id and summary, member (public id, name, role), email
    operations.ts                list, add-member and remove-member inputs, receipt and refusals, and the live notebook
                                 snapshot (`liveNotebook`: revision, first page of notes, newest public event)
    api/notebooks-api.ts         the notebook and membership routes
    public.ts                    explicit public exports
  notes/
    model.ts                     IDs, revision, safe public note
    operations.ts                inputs, receipt and public refusals
    api/notes-api.ts             HTTP methods, paths, headers, bodies and statuses
    public.ts                    explicit public exports
    events/note-events.ts        public CloudEvents (created, renamed, archived) and their data
    mcp/notes-mcp.ts             MCP tool names, descriptions, scopes, output schemas and result builders
  attachments/
    model.ts                     attachment id, size limit, file name, content type, SHA-256, the public attachment
    operations.ts                reserve, upload, finalise, list and download inputs, receipts and refusals
    api/attachments-api.ts       reserve and list, the PUT and GET of the bytes, finalise
    public.ts                    explicit public exports
  activity/
    model.ts                     one line of a notebook's activity, and the bounded list
    api/activity-api.ts          GET /api/notebooks/{notebookId}/activity
    public.ts                    explicit public exports
  tokens/
    model.ts                     scope, audience, a token as its owner lists it (no secret), the one-time created token
    operations.ts                list, create and revoke inputs, outcomes and refusals
    api/tokens-api.ts            /api/access-tokens routes
    public.ts                    explicit public exports
```

Notes has no `websocket/` file of its own. Its live connection is the snapshot protocol of `@keel/live`, so the only socket contract a feature owns is the shape of one snapshot, `liveNotebook`, and the path it is served from (`liveNotebookPath`), both in `notebooks/operations.ts`. A feature needs a `websocket/<feature>-websocket.ts` of its own only when it sends commands or transient messages in both directions (`../keel-live/connection.md`), and `examples/src/notes/websocket/notes-websocket.ts` in this skill shows what that binding could look like. `keel:apps/notes/packages/contracts/README.md` describes the package.

Each feature folder has a `public.ts`, exported as a package subpath in `keel:apps/notes/packages/contracts/package.json`: `@keel-notes/contracts/activity`, `@keel-notes/contracts/attachments`, `@keel-notes/contracts/notebooks`, `@keel-notes/contracts/notes`, `@keel-notes/contracts/session`, `@keel-notes/contracts/tokens` and `@keel-notes/contracts/problem`. Neither runtime imports a file inside a feature folder, only its subpath. A shared type must have the same meaning and validation wherever it appears.

Start with files used by the journey. Split per operation when two change independently. `keel-lint --runtime contracts` rejects imports of Hono, Drizzle, Wrangler and Cloudflare types, React, Redux, XState, Node built-ins, either app, or any file outside the package's `src`. Between features, import only another feature's `public.ts`, as `notes-api.ts` does with `problem` and `session`; the linter doesn't check that, so review does. Two features that each need a value from the other would form an import cycle through their `public.ts` files, so one direction imports the other's `model.ts` instead: `notes` takes `notebookId` from `notebooks/model.ts`, and `notebooks` takes the command id from `notes/model.ts`. The same holds for attachments: the note event takes the attachment's id, name and size from `attachments/model.ts`, and `attachments` takes the note id from `notes/model.ts`.
- **Public identities and private data.** A person appears to other members as a public user id, a name and a role (`member` in `keel:apps/notes/packages/contracts/src/notebooks/model.ts`). Their email is something the owner typed to find them; it is never in a response, and a test checks that no member list contains an `@`.
- **A public event carries only what its whole audience may read.** `note-events.ts` gives each event the notebook id, the notebook's revision after the commit and the title, and nothing else: no body, no email, not even who acted. The actor is private causation kept on the producer's outbox row, and the activity read model (`activity/model.ts`) shows it to members as a public user id and a name. A test (`note-events.test.ts`) feeds the schema every field that would leak. Its id is the commit's event id, the one the caller's receipt carries, so a caller can match the event to its own request.
- **A revision that guards, and a revision that only counts.** A notebook has two. `members revision` is what a share or remove command names, so only membership changes make one stale. `revision` rises with every change to the notebook's notes or members and guards nothing: it is the watermark a live publisher will compare against.

Decide these at the contract, as Notes does:

- **Dates** on the wire are strings with a defined precision: `updatedAt` is ISO 8601 in UTC to the millisecond (`keel:apps/notes/packages/contracts/src/notes/model.ts`).
- **Sizes** have a maximum: titles are 1 to 200 characters, the body is `NOTE_BODY_MAX`, a page is at most `PAGE_SIZE_MAX` items, and a cursor is at most 512 characters.
- **Unknown fields** are refused on input: records are `z.strictObject`. The problem body is the exception, a `looseObject`, because servers may add members.
- **Ownership and audience.** An operation's caller supplies the identifier of the resource it acts on and a command id. The server independently establishes the actor, the permission, the next revision and the event identity. A create is the one case where the caller doesn't know the resource's id, so the receipt names the note the server made. Revisions start at 1 for a new note, and a write names the revision it saw.
- **Projections.** Map private rows to public models inside the owner (`keel:apps/notes/apps/worker/src/modules/notes/get-note.ts`). The list shows `noteListItem`, with no body.
- **Bound streams** independently from their structured metadata. Attachments do: the metadata (`fileName`, `contentType`, `size`, `sha256`) is JSON and is reserved first, and the bytes are a separate `PUT` whose length and hash must be the reserved ones (`ATTACHMENT_MAX_BYTES`, `ATTACHMENTS_PER_NOTE_MAX`). The size limit is a refusal of the operation (`too_large`), not a schema failure, so the caller is told why. A file name is validated as a name (no path separators, no control characters) because it is shown and offered as the download's name and is never part of a storage key.
