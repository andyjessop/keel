---
name: keel-fix-performance
description: Finds and removes unnecessary re-renders and slow selectors in a Keel application by measuring with the React profiler, tracing each re-render back to the store change that caused it, fixing the cause and measuring again. Use only in a Keel application (one that depends on @keel/core) when something is slow, janky or re-renders too much. Not for wrong behaviour (keel-fix-bug).
---

# Fix performance

## When to use this skill

Use it when an interaction is slow or janky, or a profile shows components re-rendering that shouldn't. The fix never moves meaningful state out of the store (K-01). In Keel, performance comes from narrow subscriptions, not from local state.

## Steps

1. **Load `../keel/SKILL.md`**, then `../keel-components/SKILL.md`, and read `../keel-components/render-performance.md`.
2. **Measure first.** In the running app, record the slow interaction with the React profiler. Note which components rendered and how many times. Without a measurement, you can't show the fix worked.
3. **Trace each unnecessary re-render** with the five questions in `../keel-components/render-performance.md`, from the dispatched action to the components that re-rendered.
4. **Fix the cause.** The usual causes, and where their fixes are:
   - store data passed down through props: `../keel-components/store-access.md`
   - a broad or allocating selector, or unmemoised derived work: `../keel-state/selectors.md`
   - a reducer that replaces unchanged state: `../keel-state/slices.md`
   - a form that selects more than one field per component: `../keel-forms/forms.md`
   - a table whose rows don't select by id: `../keel-tables/SKILL.md`
5. **Measure again** with the same interaction. Report the before and after counts.
6. **Verify** with `../keel-verify/SKILL.md`. The store tests must pass unchanged.

## Done

Done when the measured re-renders have dropped, the counts are reported, and the store tests pass unchanged.
