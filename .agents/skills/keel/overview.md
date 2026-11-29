# How a Keel application works

## The idea

If a piece of state would matter to anyone other than the component currently showing it, it lives in the Redux store. That covers form values, open dialogs, the current route, filters, server data and whether a page is ready to show. React components read the small pieces of that state they draw, render them, and send the user's intentions back as actions. They don't own workflow state, fetch data or decide what happens next.

The reason for the split is testability. Because all behaviour lives in the store, the whole application can be tested in Node without a browser. A test builds the real store with the real router, navigates to a route, dispatches the actions a button would dispatch, and checks the resulting state. Keel treats that suite, not React tests and not browser tests, as the main evidence that a feature works.

The rest follows from that:

- **The URL is part of the store.** The router keeps the browser's history and a Redux slice in step, and navigation is an action.
- **What a route needs is declared, not coded.** Each route lists the conditions and data it needs. The framework works out from the store whether the route is ready, still loading, should redirect or has failed, and the app renders from that one answer.
- **Server data lives in the store.** It arrives through RTK Query, including data pushed over WebSockets.
- **Components read the store directly.** A component that needs store data selects it itself, so data is never passed down through components that don't use it.
- **Styling is CSS custom properties in cascade layers.** A redesign never has to touch Redux.

## One page load, start to finish

This example assumes the app has a `session` module and a `skills` module, like the `session` and `notes` modules of `keel:apps/notes`.

1. **Boot.** `src/main.tsx` creates the store and renders `<App />` inside a react-redux `Provider`. If the app uses the devtools recorder, it is installed first, so a capture still works when boot fails.
2. **Store creation.** `src/store.ts` calls `configureStore` with `createRootReducer`, which combines the router, API and module reducers. It adds the framework's middleware (the API, router and resolver middleware) plus each module's. It passes an `extra` object holding the outside world (the origin, `fetch` and the live socket client) to every thunk and endpoint, which is what lets tests replace them.
3. **The router commits the first route.** The router matches the browser's URL and commits it to `state.router`. Opening `/skills/abc` commits the route `skills.detail` with `params.skillId = "abc"`.
4. **Route resolution starts what the route needs.** The resolution middleware sees the commit and looks up the requirements for `skills.detail` in `src/requirements.ts`, including those inherited from `skills`. Say they are "signed in", "the skills list is loaded" and "skill `abc` is in that list". It starts each underlying query and holds the subscription for as long as the route stays committed.
5. **The app renders from one selector.** `App` renders `RouteView`, which reads the resolver's `select`. It checks each requirement against current state, in order. While any is still loading, the answer is `pending` and a loading panel shows. If one says the user must go elsewhere, the answer is `redirect` and the middleware replaces the route. If one fails, the answer is `failed` with a reason and a message, and an outcome panel shows. When all are ready, the answer is `ready` and the page mapped in `src/pages.ts` renders.
6. **Data stays current.** A live query's WebSocket stays open while the route is committed, and snapshots update the store. If the skill is deleted while the user is looking at it, its existence check fails and the resolution becomes `failed` with no extra code.
7. **Interaction is dispatch.** Typing dispatches `fieldChanged`, submitting dispatches `submit` or a thunk, and clicking an in-app link is intercepted by the router and becomes a navigation, which starts again from step 3. React re-renders only where a selected value changed.

## Where each idea is explained in full

| Topic | Skill |
| --- | --- |
| Modules, layout and boundaries | `../keel-modules/SKILL.md` |
| Slices, selectors, thunks, listeners | `../keel-state/SKILL.md` |
| Routes and navigation | `../keel-routing/SKILL.md` |
| Route requirements and resolution | `../keel-requirements/SKILL.md` |
| HTTP endpoints | `../keel-endpoints/SKILL.md` |
| Live queries | `../keel-live/SKILL.md` |
| Forms | `../keel-forms/SKILL.md` |
| React components | `../keel-components/SKILL.md` |
| Styling and themes | `../keel-styling/SKILL.md` |
| Tables | `../keel-tables/SKILL.md` |
| Error copy | `../keel-errors/SKILL.md` |
| Store tests | `../keel-store-tests/SKILL.md` |
