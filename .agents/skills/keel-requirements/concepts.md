# How route resolution works

## The question it answers

Before a page renders, the app needs to know three things. May this user see the route? Is the data the page depends on loaded? Does the thing the URL names exist? Keel answers all three from state, with no imperative loading code.

## Requirements

A requirement is a small object with two parts:

- **`start(route)`** returns the action that begins loading what it needs, usually an RTK Query `initiate`. It may return nothing if there is nothing to load.
- **`check(state, route)`** is a pure function that looks at state and returns one result:

```ts
type Resolution =
  | { status: "pending" }
  | { status: "ready" }
  | { status: "redirect"; to: NavigationAction }
  | { status: "failed"; reason: "not-found" | "forbidden" | "unavailable" | "error"; message: string };
```

Modules define requirements, because a module knows what its data means. `src/requirements.ts` maps route names to them with `defineRequirements`, and child routes inherit their parent's requirements, which run first. The same file creates the app's resolver:

```ts
export const requirements = defineRequirements<AppRoutes, AppRootState>({ /* ... */ });
export const resolver: Resolver<AppRootState> = createResolver<AppRootState>({ requirements });
export const selectRouteResolution = resolver.select;
```

The resolver's `middleware` goes in the store after the API and router middleware. Its `select` is the one selector the app renders from.

## What happens when a route commits

The router commits a route first, then resolution takes over:

1. **The resolution middleware** sees the commit. It calls `start` for each of the new route's requirements, dispatches the returned actions, and keeps their subscriptions. It releases the subscriptions of the previous route's requirements that the new route doesn't have. Requirements both routes share (such as signed-in) keep their subscription, so nothing reloads.
2. **`resolver.select(state)`** runs the route's checks in order and returns the first result that isn't `ready`, or `ready` if all are. It returns the same object while the answer doesn't change, so components that select it don't re-render needlessly.
3. **On `redirect`**, the middleware dispatches the redirect's navigation once.
4. **On an API reset** (`api.util.resetApiState()`, for example when the signed-in user changes, or from a "Try again" button on a failed route), the middleware forgets the subscriptions the reset dropped and starts the current route's requirements again, so the route goes back to `pending` and then to `ready` or `failed` as the new requests answer. It starts them in a microtask, once the reset has passed all the way through RTK Query's middleware, because RTK Query aborts every running query at the end of a reset, and would abort requests started any earlier. A navigation dispatched straight after the reset, as the sign-in listener does, is picked up by the same restart.

A failed load maps to a reason by HTTP status: 404 is `not-found`, 401 and 403 are `forbidden`, 503 is `unavailable`, and anything else is `error`. When older data is still cached and a refresh fails, the route stays ready for a transient failure, but fails for a 401, 403 or 404, because those mean the data is gone or forbidden.

Because the answer is derived from state, it changes whenever the state does. If a resource disappears from its list while the user is on its page, or the session ends, the resolution changes and the app shows the right outcome without any code for that case.

## Live data

A live query is an RTK Query endpoint whose cache entry keeps a WebSocket open while it has a subscriber. As a requirement, it keeps the socket open exactly while the route is committed. There is no separate list of which sockets a route needs.

## Trade-offs to know

- **The URL changes before access is decided.** A signed-out user who opens a protected URL sees it briefly before the redirect. Redirects use `router.replace`, so Back doesn't return to it.
- **The previous page disappears as soon as the new route commits**, and the app shows its pending panel until the new route is ready.
- **Requirements can't refuse a navigation.** Only a guard can, and Keel uses guards only for unsaved-changes confirmation (`../keel-routing/navigation.md`).
