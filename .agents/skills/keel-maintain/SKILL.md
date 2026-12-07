---
name: keel-maintain
description: "Read this when a Keel application needs upkeep: a failing gate or lint rule, a dependency or Keel upgrade, Worker settings, generated bindings, local development checks, or docs and agent instructions that no longer match the code. It shows how to find the rule or version that is actually in use, refresh the affected files and run a representative journey from a clean install and fresh local state. Changes to Keel's own packages, starter or distributed skills belong to keel-framework-change."
---

# Maintain the application

Read `../keel/SKILL.md` for the repository's conventions.

1. **Identify what is affected.** Name the failing gate or the dependency or binding, its owner, the manifest and lockfile, the Worker compatibility date and the user journey that depends on it. Reproduce the issue or record the intended effect of the change.
2. **For a failing gate,** read the failure in full and find the rule or test it points at:
   - a `keel-lint` rule: the skill that owns it. `module-layout` and `module-boundaries`: `../keel-modules/SKILL.md`. `modular-effects`: `../keel-state/effects.md`. `no-inline-theme-style`: `../keel-styling/tokens-and-layers.md`. `no-internal-ui-labels`: `../keel-errors/SKILL.md`. `no-location-navigation`: `../keel-routing/navigation.md`. `runtime-boundary` and `contracts-imports`: the rule's message names the import to remove, and `../keel/structure.md` says which workspace owns what
   - a failing store test: decide whether the test or the code is wrong; if the code, switch to `../keel-fix-bug/SKILL.md`
   - a type error: fix the types at their source, never with casts or suppressions

   Fix the cause. Never weaken, skip or suppress a check.
3. **For a dependency or platform change,** follow `upstream.md` to resolve the upstream instructions for the pinned tooling. Upgrade one package or one related group at a time and read its changelog for breaking changes. Update the manifest and lockfile together. Regenerate binding types, migrations or the OpenAPI document when the changed input affects them. Update the instructions a developer follows to run the app.
4. **For a Keel upgrade,** move the `keel/` submodule to the new commit (`git -C keel fetch && git -C keel checkout <commit>`), then `npm install`. Read the changes between the two commits to `keel/.agents/skills/keel/SKILL.md` (the rules and `keel-version`) and to the skills for the parts the app uses: `git -C keel diff <old>..<new> -- .agents/skills`. Those changes say what the app must change.
5. **For docs,** compare the app's README and `AGENTS.md` with the code, and correct whichever is wrong.
6. **Prove it from a clean state.** Run every gate, a fresh install and build, and initialise empty local storage from the declared schema (for Notes' Worker, `npm run dev -w @keel-notes/worker` makes `.dev.vars` and applies the D1 migrations to a new local database). Start the Worker and exercise an affected operation through its real entry point. For a persistence change, restart on the same state and read back the write.
7. **Report with `../keel-verify/SKILL.md`:** the affected journey, local configuration and observed result. A change that belongs in a shared framework package, the starter or the distributed skills goes to `../keel-framework-change/SKILL.md`.

Done when every gate passes, the app runs from a clean state, and anything you couldn't fix is reported with what is needed.
