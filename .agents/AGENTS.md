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

## Layout

`packages/*` are the `@keel/*` libraries; `apps/starter` and `apps/notes` are application roots; `apps/ds-catalogue` is the design-system catalogue; `scripts` holds the generator, the checks and the skills publisher; `docs/evidence`, `docs/ds` and `docs/release` hold what was observed and recorded. Skills live in `.agents/skills`.

## Before saying a change is done

Run `npm run check` at the root, which lints, typechecks, runs the design-system layer and state-machine checks and the skills' executable examples, tests (including the catalogue's browser tests, which need the Playwright engines) and builds every package and app, and checks the skills. Report each command and its exit status, and say what level of evidence you reached (see the verification levels in your own instructions), not only that checks passed.

When the change is visible in the example app, run it against the real Notes Worker and check it in a browser, reading the store with `keel.actions()` and `keel.state()`. The quick way is `npm run dev -w @keel-notes/worker` (it makes `.dev.vars`, migrates a local D1 database and serves http://127.0.0.1:8787), then `npm run dev -w @keel-notes/web` (http://127.0.0.1:5173, forwarding `/api` to the Worker), and an account created on the sign-up page. `npm run seed -w @keel-notes/worker` adds `ada@example.com` (password `keel-demo-1`) with two notes. For evidence, don't rely on a fixed port. Start Wrangler with `--local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh directory>` and a private `WRANGLER_REGISTRY_PATH`, read the origin from its `Ready on` line, and stop it by process id (`keel-verify`, `local-session.md`). For anything that depends on the real origin, cookies or CSRF, build the client (`npm run build -w @keel-notes/web`) and use the Worker alone, which serves the build and the API at one origin. The session is the real one: sign-up or sign-in sets the session cookie, `GET /api/session` returns the CSRF token, and unsafe requests carry the Worker's own `Origin` (sign-up and sign-in accept none), the `x-csrf-token` and, for a write, an `idempotency-key`. To drive the store without a browser, call `createAppStore({ origin, fetch, router: createTestRouter() })` from Node with a cookie-aware `fetch` ([keel-verify](skills/keel-verify/SKILL.md)).

## Starter and generated apps

A change to `apps/starter`, to the session module copied by `--with-auth`, or to `scripts/new-app.mjs` is checked by committing it, generating two apps outside the checkout (`node scripts/new-app.mjs <empty directory> --name <app> --keel-url <this checkout> --keel-commit <the commit>`, once with and once without `--with-auth`), running `npm run check` in each and deleting them. Nothing needs to be pushed when `--keel-url` is the local path. The procedure and what the generator does are in `keel-start-app`.

## Releasing

Release from a clean, committed tree. `npm run check` and `npm run test:engines` pass, two generated apps pass their own checks, and `docs/release/full-stack-kit.md` is brought up to date with what was observed and what was not. Then `npm run publish:skills` writes `dist/skills` with `keel-commit` set to `HEAD`. Never set `keel-commit` by hand, and never publish without the owner's say-so. The release record says which acceptance journeys were observed, partly observed or unobserved, so don't claim more than it does.
