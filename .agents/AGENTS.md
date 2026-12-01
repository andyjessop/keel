# Working in the Keel repository

This repository is the Keel framework: its packages, a starter app, an example app, and the skills that are its documentation. `AGENTS.md` and `CLAUDE.md` at the root link to this file, and `.claude/skills` links to `.agents/skills`, so every agent reads the same instructions and the same skills.

Start every task by loading the `keel` skill (`.agents/skills/keel/SKILL.md`). For any change to this repository, follow `keel-framework-change`. The README explains the framework for people and links to the skills; the skills are the single source of truth for rules and procedures.

## Rules for this repository

- `apps/starter` and `apps/notes` are each a copyable application root with `apps/web`, `apps/worker` and `packages/contracts` workspaces (`@keel-starter/*` and `@keel-notes/*`). The root `package.json` lists those folders explicitly; the app roots themselves are not workspaces.
- A change to a package, `apps/starter` or `apps/notes` updates every skill that describes it, in the same commit. `keel-framework-change` lists which skills describe which package.
- Every code shape a skill teaches comes from `apps/notes` or `apps/starter`, and is proved by their tests. Write and test a new shape there before a skill teaches it.
- Skills point at code with `keel:` paths instead of copying it. Never set `keel-commit` by hand; `npm run publish:skills` sets it on the published copy.
- Rule numbers (K-01 to K-15) never change meaning and are never reused.
- Use npm and Biome. Don't add a second package manager, formatter or framework dependency without a stated reason.

## Before saying a change is done

Run `npm run check` at the root, which lints, typechecks, runs the design-system layer and state-machine checks, tests (including the catalogue's browser tests, which need the Playwright engines) and builds every package and app, and checks the skills. Report each command and its exit status. When the change is visible in the example app, run it (`npm run dev -w @keel-notes/web`, sign in with any email and the password `keel`) and check it in a browser, reading the store with `keel.actions()` and `keel.state()`.
