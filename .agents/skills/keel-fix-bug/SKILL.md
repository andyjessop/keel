---
name: keel-fix-bug
description: Fixes a bug in a Keel application by first reproducing it as a store test that fails because of the bug, then fixing the store until it passes, touching React only if the bug remains. Use only in a Keel application (one that depends on @keel/core) when something behaves wrongly, shows the wrong data or error, or crashes. Not for new behaviour (keel-build-feature), visual mistakes that involve no state (keel-change-presentation) or slowness (keel-fix-performance).
---

# Fix a bug

## When to use this skill

Use it when something in the app is wrong: wrong data, wrong error, wrong page, a redirect that shouldn't happen, a crash. Assume the bug is in the store until the evidence says otherwise, because in Keel almost all behaviour lives there.

## Steps

1. **Load `../keel/SKILL.md`.**
2. **Classify the bug.** It is presentational only when the store holds the right state and React draws it wrongly: wrong markup, style or layout, a component reading the wrong selector, or a missing dispatch. If you know that already, switch to `../keel-change-presentation/SKILL.md`. Otherwise, treat it as behavioural.
3. **Reproduce it** with `../keel-reproduce/SKILL.md`. Finish with a store test that fails because of the bug. Don't change any code before this test exists.
4. **Find the cause.** Use the "Find your way around" paths in `../keel/SKILL.md` to find the owning module and the part of the framework involved. Load the matching capability skill:
   - wrong loading, not-found or redirect: `../keel-requirements/SKILL.md`
   - wrong data from the server or wrong handling of a response: `../keel-endpoints/SKILL.md` or `../keel-live/SKILL.md`
   - wrong state after an action: `../keel-state/SKILL.md`
   - wrong navigation or query values: `../keel-routing/SKILL.md`
   - wrong form behaviour: `../keel-forms/SKILL.md`
   - wrong error message: `../keel-errors/SKILL.md`
5. **Fix the store** until the test passes. Fix the cause, not the symptom. Never change React to hide wrong state.
6. **Check nothing else moved.** Run the whole store suite with `../keel-store-tests/SKILL.md`.
7. **Touch React only if** the bug remains once the store is right (`../keel-components/SKILL.md`).
8. **Verify** with `../keel-verify/SKILL.md`, following the original report's steps in the running app.

## Done

Done when the reproducing store test failed before the fix and passes after it, the whole suite passes, and the original report no longer reproduces in the running app.
