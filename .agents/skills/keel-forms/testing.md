# Testing forms

Use the harness from `../keel-store-tests/SKILL.md`. Navigate to the form's route and wait for it to be ready, then dispatch the same form actions the field components dispatch, and assert through the form's selectors. The tests in `keel:apps/notes/apps/web/src/modules/session/session.store.test.ts` and `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts` cover each case below.

## Validation

```ts
it("asks for an email address when the email is left empty", async () => {
  const app = harness();
  await app.navigate("signIn");

  app.dispatch(signInForm.actions.fieldBlurred("email"));

  await app.expectState((state) => {
    expect(signInFormTarget.selectors.error("email")(state)).toBe("Enter your email address.");
  });
});
```

## Submission

```ts
it("saves the note and opens it", async () => {
  const app = signedIn();
  await app.navigate("newNote");
  await app.expectState((state) => expect(selectRouteResolution(state)).toEqual({ status: "ready" }));
  app.http.post("/api/notes", { title: "Ideas", body: "" }).reply(201, created);

  app.dispatch(noteForm.actions.fieldChanged("title", "Ideas"));
  app.dispatch(noteForm.actions.submit());

  await app.expectState((state) => expect(state.router.current?.name).toBe("notes.detail"));
});
```

Wait for the route to be ready before submitting. Until then, data the submission needs, such as the CSRF token from the session, may not be in the store, and the page wouldn't have rendered anyway.

## Submission failure

Reply with a problem document and assert the message the user sees through `submitError`. Test both a server sentence, which is shown, and an internal code, which becomes the fallback. Check the values are still there, so the user can correct and resubmit.

## Dependent rules

Change the field others depend on, and assert both that the dependent rule ran and that an unrelated field's error didn't change.
