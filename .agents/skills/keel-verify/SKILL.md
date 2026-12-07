---
name: keel-verify
description: "Read this when you need to find out whether a Keel change delivers the behaviour the user agreed to. It shows how to start an isolated environment for the worktree and exercise the real app as a developer would, using the headless Keel client against Wrangler, a browser, the HTTP API or an MCP client. Use it to try a success and a meaningful refusal, choose when a preview adds evidence, and report exactly what you observed. Passing tests alone cannot show what happened in that running environment."
---

# Observe the changed behaviour

Read `../keel/SKILL.md` for the application’s pinned conventions. Use this skill at the end of any change, before reporting it as done. Every Keel goal skill ends with it. It sets what to run and how to describe the evidence honestly, so that "done" always says what was actually exercised.

1. **Decide what would show it working.** Take each changed PRD promise and determine the smallest observation that distinguishes working from broken. A text change needs the actual screen. A persisted save needs a fresh read after restart. A revocation needs an excluded actor and a permitted observer who still receives the update.
2. **Run the gates** on the final files, from the app's folder: `npm run lint`, `npm run test` (typecheck, unit tests and store tests) and `npm run build`. If the repository has a root `npm run check`, run that too. In the Keel repository itself, `npm run check` covers every package, both apps and the skills. Note each command and its exit status. A failing gate is a finding to fix, not something to report around. Never weaken or suppress a check to make it pass. Store tests with injected replies can isolate a client regression; they cannot establish what the Worker committed.
3. **Start the real thing.** Follow `local-session.md` and `live-exploration.md`. For anything that runs later (a cron sweep, a queued or delayed message, a log line you will quote as evidence) read the last section of `local-session.md` first, because the local Queue forgets messages on restart and `--log-level info` hides `console.log`. Build normal assets, use an isolated state directory, run the pinned Wrangler with dynamic ports and read the actual origin. Seed only prerequisites, and choose separate identities with separate credentials as the promise demands. For everyday work, start the Worker, then the web dev server, which forwards `/api` to it (`keel:apps/notes/README.md`, "Running the web client"), and create two real accounts through the sign-up page when the change involves who can see what.
4. **Drive the real entry,** including at least one failure the plan named, such as a missing resource or a refused request, where you can produce one locally. For Keel behaviour, go through the changed journey in a browser as a user would. In a development build (the Vite dev server in front of the Worker; assets the Worker serves from a production build have no `keel` object), check what the store actually did with `keel.actions()` and `keel.state()` (`../keel-reproduce/recorder.md`), rather than judging from the screen alone: the actions should match the journey, with no unexpected requests, retries or rejected queries. When the change is best asked from Node, or involves behaviour a browser makes awkward (two actors, a reply lost after the Worker committed), drive the headless Redux client against the Worker instead (`local-session.md`). For pixels, focus, layout or browser credentials, open the browser. For API responses use the public endpoint, and `GET /api/openapi.json` shows what the Worker says it serves. Observe, investigate, vary the action, then record what occurred.
5. **Check the console and network** while you do it. Errors, failed requests and warnings about keys or re-renders are findings.
6. **For a presentation change,** take screenshots of the changed screens in light and dark appearance, at desktop and phone widths, and compare them with before.
7. **Use a preview** if platform behaviour or a reviewer needs it (`live-exploration.md`). Record build and binding identities, confirm isolation and obtain normal authorisation for provisioning or deployment. Reuse the same acceptance examples. Keep preview-only events and local results distinct.
8. **Report one row per criterion:** actor and starting state, entry, action, expected, observed, build and environment, which dependencies were real and which faked, and evidence or the open gap. Mark each as observed, contradicted or unobserved. Fix contradictions and repeat. Stop only the processes you started (by PID, because other projects may be running Wrangler too), preserve only evidence needed, and keep seed data and secrets separate.

Say which of these levels you reached for the change, and what exactly was exercised:

| Level | Means |
| --- | --- |
| Not run | The code was changed or read, but not run. |
| Static | Lint, typecheck and build passed. |
| Store tests | Behaviour was proved in Node through the real store, with the network faked. |
| Headless against a real server | The app's real store, driven from Node with a real `fetch`, completed the journey against a running local server. No browser or rendering was involved. |
| Local end to end | The journey worked in the running app in a browser, against a local server. |
| Deployed | The journey worked in a deployed environment. Name it. |

Name anything that wasn't checked and what would check it. Never say "verified", "works" or "done" without the level. A store test is strong evidence for behaviour, but it is not proof that the page renders it correctly.

For a DS-only change, exercise the package through the catalogue (`keel:apps/ds-catalogue`). For a change to authenticated Notes, repeat its workflow against the Worker; a catalogue page demonstrates composition and UI behaviour only.

## When you can't run something

If the dev server needs a backend, credentials or data you don't have, say so precisely, say what you ran instead, and ask the user for what would let you run it. Missing evidence is reported as missing, never as a pass.
