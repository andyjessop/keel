# Tabs implementation contract

Family ID: `tabs`. Browser file: `tabs.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The tab owner coordinates focus and committed selection as separate channels. Panel presence has a separate lifecycle when animation or lazy mounting is adopted.

Enhance native buttons or links in a tablist with matching named panels. Keep host-rendered light DOM and stable tab/panel relationships.

**Parts owned by this assignment:** `Tabs`, `TabList`, `Tab`, `TabPanels`, `TabPanel`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-tabs>
  <div data-ui-part="list" aria-label="Settings">
    <button id="tab-general" type="button" data-ui-part="tab" data-ui-value="general">General</button>
  </div>
  <section id="panel-general" data-ui-part="panel" data-ui-value="general">General settings</section>
</ui-tabs>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Value | value/defaultValue adapts selectedKey/defaultSelectedKey; controlled requests do not commit refused selection. |
| Activation | Keel manual default is retained as an explicit deviation from RAC automatic default. Automatic mode remains required. |
| Orientation | Horizontal default, vertical alternative; arrows follow orientation and RTL. |
| Disabled | Group/item disabling and dynamic disabled keys. |
| Presence | Mounted inactive panels remain hidden/inert by default. Support the audited lazy-versus-retained presence capability through an explicit host-renderer boundary; the ordinary controller never silently replaces host markup. |
| Links | Link tabs retain navigation semantics with a specified selection/action relationship. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `TabPanelProps` | `shouldForceMount` | `false` |
| `TabsProps` | `orientation` | `'horizontal'` |
| `TabsProps` | `shouldFocusWrap` | `true` |
| `TabsProps` | `keyboardActivation` | `'automatic'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Exactly one eligible tab is the sequential entry point. Manual arrow movement changes focus while selection/panel remain unchanged until activation.
- Use native Enter/Space activation once. Automatic mode requests selection on valid navigation while respecting controlled refusal.
- Associate each tab/panel with stable IDs. Invalid controlled values expose no falsely selected panel; uncontrolled invalid values choose the defined eligible fallback.
- Mounted inactive panels cannot remain focusable or exposed as active content. Closing/switching a panel recovers focus when needed.
- Presence completions carry generations so a late exit cannot hide a panel selected again. Selection indicators observe selection; they do not delay its commitment.

## Public state projections

Selected on committed tab; orientation structural on list/root. Hidden/inert semantics on inactive panels. Presence extensions on panels; loading content remains independent.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| ready | NAVIGATE | eligible target | ready | Move focus; request selection only in automatic mode. |
| ready | ACTIVATE | enabled accepted target | ready | Commit selected value and reconcile panels. |
| ready | UPDATE | accepted controlled value | ready | Reconcile without a user request. |
| ready | ITEMS_CHANGE | valid keyed anatomy | ready | Recover entry/focus and uncontrolled fallback. |
| panel-entering or panel-exiting | PRESENCE_COMPLETE | current panel generation | panel-visible or panel-hidden | Apply final presence without overriding newer selection. |
| any attached | DISCONNECT | always | detached | Release navigation/presence effects. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TABS-001** — Manual default moves focus on arrows without changing committed selection; Enter/Space activates once.
- **TABS-002** — Automatic mode requests selection during navigation, including controlled refusal without inconsistent panels.
- **TABS-003** — Horizontal/vertical, LTR/RTL, Home/End and disabled-tab navigation choose correct eligible targets.
- **TABS-004** — Controlled/default/invalid values reconcile under the documented fallback policy.
- **TABS-005** — Tab/panel ID associations remain valid during dynamic reorder/removal and two neighbouring tabsets.
- **TABS-006** — Mounted inactive panels retain local form values but are hidden/inert and excluded from sequential focus.
- **TABS-007** — Switching while focus is inside a panel recovers focus before hiding the active descendant.
- **TABS-008** — Link tabs preserve modifier/target navigation and do not cause duplicate selection requests.
- **TABS-009** — Interrupted enter/exit, rapid A-B-A switching and stale completion cannot hide the newest selected panel.
- **TABS-010** — Selection indicator movement does not delay or rewrite committed selection.
- **TABS-011** — Lazy versus retained panel presence uses the explicit host-renderer interface, with correct mount/unmount, focus recovery, lost-versus-preserved local state and obsolete-render rejection.
- **TABS-012** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TABS-013** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TABS-014** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TABS-015** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K01`, `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K24`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Tab`, `TabList`, `TabListProps`, `TabListRenderProps`, `TabListStateContext`, `TabPanel`, `TabPanelProps`, `TabPanelRenderProps`, `TabPanels`, `TabPanelsProps`, `TabProps`, `TabRenderProps`, `Tabs`, `TabsContext`, `TabsProps`, `TabsRenderProps`.

- [Tabs.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Tabs.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
