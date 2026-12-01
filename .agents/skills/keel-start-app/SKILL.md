---
name: keel-start-app
description: Creates a new Keel application from nothing, by adding the Keel repository as a git submodule and copying its starter app, which has every root file (store, router, pages, requirements, API, test harness, devtools, lint) and no modules. Use only when starting a new app on the Keel framework (@keel/* packages). Not for adding features to an existing Keel app (keel-build-feature).
---

# Start a Keel application

## When to use this skill

Use it to create a new app on Keel. The result has no modules: no sign-in, session, shell or home page. Those are product decisions the app adds afterwards with `../keel-build-feature/SKILL.md`.

## Steps

1. **Load `../keel/SKILL.md`**, and read `../keel/structure.md` and `../keel/packages.md`.
2. **Add Keel to the repository** as a git submodule at `keel/`, at the commit these skills describe (`keel-commit` in `../keel/SKILL.md`; if it is `local`, the commit of the Keel checkout you are reading these skills from):

   ```sh
   git submodule add https://github.com/andyjessop/keel keel
   git -C keel checkout <commit>
   ```

3. **Copy the starter** from `keel:apps/starter` into the new app's repository root, which becomes the application root. Copy the folder's contents (including `package.json`, `tsconfig.base.json`, `biome.json`, `AGENTS.md` and `README.md`), not the folder itself and not the framework's `package-lock.json`. It is every root file of a Keel app, as `../keel/structure.md` describes, with one store test. Its `package.json` already registers `apps/*`, `packages/*` and `keel/packages/*` as workspaces and carries the shared dependency versions and the `check` script. Then:
   - rename the root package in `package.json`, and rename the workspaces from `@keel-starter/web`, `@keel-starter/worker` and `@keel-starter/contracts` to the app's namespace, in every `package.json` and import;
   - set the title in `apps/web/index.html`, and give the recorder's `storageKey` in `apps/web/src/recorder.ts` the app's name;
   - set the Worker's `name` in `apps/worker/wrangler.jsonc`, and update its compatibility date to one the installed Wrangler supports;
   - keep `testTimeout` in `apps/web/vitest.store.config.ts` well above the test harness's wait (`../keel-store-tests/SKILL.md`), so a failing store test reports its own assertion.
4. **Install and run the gates.** `npm install` at the application root creates the app's own `package-lock.json` (commit it); then run `npm run lint`, `npm run typecheck`, `npm run test` and `npm run build`. All must pass before any module is added.
5. **Check the Worker.** After `npm run build` has built the web client, run `npx wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0` in `apps/worker` and read the URL it prints. `/` and a deep link such as `/some/page` return the app shell, and `/api/nope` returns a 404 `application/problem+json` body with a `code`. Stop the process when you are done.
6. **See the first test fail.** Break the router's `fallback` in `apps/web/src/router.ts`, run `npm run test` to watch `not-found.store.test.ts` fail, then restore it (`../keel-store-tests/SKILL.md`).
7. **Add the app's theme** if it has its own look (`../keel-styling/themes.md`). Otherwise it uses the design system's default.
8. **Point agents at Keel's skills.** The copied `AGENTS.md` already tells agents to load the `keel` skill from `keel/.agents/skills/keel/SKILL.md`; edit it to describe the app. Link `CLAUDE.md` to `AGENTS.md`, and link `.agents/skills` and `.claude/skills` to `../keel/.agents/skills`.
9. **Verify** with `../keel-verify/SKILL.md`: every gate passes, and the dev server shows the not-found page in a browser. The starter's `createAppStore` takes `origin`, `fetch` and `router`, so once the app has modules its store can also be driven from Node against the running Worker (`../keel-verify/SKILL.md`, "Drive the store without a browser").

## Done

Done when the empty app runs, its store test passes and has been seen to fail, and every gate is green.
