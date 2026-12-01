# Folder structure of a Keel application

A new app is a copy of `keel:apps/starter`, and `keel:apps/notes` is the same layout with two modules in it. Each is an application root with three workspaces: `apps/web` (the Keel client, laid out below), `apps/worker` (a Cloudflare Worker built with Hono, which serves the built client as static assets and answers `/api/*`, from one origin) and `packages/contracts` (browser-safe Zod shapes that both runtimes import, one package subpath per feature). The folder layout below, and every `src/...` path in these skills, is relative to `apps/web`. Beside `apps/` and `packages/`, the application root holds `keel/` (the Keel repository as a git submodule, whose packages are npm workspaces) and `AGENTS.md`, the app's own agent instructions.

```text
<app>/apps/web/
  index.html
  vite.config.ts
  vitest.config.ts           Unit tests: src/**/*.test.ts(x), excluding *.store.test.ts
  vitest.store.config.ts     Store tests: src/**/*.store.test.ts, in Node
  src/
    main.tsx                 Boot: devtools, create the store, render <App /> in a Provider
    app.tsx                  RouteView: loading, failed or the page
    store.ts                 createRootReducer and createAppStore: reducers and middleware from modules
    router.ts                The route tree, as data, plus createTestRouter
    pages.ts                 Route name → page component
    requirements.ts          Route name → what the route needs; the resolver
    api.ts                   The app's RTK Query API, created with no endpoints
    hooks.ts                 useAppSelector, useAppDispatch
    recorder.ts              The devtools recorder
    not-found.tsx            The fallback route's page
    test/
      harness.ts             createAppTestHarness, for store tests
      unit-store.ts          createUnitStore, for component tests
    modules/
      <module>/
        redux.ts             Slice, selectors, thunks, middleware, injected endpoints
        react.tsx            The module's pages
        public.ts            What other modules may import
        requirements.ts      Requirements this module offers to routes (optional)
        <module>.css         The module's styles, in @layer app
        redux/  react/       Folders instead, when there are several slices or screens
        *.store.test.ts      Store tests beside the behaviour they prove
    shared/
      components/            Presentation reused across modules, with no store access
```

## The root files

Every file directly under `src/` is composition. It wires modules into the framework and holds no behaviour of its own. Read each one in `keel:apps/starter/apps/web/src/` for its exact shape.

| File | Holds | Never holds |
| --- | --- | --- |
| `main.tsx` | Installing devtools, creating the store, the first navigation, rendering `<App />`. | Feature logic. |
| `app.tsx` | `RouteView` with the pending and failed panels; layouts that stay mounted across routes. | Data fetching, route-specific branches. |
| `store.ts` | `createRootReducer(router)`, `AppRootState` derived from it, `createAppStore(options)`, `AppDispatch`. | Thunks, `startListening`, reactions. |
| `router.ts` | The route tree, `router`, `createTestRouter`, `selectRouteName`. | Components, data loading. |
| `pages.ts` | One static import per route, typed so every route has a page. | Logic. |
| `requirements.ts` | `defineRequirements`, the `resolver` and `selectRouteResolution`. | The requirement implementations, which belong to modules. |
| `api.ts` | `createApi` with `keelBaseQuery()` and no endpoints. | Endpoints, which modules inject, or imports from modules. |
| `hooks.ts` | Typed `useAppSelector` and `useAppDispatch`. | Anything else. |

`AppRootState` comes from the reducers, not the store, because the store uses the resolver, whose type needs `AppRootState`. Deriving it from the store would be circular.
