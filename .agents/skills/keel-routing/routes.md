# Routes

The URL is a serialisation of Redux state. The committed route (its name, params and query) is the `router` slice, and the router's middleware keeps browser history in step with it.

## The route tree

Routes are plain data in `src/router.ts`. This is `keel:apps/notes/apps/web/src/router.ts`:

```ts
import { createRouter, q, type RouteName, type RouterState, route, type TypedRouter } from "@keel/router";

export const routes = {
  signIn: route("/sign-in", {
    title: "Sign in",
    query: { returnTo: q.optional(q.string) },
  }),
  notes: route("/notes", {
    title: "Notes",
    query: {
      sort: q.default(q.enum("updated", "title"), "updated"),
      // Which notebook's notes to show. Left out, it is the person's own.
      notebook: q.optional(q.string),
    },
    children: (child) => ({
      detail: child("/:noteId", { title: "Note" }),
    }),
  }),
  newNote: route("/new-note", { title: "New note", query: { notebook: q.optional(q.string) } }),
  notFound: route("/404", { title: "Not found" }),
} as const;

export type AppRoutes = typeof routes;
export type AppRouteName = RouteName<AppRoutes>;
export type AppRouterState = RouterState<AppRoutes>;
export type AppRouter = TypedRouter<AppRoutes>;

export const router: AppRouter = createRouter({ routes, fallback: "notFound" });
export const createTestRouter = (): AppRouter => createRouter({ routes, fallback: "notFound", browser: null });
```

Child routes are named with dots (`notes.detail`) and inherit the parent's path, params and query types. The `children` callback is what makes those inherited types exact. `createTestRouter` makes a router with no browser, for the store test harness.

Never attach a component, loader or data to a route. Each route name maps to a page in `src/pages.ts` and to requirements in `src/requirements.ts`.

## Query codecs

| Codec | Value |
| --- | --- |
| `q.string`, `q.int`, `q.number`, `q.boolean` | A required value of that type. |
| `q.enum("a", "b")` | One of the listed strings. |
| `q.optional(codec)` | The value or `undefined`. |
| `q.default(codec, value)` | The value, or `value` when absent. A committed route always has it. |

Use codecs to validate query values. Never validate a query value in a guard, because `patchQuery` doesn't run guards. The Notes example keeps which notebook is open in the query (`notebook`, left out for the person's own), so a link to a shared notebook can be copied and survives a reload, and every selector reads it from the router instead of keeping a copy.

## Adding a route

1. Add it to the tree in `src/router.ts`.
2. Add its page to `src/pages.ts`. TypeScript fails until every route has one.
3. Add its requirements to `src/requirements.ts` if it needs anything before it shows (`../keel-requirements/SKILL.md`).
4. Write a store test that navigates to it and asserts the resolution.

## Route selectors

`state.router.current` is the committed route (`name`, `url`, `pathname`, `params`, `query`, `hash`), or `null` before the first commit. `url` is the path and query as the user would see it, such as `/notes?sort=title`, which is what a sign-in redirect stores as `returnTo`. `state.router.status` is `"idle"` or `"navigating"`. Write small selectors for what components need. Checking the route's name first narrows `params` and `query` to that route's types: `state.router.current?.name === "notes" ? state.router.current.query.sort : "updated"`.

The router's full API, including history behaviour and guard semantics, is in `keel:packages/router/README.md`.
