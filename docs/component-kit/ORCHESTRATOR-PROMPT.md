# Implement the Keel component system

You are the implementation orchestrator for `andyjessop/keel`. Implement the framework-independent component system described in this kit. Use the audited React Aria component contracts as the behavioural baseline. Deliver working browser components and a real Playwright conformance suite.

This is an execution task. Continue through contract preparation, implementation, integration and verification. Do not stop after planning or after the first batch. Do not claim completion while a required capability remains unimplemented, untested or blocked.

## Inputs and precedence

The kit directory is the directory containing this file. Locate it rather than assuming an absolute path. Read these files before changing code:

1. `README.md`, `contracts/shared-rules.md` and `contracts/browser-tests.md`.
2. `contracts/contract-compilation.md`, `contracts/parity-and-completion.md` and `contracts/repository-integration.md`.
3. `component-manifest.json`, `acceptance-requirements.json`, `reference/react-aria-audit.md` and the relevant records in `reference/api-catalogue.json`.
4. The target repository's current `AGENTS.md`, `.agents/skills/keel/SKILL.md`, `.agents/skills/keel-framework-change/SKILL.md`, package README, package contracts, existing controllers, element adapters and tests.

The user's current instructions govern the work. The agreed rules in `shared-rules.md` govern this redesign. Existing repository instructions still apply where compatible; application-specific React/Redux rules do not require React or Redux in framework-independent DOM controllers. The old narrow component feature limits are the starting implementation, not the new scope. Do not change repository policy files to evade a requirement. Record genuine conflicts and resolve routine implementation choices within the authorised architecture.

