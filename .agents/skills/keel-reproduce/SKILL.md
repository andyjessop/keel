---
name: keel-reproduce
description: "Read this when you have a Keel bug report or client recording and need a repeatable demonstration of the failure. It shows how to reconstruct the actor, data and actions, try the same journey in isolation, and identify the first place the actual result differs from the expected one. The result is a set of steps and a focused failing example another developer can use. This is also the investigation step within keel-fix-bug when the user has asked for a repair."
---

# Reproduce a failure

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Record actor, starting data, build, surface, action and expected versus observed result. Use `recorder.md` for an existing client recording. Sanitise credentials and private data.
2. Repeat the original journey in an isolated environment with `../keel-verify/SKILL.md`. Capture the earliest wrong observation as the action travels from client intention to wire, domain, persistence and result. For a background bug include queue delivery, restart or elapsed deadline.
3. Preserve a minimal reproduction at the owner. For client behaviour use `../keel-store-tests/SKILL.md` with deterministic responses and show it fails for the same reason. For a wire-format failure use a captured public fixture and the shared Zod schema. For a racing write use real local storage and two actors. For rendering use the browser.
4. Give `../keel-fix-bug/SKILL.md` the original live steps, first wrong boundary and focused failing regression. Mark any distinction between a simulated case and the original incident.
