---
name: keel-plan-slice
description: Plans one vertical slice of work in a Keel application before any code is written, covering the user's journey, the owning module, routes and requirements, state, endpoints, the store tests that will prove it, and the Keel capability skills the build will need. Use only in a Keel application (one that depends on @keel/core), at the start of building or extending a feature. Not for bug fixes or presentation-only changes.
---

# Plan a slice

## When to use this skill

Use it at the start of a feature, before writing code, so that the build has a clear owner, a clear route and a list of tests that will prove it. `keel-build-feature` loads it as its first real step. Load `../keel/SKILL.md` first if you haven't, because the plan refers to its rules.

## Before you plan

Find out what already exists, using the "Find your way around" paths in `../keel/SKILL.md`. Check whether a module already owns this business area, whether the routes exist, and whether the server already has the endpoints. A plan that ignores existing code usually duplicates it.

## The plan

Write the plan in the conversation. If the work will span more than one session, write it to a file the user agrees on. It has these parts, each short.

1. **Journey.** What the user does and sees, as numbered steps, followed by each way it can fail from the user's side: not signed in, the thing doesn't exist, the server refuses, the server is down, the input is invalid.
2. **Owner.** The module that owns the feature, and whether it exists. Create a new module only when the feature is a new business area, not just because the code is new (K-04).
3. **Routes.** New or changed routes with their params and query values. Shareable view state such as sorting, filters, tabs and pages goes in the route query, not a slice.
4. **Requirements.** What each route needs before its page shows, using `query`, `exists` and `prefetch`. Existence is judged from a list only when it is complete; otherwise from the authorised lookup (K-09).
5. **State.** New slices or fields. Collections are normalised by id with an ordered id list. Nothing that can be derived is stored.
6. **Server.** Endpoints with the shape of their request and response, and whether any needs to be live. Prefer ordinary HTTP unless seeing updates without a reload is worth the server work.
7. **Forms.** Any forms, their fields and their validation rules.
8. **Proof.** One store test per journey step that changes state and per failure in step 1, each named in plain words, such as "shows not found for a skill that isn't in the list".
9. **Skills to load.** The capability skills the build touches, from this table:

| The slice involves | Load |
| --- | --- |
| A new module, or changes to `public.ts` | `../keel-modules/SKILL.md` |
| Slices, selectors, thunks or listeners | `../keel-state/SKILL.md` |
| Routes, query parameters or navigation | `../keel-routing/SKILL.md` |
| What a route needs before it shows | `../keel-requirements/SKILL.md` |
| HTTP endpoints | `../keel-endpoints/SKILL.md` |
| Live data over WebSockets | `../keel-live/SKILL.md` |
| A form | `../keel-forms/SKILL.md` |
| Error messages | `../keel-errors/SKILL.md` |
| Components and pages | `../keel-components/SKILL.md` |
| Styling | `../keel-styling/SKILL.md` |
| A table | `../keel-tables/SKILL.md` |

## When the feature is too big for one slice

Split it into slices that each end with something a user can see working in the running app, and plan and build the first one only. Name the later slices in one line each, so the user can see the sequence. Shared groundwork, such as a new module with its first endpoint, belongs to the first slice that needs it, not to a slice of its own.

## Done

The plan is done when every journey step and failure has a named store test, and the user has agreed to it if the work is substantial.