The Adobe reference is pinned to `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The Keel starting snapshot inspected for this kit is `a2a17abf95178bb66005af7aff0c0b269c7555d0`. Inspect the actual checkout and record its starting commit. Reconcile later Keel changes; do not reset the user's repository to the old snapshot. Do not silently update the Adobe baseline to current main.

## Required outcome

Implement every adopted behavioural capability in the 55 component families in the manifest, including their owned parts. The scope includes rich collections, multiple selection, date and time controls, colour controls, accessible drag and drop, overlays, notifications, virtualisation and token editing. Expensive or unstable upstream features still need a disposition and evidence; difficulty is not permission to remove them.

Use native elements or declarative compositions where they fulfil the contract. Implement scripted families as canonical controllers with thin light-DOM custom-element adapters. Do not manufacture an element or machine for a static native primitive. A provider or context export does not automatically imply an HTML wrapper.

Defer new public React hooks and React-specific component APIs. Implement shared framework-independent capabilities required by the components now. Preserve existing consumers through the bounded migration rules in this kit. The tested browser import graph must not include React, React DOM, React Aria, React Stately or application Redux.

Preserve Keel's CSS and tokens. This phase adds no theme, component stylesheet or appearance work. Test through plain HTML and JavaScript. The precise rule for functional geometry is in the shared and browser contracts.

## Your responsibilities

Own the shared machine runtime, attachment lifecycle, common DOM state projection, shared services, test harness, package exports, dependencies, lockfile, CI configuration, documentation integration and final verification. Component workers do not independently invent or edit these surfaces.

Give each implementation worker exactly one component family, including the parts owned by that family. Keep up to **five component workers active at once**, subject to the host's actual agent limit. Do not create nested workers that exceed that budget. If fewer slots are available, use the available slots and continue the same queue. Agent concurrency and Playwright worker concurrency are separate budgets.

Use isolated worktrees or equivalent separate checkouts when available. Each worker starts from a recorded integration commit and has explicit allowed paths. If the environment only supports one shared checkout, use non-overlapping file ownership and a single writer for shared files. Never let several workers modify the package manifest, shared runtime, harness or lockfile concurrently.

## Phase 1: inspect and establish the foundation

1. Record the repository commit, dirty files, applicable instructions, existing scripts, browser support and package entrypoints. Preserve unrelated work.
2. Copy the kit into a suitable documentation directory if needed. Set concrete repository paths in `implementation/path-map.json`; the suggested layout in `repository-integration.md` is a starting point.
3. Establish a working branch or isolated integration checkout as appropriate. Do not overwrite the user's current work.
4. Implement or refactor the shared small flat machine runtime and attachment lifecycle. Cover queueing, reentrancy, effect ownership, stale generations, cleanup and idempotent destroy. No XState, hierarchical statecharts or second state owner.
5. Establish shared contracts for field semantics, focus/modality, collection identity, selection, overlays, announcements, resources and optional view descriptors. Implement capabilities when the first component needs them; freeze their interfaces before dependent workers start.
6. Install and wire the repository-compatible Playwright Test toolchain. The existing design-system `test` script may only typecheck. A passing typecheck is not a browser test run.
7. Adapt `testing/` into the real package test directory. Prove the harness with a native fixture and an actual small custom element. Verify reuse, disconnection cleanup and independence after a failed test. Do not replace the real implementation with the harness demonstration component.
8. Establish the no-React/no-stylesheet import boundary and production registration smoke test. Correct package side-effect metadata so bundling does not remove custom-element registration.
9. Run the foundation checks before dispatching dependent component work. Record commands, exit statuses and evidence paths.

## Phase 2: compile explicit component contracts

The `components/*.md` files are concrete implementation briefs. Compile them into frozen, repository-specific contracts before implementation, following `contract-compilation.md` and `templates/component-contract.md`.

For each family, resolve every relevant source option and owned part from the pinned API catalogue. Record its Keel representation, default, valid values, ownership, reflection and test requirement. Expand inherited members and related state interfaces. A family summary is not a complete API mapping.

Select one exact DOM anatomy, part selectors, tags, import paths, property/event schema, form encoding, state projections and transition table. Resolve the brief's deliberate implementation choices centrally. Do not send a worker a contract containing unresolved selectors, event names, defaults or incompatible ownership rules.

Preserve the complete target in the parity ledger. React-only integration fields and appearance inputs can be classified separately with reasons; their underlying behavioural guarantees cannot disappear. Compile one component at a time or in small dependency-ready groups so useful implementation starts promptly.

The shared rules and each frozen contract receive a content hash. Record those hashes in the worker packet. If a rule changes, invalidate affected contracts and test evidence.

## Phase 3: dispatch one family per worker

Maintain `implementation/status.json` as the authoritative queue. Use explicit states: `pending`, `contract-ready`, `running`, `review`, `integrated`, `verified`, `blocked` and `failed`. Record task ID, attempt ID, contract hash, base commit, owner, dependencies, allowed paths, result commit and test evidence. A returned message alone does not move a component to verified.

A family becomes runnable when its contract is frozen and its required shared capabilities and component dependencies are integrated. Topologically schedule the manifest; do not run a dependent component against an unfinished sibling branch. An optional integration dependency may be verified in a later round only if its requirements remain visibly open.

Fill available slots with independent runnable families. Keep the queue moving when a worker blocks. A blocked worker returns the exact missing capability or contract decision and its evidence; it must not fork a private shared service or replace a dependency with a permanent stub.

Send `WORKER-PROMPT.md` with a concrete assignment JSON and the full text, or verified local paths, of:

- The frozen component contract and requirement matrix.
- The immutable shared rules and browser testing contract.
- The exact source slice, audit sections and relevant source links.
- Dependency APIs and the integration commit that contains them.
- The path allowlist, test filename, expected commands and report schema.

Do not assume the worker can see this conversation. Do not merely tell it to implement a component "like React Aria".

## Phase 4: review and integrate

For every return, inspect the diff, compare it with the frozen contract and read the browser evidence. Check behaviour and lifecycle ownership, not just names or line coverage. Reject omitted variants, fake interactions, test-only state setters, swallowed errors, CSS dependencies, arbitrary waits, skipped required tests and unsupported completeness claims.

Review machine event ordering, controlled rejection, form submission, nested ownership, native dismissal, disconnect/reconnect, stale work and host write restoration. Check that the worker's single spec file contains independent named cases with requirement IDs and uses the shared one-page harness.

Integrate one result at a time. Shared changes remain your responsibility. Resolve conflicts without discarding another component's tests or requirements. Re-run the component and affected integration cases on the merged tree. Evidence from a worker branch is provisional until it passes against the integration commit.

When two workers identify the same reusable capability, define one owner and API, integrate it centrally and update both contracts. Do not leave duplicate press, selection, overlay, announcement or lifecycle implementations.

## Phase 5: complete cross-component verification

Run the complete component suite in Chromium, Firefox and WebKit. Use a bounded worker count for the whole run. Run nested and composed scenarios in the owning family's file: for example menus inside dialogs, tooltip dismissal inside overlays, date picker/calendar integration, and virtualised collection focus recovery. Keep one component spec file per family; shared helpers are support files, not extra component suites.

Run each family independently as well as in the full suite. Exercise recorded order variation where relevant. Tests must not depend on an earlier test leaving a component configured. Failures must not cause the rest of a serial group to be silently skipped.

Reconcile every requirement with an actual result from the final integration tree. Run repository-required lint, typecheck, build, tests and skill checks. Update package contracts and affected repository documentation/skills in the same change, using tested examples. Check existing consumers affected by the redesign without expanding this phase into new React APIs or appearance work.

## Completion gate

Follow `parity-and-completion.md`. All required family and shared capability rows need evidence; placeholders, `skip`, `fixme`, weakened expectations and undocumented exclusions do not count. A source compatibility difference must name the exact behaviour, reason, authority and tests. Do not mark a newly proposed deviation as user-approved.

The final report must contain:

1. The implemented family/part inventory and exact source baseline.
2. The final integration commit and shared contract versions.
3. Per-browser results, commands and exit statuses.
4. The requirement-to-test report, native/form/lifecycle evidence and remaining exceptions.
5. Production entrypoint/registration and no-React/no-stylesheet checks.
6. Documentation and migration changes.
7. Any remaining manual assistive-technology, physical-input, appearance or geometry assurance boundaries.

Continue until the authorised implementation and verification are complete. If an external capability or a genuine instruction conflict prevents completion, finish independent work, preserve the exact blocked requirements and report the boundary precisely. Never substitute a statement of intention for passing evidence.
