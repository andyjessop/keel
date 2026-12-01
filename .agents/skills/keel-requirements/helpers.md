# Writing requirements

All helpers come from `@keel/core/resolve`. Define requirements in the owning module's `requirements.ts`, export them from its `public.ts`, and map them to routes in `src/requirements.ts`. The notes example has both kinds: `keel:apps/notes/apps/web/src/modules/notes/requirements.ts` uses the helpers, and `keel:apps/notes/apps/web/src/modules/session/requirements.ts` is a custom requirement with a redirect.

## Mapping requirements to routes

```ts
// src/requirements.ts
import { createResolver, defineRequirements, type Resolver } from "@keel/core/resolve";
import { noteExists, notesLoaded } from "./modules/notes/public.ts";
import { signedIn } from "./modules/session/public.ts";

export const requirements = defineRequirements<AppRoutes, AppRootState>({
  notes: [signedIn, notesLoaded],
  "notes.detail": [noteExists], // runs after signedIn and notesLoaded, inherited from "notes"
  newNote: [signedIn],
});

export const resolver: Resolver<AppRootState> = createResolver<AppRootState>({ requirements });
export const selectRouteResolution = resolver.select;
```

Routes with no entry, and no parent with one, are ready as soon as they commit.

## `query`: the route needs this data loaded

```ts
export const notesLoaded = query(notesApi.endpoints.liveNotes, {
  message: "The notes could not be loaded.",
});
```

It starts the query when the route commits and reports `pending` while it loads, `ready` when it has data, and `failed` when it fails (with the reason from the HTTP status, as `concepts.md` describes). The message is the server's sentence if it reads as one, or yours otherwise (`../keel-errors/SKILL.md`). To pass an argument from the route, add `arg`: `query(endpoint, { arg: (route) => ({ id: route.params.noteId ?? "" }), message })`.

The helpers infer the endpoint's argument and data types, so no type arguments are needed.

## `exists`: the thing in the URL must be in its list

```ts
export const noteExists = exists(notesApi.endpoints.liveNotes, {
  id: (route) => route.params.noteId ?? "",
  has: (list, id) => list.byId[id] !== undefined,
  message: "This note could not be found.",
});
```

It reports `failed` with reason `not-found` and `message` when the list has loaded and the item isn't in it. If the list itself fails to load, it reports that failure with `loadMessage` (or `message` when there's no `loadMessage`). It shares the list's subscription with `query` on the same endpoint, so the list loads once.

## `prefetch`: start loading, but don't wait

```ts
export const notePrefetched = prefetch(notesApi.endpoints.getNote, {
  arg: (route) => ({ id: route.params.noteId ?? "" }),
});
```

It starts the query and holds it for the route's lifetime, but always reports `ready`. The page shows that data with its own loading and error states.

## `exists` or a detail `query`?

Judge existence from a list when the route already has a complete authoritative one (K-09). If the route waited on the detail request instead, a slow or failing detail request would hold up or break the route, and a network failure would look like "not found". So:

- **There is a complete authoritative list:** use `exists` against it, and `prefetch` the detail if the page needs more than the list has.
- **There is no complete authoritative list:** use `query` on the detail endpoint. Its 404 becomes `not-found` automatically.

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
