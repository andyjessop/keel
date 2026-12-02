---
name: keel-start-app
description: "Read this when someone wants to start a new application with Keel. It guides the first conversation from the product idea to one thing a user should be able to do. The answers determine what data the app needs to keep and which Cloudflare services its first feature needs. It then shows you how to create the app from the matching Keel starter, check it runs and take that first feature into development. For a new feature in an application that already exists, start with keel-build-feature."
---

# Start a Keel application

## When to use this skill

Use it to create a new app on Keel, outside the Keel checkout. The result has no modules: no sign-in, session, shell or home page. Those are product decisions the app adds afterwards with `../keel-build-feature/SKILL.md`. The starter does include a minimal Worker (`apps/worker`) and a contracts package with the shared problem document, so the first feature can be full-stack from the start. `keel:apps/notes` is the same shape with real features.

## Steps

1. **Load `../keel/SKILL.md`**, and read `../keel/structure.md` and `../keel/packages.md`.
2. **Agree the first journey before copying anything.** Find the app's product record and reuse an approved PRD, or, for a new idea, agree actor, starting situation, action, success, refusal and proof directly with the user (use an installed align workflow if there is one). Then run `../keel-plan-slice/interview.md` in that conversation, asking one deciding question at a time. Record confirmed facts, assumptions, competing candidates and the first observable slice, and end with a storage owner and a practical way to find out it is wrong. Add only the services the first journey needs.
3. **Create the app with the script.** Run it from the Keel checkout, with a directory that is missing or empty and outside that checkout. It pins the commit these skills describe (`keel-commit` in `../keel/SKILL.md`; if it is `local`, the commit of the checkout you are reading these skills from) and takes the starter from that same commit:

   ```sh
   node scripts/new-app.mjs ../booking --name booking
   # --scope @acme  the npm namespace (default: @ and the name); --title "Booking"  the page title
   # --keel-url <url>  where the submodule is cloned from (default: the checkout's origin remote)
   # --keel-commit <sha>  pin another commit
   ```

   `keel:scripts/new-app.mjs` does what the next step lists, in order: `git init`; `git submodule add <url> keel` and `git -C keel checkout <commit>`, staging the pin; the copy of `keel:apps/starter`; the renames; the agent links; `npm install`; `npm run format`. It commits nothing. With a local path as `--keel-url` the submodule URL in `.gitmodules` is that path: replace it with the repository's URL before the app is shared. If you cannot run the script, do the same by hand.

4. **What the script does to the starter**, for checking its output or doing it by hand. It copies the folder's contents (including `package.json`, `tsconfig.base.json`, `biome.json`, `AGENTS.md` and `README.md`), not the folder itself and not the framework's `package-lock.json`. That is every root file of a Keel app, as `../keel/structure.md` describes, with one store test. The starter's `package.json` already registers `apps/*`, `packages/*` and `keel/packages/*` as workspaces and carries the shared dependency versions and the `check` script. The script then:
   - renames the root package and the workspaces from `@keel-starter/web`, `@keel-starter/worker` and `@keel-starter/contracts` to the app's namespace, in every `package.json` and import, and rewrites their descriptions;
   - sets the title in `apps/web/index.html`, and gives the recorder's `storageKey` in `apps/web/src/recorder.ts` the app's name;
   - sets the Worker's `name` in `apps/worker/wrangler.jsonc`;
   - rewrites `AGENTS.md` and `README.md` for the app, links `CLAUDE.md` to `AGENTS.md`, and links `.agents/skills` and `.claude/skills` to `../keel/.agents/skills`;
   - formats the result, because a shorter namespace changes where Biome wraps import lines.

   Every replacement must find its text, so the script stops with a message when the starter has changed in a way it doesn't know about. It does not choose bindings. Add what the first journey needs to `apps/worker/wrangler.jsonc` yourself (D1 needs a `d1_databases` entry and a `migrations_dir`, as in `keel:apps/notes/apps/worker/wrangler.jsonc`), declare their types in the Worker's `env.ts` as `keel:apps/notes/apps/worker/src/env.ts` does, and raise the compatibility date to one the installed Wrangler supports if it asks. Secrets go in ignored local settings (`.dev.vars`, which the starter's `.gitignore` covers) or the target's secret store, never in `wrangler.jsonc`. The Worker serves the built client and the API from one origin, so the session cookie and the CSRF check behave locally as they will deployed. Keep `testTimeout` in `apps/web/vitest.store.config.ts` well above the test harness's wait (`../keel-store-tests/SKILL.md`), so a failing store test reports its own assertion.
5. **Run the gates.** The script's `npm install` created the app's own `package-lock.json`; commit it with everything else (`git commit`), and CI then uses `npm ci`. Run `npm run lint`, `npm run typecheck`, `npm run test` and `npm run build` (or `npm run check`). All must pass before any module is added.
6. **Check the Worker.** After `npm run build` has built the web client, run `npx --no-install wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh directory>` in `apps/worker` and read the `Ready on` URL it prints (`../keel-verify/local-session.md`). `/` and a deep link such as `/some/page` return the app shell, and `/api/nope` returns a 404 `application/problem+json` body with a `code`. Stop the process by its process id when you are done: `npx` starts Wrangler through child processes, so stop the whole tree, and never by name, because other projects on the machine run Wrangler too.
7. **See the first test fail.** Break the router's `fallback` in `apps/web/src/router.ts`, run `npm run test` to watch `not-found.store.test.ts` fail, then restore it (`../keel-store-tests/SKILL.md`).
8. **Add the app's theme** if it has its own look (`../keel-styling/themes.md`). Otherwise it uses the design system's default. The starter already depends on `@keel/ds` and imports its stylesheet once in the app entry; keep that, and check the copied app resolves a direct component import from its pinned Keel checkout (`../keel-ds-use/SKILL.md`). The starter's home route is the not-found page, so the first screen shows the selected theme through `Empty`; the app adds its own labelled controls with its first journey, not before.
9. **Check agents find Keel's skills.** The script wrote an `AGENTS.md` that tells agents to load the `keel` skill from `keel/.agents/skills/keel/SKILL.md`, and linked `CLAUDE.md`, `.agents/skills` and `.claude/skills` to it. Confirm `cat CLAUDE.md` shows that path and `ls .claude/skills/keel/SKILL.md` resolves, then add a paragraph to `AGENTS.md` about what the app is for.
10. **Hand over the first journey.** Give the agreed journey to `../keel-build-feature/SKILL.md`, and verify it with `../keel-verify/SKILL.md`. Before that, verify the empty app: every gate passes, and the dev server shows the not-found page in a browser. The starter's `createAppStore` takes `origin`, `fetch` and `router`, so once the app has modules its store can also be driven from Node against the running Worker (`../keel-verify/SKILL.md`, "Drive the store without a browser").

## Done

Done when the empty app runs (the Worker serves the shell and the problem 404, and the built bundle imports nothing from `apps/notes`, `apps/ds-catalogue` or the Service Desk), its store test passes and has been seen to fail, every gate is green, and the first journey has been handed to `../keel-build-feature/SKILL.md`.
