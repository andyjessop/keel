# Setting up server responses in store tests

All of these use the harness's `http` scope (Nock, bound to the test origin) and its `live` fake. Set responses up before the navigation or dispatch that triggers them. The notes example's store tests use each pattern.

## Problem-document errors

Keel's HTTP layer expects error bodies as problem documents. Reply with one to exercise an error path:

```ts
app.http.post("/api/notes").reply(409, {
  type: "about:blank",
  title: "Conflict",
  status: 409,
  code: "NOTE_TITLE_TAKEN",
  detail: "A note with that title already exists.",
  requestId: "req-1",
});
```

Then assert the message the user would see, which is either the server's sentence or the journey's fallback, never `NOTE_TITLE_TAKEN`.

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

## Checking what was sent

Match the request body or headers to prove the app sent the right thing. The request only matches if the body matches, so a wrong body fails the test as an unexpected request:

```ts
app.http
  .post("/api/notes", { title: "Apples", body: "" })
  .matchHeader("idempotency-key", /.+/)
  .reply(201, note);
```

To prove a retry reuses its idempotency key, capture the header from the first request with a reply function and match it on the second.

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

Close codes 4001, 4003 and 4004 mean unauthenticated, forbidden and not found. Other codes are treated as drops and reconnect with backoff. To test reconnection without waiting, use Vitest's fake timers for that test only and advance them past the backoff delay.

## Time

Use `vi.useFakeTimers()` only for debounce, polling or reconnection backoff, and advance the clock explicitly. Restore real timers in the same test.
