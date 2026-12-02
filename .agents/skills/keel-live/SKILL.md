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

`keel:packages/live/src/socket.test.ts` runs the real client over a real socket against a small publisher built exactly this way.

## Publish a notebook (the Notes example)

Notes publishes each shared notebook from a SQLite-backed Durable Object, `keel:apps/notes/apps/worker/src/modules/notebooks/object.ts`, one object per notebook named by the notebook's id. The notebook itself stays in D1. The object does two jobs: it holds the notebook's sockets and it delivers authorised snapshots to them. Every snapshot is a full one, typed by `liveNotebook` in `@keel-notes/contracts/notebooks`: the notebook's revision, the same first page of notes the HTTP list returns and the newest public note event (`lastEvent`, below).

**Connecting.** `GET /api/notebooks/{notebookId}/live` (`keel:apps/notes/apps/worker/src/modules/notebooks/live.ts`) is handled by the Worker first. It checks that the `Origin` is the app's own, resolves the session, and asks D1 whether this person belongs to the notebook right now. A person who isn't signed in, or isn't a member, gets a WebSocket that is accepted and closed at once with 4001 or 4003, because a refused HTTP upgrade looks like a dropped connection and the client would retry it for ever. Otherwise the Worker forwards the upgrade to the object with the person's id in a header it sets itself, with the cookie removed and any `x-keel-*` header from the browser overwritten. The object asks D1 again, registers the socket with the Hibernation API and keeps only `{ userId, notebookId }` as the socket's attachment.

**The first snapshot, without losing a commit.** The socket is registered before anything is read. The client's `more` frame then makes the object read D1: one batch that returns the notebook's revision, its member set and its first page of notes, so they describe one moment. It checks that this person is in that member set, and sends. A commit before the read is in the snapshot. A commit after the socket was registered reaches it through a delivery round. Nothing falls between the two.

**Later changes.** After any committed change (create, rename, archive or add a member) the route tells the object, through `waitUntil`, that the notebook has moved (`publishChange`). This is the fast path. The object rereads D1 and sends each member who is still in the member set the newest revision it hasn't had. The notification carries only a revision to compare, so a duplicate or out-of-order one costs one read and sends nothing. Because every snapshot is whole, a notification that is lost (the Worker dies after the commit and before the call) used to be healed only by the next change or a client refresh. It no longer is: a note change also commits an outbox row, which the dispatcher sends to a queue, and the queue consumer hands the notebook's object the public event (`deliverEvent`, `keel:apps/notes/apps/worker/src/modules/notebooks/queue.ts`). That is the path that does not depend on the Worker that took the write, and `../keel-events/delivery.md` follows it end to end. A membership change has no event, so it still relies on the fast path.

**The event in the snapshot.** The object keeps the newest public note event it was handed (by notebook revision, in its own storage) and every snapshot carries it as `lastEvent`, the validated CloudEvent unchanged: same id, source, type, subject and data. It is `null` until one has been handed over. It reaches only sockets whose person the round's D1 read lists as a member, like the notes in the same frame. The coordinator keeps, for each socket, the revision and the event revision it sent last, and sends when either is newer, because the fast path can send a revision before the queue path has the event; the client accepts a snapshot at the same revision. A member removed before an event is delivered never receives it, and a person added later receives the newest event with their first snapshot, which is audience-safe for a member.

**Ordering revocation.** All of the object's work goes through one queue (`keel:apps/notes/apps/worker/src/modules/notebooks/coordinator.ts`), so one thing happens at a time, including the awaits inside it. When the owner removes a member, the Worker hands the removal to the object (`removeMemberInOrder`), and the object runs it as one queued step: it saves "revocation of this person in progress" in its own SQLite, commits the removal in D1, closes the person's sockets with 4003, saves the revocation with the members revision D1 gave it, and clears the mark. Notifications that arrive meanwhile wait behind it, so no frame is sent while the removal is half done. When the step ends, the waiting rounds reread D1: the survivors get the changes that arrived during the removal, and the removed person, no longer in the member set, gets nothing. A reconnect from them is refused by the Worker's D1 check, and again by the object, which waits for any revocation in progress before it answers. The saved mark means an object that is evicted halfway wakes up knowing the revocation was cut short: it asks D1 whether the person is still a member, and finishes the revocation or rolls it back. What the object remembers can only take access away. It never grants it: who may receive a frame is decided by the member set of the read that produced the frame.

