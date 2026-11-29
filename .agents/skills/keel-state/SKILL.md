---
name: keel-state
description: Designs and writes Redux state in a Keel application, covering slice shape, normalised collections, reducers that preserve references, selectors, thunks for asynchronous work, and listener middleware for reactions. Use only in a Keel application (one that depends on @keel/core) when adding or changing a slice, a selector, a thunk or a listener, or when a selector or reducer causes extra re-renders.
---

# State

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
