---
name: keel-plan-slice
description: "Read this when you need to decide how one piece of Keel product behaviour should work before implementing it. Start from the agreed user journey. The skill shows you which questions determine who owns the data, what must happen together when callers race or retry, what the client and Worker must agree on, and how someone could observe success or refusal. Use it during the startup interview, when planning a feature in an existing app, or when the user asks for an architecture decision and wants to stop at the plan."
---

# Plan one user outcome

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Reuse the approved product example. Write who acts, from where, on what starting state, what changes, who may observe it, and one material refusal. Split a large change into the earliest useful outcome that crosses the relevant boundaries.
2. Use `architecture-decisions.md` to name entities, identifiers, relationships, invariants, lifecycle, history and public projections. Establish which record is authoritative and who may change it. Then use `interview.md` for workload, consistency, storage candidates and the stopping rule. Keep confirmed facts distinct from guesses.
3. Follow `../keel-contracts/SKILL.md`. Before implementing either runtime, define the affected public model, request/command, success, public refusal, and events or socket frames where needed. A view-only change may reuse all existing contracts.
4. Trace the write, concurrent/retried write, read after write and background hand-off. Identify the feature folder, operation, transactional owner, client intentions/cache, route requirements, form and presentation. Use `../keel-modules/SKILL.md`. Backend lifecycles use `../keel-backend-state/SKILL.md` and client transitions use `../keel-state/SKILL.md`.
5. Against each acceptance example record its starting situation, real entry point, observer, failure case, and smallest relevant regression check. Record a revisit trigger for any material unknown. If an unknown changes a product guarantee, settle that with the user; choose ordinary reversible engineering details yourself.
6. Hand one short slice record to `../keel-build-feature/SKILL.md`: accepted promise; data/authority; contract; actual write/read paths; capability skills; example observations. Keep existing product agreement and avoid a duplicate architecture approval.

For deterministic evaluation of the confirmed candidate matrix, read [`evaluator/README.md`](evaluator/README.md). Keep the matrix and its reasons in the existing alignment record.
