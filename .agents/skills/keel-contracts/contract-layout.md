# Contracts workspace and public exports

```text
packages/contracts/src/notes/
  model.ts                      IDs, revision, safe public note
  operations.ts                 inputs, receipt and public refusals
  api/notes-api.ts               HTTP methods, paths, headers, bodies and statuses
  events/note-events.ts          versioned CloudEvents and their data
  websocket/notes-websocket.ts   negotiated protocol and directional messages
  mcp/notes-mcp.ts               tool names, descriptions and schemas
  public.ts                     explicit public exports
```

Start with files used by the journey. Split per operation when two change independently. Export a package subpath such as `@notebook/contracts/notes`. Reject dependencies from contracts to apps and imports into another feature’s internals. A shared type must have the same meaning and validation wherever it appears. Dates on the wire are strings with a defined precision. Decide maximum sizes, null versus omitted, unknown-field handling, units, ownership and audience. Bound streams independently from their structured metadata. An operation's caller supplies a resource identifier. The server independently establishes the actor, permission, next revision and event identity. Map private rows to public models inside the owner.
