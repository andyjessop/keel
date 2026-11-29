---
name: keel-refactor
description: Restructures a Keel application without changing its behaviour, such as splitting or merging slices, moving ownership between modules, fixing module boundary violations, extracting components and renaming, with store tests as the safety net. Use only in a Keel application (one that depends on @keel/core). Not for changes in behaviour (keel-build-feature) or appearance (keel-change-presentation).
---

# Refactor

## When to use this skill

Use it to change how code is organised while the app behaves exactly as before. A refactor that needs a store test's assertions to change has changed behaviour, so stop and treat it as a feature or a bug.

## Steps

1. **Load `../keel/SKILL.md`.**
2. **Make sure there is a safety net.** Find the store tests covering the behaviour you will move. If there are none, write them first with `../keel-store-tests/SKILL.md`, and see them pass before you change anything.
3. **Restructure** with the capability skills for what's moving:
   - modules, `public.ts`, boundaries, layout: `../keel-modules/SKILL.md`
   - slices and selectors: `../keel-state/SKILL.md`
   - components: `../keel-components/SKILL.md`
4. **Keep the tests' assertions unchanged.** Store tests talk to public actions and selectors, so only their imports should change.
5. **Run the lint rules** for layout and boundaries with `npm run lint`.
6. **Verify** with `../keel-verify/SKILL.md`.

## Done

Done when the store tests pass with unchanged assertions, lint passes, and the app behaves as before in the browser.
