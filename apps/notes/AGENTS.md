# Keel Notes example agent instructions

This is a Keel application. Before any task, load the `keel` skill and follow it: `keel/.agents/skills/keel/SKILL.md`. Inside the Keel framework checkout, where this folder is `apps/notes`, the same skills are at `../../.agents/skills/keel/SKILL.md`.

- `apps/web` is the Keel client (React, Redux, `@keel/*`). `apps/worker` is the Cloudflare Worker (Hono) that serves the built client and the `/api` routes from one origin. `packages/contracts` holds the browser-safe Zod shapes both import.
- The web client and the Worker never import each other. Both import `packages/contracts` through its package subpaths. `keel-lint` enforces this in each workspace's `lint` script.
- Run `npm run check` at this folder before saying a change is done. It lints, typechecks, tests and builds every workspace.
