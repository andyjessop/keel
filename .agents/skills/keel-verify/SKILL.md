---
name: keel-verify
description: "Read this when you need to find out whether a Keel change delivers the behaviour the user agreed to. It shows how to start an isolated environment for the worktree and exercise the real app as a developer would, using the headless Keel client against Wrangler, a browser, the HTTP API or an MCP client. Use it to try a success and a meaningful refusal, choose when a preview adds evidence, and report exactly what you observed. Passing tests alone cannot show what happened in that running environment."
---

# Observe the changed behaviour

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Take each changed PRD promise and determine the smallest observation that distinguishes working from broken. A text change needs the actual screen. A persisted save needs a fresh read after restart. A revocation needs an excluded actor and a permitted observer who still receives the update.
2. Follow `live-exploration.md` and `local-session.md`. Build normal assets, use an isolated state directory, run the pinned Wrangler with dynamic ports and read the actual origin. Seed only prerequisites. Choose separate identities with separate credentials as the promise demands.
3. Drive the real entry. For Keel behaviour navigate, dispatch the user's intention in the headless Redux client, and inspect resulting state after actual HTTP/socket traffic. For pixels, focus, layout or browser credentials also open the browser. For tool discovery or API responses use the real corresponding client. Observe, investigate, vary the action, then record what occurred.
4. Run relevant lint/type checks, tests and build through existing scripts. Distinguish real services, simulations and local emulation. Store tests with injected replies can isolate a client regression; they cannot establish what the Worker committed.
5. Use a preview if platform behaviour or a reviewer needs it. Record build and binding identities, confirm isolation and obtain normal authorisation for provisioning or deployment. Reuse the same acceptance examples. Keep preview-only events and local results distinct.
6. Report one row per criterion: actor and starting state, entry, action, expected, observed, build/environment, real/fake boundaries, evidence or open gap. Use observed, contradicted or unobserved. Fix contradictions and repeat. Stop processes you started, preserve only evidence needed, and keep seed and secrets separate.

For a DS-only change, exercise the package through the catalogue or Service Desk pilot. For a change to authenticated Notes, repeat its workflow against the Worker. The pilot’s Vite/SQLite service can demonstrate composition and UI behaviour only.
