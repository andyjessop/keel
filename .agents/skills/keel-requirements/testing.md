# Testing route resolution

Use the harness from `../keel-store-tests/SKILL.md`, and the app's `selectRouteResolution` from `src/requirements.ts`. Test every outcome the plan names: ready, pending where it matters, each redirect, and each failure. The store tests in `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts` and `keel:apps/notes/apps/web/src/modules/session/session.store.test.ts` cover each one.

## Ready

```ts
it("shows a note that is in the list", async () => {
  const app = signedIn(); // a helper that answers the session request and pushes the live list
  await app.navigate("notes.detail", { params: { noteId: "n1" } });
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual({ status: "ready" });
  });
});
```

## Failed

```ts
it("shows not found when the server answers 404", async () => {
  const app = signedIn();
  app.http.get("/api/notes").reply(200, notes);
  app.http.get("/api/notes/n9").reply(...problem(404, "not_found", "That note doesn't exist."));
  await app.navigate("notes.detail", { params: { noteId: "n9" } });
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual({
      status: "failed",
      reason: "not-found",
      message: "That note doesn't exist.",
    });
  });
});

it("treats a network failure as a load failure, never as not found", async () => {
  const app = signedIn();
  app.http.get("/api/notes").reply(200, notes);
  app.http.get("/api/notes/n1").replyWithError("socket hang up");
  await app.navigate("notes.detail", { params: { noteId: "n1" } });
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toMatchObject({ status: "failed", reason: "error" });
  });
});
```

Assert the message a user would see, not a code. Test the K-09 cases that apply: a thing beyond the first page of a paged list still opens, it still opens when the list request fails or is slow, a 404 is `not-found`, and a lost reply is not.

## Redirect

Assert where the user ends up, not the intermediate resolution:

```ts
it("sends a signed-out user to sign in, remembering where they were going", async () => {
  const app = harness();
  app.http.get("/api/session").reply(...problem(401, "unauthenticated", ""));
  await app.navigate("notes", { query: { sort: "title" } });
  await app.expectState((state) => {
    expect(state.router.current?.name).toBe("signIn");
    expect(state.router.current?.query).toEqual({ returnTo: "/notes?sort=title" });
  });
});
```

## Pending

Hold the response (see `../keel-store-tests/server-responses.md`), assert `{ status: "pending" }`, release it, then assert `ready`.

## After the page shows

Resolution is derived from state, so test that it changes when the data does. A retry is the clearest case: after a failed load, set up the new replies, dispatch `api.util.resetApiState()` as the failed panel's "Try again" button does, and assert the route becomes `ready` (the notes example's "treats a network failure as a load failure to retry, never as not found"). With a live list, push a snapshot without the item and assert `failed` with `not-found` (`../keel-live/SKILL.md`).

## Checks on their own

A `check` is a pure function, so a complex one can also have a unit test that calls `check(state, route)` with a hand-built state. That supplements the store test; it doesn't replace it.
