# Working in the Keel repository

This repository is the Keel framework: its packages, a starter app, an example app, and the skills that are its documentation. `AGENTS.md` and `CLAUDE.md` at the root link to this file, and `.claude/skills` links to `.agents/skills`, so every agent reads the same instructions and the same skills.

Start every task by loading the `keel` skill (`.agents/skills/keel/SKILL.md`). For any change to this repository, follow `keel-framework-change`. The README explains the framework for people and links to the skills; the skills are the single source of truth for rules and procedures.

## Rules for this repository

- `apps/starter` and `apps/notes` are each a copyable application root with `apps/web`, `apps/worker` and `packages/contracts` workspaces (`@keel-starter/*` and `@keel-notes/*`). The root `package.json` lists those folders explicitly; the app roots themselves are not workspaces.
- A change to a package, `apps/starter` or `apps/notes` updates every skill that describes it, in the same commit. `keel-framework-change` lists which skills describe which package.
- Every code shape a skill teaches comes from `apps/notes` or `apps/starter`, and is proved by their tests. Write and test a new shape there before a skill teaches it.
- Skills point at code with `keel:` paths instead of copying it. Never set `keel-commit` by hand; `npm run publish:skills` sets it on the published copy.
- Rule numbers (K-01 to K-27) never change meaning and are never reused.
- Use npm and Biome. Don't add a second package manager, formatter or framework dependency without a stated reason.

## Before saying a change is done

Run `npm run check` at the root, which lints, typechecks, runs the design-system layer and state-machine checks, tests (including the catalogue's browser tests, which need the Playwright engines) and builds every package and app, and checks the skills. Report each command and its exit status. When the change is visible in the example app, run it against the real Notes Worker and check it in a browser, reading the store with `keel.actions()` and `keel.state()`: start `npm run dev -w @keel-notes/worker` (it makes `.dev.vars`, migrates a local D1 database and serves http://127.0.0.1:8787), then `npm run dev -w @keel-notes/web` (http://127.0.0.1:5173, forwarding `/api` to the Worker), and create an account on the sign-up page. `npm run seed -w @keel-notes/worker` adds `ada@example.com` (password `keel-demo-1`) with two notes. For a change that depends on the real origin, cookies or CSRF, build the client (`npm run build -w @keel-notes/web`) and use the Worker alone, which serves the build and the API at one origin. To drive the store without a browser, call `createAppStore({ origin, fetch, router: createTestRouter() })` from Node with a cookie-aware `fetch` ([keel-verify](skills/keel-verify/SKILL.md)).
