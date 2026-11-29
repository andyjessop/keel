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

3. **Set up npm workspaces** in the repository's root `package.json`, so the app and Keel's packages install together: `"workspaces": ["keel/packages/*", "<app folder>"]`. Copy the shared dependency versions and the `check` script from `keel:package.json`, and `keel:tsconfig.base.json` and `keel:biome.json` to the root.
4. **Copy the starter** from `keel:apps/starter` into the app's folder. It is every root file of a Keel app, as `../keel/structure.md` describes, with one store test. Then:
   - rename the package in its `package.json`, and the title in `index.html`;
   - give the recorder's `storageKey` in `src/recorder.ts` the app's name;
   - in `tsconfig.json` and `biome.json`, change `../../` to the path of the repository root;
   - keep `testTimeout` in `vitest.store.config.ts` well above the test harness's wait (`../keel-store-tests/SKILL.md`), so a failing store test reports its own assertion.
5. **Install and run the gates:** `npm install`, then in the app's folder `npm run lint`, `npm run test` and `npm run build`. All must pass before any module is added.
6. **See the first test fail.** Break the router's `fallback` in `src/router.ts`, run `npm run test` to watch `not-found.store.test.ts` fail, then restore it (`../keel-store-tests/SKILL.md`).
7. **Add the app's theme** if it has its own look (`../keel-styling/themes.md`). Otherwise it uses the design system's default.
8. **Write the app's `.agents/AGENTS.md`**, saying this is a Keel application, that agents should load the `keel` skill first, and that the skills matching this app are in `keel/.agents/skills/`. Link `AGENTS.md` and `CLAUDE.md` at the root to it, and `.claude/skills` to `../keel/.agents/skills`.
9. **Verify** with `../keel-verify/SKILL.md`: every gate passes, and the dev server shows the not-found page in a browser.

## Done

Done when the empty app runs, its store test passes and has been seen to fail, and every gate is green.
