# Tooltip implementation contract

Family ID: `tooltip`. Browser file: `tooltip.spec.js`. Implementation level: **3 or 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

A tooltip controller owns delayed intent, departure grace and Escape suppression. Native popup visibility is observed; an explicit optional coordinator owns shared warm-up policy.

Use a focusable native trigger and text-only tooltip popup. ui-tooltip is an attachment boundary. Interactive preview content belongs to PreviewTrigger.

**Parts owned by this assignment:** `TooltipTrigger`, `Tooltip`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-tooltip>
  <button type="button" data-ui-part="trigger" aria-label="Copy">Copy</button>
  <div id="copy-tip" data-ui-part="popup" popover="manual">Copy the reference</div>
</ui-tooltip>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Timing | Retain Keel hoverDelay 500 ms and leaveDelay 100 ms as explicit defaults. RAC source defaults delay 1500 and closeDelay 500; do not silently conflate them. |
| Trigger | Hover mode also supports keyboard focus; focus-only mode and shouldCloseOnPress capability must be represented. |
| Disabled/open | Disabled cancels pending intent. Requested controlled-open capability, if exposed, follows the shared native-visibility adaptation. |
| Geometry/presence | Placement/collision/arrow and optional presence use shared services. Explicit shared warm-up is supported without an implicit global singleton. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `TooltipProps` | `placement` | `'top'` |
| `TooltipProps` | `containerPadding` | `12` |
| `TooltipProps` | `offset` | `0` |
| `TooltipProps` | `crossOffset` | `0` |
| `TooltipProps` | `shouldFlip` | `true` |
| `TooltipProps` | `arrowBoundaryOffset` | `0` |
| `TooltipTriggerComponentProps` | `delay` | `1500` |
| `TooltipTriggerComponentProps` | `closeDelay` | `500` |
| `TooltipTriggerComponentProps` | `trigger` | `'hover'` |
| `TooltipTriggerComponentProps` | `shouldCloseOnPress` | `true` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Focus opens immediately under Keel's default contract; mouse/pen hover waits. Touch does not trigger accidental hover discovery.
- No focus moves into the tooltip. Reject or diagnose focusable descendants. Tooltip text supplements a meaningful trigger name rather than providing the only essential instruction.
- Merge the tooltip ID into existing aria-describedby tokens and restore only this controller's contribution on teardown.
- Pointer transit between trigger and surface uses departure grace. Escape suppresses reopening until the initiating focus/hover ends.
- Escape is handled only while the tooltip owns a visible interaction; it must not dismiss a parent modal at the same time.
- Pending open/close timers carry the attachment generation; disconnected/reconnected instances cannot receive stale callbacks.

## Public state projections

Actual open on the tooltip owner; resolved placement structural. No aria-expanded on the descriptive trigger. Hover/focus stay native unless the shared cross-part projection requires otherwise.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| closed | HOVER_ENTER | enabled non-touch hover | waiting | Start open timer. |
| closed or waiting | FOCUS_ENTER | enabled | opening | Cancel delay and request native show. |
| waiting | OPEN_TIMER | current generation and still qualifying | opening | Request native show without moving focus. |
| opening | NATIVE_OPEN | actual visibility observed | open | Publish actual open without moving focus. |
| open | LEAVE_BOTH | no qualifying focus/hover | leaving | Start close grace. |
| leaving | REENTER | qualifying | open | Cancel current close timer. |
| leaving | CLOSE_TIMER | current generation and no qualifying interaction | closing | Request native hide; wait for actual close observation. |
| open or opening or waiting or leaving | ESCAPE_OR_PRESS_CLOSE | policy permits | closing or suppressed | Request native hide and cancel timers; retain suppression intent. |
| open or opening or closing | NATIVE_CLOSED | actual close observed | suppressed or closed | Reconcile visibility and retain the declared suppression policy. |
| suppressed | INITIATOR_END | always | closed | Allow next interaction. |
| any attached | DISCONNECT | always | detached | Release timers/geometry/describedby contribution. |

A native show failure or cancellation returns the pending request to a non-open state. Observations may be sampled immediately after a successful native command and reconciled again on native events; a request alone never establishes actual visibility. Opening/closing intent and suppression are private interaction phases, while the public open token is derived from the native owner.

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TOOLTIP-001** — Immediate focus and delayed mouse/pen hover opening follow Keel defaults and explicit timing overrides.
- **TOOLTIP-002** — Focus-only, hover, close-on-press on/off and disabled modes cover their distinct event paths.
- **TOOLTIP-003** — Touch scrolling/tapping does not cause synthetic hover opens.
- **TOOLTIP-004** — Pointer transit and reentry cancel departure timers without repeated open/close notifications.
- **TOOLTIP-005** — Escape hides and suppresses reopening until the original focus/hover ends, leaving a parent dialog open.
- **TOOLTIP-006** — Existing aria-describedby tokens survive attach/update/destroy; tooltip content never replaces the trigger's accessible name.
- **TOOLTIP-007** — Focusable descendants are diagnosed and no tooltip interaction moves focus.
- **TOOLTIP-008** — Old open/close timers after remove/reconnect cannot affect the new attachment.
- **TOOLTIP-009** — Explicit shared warm-up coordination works across instances without leaking document-global resources.
- **TOOLTIP-010** — Placement and arrow tests use the shared geometry policy, while semantic/timing tests use unstyled HTML.
- **TOOLTIP-011** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TOOLTIP-012** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TOOLTIP-013** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TOOLTIP-014** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `popover`.
Shared capabilities: `K03`, `K04`, `K07`, `K12`, `K14`, `K15`, `K24`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Tooltip`, `TooltipContext`, `TooltipProps`, `TooltipRenderProps`, `TooltipTrigger`, `TooltipTriggerComponentProps`, `TooltipTriggerStateContext`.

- [Tooltip.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Tooltip.tsx)
- [react-stately/src/tooltip/useTooltipTriggerState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/tooltip/useTooltipTriggerState.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
