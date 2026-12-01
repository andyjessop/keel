---
name: keel-live
description: Adds live queries to a Keel application, which are server resources watched over a WebSocket and kept current in the store through RTK Query and @keel/live, covering when to use one, defining it with liveQuery, keeping it open, close codes, the server's side of the wire format, and testing with the fake live client. Use only in a Keel application (one that depends on @keel/core) when users should see changes without reloading. For ordinary HTTP endpoints, use keel-endpoints.
---

# Live queries

## When you need this

Use this skill when users should see a resource change without reloading, such as a list that other people edit. Load `../keel/SKILL.md` first if you haven't.

A live query needs a WebSocket endpoint on the server, which is real server work. Start with an ordinary HTTP query (`../keel-endpoints/queries.md`), and make it live only when seeing updates without a reload is worth that work. Switching later only changes the endpoint's definition; requirements and components that use it stay the same.

## Rules

- **K-10** The endpoint is injected by its owning module and parses every snapshot with a Zod schema.
- **K-12** Socket close codes never reach the UI as text.

## How it works

The server sends a full snapshot of the resource when the socket opens and the client asks for it, and again whenever the resource changes. Each snapshot has a revision, and the client ignores any snapshot older than the last one it saw. The frame format is `keel:packages/live/src/wire.ts`, which the server uses too (its encoders and `parseLiveWireFrame` are what a server calls).

`liveQuery` from `@keel/live/client` builds an RTK Query endpoint definition. Its query opens the socket and resolves with the first snapshot, retrying dropped connections with backoff. Its cache lifecycle keeps the socket open while anything subscribes, writes each snapshot into the cache, reconnects after a drop, and closes the socket when the last subscriber leaves. When the server closes the resource for good (4001, 4003 or 4004), the endpoint refetches itself, so the failure lands in the query's error state as a `RequestError` with status 401, 403 or 404. The implementation and its tests are in `keel:packages/live/src/query.ts` and `client.test.ts`.

## Where the working example is

The Notes example reads over HTTP at the moment (its Worker has no socket route yet), so it has no live query. The code shape below is proved by the package's own tests, `keel:packages/live/src/client.test.ts` (an endpoint defined with `liveQuery`, a first snapshot, a later one, a terminal close and a reconnection) and `keel:packages/live/src/wire.test.ts`, with the fake live client. When Notes gets its socket back, the example moves into `apps/notes` and this skill points there again.

## Define one

This is the endpoint from `client.test.ts`, written as a module's endpoint would be:

```ts
import { liveQuery } from "@keel/live/client";

export const notesApi = api.injectEndpoints({
  endpoints: (build) => ({
    liveNotes: build.query<NoteList, void>(
      liveQuery(api, "/v1/live/notes", noteListSchema, {
        transform: (body) => ({
          ids: body.items.map((note) => note.id),
          byId: Object.fromEntries(body.items.map((note) => [note.id, note])),
        }),
      }),
    ),
  }),
});
```

Pass the app's `api` first, so the endpoint can refetch itself after a terminal close. For a resource with an id, give a function for the path:

```ts
liveNote: build.query<Note, { id: string }>(
  liveQuery(api, (arg) => `/v1/live/notes/${encodeURIComponent(arg.id)}`, noteSchema),
),
```

A snapshot that doesn't match the schema fails the first load with code `INVALID_RESPONSE`. A later bad snapshot is ignored and the last good data stays.

The store's `extra` must include `origin` and `live`. The starter's `createAppStore` passes `createLiveClient(globalThis.WebSocket)`, and the test harness passes the fake. An app with no live query (the Notes client today) leaves `live` out, which also keeps its store free of `WebSocket` when it runs in Node.

## Keep it open

Something has to subscribe for the socket to stay open:

- **A route requirement** keeps it open exactly while the route is committed. Use `query(...)` or `exists(...)`, as for HTTP (`../keel-requirements/helpers.md`).
- **The generated hook** keeps it open while the component is mounted.

## Close codes

| Code | Means | Surfaces as |
| --- | --- | --- |
| 4001 | Unauthenticated | `RequestError` with status 401 |
| 4003 | Forbidden | `RequestError` with status 403 |
| 4004 | The resource is gone | `RequestError` with status 404 |
| Anything else | The connection dropped | Reconnect with backoff (250 ms, doubling to 4 s) |

Because these surface as ordinary request errors, requirements and `appFailure` treat live and HTTP failures the same way.

## Test it

The harness uses a fake live client: `app.live.push(path, data)` sends a snapshot, `app.live.close(path, code)` closes it, and `app.live.isOpen(path)` says whether anything is connected. Push before navigating, and the first connection gets that snapshot. See `../keel-store-tests/server-responses.md`, "Live snapshots", and `keel:packages/test/src/harness.test.ts` for the fake in a harness. Test at least the first snapshot, a later change, and a 4004 close.

## Review checklist

- Making it live is justified by users needing updates without reloading.
- The schema parses every snapshot, and `liveQuery` gets the app's `api`.
- Something holds the subscription for exactly as long as the data is on screen.
- Store tests cover a later snapshot and a terminal close.

## Done

Verify with `../keel-verify/SKILL.md`, including a change made from a second browser window while the first is open, if the local server supports it.
