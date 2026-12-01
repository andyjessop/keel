# Thunks and listeners

Both live in the module that owns the state (K-06). The `modular-effects` lint rule fails if `createAsyncThunk`, `createListenerMiddleware` or `startListening` appear outside `src/modules/`.

## Thunks: asynchronous work the UI starts

Use a thunk when a user action starts work that takes time and the module tracks its status, as `archiveNote` in `keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts` does:

```ts
export const archiveNote = createAsyncThunk<
  void,
  string,
  { state: NotesState; pendingMeta: { commandId: string; expectedRevision: number | null }; rejectValue: { detail: string; requestId: string | null; uncertain: boolean } }
>(
  "notesUi/archive",
  async (id, thunkApi) => {
    const intent = thunkApi.getState().notesUi.archive; // set by the pending reducer from the meta below
    // ... send { id, expectedRevision, commandId } from `intent`; on failure reject with
    // appFailure(error, ...) plus `uncertain: isOutcomeUncertain(error)`; on success drop the note from the list.
  },
  {
    // A second click while the request is out sends nothing.
    condition: (_id, { getState }) => getState().notesUi.archive.status !== "running",
    // The intent is decided from state before anything is sent: reuse the identity and
    // revision of an uncertain archive of this note, otherwise make a new identity.
    getPendingMeta: ({ arg: id }, { getState }) => { /* ... */ },
  },
);
```

The slice records `running` (with the identity) on `pending`, `uncertain` when the outcome is unknown (the page offers "Retry archive", which dispatches the thunk again), and `failed` for a definite refusal. Its tests are in `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts`.

The slice records `running` on `pending` and the failure on `rejected` (`slices.md`). For a single request whose status nothing else needs, use the endpoint's mutation hook in the component and skip the thunk.

Thunks and endpoints get the store's `extra` (origin, `fetch`, and the live client in apps that use one). Never reach for `window`, the global `fetch` or a socket directly, because tests replace them through `extra`.

## Listeners: reactions

Use listener middleware for "when this happens, do that": reacting to another module's action, to a form's submission, to a route commit, or to a change in state. The module exports a function that builds it, as `createSessionMiddleware` in `keel:apps/notes/apps/web/src/modules/session/redux.ts` does:

```ts
export function createSessionMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  listeners.startListening({
    predicate: (action) => signInForm.actions.submissionSucceeded.match(action),
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(api.util.resetApiState());
      listenerApi.dispatch(router.replace("notes"));
    },
  });
  return listeners.middleware;
}
```

Match `@keel/form` actions with a `predicate` and the action creator's `match`, as above. Add the returned middleware to `src/store.ts` (`../keel-modules/store-wiring.md`). Only export middleware when the module has a reaction.

Don't use a listener to load a route's data. That is what route requirements are for (`../keel-requirements/SKILL.md`).

## When the signed-in user changes

Data belonging to the previous user must not stay visible. There are two ways to make sure of that. Within the page, dispatch `api.util.resetApiState()`, as the session middleware above does after signing in. The resolver sees the reset and, once the reset has finished passing through RTK Query, starts the current route's requirements again (and those of a route you navigate to straight after it), so the page reloads its data for the new user, and modules that hold per-user UI state reset their slice on the same action, in their own middleware. Or load a fresh document with `router.leave`, as `signOut` in the same file does, which discards the whole store and any third-party scripts at once (`../keel-routing/navigation.md`). Prefer the fresh document when per-user state is spread across many modules or outside the store.
