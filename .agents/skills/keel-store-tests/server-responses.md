# Setting up server responses in store tests

All of these use the harness's `http` scope (Nock, bound to the test origin) and, for apps with live queries, its `live` fake. Set responses up before the navigation or dispatch that triggers them. The notes example's store tests use each pattern.

## Problem-document errors

Keel's HTTP layer reads an error body only when its media type is `application/problem+json`. A JSON body under any other type is ignored, as a proxy's error page would be. The notes example's `problem(status, code, detail)` in `keel:apps/notes/apps/web/src/test/fixtures.ts` builds the whole reply (status, document and media type), so spread it into `reply`:

```ts
app.http.post("/api/notes").reply(...problem(409, "revision_conflict", "The note has changed since you loaded it."));
```

Then assert the message the user would see, which is either the server's sentence or the journey's fallback, never `revision_conflict`.

## A network failure, and a reply that never arrives

```ts
app.http.get("/api/notes").replyWithError("socket hang up");
```

For a mutation this is the interesting case: the server may have committed the write before the reply was lost. Reply with a function that records the idempotency key and fails, then set up the retry's reply and check it carried the same key:

```ts
const keys: string[] = [];
app.http.post("/api/notes").reply(function () {
  keys.push(this.req.headers["idempotency-key"]);
  return Promise.reject(new Error("socket hang up"));
});
// ... submit, wait for the retry action to be offered, then:
app.http.post("/api/notes").reply(function () {
  keys.push(this.req.headers["idempotency-key"]);
  return [201, receipt];
});
// ... retry, then:
expect(keys[1]).toBe(keys[0]);
```

`notes.store.test.ts` also holds a reply until released, to observe the pending state and prove a second click sends nothing: wait until the held request has arrived (`vi.waitFor`) before dispatching again, because the state says "saving" a moment before the request reaches Nock.

## Holding a response to observe the loading state

When the intermediate state matters, such as a pending resolution or a disabled submit button's selector, hold the response until you release it:

```ts
let release!: () => void;
const held = new Promise<void>((resolve) => { release = resolve; });
app.http.get("/api/notes").reply(async () => {
  await held;
  return [200, { items: [], nextCursor: null }];
});

await app.navigate("notes");
await app.expectState((state) => {
  expect(selectRouteResolution(state)).toEqual({ status: "pending" });
});

release();
await app.expectState((state) => {
  expect(selectRouteResolution(state)).toEqual({ status: "ready" });
});
```

## A sequence of responses

Nock interceptors are used once each, in order. Register two to model "fails, then succeeds on retry":

```ts
app.http.get("/api/notes").reply(503, problem503);
app.http.get("/api/notes").reply(200, { items: [], nextCursor: null });
```

Every response you set up must be asked for before the test ends, or `dispose` fails and names it. That is what proves the retry happened. Wait for its outcome with `expectState` before the test ends.

## A response the app may not ask for

When whether the app asks depends on something the test doesn't control, mark the response optional, and `dispose` won't fail if it is never used:

```ts
app.http.get("/api/notes").optionally().reply(200, { items: [], nextCursor: null });
```

Use this rarely. A test that knows whether the request should happen should require it. The one steady exception is a request that every test on a route triggers but only some are about. In Notes, opening the notes page also asks for the person's notebooks and their members, so `withPersonalNotebook(app)` in `keel:apps/notes/apps/web/src/test/harness.ts` answers both, optionally and repeatedly, and the tests about notebooks set up their own replies instead.

A failed command still reloads what it may have changed: RTK Query invalidates tags when a mutation is rejected, not only when it succeeds. A test of a refused or lost add or remove therefore sets up the reload that follows it (`expectMembersReload` in `keel:apps/notes/apps/web/src/shared-notebooks.store.test.ts`), and it must call `await app.settle()` before it ends.

