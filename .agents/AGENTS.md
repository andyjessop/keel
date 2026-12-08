# Working in the Keel repository

This is the Keel examples repository. It holds working code to copy from: the `@keel/*` packages, a starter app, a complete example app, a design-system catalogue and a few recipes. [EXAMPLES.md](../EXAMPLES.md) is the index. `AGENTS.md` and `CLAUDE.md` at the root link to this file.

The skills that explain Keel are not here. They are in the Skillfiles library: start every task by loading `keel` (`skill://global/keel/SKILL.md`). Without that library, get them from [the public page](https://app.skillfiles.dev/dashboard/public/5ee8e72d-2192-40ff-b3bd-89ea2b5e688e) ([The skills](../README.md#the-skills) says how).

## Copying from this repository into an app

Read the one `EXAMPLE.md` section for the capability you need, copy the files it names, and follow its wiring and renaming notes. The copied code belongs to the app from then on. Where an app has deliberately changed its copy, the app's code wins over this repository and over the skills.

## Changing this repository

Follow the `keel-contribute` skill (`skill://global/keel-contribute/SKILL.md`).

- Every code shape a skill teaches is proved here, by `apps/notes`, `apps/starter` or a recipe and its tests. Write and test a new shape here before a skill teaches it.
- Update the library skills that describe what you changed after the change is merged. Before writing to them, run `npm run check:skill-paths -- <folder holding the skills>`, which checks that every `keel:` path they cite still exists here.
- Library skills cite paths into this repository, so don't move or rename a file without updating the skills that point at it.
- Keep each `EXAMPLE.md` true: a change to the files a capability needs changes its section, and a new capability gets a section and a row in `EXAMPLES.md`.
- Rule numbers (K-01 to K-28) never change meaning and are never reused.
- K-28: the words a person reads in the web client live in `src/copy.ts`. `apps/starter`, `apps/notes` and `scripts/with-auth` each have one; `scripts/with-auth`'s is the whole file an app generated with sign-in gets, so a change to the wording in `copy.session` is made in Notes' file and there.
- Use npm and Biome. Don't add a second package manager, formatter or framework dependency without a stated reason.

## Layout

`packages/*` are the `@keel/*` libraries. `apps/starter` and `apps/notes` are each a copyable application root with `apps/web`, `apps/worker` and `packages/contracts` workspaces (`@keel-starter/*` and `@keel-notes/*`), and Notes has an `apps/cli` besides; the root `package.json` lists those folders explicitly, and the app roots themselves are not workspaces. `apps/ds-catalogue` is the design-system catalogue. `recipes` holds small self-checking examples. `scripts` holds the app generator and the checks. `docs/evidence`, `docs/ds` and `docs/release` record what was observed.

## Before saying a change is done

Run `npm run check` at the root, which lints, typechecks, runs the design-system layer and state-machine checks, the recipes and the check that the starter and Notes still share their foundation files, then tests (including the catalogue's browser tests, which need the Playwright engines) and builds every package and app. Report each command and its exit status, and say what level of evidence you reached (see the verification levels in your own instructions), not only that checks passed.

When the change is visible in the example app, run it against the real Notes Worker and check it in a browser, reading the store with `keel.actions()` and `keel.state()`. The quick way is `npm run dev -w @keel-notes/worker` (it makes `.dev.vars`, migrates a local D1 database and serves http://127.0.0.1:8787), then `npm run dev -w @keel-notes/web` (http://127.0.0.1:5173, forwarding `/api` to the Worker), and an account created on the sign-up page. `npm run seed -w @keel-notes/worker` adds `ada@example.com` (password `keel-demo-1`) with two notes. For evidence, don't rely on a fixed port. Start Wrangler with `--local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh directory>` and a private `WRANGLER_REGISTRY_PATH`, read the origin from its `Ready on` line, and stop it by process id. For anything that depends on the real origin, cookies or CSRF, build the client (`npm run build -w @keel-notes/web`) and use the Worker alone, which serves the build and the API at one origin. The session is the real one: sign-up or sign-in sets the session cookie, `GET /api/session` returns the CSRF token, and unsafe requests carry the Worker's own `Origin` (sign-up and sign-in accept none), the `x-csrf-token` and, for a write, an `idempotency-key`. To drive the store without a browser, call `createAppStore({ origin, fetch, router: createTestRouter() })` from Node with a cookie-aware `fetch` (the `keel-verify` skill).

## Starter and generated apps

A change to `apps/starter`, to the session module copied by `--with-auth`, to a package or to `scripts/new-app.mjs` is checked by committing it (the generator reads the current commit), generating two apps into empty folders outside the checkout (`node scripts/new-app.mjs <folder> --name <app>`, once with and once without `--with-auth`), running `npm run check` in each and deleting them. CI does the same.
