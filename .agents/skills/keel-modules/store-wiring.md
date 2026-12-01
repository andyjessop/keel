# Wiring a module into the app

A module is invisible until the root files compose it. Each change below adds entries and changes nothing else. `keel:apps/starter/apps/web/src/store.ts` is the empty shape, and `keel:apps/notes/apps/web/src/store.ts` is the same file with two modules wired in. Read the second to see every kind of entry.

## The store

`src/store.ts` has two functions:

- **`createRootReducer(router)`** combines the reducers. `AppRootState` is derived from it, not from the store, which keeps the types free of cycles.
- **`createAppStore(options)`** builds the store from `createRootReducer`, with the thunk `extra` (origin, `fetch`, live client) and the middleware chain.

Wiring a module in means up to three additions:

```ts
export function createRootReducer(instance: AppRouter) {
  return combineReducers({
    router: instance.reducer,
    [api.reducerPath]: api.reducer,
    notesUi: notesUiReducer,          // 1. the module's slice reducers
    noteForm: noteForm.reducer,       //    and its forms' reducers
  });
}

// in createAppStore:
middleware: (getDefault) =>
  getDefault({ thunk: { extraArgument: extra } }).concat(
    api.middleware,
    instance.middleware,
    resolver.middleware,
    noteFormTarget.middleware,        // 2. each form's middleware
    createNotesMiddleware(),          // 3. the module's middleware, only if it has reactions
  ),
```

A module that only injects endpoints has nothing to add here, because its data lives in the API slice. Never add an empty middleware.

`createAppStore`'s `origin` has no fallback when there is no `window`. Tests pass it through the harness, so a missing origin fails loudly instead of pointing somewhere unexpected.

## Pages and requirements

Add the module's pages to `src/pages.ts`, and its requirements to `src/requirements.ts`, importing them from the module's `public.ts`:

```ts
// src/pages.ts
export const pages = {
  notes: NotesPage,
  "notes.detail": NoteDetailPage,
  notFound: NotFoundPage,
} satisfies Record<RouteName<AppRoutes>, ComponentType>;

// src/requirements.ts
export const requirements = defineRequirements<AppRoutes, AppRootState>({
  notes: [signedIn, notebooksLoaded, notesLoaded],
  "notes.detail": [noteLoaded],
});
```

The routes themselves are added in `src/router.ts` (`../keel-routing/routes.md`).

## Imports that would create a cycle

`src/api.ts` must not import from modules, because modules import `api`. When the API needs something a module owns, such as a CSRF token, read it from state structurally. For example, `keelBaseQuery<{ session: { csrfToken: string | null } }>({ csrf: (state) => state.session.csrfToken })` in `keel:apps/notes/apps/web/src/api.ts`.
