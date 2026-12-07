---
name: keel-plan-slice
description: "Read this when you need to decide how one piece of Keel product behaviour should work before implementing it. Start from the agreed user journey. The skill shows you which questions determine who owns the data, what must happen together when callers race or retry, what the client and Worker must agree on, and how someone could observe success or refusal. Use it during the startup interview, when planning a feature in an existing app, or when the user asks for an architecture decision and wants to stop at the plan."
---

# Plan one user outcome

Read `../keel/SKILL.md` for the application’s pinned conventions.

## Before you plan

Find out what already exists, using the "Find your way around" paths in `../keel/SKILL.md`. Check whether a module already owns this business area, whether the routes exist, whether the server already has the operation and its contract, and which data it already owns. A plan that ignores existing code usually duplicates it.

## The plan

1. Reuse the approved product example. Write who acts, from where, on what starting state, what changes, who may observe it, and one material refusal. Split a large change into the earliest useful outcome that crosses the relevant boundaries. Plan and build that one first, and name the later outcomes in a line each so the user can see the sequence. Shared groundwork, such as a new module with its first endpoint, belongs to the first outcome that needs it, not to one of its own.
2. Use `architecture-decisions.md` to name entities, identifiers, relationships, invariants, lifecycle, history and public projections. Establish which record is authoritative and who may change it. Then use `interview.md` for workload, consistency, storage candidates and the stopping rule. Keep confirmed facts distinct from guesses.
3. Follow `../keel-contracts/SKILL.md`. Before implementing either runtime, define the affected public model, request/command, success, public refusal, and events or socket frames where needed. A view-only change may reuse all existing contracts.
4. Trace the write, concurrent/retried write, read after write and background hand-off. Identify the feature folder, operation, transactional owner, client intentions/cache, route requirements, form and presentation. Use `../keel-modules/SKILL.md`. Routes and what each needs before its page shows are part of the trace: shareable view state such as sorting, filters and tabs belongs in the route query, not a slice, and a resource's existence is judged from a list only when the list is complete, otherwise from the authorised lookup (K-09). Client interaction state, including client-side transitions, uses `../keel-state/SKILL.md`. A lifecycle that must survive a Worker restart and decides what the server may do belongs to `../keel-backend-state/SKILL.md`; ask the deciding questions in `interview.md` first.
5. Against each acceptance example record its starting situation, real entry point, observer, failure case, and smallest relevant regression check. Name each store test in plain words, such as "shows not found for a note that isn't in the list". Record a revisit trigger for any material unknown. If an unknown changes a product guarantee, settle that with the user; choose ordinary reversible engineering details yourself.
6. Hand one short slice record to `../keel-build-feature/SKILL.md`: accepted promise; data/authority; contract; actual write/read paths; capability skills; example observations. Keep existing product agreement and avoid a duplicate architecture approval. Choose the capability skills from this table:

| The slice involves | Load |
| --- | --- |
| Shared request, result, refusal or event shapes | `../keel-contracts/SKILL.md` |
| A new module, or changes to `public.ts` | `../keel-modules/SKILL.md` |
| Who may do it, sessions, CSRF | `../keel-auth/SKILL.md` |
| Saving data: tables, constraints, replay, paging, files | `../keel-storage/SKILL.md` |
| A lifecycle with phases, a deadline or a delayed reply that must survive a restart | `../keel-backend-state/SKILL.md` |
| Telling another module or an open screen that a change committed | `../keel-events/SKILL.md` |
| Slices, selectors, thunks or listeners | `../keel-state/SKILL.md` |
| Routes, query parameters or navigation | `../keel-routing/SKILL.md` |
| What a route needs before it shows | `../keel-requirements/SKILL.md` |
| HTTP routes and endpoints | `../keel-endpoints/SKILL.md` |
| Live data over WebSockets | `../keel-live/SKILL.md` |
| An MCP tool | `../keel-mcp/SKILL.md` |
| A form | `../keel-forms/SKILL.md` |
| Error messages | `../keel-errors/SKILL.md` |
| Components and pages | `../keel-components/SKILL.md` |
| Styling | `../keel-styling/SKILL.md` |
| A table | `../keel-tables/SKILL.md` |

The plan is done when every journey step and failure has a named check, and the user has agreed to it if the work is substantial. Write it in the conversation, or in a file the user agrees on if the work will span more than one session.

For deterministic evaluation of the confirmed candidate matrix, read [`evaluator/README.md`](evaluator/README.md). Keep the matrix and its reasons in the existing alignment record.
