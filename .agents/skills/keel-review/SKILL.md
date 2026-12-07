---
name: keel-review
description: "Read this when asked to assess a proposed change to a Keel application or a pull request. It shows how to follow the affected user journey across the client, contract and Worker, check it against the agreed behaviour and Keel rules, and assess whether the evidence actually supports the change. Use it to return findings with a location, a concrete consequence and a suggested correction, and to distinguish a demonstrated defect from a behaviour nobody has checked."
---

# Review a change

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Read the PRD example, diff and claimed verification. Trace each affected journey from caller to contract, owning operation, commit, event and observer. Inspect the unchanged callers whose assumptions the change touches.
2. Route each touched area through the root skill. For a server change check `../keel-contracts/SKILL.md`, `../keel-modules/SKILL.md` and `../keel-storage/SKILL.md`. Check permission at the resource, atomic invariants, idempotency, durable effects, recovery and validation at the producer and consumer. Use socket/MCP/event guidance for those surfaces.
3. For client changes inspect the relevant Redux, routing, requirements, endpoints, error, form, layout or styling skill. Check K-01 to K-15 within their client scope and K-16 onwards at shared/server boundaries. Inspect the actual OpenAPI or tool schema when public discovery changed.
4. Use `../keel-verify/SKILL.md` to assess the evidence per promise. Flag missing runtime proof precisely. Report findings with rule, file/location, user-visible consequence and smallest corrective action. Keep evidence gaps distinct from demonstrated failures.

Review shared UI changes with `../keel-ds-contribute/SKILL.md`. For a stateful widget check the decision witness, competing event orders and effects with `../keel-ds-state-machines/SKILL.md`.
