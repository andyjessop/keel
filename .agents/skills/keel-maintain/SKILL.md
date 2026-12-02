---
name: keel-maintain
description: Keeps a Keel application healthy, covering failing gates and lint, dependency upgrades including upgrading the @keel/* packages, and keeping the app's own docs and agent instructions in line with its code. Use only in a Keel application (one that depends on @keel/core) for upkeep work. Not for feature, bug or framework work.
---

# Maintain an application

## When to use this skill

Use it for upkeep: a gate is red, dependencies need upgrading, or the app's docs no longer match its code.

## Steps

1. **Load `../keel/SKILL.md`.**
2. **For a failing gate,** read the failure in full and find the rule or test it points at:
   - a `keel-lint` rule: the capability skill that owns it (`module-layout` and `module-boundaries`: `../keel-modules/SKILL.md`; `modular-effects`: `../keel-state/effects.md`; `no-inline-theme-style`: `../keel-styling/tokens-and-layers.md`; `no-internal-ui-labels`: `../keel-errors/SKILL.md`; `no-location-navigation`: `../keel-routing/navigation.md`; `runtime-boundary` and `contracts-imports`: the rule's message names the import to remove, and `../keel/structure.md` says which workspace owns what)
   - a failing store test: decide whether the test or the code is wrong; if the code, switch to `../keel-fix-bug/SKILL.md`
   - a type error: fix the types at their source, never with casts or suppressions

   Fix the cause. Never weaken, skip or suppress a check.
3. **For an upgrade,** upgrade one package or one related group at a time. Read its changelog for breaking changes, run every gate, and run the app.
4. **For a Keel upgrade,** move the `keel/` submodule to the new commit (`git -C keel fetch && git -C keel checkout <commit>`), then `npm install`. Read the changes between the two commits to `keel/.agents/skills/keel/SKILL.md` (the rules) and to the skills for the parts the app uses: `git -C keel diff <old>..<new> -- .agents/skills`. Those changes say what the app must change. Run every gate, fix what fails, and run the app.
5. **For docs,** compare the app's README and `.agents/AGENTS.md` with the code, and correct whichever is wrong.
6. **Verify** with `../keel-verify/SKILL.md`.

## Done

Done when every gate passes, the app runs, and anything you couldn't fix is reported with what's needed.
