---
name: keel-modules
description: "Read this when you need to decide where code belongs in a Keel application, what a feature should expose to other features, or how its client, contracts and Worker directories fit together. It shows how to put a business decision behind one small public interface, pass in the Worker bindings it needs and let HTTP, socket or MCP handlers call the same operation. It also gives the client module layout and store wiring. Use it when a second handler would otherwise have to repeat a rule, or when a module import or layout check fails."
---

# Modules

Read `layout-and-domain.md` for each runtime and `worker-wiring.md` for binding lifetimes. Implement the operation before adding a second handler. A route, socket or MCP handler establishes identity and validates wire data; the operation owns permission, idempotency, invariants, commit and durable effects. The sections below describe the client part of the same feature. The real Worker modules are `keel:apps/notes/apps/worker/src/modules/notes/` and `keel:apps/notes/apps/worker/src/modules/session/`.

## When you need this

A module is one business area, such as "skills", "billing" or "session". Use this skill when you create a module, when one grows beyond two files, when you move code between modules, when one module needs something from another, or when the `module-layout` or `module-boundaries` lint rule fails. Load `../keel/SKILL.md` first if you haven't.

## Rules

- **K-04** Code lives in modules under `src/modules/<name>/`, with a Redux side (logic) and a React side (presentation).
- **K-05** Other modules import only from a module's `public.ts`, with no cycles.
- **K-06** Thunks and listeners stay in the module that owns the state. Wiring a module in is composition only.

## Tasks

| Task | Read |
| --- | --- |
| Place code across the web client, the contracts package and the Worker | `layout-and-domain.md` |
| Give a Worker operation its database, clock and ids | `worker-wiring.md` |
| Create a client module, or grow one into folders | `layout.md` |
| Fix a `module-layout` lint failure | `layout.md` |
| Expose something to other modules, or use something from another module | `boundaries.md` |
| Move code between modules, or fix a `module-boundaries` lint failure | `boundaries.md` |
| Add a module's reducer, middleware, pages or requirements to the app | `store-wiring.md` |

## Review checklist

- New code is in the module that owns its business area, not in `shared/` or a root file.
- File names are kebab-case, named after the slice or screen, with no layer in the name.
- Imports from other modules go through `public.ts`, and no import creates a cycle.
- `public.ts` exports only what another module uses today.
- `store.ts`, `pages.ts` and `requirements.ts` changed only by adding entries.

## Done

Run `npm run lint` to check layout and boundaries, then verify with `../keel-verify/SKILL.md`.
