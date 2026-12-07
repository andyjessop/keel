# Keel starter agent instructions

This is a Keel application. Before any task, load the `keel` skill from the Skillfiles library (`skill://global/keel/SKILL.md`) and follow it. In the examples repository, where this folder is `apps/starter`, the `@keel/*` packages are its `packages/`; an app made from this folder owns copies of them. Where an app's code differs from the skills, the app's code wins.

- `apps/web` is the Keel client (React, Redux, `@keel/*`). `apps/worker` is the Cloudflare Worker (Hono, with a D1 database) that serves the built client and the `/api` routes from one origin. `packages/contracts` holds the browser-safe Zod shapes both import. The Worker already has the request id, problem responses, the database helpers and the integration-test harness (`apps/worker/src/testing`); `apps/starter/README.md` in andyjessop/keel lists them, and a feature builds on them instead of rewriting them.
- The web client and the Worker never import each other. Both import `packages/contracts` through its package subpaths. `keel-lint` enforces this in each workspace's `lint` script.
- Run `npm run check` at this folder before saying a change is done. It lints, typechecks, tests and builds every workspace.