`keel:apps/notes/apps/worker/src/modules/notebooks/coordinator.test.ts` tests that ordering with fakes whose steps the test releases by hand, including the hardest case: a notification arrives while the removal is in flight and the survivor must still get the later edit. `keel:apps/notes/apps/worker/src/notebook-object.integration.test.ts` runs the real object, Worker, D1 and WebSockets in workerd (started by Wrangler's `unstable_startWorker`), including a burst of edits racing a removal, a restart that keeps a revocation, and an object that stopped in the middle of one. `keel:apps/notes/apps/worker/src/note-events.integration.test.ts` runs the same stack with a real queue and shows an event reaching an open socket with the fast path switched off, and not reaching a member who was removed.

## Define the client side

`liveQuery` from `@keel/live/client` builds an RTK Query endpoint definition. Its query opens the socket and resolves with the first snapshot, retrying dropped connections with backoff. Its cache lifecycle keeps the socket open while anything subscribes, writes each snapshot into the cache, reconnects after a drop, and closes the socket when the last subscriber leaves. When the server closes the resource for good (4001, 4003 or 4004), the endpoint refetches itself, so the failure lands in the query's error state as a `RequestError` with status 401, 403 or 404. A socket closes when its cache entry is removed: after the last subscriber leaves and `keepUnusedDataFor` passes, and straight away on `api.util.resetApiState()`, which is what sign-out and sign-in do. The implementation and its tests are in `keel:packages/live/src/query.ts` and `keel:packages/live/src/client.test.ts`.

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

Notes uses `liveQuery` for one half of an endpoint (`keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts`). `listNotes` is a `queryFn` endpoint. For a notebook the URL names, the first page comes from the live query's `queryFn`. For the person's own notebook, which the route doesn't name, the first page comes from HTTP so it can show at once, and the cache entry's `onCacheEntryAdded` then asks the notebook list which notebook is mine (`loadPersonalNotebookId`) and hands the live query's lifecycle that id, so the socket opens and the first snapshot replaces the list. Every later page is HTTP. A snapshot replaces the cached list whole, so a list that had loaded older pages returns to its first page and "Load more notes" fetches the next one again; keeping stale pages would leave a gap whenever a note moved. A live list needs no refetch after the person's own write: its connection delivers the new revision, and an HTTP first page would drop the revision the list shows (`selectLiveRevision`). When the close is 4003 or 4004 the endpoint ends in a 403 or 404 error, and the notes module's access middleware asks the notebooks module to check (`GET /api/notebooks`) before it clears the notebook's list, any note opened from it, who belonged to it and the URL. A refused socket on its own is not proof of lost access.

A snapshot's `lastEvent` is stored in the same cache entry as the list (`NoteList.lastEvent`), validated by the same `liveNotebook` schema: an event with a field the contract doesn't declare drops the whole snapshot, like any other malformed one. `selectLatestEvent` reads it, and the notes module's activity listener (`keel:apps/notes/apps/web/src/modules/notes/redux/activity.ts`) refetches the notebook's activity when it changes, repeating after short waits until the list holds the line for that event, because the queue consumer can be a moment behind the fast path. `keel:apps/notes/apps/web/src/activity.store.test.ts` covers it.

A first load that fails and is then retried ("Try again") does start live updates: RTK Query's `cacheDataLoaded` stays pending through a failed load and resolves on the first success, so the lifecycle's wait ends when the retry lands. `keel:packages/live/src/client.test.ts` and `keel:apps/notes/apps/web/src/live-notebooks.store.test.ts` each prove it, for a live first page and for my own notebook's HTTP-first page.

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

The harness uses a fake live client: `app.live.push(path, data)` sends a snapshot, `app.live.close(path, code)` closes it, and `app.live.isOpen(path)` says whether anything is connected. Push before navigating, and the first connection gets that snapshot. The fake sends each snapshot through the real wire format, so `data` must survive `JSON.stringify`, and `push(path, data, revision)` lets you send a stale revision. `app.live.sendRaw(path, text)` sends a frame exactly as written, to prove the client drops a malformed one. See `../keel-store-tests/server-responses.md`, "Live snapshots". Push with the revision the server would send (`push(path, data, revision)`), because the fake numbers frames by itself otherwise. Test at least the first snapshot, a later change, a stale revision, a dropped connection, a terminal close and sign-out. `keel:apps/notes/apps/web/src/live-notebooks.store.test.ts` does each.

Store tests don't prove the publisher. To check a publisher, run the real client against it over a real socket, as `keel:packages/live/src/socket.test.ts` does, and also send it frames in the wrong direction, with extra fields and too large, to show it stays quiet.

## Review checklist

- Making it live is justified by users needing updates without reloading.
- The server encodes with `encodeLiveSnapshotFrame` and the feature's schema, and reads client frames with `parseLiveClientFrame`.
- The schema parses every snapshot, is the same one on both sides, and `liveQuery` gets the app's `api`.
- Something holds the subscription for exactly as long as the data is on screen.
- Store tests cover a later snapshot and a terminal close.
- The object registers the socket before it reads, reads revision, members and projection in one batch, and decides who may receive from that read.
- A public event in a snapshot goes only to the sockets the same D1 read lists as members, and the coordinator sends when the event is newer even if the revision is not.
- Revocation is ordered through the one coordinator, the decision survives a restart, and a test shows the survivor still receives a later edit.

## Done

Verify with `../keel-verify/SKILL.md`, including a change made from a second browser window while the first is open, if the local server supports it.
