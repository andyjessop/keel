---
name: keel-start-app
description: "Read this when someone wants to start a new application with Keel. It guides the first conversation from the product idea to one thing a user should be able to do. The answers determine what data the app needs to keep and which Cloudflare services its first feature needs. It then shows you how to create the app from the matching Keel starter, check it runs and take that first feature into development. For a new feature in an application that already exists, start with keel-build-feature."
---

# Start an application

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Find the app's product record. Reuse an approved PRD. For a new idea use the available align workflow to establish actor, starting situation, action, success, refusal and proof. Keep engineering decisions in that same conversation. Honour the installed alignment workflow’s current approvals; PRD-only approval is the desired integration when align adopts it. If no external workflow is installed, agree these product examples directly.
2. Run `../keel-plan-slice/interview.md` in that conversation. Ask one deciding question at a time. Record confirmed facts, assumptions, competing candidates and first observable slice. End with a storage owner and practical falsification check.
3. Resolve the matching Keel revision. For new apps initialise the submodule at `keel/` and check out the agreed release. Copy the contents of that revision’s `keel:apps/starter` into the app root. Keep the starter's root scripts, TypeScript/Biome config, lockfile policy and exports. Register `apps/*`, `packages/*` and `keel/packages/*` in the consuming workspace. Assign app-specific names to web, Worker and contracts. Update imports, theme, title, recorder key, local Wrangler name and asset output paths together.
4. Configure the selected bindings in the Worker’s Wrangler config and generate its binding types with the pinned Wrangler. Share the public origin for API and built assets. Put secrets in local ignored settings or the target's secret store. Add only services that serve the first journey. Follow `../keel-modules/layout-and-domain.md`.
5. Link the app’s agent instructions and skill discovery to the pinned Keel set. Run the starter’s normal install, lint, type checks, tests and build. Open the fallback route and an API request in one isolated environment. Check a fresh checkout can find the same skills and packages.
6. Hand the first agreed journey to `../keel-build-feature/SKILL.md` and carry it through `../keel-verify/SKILL.md`.

In the new web workspace, depend on `@keel/ds`, import its stylesheet once and choose the named pack in the app entry and HTML. Verify the copied app resolves a direct component import from its pinned Keel checkout. Follow `../keel-ds-use/SKILL.md`.
