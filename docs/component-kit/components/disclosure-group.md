# DisclosureGroup implementation contract

Family ID: `disclosure-group`. Browser file: `disclosure-group.spec.js`. Implementation level: **3 or 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The group alone owns its expanded-key set. Child disclosures report requests and observe the accepted group value; they do not maintain an independent expansion decision.

A light-DOM group coordinates registered Disclosure children through a shared expansion interface. Native details children are acceptable when the browser observations are reconciled.

**Parts owned by this assignment:** `DisclosureGroup`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root aria-label="Frequently asked questions">
  <!-- Disclosure children with stable keys and complete trigger/panel parts -->
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Expanded keys | expandedKeys/defaultExpandedKeys, controlled or uncontrolled; complete set snapshots. |
| Multiplicity | allowsMultipleExpanded false permits at most one open child. It does not require one child to remain open. |
| Disabled | Group disabling composes with child disabling. |
| Identity | Children register stable keys; removing/reordering children must not reuse another child's expansion. |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Accept or reject the complete next expanded set atomically. In single mode, an accepted opening closes the previous child in the same reconciliation.
- Preserve selected expansion keys according to the explicit unloaded-child policy; never infer the whole accepted set solely from currently mounted nodes.
- Collapse focus recovery belongs to each affected child, coordinated by the group to avoid competing focus writes.
- Nested groups are independent ownership boundaries.

## Public state projections

Group disabled state belongs on the group. Expanded projects on each child; an open child does not make the group itself open. Empty may describe a group with no registered children.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| ready | CHILD_EXPAND_REQUEST | enabled and accepted | ready | Compute next set under multiplicity; reconcile affected children. |
| ready | CHILD_COLLAPSE_REQUEST | enabled and accepted | ready | Remove key; allow empty set. |
| ready | CHILDREN_CHANGE | unique stable keys | ready | Reconcile registrations and owned focus. |
| ready | UPDATE | complete accepted set | ready | Apply without user request. |
| ready | DISCONNECT | always | detached | Release child bindings; invalidate pending callbacks. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **DISCLOSURE-GROUP-001** — Zero, one and several children initialise with empty and nonempty defaults.
- **DISCLOSURE-GROUP-002** — Single mode opens at most one child and permits all children to close.
- **DISCLOSURE-GROUP-003** — Multiple mode opens/closes independent children without disturbing unrelated keys.
- **DISCLOSURE-GROUP-004** — Controlled refusal does not close the previously accepted child or optimistically open the requested child.
- **DISCLOSURE-GROUP-005** — Group-disabled, child-disabled and disabled-open combinations enforce the declared interaction subset.
- **DISCLOSURE-GROUP-006** — Removing or reordering open children preserves stable identity and recovers focus without leaking listeners.
- **DISCLOSURE-GROUP-007** — Nested groups do not receive each other's requests or mutate each other's sets.
- **DISCLOSURE-GROUP-008** — Two child requests in one event turn serialise through one group owner and produce a valid final set.
- **DISCLOSURE-GROUP-009** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **DISCLOSURE-GROUP-010** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **DISCLOSURE-GROUP-011** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **DISCLOSURE-GROUP-012** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `disclosure`.
Shared capabilities: `K07`, `K08`, `K10`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `DisclosureGroup`, `DisclosureGroupProps`, `DisclosureGroupRenderProps`, `DisclosureGroupStateContext`.

- [Disclosure.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Disclosure.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
