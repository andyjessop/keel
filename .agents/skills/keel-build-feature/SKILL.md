---
name: keel-build-feature
description: Builds or extends a feature in a Keel application as one vertical slice, in order - plan, then endpoints, state and route requirements, then store tests, then React, then verification in the running app. Use only in a Keel application (one that depends on @keel/core) for anything that adds or changes what a user can do or see. Not for fixing a bug (keel-fix-bug), visual-only changes (keel-change-presentation) or restructuring without behaviour change (keel-refactor).
---

# Build or extend a feature

## When to use this skill

Use it whenever the user will be able to do or see something new, or something they can already do will work differently. It applies equally to new features and to extending existing ones.

The order of the steps is fixed: the store side first, proved by store tests, and React last (K-14). Don't write components before the store tests pass.

## Steps

1. **Load `../keel/SKILL.md`.**
2. **Plan the slice** with `../keel-plan-slice/SKILL.md`. The plan names the owning module, routes, requirements, state, endpoints, the store tests that will prove the work, and the capability skills it touches. Load those capability skills now. For substantial work, agree the plan with the user before building.
3. **Build the store side** in the owning module, using the capability skills the plan named:
   - a new module, or wiring one in: `../keel-modules/SKILL.md`
   - endpoints: `../keel-endpoints/SKILL.md` and, if live, `../keel-live/SKILL.md`
   - state, thunks and listeners: `../keel-state/SKILL.md`
   - forms: `../keel-forms/SKILL.md`
   - routes and what they need: `../keel-routing/SKILL.md` and `../keel-requirements/SKILL.md`
   - failure copy: `../keel-errors/SKILL.md`
4. **Prove it** with `../keel-store-tests/SKILL.md`. Write every store test the plan named, including each failure, and see each one fail for the right reason before it passes. Run the whole store suite, so you know nothing else changed.
5. **Write the React side** with `../keel-components/SKILL.md`, and `../keel-styling/SKILL.md` and `../keel-tables/SKILL.md` as needed. Components select their own data (K-02) and dispatch their own actions (K-03).
6. **Verify** with `../keel-verify/SKILL.md`, going through the plan's journey in the running app, including at least one failure.

## If the plan changes while building

If the build shows the plan was wrong (the server's shape differs, or the owner should be another module), stop, update the plan, and tell the user what changed and why before continuing.

## Done

Done when every journey and failure in the plan has a passing store test that was seen to fail, the journey works in the running app, and the evidence has been reported at the level reached.
