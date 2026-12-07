# Selectors

Selectors are the module's public read interface. Components and other modules read state only through them, so the module can change its state's shape without breaking anyone. The selectors in `keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts` show every kind below.

## Typing the state a selector takes

Type a module's selectors against the part of the state they read, not against `AppRootState`. Importing `AppRootState` into a module's Redux file makes a type cycle, because the root state is built from that file. The notes module declares the slice of state it reads:

```ts
type NotesState = Parameters<ReturnType<typeof notesApi.endpoints.listNotes.select>>[0] & {
  notesUi: NotesUiState;
  router: AppRouterState;
};
```

`AppRootState` satisfies it, so `useAppSelector((state) => selectNoteTitle(state, id))` typechecks.

## Plain lookups

Most selectors are O(1) property lookups and need no memoisation:

```ts
export const selectArchiveError = (state: NotesState): string | null =>
  state.notesUi.archive.status === "failed" ? state.notesUi.archive.detail : null;
```

## Selectors that take an id

Write them as `(state, id) => value`, and call them inline from the component that renders that one item:

```ts
export const selectNoteTitle = (state: NotesState, id: string): string | undefined =>
  selectNoteList(state).data?.byId[id]?.title;

// in a row component
const title = useAppSelector((state) => selectNoteTitle(state, id));
```

## Selecting from server data

Server data is in the API slice. Make the endpoint's selector once, at module level, then look up one field:

```ts
const selectNotebooks = notebooksApi.endpoints.listNotebooks.select();
```

When the entry depends on the route, as the notes list does (each notebook has its own cache entry, and the notebook is in the URL), write one function that reads the route and picks the entry's selector, making each selector once and keeping it in a `Map`. This is `selectNoteList` in `keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts`: it reads `selectSelectedNotebookId(state)`, a selector the notebooks module exports, and returns `notesApi.endpoints.listNotes.select({ notebookId })(state)`.

Shape the response for lookups by id in the endpoint's `transformResponse` (or `liveQuery`'s `transform`). See `../keel-endpoints/queries.md`.

## Never allocate in a plain selector

A selector that builds a new object or array every time returns a "new" value on every dispatch, so its component re-renders on every dispatch:

```ts
// Wrong: a new object each time
useAppSelector((state) => ({ title: selectNoteTitle(state, id), archiving: selectIsArchiving(state, id) }));

// Right: one selector per value
const title = useAppSelector((state) => selectNoteTitle(state, id));
const archiving = useAppSelector((state) => selectIsArchiving(state, id));
```

Return a shared constant for an empty result (`const EMPTY_IDS: string[] = []`), never a fresh `[]`.

## Memoise only real work

Use `createSelector` when a selector filters, sorts, maps, reduces or joins. `selectNoteIds` sorts by the route's `sort` query, so it is memoised:

```ts
export const selectNoteIds = createSelector(
  [(state: NotesState) => selectNoteList(state).data, selectSort],
  (list, sort): string[] => { /* sort a copy of list.ids */ },
);
```

Don't wrap simple lookups in `createSelector`. Don't repeat an expensive transformation in many components; compute it once in a memoised selector they share.
