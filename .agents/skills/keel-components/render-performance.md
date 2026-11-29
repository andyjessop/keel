# Keeping re-renders small

All meaningful state is in one store, and each component's subscription to it is as small as possible. The aim is that a small change in the store causes the smallest possible React render. Running thousands of cheap selectors and re-rendering one component is better than running five broad ones and re-rendering hundreds.

## Rules of thumb

- **Select narrowly.** Select a field, not the object holding it, and never a whole slice.
- **Prefer many cheap selectors.** The cost to minimise is how much of the tree re-renders, not how many selectors run.
- **Don't allocate in plain selectors.** A selector that returns a new object or array re-renders its component on every dispatch. Use one selector per value.
- **Memoise only real work** with `createSelector`: filtering, sorting, mapping, reducing, joins.
- **Normalise collections.** Lists select ids; rows select by id (`store-access.md`).
- **Use `memo` at structural boundaries,** such as rows, fields and tree nodes, where a parent can re-render while the child's props stay the same. Not everywhere.
- **Reducers preserve references** for unchanged state (`../keel-state/slices.md`).

## Tracing a re-render

For any interaction, answer these in order:

1. What changes in the store? Look at the dispatched action and the reducer.
2. Which selectors observe that part of the state?
3. Which of their results actually change? A selector that allocates "changes" every time.
4. Which components re-render as a result, and which of their children re-render with them?
5. How big is that set compared with what visibly changed?

## Measuring

Use the React profiler in the running app. Record the slow interaction, note which components rendered and how often, fix the cause, then record the same interaction again and compare. Report the counts before and after.

## Common causes and fixes

| Cause | Fix |
| --- | --- |
| A parent selects a collection and passes items down | Select ids in the parent, items by id in rows. |
| A selector returns `{ a, b }` or `items.filter(...)` | One selector per value, or a memoised selector. |
| A whole slice or form selected | Select the field the component draws. |
| A reducer rebuilds a collection on every change | Targeted updates that keep other references. |
| A context or prop carries changing store data down the tree | Let the leaves select it themselves. |
| A row is re-created because the parent re-renders | `memo` the row; make sure its props are ids and constants. |
