---
name: keel-state
description: "Read this when designing how a Keel client remembers and responds to user interactions. It explains what belongs in Redux, how actions and reducers model transitions such as an edit becoming pending or refused, how selectors expose values to components, and where asynchronous thunks or listeners belong. Use it when several screens need a consistent view of the same interaction. When the decision must survive a Worker restart and governs what the server may do, use keel-backend-state."
---

# State

Model client-side phases with Redux reducers, including pending, refused and resynchronising where the UI distinguishes them (the note editor's `noteSave` slice and the list's archive status in `keel:apps/notes/apps/web/src/modules/notes/redux/` are worked examples). The Worker owns committed state: the client's slice is a cache of what the server said plus the user's interaction in flight. XState is for backend modules, and its maintained example is a timed-hold lifecycle in `../keel-backend-state/SKILL.md`, not a Notes feature. When a decision must survive a Worker restart and governs what the server may do, that belongs to `../keel-backend-state/SKILL.md`.

## When you need this

Use this skill for anything on the Redux side of a module that isn't an endpoint, a form, a route or a requirement: the slice's state, its actions and reducers, its selectors, the thunks that do asynchronous work, and the listeners that react to state changes. Load `../keel/SKILL.md` first if you haven't.

## Rules

- **K-01** Meaningful state lives in the store, including selected rows, expanded sections, open dialogs, active tabs, wizard steps, drafts and dirty flags.
- **K-06** Thunks and listeners live in the module that owns the state.
- **K-10** Server data lives in the API slice through endpoints, not copied into a module's slice.

Shareable view state (filters, sorting, pagination, tabs) goes in the route query, not a slice. See `../keel-routing/navigation.md`.

## Tasks

| Task | Read |
| --- | --- |
| Design a slice's state, or write reducers | `slices.md` |
| Write or fix selectors, including selectors that take an id | `selectors.md` |
| Do asynchronous work the UI starts | `effects.md` |
| React to an action or a state change, including a route commit or a change of signed-in user | `effects.md` |

## Review checklist

- Collections are stored by id with an ordered id list, and nothing derivable is stored.
- Server data isn't copied from the API slice into a module slice.
- Reducers change only what changed.
- Plain selectors don't allocate new objects or arrays, and `createSelector` is used only for real derived work.
- Thunks and listeners are in the owning module, and middleware exists only if it has reactions.
- Each new behaviour has a store test.

## Done

Prove the behaviour with `../keel-store-tests/SKILL.md`, then verify with `../keel-verify/SKILL.md`.

For interactions such as menu highlight and stale clipboard feedback inside a library control, use `../keel-ds-state-machines/SKILL.md`. Keep shared drafts, accepted IDs and request generations in the owning app module.
