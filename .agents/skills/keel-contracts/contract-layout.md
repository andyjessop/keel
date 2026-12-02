# Contracts workspace and public exports

This is `keel:apps/notes/packages/contracts`, the package `@keel-notes/contracts`:

```text
packages/contracts/src/
  problem/public.ts              the RFC 9457 problem body and helpers every feature uses
  session/
    model.ts                     user, session and CSRF token, sign-in and sign-up input
    api/session-api.ts           session cookie and CSRF header names, routes, problems
    public.ts                    explicit public exports
  notes/
    model.ts                     IDs, revision, safe public note
    operations.ts                inputs, receipt and public refusals
    api/notes-api.ts             HTTP methods, paths, headers, bodies and statuses
    public.ts                    explicit public exports
    events/note-events.ts        versioned CloudEvents and their data (later)
    websocket/notes-websocket.ts negotiated protocol and directional messages (later)
    mcp/notes-mcp.ts             tool names, descriptions and schemas (later)
```

The three files marked "later" are not in Notes yet. `keel:apps/notes/packages/contracts/README.md` describes the package, and `examples/` in this skill shows what those three could look like.

Each feature folder has a `public.ts`, exported as a package subpath in `keel:apps/notes/packages/contracts/package.json`: `@keel-notes/contracts/notes`, `@keel-notes/contracts/session` and `@keel-notes/contracts/problem`. Neither runtime imports a file inside a feature folder, only its subpath. A shared type must have the same meaning and validation wherever it appears.

Start with files used by the journey. Split per operation when two change independently. `keel-lint --runtime contracts` rejects imports of Hono, Drizzle, Wrangler and Cloudflare types, React, Redux, XState, Node built-ins, either app, or any file outside the package's `src`. Between features, import only another feature's `public.ts`, as `notes-api.ts` does with `problem` and `session`; the linter doesn't check that, so review does.

Decide these at the contract, as Notes does:

- **Dates** on the wire are strings with a defined precision: `updatedAt` is ISO 8601 in UTC to the millisecond (`keel:apps/notes/packages/contracts/src/notes/model.ts`).
- **Sizes** have a maximum: titles are 1 to 200 characters, the body is `NOTE_BODY_MAX`, a page is at most `PAGE_SIZE_MAX` items, and a cursor is at most 512 characters.
- **Unknown fields** are refused on input: records are `z.strictObject`. The problem body is the exception, a `looseObject`, because servers may add members.
- **Ownership and audience.** An operation's caller supplies the identifier of the resource it acts on and a command id. The server independently establishes the actor, the permission, the next revision and the event identity. A create is the one case where the caller doesn't know the resource's id, so the receipt names the note the server made. Revisions start at 1 for a new note, and a write names the revision it saw.
- **Projections.** Map private rows to public models inside the owner (`keel:apps/notes/apps/worker/src/modules/notes/get-note.ts`). The list shows `noteListItem`, with no body.
- **Bound streams** independently from their structured metadata, once a feature has one.
