# Disclosure implementation contract

Family ID: `disclosure`. Browser file: `disclosure.spec.js`. Implementation level: **2 to 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The browser owns native details visibility when the native composition is used. An enhanced controller coordinates requested expansion, group membership and observed panel availability.

Use details/summary for the native subset. A custom trigger/panel composition uses the canonical controller and light DOM. Do not force a controller onto a static native disclosure.

**Parts owned by this assignment:** `Disclosure`, `DisclosurePanel`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<section data-ui-root>
  <h3><button type="button" data-ui-part="trigger" aria-controls="panel">Details</button></h3>
  <div id="panel" data-ui-part="panel" hidden>Panel content</div>
</section>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Expansion | expanded/defaultExpanded, controlled request or uncontrolled commit; group keys are stable identity. |
| Disabled | Disabling blocks expansion changes, including an already-open disclosure; it does not silently close it. |
| Panel semantics | group or region, with appropriate labelling; retain DOM contents by default. |
| Presence | Actual expansion and optional entry/exit presence are distinct channels. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `DisclosurePanelProps` | `role` | `'group'` |
| `DisclosurePanelProps` | `labelElementType` | `'label'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Use a native button for custom trigger activation; Enter/Space must produce one change request.
- Reflect aria-expanded and aria-controls. A region panel is named by its trigger or explicit label.
- Closing removes descendants from sequential focus and the accessibility tree. If focus is inside, move it to a valid owning trigger before hiding.
- Native toggle observations reconcile actual state. A stale host snapshot cannot silently contradict native visibility.
- Single-panel behaviour must remain usable without an enclosing DisclosureGroup.

## Public state projections

Expanded belongs on the disclosure and its trigger relationship. Disabled belongs to the affected disclosure. Optional transition state uses the globally agreed extension, not activity loading/working.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| collapsed | EXPAND_REQUEST | enabled and accepted | expanded | Expose panel and set expanded semantics. |
| expanded | COLLAPSE_REQUEST | enabled and accepted | collapsed | Recover owned focus before hiding panel. |
| collapsed or expanded | NATIVE_TOGGLE | native path | observed state | Reconcile from browser observation. |
| any attached | UPDATE | valid complete snapshot | accepted state | Apply external ownership without emitting user request. |
| any attached | DISCONNECT | always | detached | Cancel presence work and release subscriptions. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **DISCLOSURE-001** — Native and custom compositions expose the same adopted expansion semantics within their stated capability boundary.
- **DISCLOSURE-002** — Controlled acceptance/refusal and uncontrolled defaults emit one request and preserve committed expansion.
- **DISCLOSURE-003** — Keyboard Enter/Space and pointer activation toggle once.
- **DISCLOSURE-004** — Disabled closed and disabled open states suppress changes without silently mutating the value.
- **DISCLOSURE-005** — Closing while focus is in the panel returns focus safely before descendants become hidden/inert.
- **DISCLOSURE-006** — Group and region panel roles have correct accessible names and relationships.
- **DISCLOSURE-007** — Native toggle, programmatic update, rapid reopen and stale exit completion resolve to the newest accepted state.
- **DISCLOSURE-008** — Dynamic panel replacement follows detach/reattach ownership; reconnect preserves committed expansion policy and removes stale effects.
- **DISCLOSURE-009** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **DISCLOSURE-010** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **DISCLOSURE-011** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **DISCLOSURE-012** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K01`, `K07`, `K10`, `K12`, `K24`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Disclosure`, `DisclosureContext`, `DisclosurePanel`, `DisclosurePanelProps`, `DisclosurePanelRenderProps`, `DisclosureProps`, `DisclosureRenderProps`, `DisclosureStateContext`.

- [Disclosure.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Disclosure.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
