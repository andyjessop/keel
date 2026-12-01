---
name: keel-start-app
description: "Read this when someone wants to start a new application with Keel. It guides the first conversation from the product idea to one thing a user should be able to do. The answers determine what data the app needs to keep and which Cloudflare services its first feature needs. It then shows you how to create the app from the matching Keel starter, check it runs and take that first feature into development. For a new feature in an application that already exists, start with keel-build-feature."
---

# Start a Keel application

## When to use this skill

Use it to create a new app on Keel. The result has no modules: no sign-in, session, shell or home page. Those are product decisions the app adds afterwards with `../keel-build-feature/SKILL.md`. The starter does include a minimal Worker (`apps/worker`) and a contracts package with the shared problem document, so the first feature can be full-stack from the start. `keel:apps/notes` is the same shape with real features.

## Steps

1. **Load `../keel/SKILL.md`**, and read `../keel/structure.md` and `../keel/packages.md`.
2. **Agree the first journey before copying anything.** Find the app's product record and reuse an approved PRD, or, for a new idea, agree actor, starting situation, action, success, refusal and proof directly with the user (use an installed align workflow if there is one). Then run `../keel-plan-slice/interview.md` in that conversation, asking one deciding question at a time. Record confirmed facts, assumptions, competing candidates and the first observable slice, and end with a storage owner and a practical way to find out it is wrong. Add only the services the first journey needs.
3. **Add Keel to the repository** as a git submodule at `keel/`, at the commit these skills describe (`keel-commit` in `../keel/SKILL.md`; if it is `local`, the commit of the Keel checkout you are reading these skills from):

   ```sh
   git submodule add https://github.com/andyjessop/keel keel
   git -C keel checkout <commit>
   ```

4. **Copy the starter** from `keel:apps/starter` into the new app's repository root, which becomes the application root. Copy the folder's contents (including `package.json`, `tsconfig.base.json`, `biome.json`, `AGENTS.md` and `README.md`), not the folder itself and not the framework's `package-lock.json`. It is every root file of a Keel app, as `../keel/structure.md` describes, with one store test. Its `package.json` already registers `apps/*`, `packages/*` and `keel/packages/*` as workspaces and carries the shared dependency versions and the `check` script. Then:
   - rename the root package in `package.json`, and rename the workspaces from `@keel-starter/web`, `@keel-starter/worker` and `@keel-starter/contracts` to the app's namespace, in every `package.json` and import;
   - set the title in `apps/web/index.html`, and give the recorder's `storageKey` in `apps/web/src/recorder.ts` the app's name;
   - set the Worker's `name` in `apps/worker/wrangler.jsonc`, and update its compatibility date to one the installed Wrangler supports. Add the bindings the first journey needs there (D1 needs a `d1_databases` entry and a `migrations_dir`, as in `keel:apps/notes/apps/worker/wrangler.jsonc`), and declare their types in the Worker's `env.ts` as `keel:apps/notes/apps/worker/src/env.ts` does. Secrets go in ignored local settings (`.dev.vars`) or the target's secret store, never in `wrangler.jsonc`. The Worker serves the built client and the API from one origin, so the session cookie and the CSRF check behave locally as they will deployed;
   - keep `testTimeout` in `apps/web/vitest.store.config.ts` well above the test harness's wait (`../keel-store-tests/SKILL.md`), so a failing store test reports its own assertion.
5. **Install and run the gates.** `npm install` at the application root creates the app's own `package-lock.json` (commit it); then run `npm run lint`, `npm run typecheck`, `npm run test` and `npm run build`. All must pass before any module is added.
6. **Check the Worker.** After `npm run build` has built the web client, run `npx wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0` in `apps/worker` and read the URL it prints. `/` and a deep link such as `/some/page` return the app shell, and `/api/nope` returns a 404 `application/problem+json` body with a `code`. Stop the process when you are done.
7. **See the first test fail.** Break the router's `fallback` in `apps/web/src/router.ts`, run `npm run test` to watch `not-found.store.test.ts` fail, then restore it (`../keel-store-tests/SKILL.md`).
8. **Add the app's theme** if it has its own look (`../keel-styling/themes.md`). Otherwise it uses the design system's default. The starter already depends on `@keel/ds` and imports its stylesheet once in the app entry; keep that, and check the copied app resolves a direct component import from its pinned Keel checkout (`../keel-ds-use/SKILL.md`).
9. **Point agents at Keel's skills.** The copied `AGENTS.md` already tells agents to load the `keel` skill from `keel/.agents/skills/keel/SKILL.md`; edit it to describe the app. Link `CLAUDE.md` to `AGENTS.md`, and link `.agents/skills` and `.claude/skills` to `../keel/.agents/skills`.
10. **Hand over the first journey.** Give the agreed journey to `../keel-build-feature/SKILL.md`, and verify it with `../keel-verify/SKILL.md`. Before that, verify the empty app: every gate passes, and the dev server shows the not-found page in a browser. The starter's `createAppStore` takes `origin`, `fetch` and `router`, so once the app has modules its store can also be driven from Node against the running Worker (`../keel-verify/SKILL.md`, "Drive the store without a browser").

## Done

Done when the empty app runs, its store test passes and has been seen to fail, every gate is green, and the first journey has been handed to `../keel-build-feature/SKILL.md`.
