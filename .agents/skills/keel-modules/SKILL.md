---
name: keel-modules
description: Creates and shapes modules in a Keel application, covering file layout and naming, the public.ts contract, imports between modules, and wiring a module's reducer, middleware, pages and requirements into the app. Use only in a Keel application (one that depends on @keel/core) when adding a module, growing one, moving code between modules, or fixing module-layout or module-boundaries lint failures.
---

# Modules

## When you need this

A module is one business area, such as "skills", "billing" or "session". Use this skill when you create a module, when one grows beyond two files, when you move code between modules, when one module needs something from another, or when the `module-layout` or `module-boundaries` lint rule fails. Load `../keel/SKILL.md` first if you haven't.

## Rules

- **K-04** Code lives in modules under `src/modules/<name>/`, with a Redux side (logic) and a React side (presentation).
- **K-05** Other modules import only from a module's `public.ts`, with no cycles.
- **K-06** Thunks and listeners stay in the module that owns the state. Wiring a module in is composition only.

## Tasks

| Task | Read |
| --- | --- |
| Create a module, or grow one into folders | `layout.md` |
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
