# Component unit tests

React gets unit tests only. They check that a component renders the right thing for a given state, that it is wired to the right selectors and dispatches, and its presentational branches. They don't prove behaviour: a behaviour needs a store test (`../keel-store-tests/SKILL.md`).

## What to test

- Each visual branch: empty, loading, failed, populated, disabled.
- Accessible names and roles, such as an icon button's `aria-label`.
- Where a link points.

## What not to do

- Don't use the production store, drive a workflow through the DOM, or assert on server calls. That's a store test.
- Don't snapshot whole trees.
- Don't test the design system's primitives from the app.

## Shape

The app's `src/test/unit-store.ts` builds a store from the app's real reducers (`createRootReducer`) with a hand-made starting state and no middleware, so selectors run for real but nothing loads or reacts. Put server data in the cache with `api.util.upsertQueryEntries`, which needs no middleware. This is `keel:apps/notes/apps/web/src/modules/notes/react/note-row.test.tsx`, shortened:

```tsx
// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

afterEach(cleanup);

function storeWithNote(archiving: boolean) {
  const store = createUnitStore(
    archiving ? { notesUi: { loadMore: { status: "idle" }, archive: { status: "running", id: "n1" } } } : {},
  );
  store.dispatch(
    notesApi.util.upsertQueryEntries([
      { endpointName: "listNotes", arg: undefined, value: { ids: ["n1"], byId: { n1: note }, nextCursor: null } },
    ]),
  );
  return store;
}

it("disables the archive button while that note is being archived", () => {
  render(<Provider store={storeWithNote(true)}><table><tbody><NoteRow id="n1" /></tbody></table></Provider>);
  expect(screen.getByRole("button", { name: "Archive Apples" }).hasAttribute("disabled")).toBe(true);
});
```

The first line gives this file a DOM. Store tests never have one. Name the file `<component>.test.tsx` beside the component. Unit tests run with `npm run test`. `keel:apps/notes/apps/web/src/test/unit-store.ts` is the helper.
