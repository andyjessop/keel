# Keel component implementation kit

Use this kit to give an implementation orchestrator the complete working instructions for Keel's framework-independent component system. The orchestrator can assign up to five component workers concurrently, one family per worker, and integrate their implementations into one tested system.

This kit contains prompts, contracts, reference evidence and a reusable Playwright harness. It does not claim that the Keel components have already been implemented or that the eventual conformance suite already passes.

## Start

1. Extract this directory into the target Keel working environment. Keep its relative paths intact. It can live under a documentation directory or beside the checkout.
2. Give the orchestrator the Keel checkout and this kit. Paste the contents of [ORCHESTRATOR-PROMPT.md](ORCHESTRATOR-PROMPT.md), or instruct it to read and execute that file.
3. The orchestrator inspects the checkout, establishes shared infrastructure and the real browser harness, compiles exact contracts, then dispatches independent component work.

No earlier chat history is required. The pinned audit and complete API catalogue are included.

## Contents

| File or directory | Purpose |
| --- | --- |
| [ORCHESTRATOR-PROMPT.md](ORCHESTRATOR-PROMPT.md) | End-to-end implementation, scheduling, integration and completion instructions. |
| [WORKER-PROMPT.md](WORKER-PROMPT.md) | The instructions given to every single-family worker. |
| [contracts/shared-rules.md](contracts/shared-rules.md) | Native-first hierarchy, flat machines, DOM/value/resource ownership, elements, forms and public state vocabulary. |
| [contracts/browser-tests.md](contracts/browser-tests.md) | Real browser evidence, one-page reuse, isolation, coverage and no-appearance rules. |
| [contracts/contract-compilation.md](contracts/contract-compilation.md) | How the orchestrator turns each brief and exact source API into a frozen, explicit worker contract. |
| [contracts/parity-and-completion.md](contracts/parity-and-completion.md) | Source mappings, requirements, executed evidence and the final completion gate. |
| [contracts/repository-integration.md](contracts/repository-integration.md) | Existing Keel paths, package boundaries, scripts, documentation and shared-file ownership. |
| [component-manifest.json](component-manifest.json) | All 55 families, parts, dependencies and one spec filename per family. |
| [acceptance-requirements.json](acceptance-requirements.json) | The 746 initial requirement IDs and their text, ready to expand into concrete test cases. |
| `components/` | One substantive implementation brief per audited family. |
| `templates/` | Frozen contract, assignment, worker report, requirement and decision formats. |
| `testing/` | Runnable Playwright page-reuse reference harness and a clearly separate harness proof. |
| [reference/react-aria-audit.md](reference/react-aria-audit.md) | Complete audit narrative and source registers. |
| [reference/react-aria-audit.html](reference/react-aria-audit.html) | Searchable complete audit and API reference. |
| [reference/api-catalogue.json](reference/api-catalogue.json) | Exact public export/member/signature catalogue. |
| [tools/api-slice.mjs](tools/api-slice.mjs) | Produce a source slice for one family's assignment. |
| [VALIDATION.md](VALIDATION.md) | Checks performed on this kit and the harness proof. |

## Contract preparation is part of the orchestrator's job

The family documents contain concrete behavioural requirements and acceptance IDs. They deliberately preserve source facts separately from Keel design choices. Before assigning implementation, the orchestrator resolves the actual repository paths, complete option/event mapping, exact anatomy, shared dependencies and machine transitions into the supplied contract template.

An agent must receive that frozen contract, the shared rules and source evidence. A brief saying "implement Select like React Aria" is not sufficient. The full source catalogue prevents an inherited option or supporting part from disappearing merely because it was not repeated in a prose summary.

To extract source evidence for a family:

```sh
node tools/api-slice.mjs --list
node tools/api-slice.mjs button --out implementation/source-slices/button.json
node tools/validate-kit.mjs
```

The extraction includes public type references conservatively. Included dependency symbols are evidence, not a transfer of their implementation ownership to the worker.

## Browser test model

One `<family>.spec.js` owns one BrowserContext and one Page for each browser project and worker attempt. It imports the component once, replaces the fixture's `innerHTML` between independent named tests and checks that the removed component released its resources. Test files can run concurrently; tests within a file remain sequential.

Playwright may replace a failed worker, which necessarily creates a new page for the remaining/retried work. The harness does not create a new page for every successful test and does not use serial-mode skip cascades.

The suite loads no CSS or React. Implementation-owned functional geometry is allowed only through an explicit per-family style ownership contract; fixture-authored layout and decorative styles are prohibited. Read the exact boundary before claiming geometry or visual equivalence.

## Scope

Components and their required shared capabilities are in scope. New public React hooks and adapters are deferred. Native primitives remain native when sufficient. The 55 family entries include richer variants and specialist renderers; a plain native subset does not complete a richer family.

"Every variant and state" means every declared finite variant, legal state/transition, meaningful invalid case and boundary in the frozen contracts. Unbounded inputs and arbitrary event sequences need partitions and invariant-based checks. The kit prohibits claiming literal exhaustive coverage of an infinite space.

## Reference versions

Adobe commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Package versions at that source snapshot: React Aria Components 1.22.1, React Aria 3.53.1 and React Stately 3.51.0. Keel snapshot inspected for this kit: `a2a17abf95178bb66005af7aff0c0b269c7555d0`.

The public source inventory covers 1,404 named exports across the three modern packages. The orchestrator maps relevant component capabilities without reproducing React-only APIs. Upstream licences and provenance accompany the reference data.
