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
it("shows not found for a note that isn't in the list", async () => {
  const app = signedIn();
  await app.navigate("notes.detail", { params: { noteId: "missing" } });
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual({
      status: "failed",
      reason: "not-found",
      message: "This note could not be found.",
    });
  });
});
```

Assert the message a user would see, not a code.

## Redirect

Assert where the user ends up, not the intermediate resolution:

```ts
it("sends a signed-out user to sign in, remembering where they were going", async () => {
  const app = harness();
  app.http.get("/api/session").reply(401, problem(401, "UNAUTHENTICATED", ""));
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

Resolution is derived from state, so test that it changes when the data does. With a live list, navigate until ready, push a snapshot without the item, and assert `failed` with `not-found`. The notes example's "changes to not found when the note disappears while it is open" does exactly this.

## Checks on their own

A `check` is a pure function, so a complex one can also have a unit test that calls `check(state, route)` with a hand-built state. That supplements the store test; it doesn't replace it.
