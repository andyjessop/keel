---
name: keel-verify
description: Verifies a finished change in a Keel application and reports how strong the evidence is, covering the gates, store tests, the changed journey in the running app in a browser, and what was not checked. Use only in a Keel application (one that depends on @keel/core), at the end of every change, before saying it is done.
---

# Verify a change

## When to use this skill

Use it at the end of any change, before reporting it as done. Every Keel goal skill ends with it. Load `../keel/SKILL.md` first if you haven't. It sets what to run and how to describe the evidence honestly, so that "done" always says what was actually exercised.

## Steps

1. **Run the gates** on the final files, from the app's folder:

   ```sh
   npm run lint
   npm run test        # typecheck, unit tests and store tests
   npm run build
   ```

   If the repository has a root `npm run check`, run that too. In the Keel repository itself, `npm run check` covers every package, both apps and the skills. Note each command and its exit status. A failing gate is a finding to fix, not something to report around. Never weaken or suppress a check to make it pass.

2. **Run the app** and go through the changed journey in a browser, as a user would. If the app has a Worker (Notes does), run the real one, not a stand-in: start the Worker, then the web dev server, which forwards `/api` to it (`keel:apps/notes/README.md`, "Running the web client"). Create two real accounts through the sign-up page when the change involves who can see what. Include at least one failure the plan named, such as a missing resource or a refused request, where you can produce one locally. In a development build, check what the store actually did with `keel.actions()` and `keel.state()` (`../keel-reproduce/recorder.md`), rather than judging from the screen alone: the actions should match the journey, with no unexpected requests, retries or rejected queries.

   When the change depends on the real origin, cookie, CSRF check or Origin check, or on the built client, build the web workspace and run only the Worker, which then serves the client and the API at one origin. Use a fresh state directory and a free port for an isolated run: `wrangler d1 migrations apply DB --local --persist-to <dir>`, then `wrangler dev --local --port 0 --persist-to <dir>`, and read the `Ready on` address it prints. Stop only the processes you started, by their PID, because other projects may be running Wrangler too.

3. **Drive the store without a browser** when that answers the question faster, or to check behaviour a browser makes awkward (two actors, a reply lost after the Worker committed). `createAppStore({ origin, fetch, router: createTestRouter() })` runs in Node with the app's real code, and the same actions the UI dispatches work against the running Worker. Node's `fetch` has no cookie jar and sends no `Origin`, so wrap it: keep `Set-Cookie` values per actor, replay them as `Cookie`, and send the Worker's origin as `Origin`. Run the script with `tsx --conditions=@workspace/source` from the web workspace, dispatch navigations and form actions, wait on the store with `subscribe`, and print what the selectors say and which requests were made. Fakes change the evidence, so use a real `fetch`, and report it as "headless against a real Worker".

4. **Check the console and network** while you do it. Errors, failed requests and warnings about keys or re-renders are findings.

5. **For a presentation change,** take screenshots of the changed screens in light and dark appearance, at desktop and phone widths, and compare them with before.

6. **Report the evidence.** Say which of these levels you reached for the change, and what exactly was exercised:

| Level | Means |
| --- | --- |
| Not run | The code was changed or read, but not run. |
| Static | Lint, typecheck and build passed. |
| Store tests | Behaviour was proved in Node through the real store, with the network faked. |
| Headless against a real server | The app's real store, driven from Node with a real `fetch`, completed the journey against a running local server. No browser or rendering was involved. |
| Local end to end | The journey worked in the running app in a browser, against a local server. |
| Deployed | The journey worked in a deployed environment. Name it. |

   Say which dependencies were real and which were faked, and name anything that wasn't checked and what would check it. Never say "verified", "works" or "done" without the level. A store test is strong evidence for behaviour, but it is not proof that the page renders it correctly.

## When you can't run something

If the dev server needs a backend, credentials or data you don't have, say so precisely, say what you ran instead, and ask the user for what would let you run it. Missing evidence is reported as missing, never as a pass.
