---
name: keel-build-feature
description: "Read this when the user wants to add or change something people can do in a Keel application and wants it implemented. This is the starting point for the whole feature, even if the request mentions only a screen or an endpoint. It takes one agreed user outcome through planning, any changes to the shared contract and the code that owns the behaviour, then has you try the result in the running app. If the behaviour already exists and works incorrectly, use keel-fix-bug."
---

# Build a vertical slice

Read `../keel/SKILL.md` for the application’s pinned conventions.

Use this whenever the user will be able to do or see something new, or something they can already do will work differently. It applies to new features and to extending existing ones. The order is fixed: the server's operation and contract first where the feature needs them, the client's store side proved by store tests next, and React last (K-14). Don't write components before the store tests pass.

1. Reuse the agreed behaviour and run `../keel-plan-slice/SKILL.md`. Carry its success and refusal examples all the way to verification. Keep the same business noun across client, contracts and Worker. For substantial work, agree the plan with the user before building.
2. Model the data and define or reuse `../keel-contracts/SKILL.md` before writing either end. Establish what an observer may see, the public shape of the result, who can commit it and which accepted and refused inputs will exercise the contract.
3. Put the business decision in its domain operation with `../keel-modules/SKILL.md`, the storage guarantee in `../keel-storage/SKILL.md`, and establish actors with `../keel-auth/SKILL.md`. A lifecycle that must remember history and survive a Worker restart (a hold that expires) belongs to `../keel-backend-state/SKILL.md`. A fact other modules or open screens must learn about once it has committed (an activity line, a live update) is published through the outbox with `../keel-events/SKILL.md`.
4. Connect the actual entry using `../keel-endpoints/SKILL.md` or, for live data, `../keel-live/SKILL.md`. An MCP entry is `../keel-mcp/SKILL.md`. A second entry calls the same authorised operation. For a purely client feature reuse existing server behaviour.
5. Build client behaviour store-first. Use `../keel-state/SKILL.md`, `../keel-routing/SKILL.md`, `../keel-requirements/SKILL.md`, `../keel-errors/SKILL.md` and `../keel-forms/SKILL.md` where touched. Prove it with `../keel-store-tests/SKILL.md`: write every store test the plan named, including each failure, and see each one fail for the right reason before it passes. Run the whole store suite, so you know nothing else changed. Then add the screens using `../keel-components/SKILL.md`, `../keel-styling/SKILL.md` and `../keel-tables/SKILL.md` as needed.
6. Use `../keel-verify/SKILL.md` to investigate the real journey, including at least one failure. Correct material discrepancies. Reopen product alignment only if the promise changes. Finish with the client's observation, what persisted or was refused and any verification gap. If the evidence reveals a recurring convention, say so to the user. Turning it into an amendment to these skills is the job of `../keel-propose-convention/SKILL.md`; once the Keel maintainer takes it up, the change goes through `../keel-framework-change/SKILL.md` in the Keel repository.

For a visible slice, use `../keel-ds-use/SKILL.md` to wire an existing control to the module. Exercise both the control and the authoritative response, including a refusal the user can recover from.

## If the plan changes while building

If the build shows the plan was wrong (the server's shape differs, or the owner should be another module), stop, update the plan, and tell the user what changed and why before continuing.

## Done

Done when every journey and failure in the plan has a passing check that was seen to fail, the journey works in the running app, and the evidence has been reported at the level reached.
