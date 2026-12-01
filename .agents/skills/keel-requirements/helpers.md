# Writing requirements

All helpers come from `@keel/core/resolve`. Define requirements in the owning module's `requirements.ts`, export them from its `public.ts`, and map them to routes in `src/requirements.ts`. The notes example has both kinds: `keel:apps/notes/apps/web/src/modules/notes/requirements.ts` uses the helpers, and `keel:apps/notes/apps/web/src/modules/session/requirements.ts` is a custom requirement with a redirect.

## Mapping requirements to routes

```ts
// src/requirements.ts
import { createResolver, defineRequirements, type Resolver } from "@keel/core/resolve";
import { notebooksLoaded } from "./modules/notebooks/public.ts";
import { noteLoaded, notesLoaded } from "./modules/notes/public.ts";
import { signedIn } from "./modules/session/public.ts";

export const requirements = defineRequirements<AppRoutes, AppRootState>({
  notes: [signedIn, notebooksLoaded, notesLoaded], // both are prefetches: they never hold a route back
  "notes.detail": [noteLoaded], // runs after the three above, inherited from "notes"
  newNote: [signedIn],
});

export const resolver: Resolver<AppRootState> = createResolver<AppRootState>({ requirements });
export const selectRouteResolution = resolver.select;
```

Routes with no entry, and no parent with one, are ready as soon as they commit.

## `query`: the route needs this data loaded

```ts
export const notesLoaded = query(notesApi.endpoints.listNotes, {
  message: "The notes could not be loaded.",
});
```

It starts the query when the route commits and reports `pending` while it loads, `ready` when it has data, and `failed` when it fails (with the reason from the HTTP status, as `concepts.md` describes). The message is the server's sentence if it reads as one, or yours otherwise (`../keel-errors/SKILL.md`). To pass an argument from the route, add `arg`: `query(endpoint, { arg: (route) => ({ id: route.params.noteId ?? "" }), message })`.

The helpers infer the endpoint's argument and data types, so no type arguments are needed.

## `exists`: the thing in the URL must be in a complete list

```ts
export const tagExists = exists(tagsApi.endpoints.listTags, {
  id: (route) => route.params.tagId ?? "",
  has: (list, id) => list.byId[id] !== undefined,
  message: "This tag could not be found.",
});
```

Use it only when the list is complete and authoritative: everything the user can see is in it, with no paging and no filter. It reports `failed` with reason `not-found` and `message` when the list has loaded and the item isn't in it. If the list itself fails to load, it reports that failure with `loadMessage` (or `message` when there's no `loadMessage`). It shares the list's subscription with `query` on the same endpoint, so the list loads once. The notes example doesn't use it, because its list is paged.

## `prefetch`: start loading, but don't wait

```ts
export const notePrefetched = prefetch(notesApi.endpoints.getNote, {
  arg: (route) => ({ id: route.params.noteId ?? "" }),
});
```

It starts the query and holds it for the route's lifetime, but always reports `ready`. The page shows that data with its own loading and error states.

## `exists` or a detail `query`?

K-09: a complete authoritative list can settle existence, and nothing else can. A paged, filtered or otherwise partial list says nothing about what is outside the part loaded, so a note on page three would look missing. And the detail request can't be skipped just because it might fail: a network failure must never read as "not found". So:

- **There is a complete list:** use `exists` against it, and `prefetch` the detail if the page needs more than the list has.
- **The list is partial, or there is none:** use `query` on the detail endpoint, which asks the server whether this person can read it. Its 404 becomes `not-found` (the server doesn't say whether the thing is missing or belongs to someone else, and the app must not guess). Any other failure, including no reply at all, becomes a load failure with reason `error` or `unavailable`, and the failed panel offers "Try again" (`rendering.md`).

The notes example does the second, in `keel:apps/notes/apps/web/src/modules/notes/requirements.ts`. Its list is a `prefetch`, because a child route inherits its parent's requirements and a note's page must not wait on, or fail with, the list. The list page draws its own loading and failure from `selectNotesStatus` (with a "Try again" that loads the first page again), and the note's page needs only its own lookup:

```ts
export const notesLoaded = prefetch(notesApi.endpoints.listNotes, {
  // The notebook the URL names, or the person's own when it names none.
  arg: (route) => ({ notebookId: typeof route.query.notebook === "string" ? route.query.notebook : undefined }),
});

export const noteLoaded = query(notesApi.endpoints.getNote, {
  arg: (route) => ({ noteId: route.params.noteId ?? "" }),
  message: "The note could not be loaded.",
});
```

## A custom requirement

Use `requirement` when no helper fits, for example access that redirects. This is `signedIn` from the notes example:

```ts
import { isRequestError } from "@keel/core/errors";
import { failed, pending, ready, redirect, requirement } from "@keel/core/resolve";

const selectSession = sessionApi.endpoints.session.select();

export const signedIn = requirement({
  start: () => sessionApi.endpoints.session.initiate(),
  check: (state: Parameters<typeof selectSession>[0], route) => {
    const result = selectSession(state);
    if (result.data) {
      return ready();
    }
    if (result.isError) {
      return isRequestError(result.error) && result.error.status === 401
        ? redirect(router.replace("signIn", { query: { returnTo: route.url } }))
        : failed("error", "Your session could not be checked.");
    }
    return pending();
  },
});
```

Type `check`'s state parameter as the part of the state it reads, not as `AppRootState`, which would make a type cycle. Make the endpoint's selector once, at module level.

A `check` must be a pure, cheap lookup. It runs after every action, so it must not dispatch, allocate collections or do derived work that isn't memoised.

A requirement that only checks state already loaded by another requirement has no `start`.
