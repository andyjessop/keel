---
name: keel-maintain
description: "Read this when a Keel application's dependencies, Worker settings, generated bindings or local development checks need attention. It shows how to identify the versions and configuration the project actually uses, refresh the affected files and run a representative journey from a clean install and fresh local state. Use it when the application’s setup needs work. Changes to Keel’s own packages, starter or distributed skills belong to keel-framework-change."
---

# Maintain the application’s development setup

Read `../keel/SKILL.md` for the repository’s conventions.

1. Identify the affected dependency or binding, its owner, the manifest and lockfile, the Worker compatibility date and the user journey that depends on it. Reproduce the issue or record the intended effect of the change.
2. Follow `upstream.md` to resolve the upstream instructions for the pinned tooling. Update the manifest and lockfile together. Regenerate binding types or OpenAPI when the changed input affects them. Update the instructions a developer follows to run the app.
3. Prove a fresh install and build. Initialise empty local storage from the declared schema, start the Worker, and exercise an affected operation through its real entry point. For a persistence change, restart on the same state and read back the write.
4. Use `../keel-verify/SKILL.md` to report the affected journey, local configuration and observed result. A change that belongs in a shared framework package, the starter or the distributed skills goes to `../keel-framework-change/SKILL.md`.