The reason is the order of events. The store shows the refusal first, and the refetch starts a moment later. A test that stops at `expectState(...)` for the refusal can finish before the refetch has been sent, so `dispose()` then finds a reply that was set up and never asked for and fails with "The test set up responses the app never asked for". Deleting the `settle()` from the "no such account" test in `shared-notebooks.store.test.ts` makes it fail at dispose with exactly that message. If the reload isn't set up at all, the result depends on timing: a refetch sent while the test is still running reaches Nock with nothing to answer it and fails the test as an unexpected request, but one sent after the test has ended is cut off silently, so the test passes without ever checking the reload. Setting up the reply and then settling is what makes the test say what happens: `settle()` waits until every request the store has started has been answered and handled, and until nothing new has started for several turns of the event loop, so the refetch has been asked for, answered and applied by the time you assert or the test ends. Use `expectState` for the outcome the user sees and `settle` for everything that follows it, and don't replace the reload's reply with `.optionally()` to make the failure go away, because that hides whether the refetch happened.

## Checking what was sent

Match the request body or headers to prove the app sent the right thing. The request only matches if the body matches, so a wrong body fails the test as an unexpected request:

```ts
app.http
  .post("/api/notes", { title: "Apples", body: "" })
  .matchHeader("idempotency-key", /.+/)
  .reply(201, note);
```

To prove a retry reuses its idempotency key, capture the header from the first request with a reply function and match it on the second (the "lost reply" tests in `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts` do this). `replyWithError` models a reply that never arrives.

A request that sends a file is matched the same way. Node has `File`, `Blob` and Web Crypto, so a store test can choose a real `File`, let the app hash it with `crypto.subtle`, and match the reservation's body against the SHA-256 the test computed with `node:crypto`. Use text for the bytes, so nock hands the `PUT` handler the same string the test sent, and check the `content-type` header in the reply function (`keel:apps/notes/apps/web/src/modules/attachments/attachments.store.test.ts`).

## Live snapshots

A live query opens a socket on the fake client when something subscribes. Push snapshots to it, and close it with a code to exercise failures:

```ts
await app.navigate("notes");
app.live.push("/v1/live/notes", notes);
await app.expectState((state) => {
  expect(selectNoteIds(state)).toEqual(["n2", "n1"]);
});

app.live.push("/v1/live/notes", { items: [] });       // every note disappears
app.live.close("/v1/live/notes", 4004);              // the resource is gone
```

The fake sends each snapshot through the real wire format, as JSON in a `snapshot` frame, and the client reads it with the same code as a real socket. So `data` must survive `JSON.stringify`, and the revision goes up by one on each push. Pass a revision to send one on purpose, such as a stale snapshot the client must ignore, and use `sendRaw` to send a frame exactly as written, such as one with an extra field, which the client must drop without changing the store:

```ts
app.live.push("/v1/live/notes", notes, 5);
app.live.push("/v1/live/notes", { items: [] }, 4);          // older: ignored
app.live.sendRaw("/v1/live/notes", '{"type":"more","cursor":"*"}'); // wrong direction: dropped
```

A snapshot the endpoint's schema refuses is dropped too, and the last good data stays. `keel:packages/live/src/client.test.ts` tests each of these.

Only an app with a live query uses these (`keel:packages/live/src/client.test.ts` and `keel:packages/test/src/harness.test.ts` show them working, and `keel:apps/notes/apps/web/src/live-notebooks.store.test.ts` shows a shared notebook's list, its stale and malformed snapshots, a drop, 4003 and 4004 closes and sign-out; it pushes with the notebook's revision as the frame revision, through `pushNotebook` in `keel:apps/notes/apps/web/src/test/fixtures.ts`). Close codes 4001, 4003 and 4004 mean unauthenticated, forbidden and not found. Other codes are treated as drops and reconnect with backoff. To test reconnection without waiting, use Vitest's fake timers for that test only and advance them past the backoff delay:

```ts
vi.useFakeTimers();
try {
  app.live.close("/v1/live/notes", 1006);
  await app.settle();
  expect(app.live.isOpen("/v1/live/notes")).toBe(false);

  vi.advanceTimersByTime(250);
  await app.settle();
  expect(app.live.isOpen("/v1/live/notes")).toBe(true);
} finally {
  vi.useRealTimers();
}
```

## Time

Use `vi.useFakeTimers()` only for debounce, polling or reconnection backoff, and advance the clock explicitly. Start faking after the route is ready, so the set-up runs on real timers. After each move of the clock, `await app.settle()`: what the move started (a reconnection, a polling request and its reply) then finishes before the test asserts or moves the clock again, however slowly the machine answers. The harness's own limits use real time, so `expectState` and `settle` still fail with their own messages while the clock is fake. Restore real timers in the same test.
