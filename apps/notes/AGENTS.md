# Keel Notes example agent instructions

This is a Keel application. Before any task, load the `keel` skill from the Skillfiles library (`skill://global/keel/SKILL.md`) and follow it. In the examples repository, where this folder is `apps/notes`, the `@keel/*` packages are its `packages/`; an app that copies from here owns its copies. Where an app's code differs from the skills, the app's code wins.

- `apps/web` is the Keel client (React, Redux, `@keel/*`). `apps/worker` is the Cloudflare Worker (Hono) that serves the built client and the `/api` routes from one origin. `packages/contracts` holds the browser-safe Zod shapes both import.
- The web client and the Worker never import each other. Both import `packages/contracts` through its package subpaths. `keel-lint` enforces this in each workspace's `lint` script.
- Run `npm run check` at this folder before saying a change is done. It lints, typechecks, tests and builds every workspace.
