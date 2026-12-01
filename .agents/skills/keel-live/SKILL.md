---
name: keel-live
description: "Read this when a Keel client should see a resource change while the page is open, including after its connection drops and returns. It explains how the Worker or Durable Object and the Redux client use authorised WebSocket snapshots and revisions, when a full snapshot is sufficient, and when a feature needs its own messages in both directions. Use it to decide what to send on subscribe or reconnect, how to recover a missed change and when to stop sending data to a former member."
---

# Live queries

Read `connection.md` before choosing the protocol. It describes the bounded snapshot protocol that `@keel/live` implements, and what to do when a feature needs more than that. The steps below cover the snapshot protocol. The feature's data schema must be shared by the Worker and the web client, so put it in the app's contracts package, as `../keel-contracts/SKILL.md` describes.

## When you need this

Use this skill when users should see a resource change without reloading, such as a list that other people edit. Load `../keel/SKILL.md` first if you haven't.

A live query needs a WebSocket endpoint on the server, which is real server work. Start with an ordinary HTTP query (`../keel-endpoints/queries.md`), and make it live only when seeing updates without a reload is worth that work. Switching later only changes the endpoint's definition; requirements and components that use it stay the same.

## Rules

- **K-10** The endpoint is injected by its owning module and parses every snapshot with a Zod schema.
- **K-12** Socket close codes never reach the UI as text.

## How it works

The client sends one `more` frame when the socket opens. The server answers with a full `snapshot` of the resource, then sends another whenever the resource changes. Each snapshot carries a revision, and the client ignores any snapshot older than the last one it accepted. A server may also send an `error` frame with a public code; the client currently ignores those, so end a resource with a close code (below) rather than an error frame.

The frames are defined once, as Zod schemas split by direction, in `keel:packages/live/src/wire.ts`, exported as `@keel/live/wire`. That module imports only `zod`, so the browser, Node and a Cloudflare Worker can all use it. The rules it enforces are:

- Each receiver checks a byte limit before it decodes the text (1 KiB from a client, 4 MiB from a server), then parses only the direction it receives. A server reading `snapshot` from a client, or a client reading `more` from a server, rejects it.
- Every frame has exactly its declared fields. A frame with an extra field, a negative or fractional revision, an empty error code or a cursor other than `*` is rejected.
- A rejected frame changes nothing. The receiver drops it and carries on.

`keel:.agents/skills/keel-live/protocol/wire.ts` and `protocol/check.ts` are a standalone copy of the schemas and their accept and reject examples, for people who read these skills without the repository. `keel:packages/live/src/wire.test.ts` runs the same cases against the package and fails if the two copies disagree.

## Publish from the server

A Worker or Durable Object publishes with `@keel/live/server` (`keel:packages/live/src/server.ts`), which uses no Node APIs:

```ts
import {
  encodeLiveError,
  encodeLiveSnapshotFrame,
  LIVE_CLOSE,
  parseLiveClientFrame,
} from "@keel/live/server";

// In the object that owns the resource:
async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
  if (typeof message !== "string" || parseLiveClientFrame(message)?.type !== "more") {
    return; // Anything else is dropped without touching state.
  }
  socket.send(encodeLiveSnapshotFrame(noteListSchema, this.revision, await this.read()));
}
```

`encodeLiveSnapshotFrame(schema, revision, data)` takes its `data` type from the feature's Zod schema and validates the data against it before it produces any text. A record that doesn't match, or that carries a field a strict schema doesn't declare, throws instead of reaching the socket, so a projection that leaks a private field fails on the server and not on a user's screen. It also refuses a frame the client would reject for size. Use a schema without transforms and with strict objects, because the client applies the same schema to what it receives.

`parseLiveClientFrame(message)` applies the byte limit and the client-direction schema. It returns the frame, or `undefined` for anything else. A Worker receives text frames as strings and binary frames as `ArrayBuffer`; the protocol is text, so refuse an `ArrayBuffer` yourself as above. `encodeLiveError(code, detail?)` builds an error frame. `LIVE_CLOSE` holds the close codes below.

`keel:packages/live/src/socket.test.ts` runs the real client over a real socket against a small publisher built exactly this way, and is the best working example. A Notes Durable Object that publishes a notebook will follow this shape; the notebook work is not in this repository yet.

## Define the client side

`liveQuery` from `@keel/live/client` builds an RTK Query endpoint definition. Its query opens the socket and resolves with the first snapshot, retrying dropped connections with backoff. Its cache lifecycle keeps the socket open while anything subscribes, writes each snapshot into the cache, reconnects after a drop, and closes the socket when the last subscriber leaves. When the server closes the resource for good (4001, 4003 or 4004), the endpoint refetches itself, so the failure lands in the query's error state as a `RequestError` with status 401, 403 or 404. The implementation and its tests are in `keel:packages/live/src/query.ts` and `keel:packages/live/src/client.test.ts`.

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

`noteListSchema` is the same schema the server passes to `encodeLiveSnapshotFrame`. Pass the app's `api` first, so the endpoint can refetch itself after a terminal close. For a resource with an id, give a function for the path:

```ts
liveNote: build.query<Note, { id: string }>(
  liveQuery(api, (arg) => `/v1/live/notes/${encodeURIComponent(arg.id)}`, noteSchema),
),
```

The client checks each snapshot against the schema before it keeps it. If the first snapshot doesn't match, the first load fails with code `INVALID_RESPONSE`. A later one that doesn't match is dropped, the last good data stays, and its revision does not count as seen, so the next valid snapshot still applies.

The store's `extra` must include `origin` and `live`. `createAppStore` passes `createLiveClient(globalThis.WebSocket)`, and the test harness passes the fake.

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

The harness uses a fake live client: `app.live.push(path, data)` sends a snapshot, `app.live.close(path, code)` closes it, and `app.live.isOpen(path)` says whether anything is connected. Push before navigating, and the first connection gets that snapshot. The fake sends each snapshot through the real wire format, so `data` must survive `JSON.stringify`, and `push(path, data, revision)` lets you send a stale revision. `app.live.sendRaw(path, text)` sends a frame exactly as written, to prove the client drops a malformed one. See `../keel-store-tests/server-responses.md`, "Live snapshots". Test at least the first snapshot, a later change, and a 4004 close.

Store tests don't prove the publisher. To check a publisher, run the real client against it over a real socket, as `keel:packages/live/src/socket.test.ts` does, and also send it frames in the wrong direction, with extra fields and too large, to show it stays quiet.

## Review checklist

- Making it live is justified by users needing updates without reloading.
- The server encodes with `encodeLiveSnapshotFrame` and the feature's schema, and reads client frames with `parseLiveClientFrame`.
- The schema parses every snapshot, is the same one on both sides, and `liveQuery` gets the app's `api`.
- Something holds the subscription for exactly as long as the data is on screen.
- Store tests cover a later snapshot and a terminal close.

## Done

Verify with `../keel-verify/SKILL.md`, including a change made from a second browser window while the first is open, if the local server supports it.
