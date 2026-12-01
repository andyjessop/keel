# Setting up server responses in store tests

All of these use the harness's `http` scope (Nock, bound to the test origin) and its `live` fake. Set responses up before the navigation or dispatch that triggers them. The notes example's store tests use each pattern.

## Problem-document errors

Keel's HTTP layer reads an error body only when its media type is `application/problem+json`. A JSON body under any other type is ignored, as a proxy's error page would be. The notes example's `problem(status, code, detail)` in `keel:apps/notes/apps/web/src/test/fixtures.ts` builds the whole reply (status, document and media type), so spread it into `reply`:

```ts
app.http.post("/api/notes").reply(...problem(409, "revision_conflict", "The note has changed since you loaded it."));
```

Then assert the message the user would see, which is either the server's sentence or the journey's fallback, never `revision_conflict`.

## A network failure

```ts
app.http.get("/api/notes").replyWithError("socket hang up");
```

## Holding a response to observe the loading state

When the intermediate state matters, such as a pending resolution or a disabled submit button's selector, hold the response until you release it:

```ts
let release!: () => void;
const held = new Promise<void>((resolve) => { release = resolve; });
app.http.get("/api/notes").reply(async () => {
  await held;
  return [200, { items: [] }];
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
app.http.get("/api/notes").reply(200, { items: [] });
```

Every response you set up must be asked for before the test ends, or `dispose` fails and names it. That is what proves the retry happened. Wait for its outcome with `expectState` before the test ends.

## A response the app may not ask for

When whether the app asks depends on something the test doesn't control, mark the response optional, and `dispose` won't fail if it is never used:

```ts
app.http.get("/api/notes").optionally().reply(200, { items: [] });
```

Use this rarely. A test that knows whether the request should happen should require it.

## Checking what was sent

Match the request body or headers to prove the app sent the right thing. The request only matches if the body matches, so a wrong body fails the test as an unexpected request:

```ts
app.http
  .post("/api/notes", { title: "Apples", body: "" })
  .matchHeader("idempotency-key", /.+/)
  .reply(201, note);
```

To prove a retry reuses its idempotency key, capture the header from the first request with a reply function and match it on the second (the "lost reply" tests in `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts` do this). `replyWithError` models a reply that never arrives.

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

Close codes 4001, 4003 and 4004 mean unauthenticated, forbidden and not found. Other codes are treated as drops and reconnect with backoff. To test reconnection without waiting, use Vitest's fake timers for that test only and advance them past the backoff delay, as "reconnects the live list after the connection drops" in `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts` does:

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
