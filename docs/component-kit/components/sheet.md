# Sheet implementation contract

Family ID: `sheet`. Browser file: `sheet.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

A sheet gesture owner coordinates measured movement and snap selection with an existing modal owner. A document-scoped stack service owns stack membership and shared effects.

Use a native modal/dialog composition with a dedicated gesture controller. A static drawer remains the simpler Modal composition; this assignment includes swipe, snaps and stacking.

**Parts owned by this assignment:** `SheetTrigger`, `SheetOverlay`, `SheetBackdrop`, `Sheet`, `SheetContent`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root>
  <button type="button" data-ui-part="trigger">Open sheet</button>
  <dialog data-ui-part="sheet" aria-labelledby="sheet-title">
    <h2 id="sheet-title">Sheet</h2><div data-ui-part="content">Content</div>
  </dialog>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Placement | bottom default; top, left, right, start, end and center; explicit swipeDirection. |
| Snap points | Numbers are pixels; percentage strings are relative to measured sheet size. The first point is initial. Recompute on size changes. |
| Dismissal | preventDismissal and outside predicate, keyboard policy and actual native visibility. |
| Stack/presence | Stack index, descendant presence, expansion and presence phase are independent projections; scoped stack ownership is required. |
| Animation inputs | Swipe/backdrop ranges, stack animation and overscroll padding are presentation/geometry inputs, not application-visible timeline implementation requirements. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `SheetContentProps` | `role` | `'dialog'` |
| `SheetOverlayProps` | `position` | `'bottom'` |
| `SheetOverlayProps` | `preventDismissal` | `false` |
| `SheetOverlayProps` | `restoreFocus` | `true` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Arbitrate content scrolling versus sheet dragging using gesture direction, current scroll boundary and pointer ownership.
- Acquire and release pointer capture through the gesture lifecycle. Pointer cancellation returns to a valid accepted snap or dismisses only under the declared policy.
- Nested sheets coordinate topmost dismissal/focus through the modal owner; removing one sheet preserves other stack entries and document effects.
- A new size changes snap geometry without committing stale measured positions. Logical start/end follow direction.
- Reduced motion and lack of scroll-driven animation support retain functional snapping/dismissal.
- Do not silently add arbitrary fixture CSS to satisfy geometry tests. Use the shared geometry-testing decision and record any blocked evidence.

## Public state projections

Actual open, expanded snap meaning, position/swipe direction and stack metadata are separate. Gesture/presence extensions must use the shared registry; activity/result are reserved for operations.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| resting | POINTER_START | eligible gesture and topmost owner | tracking | Record pointer, origin, snap and capture. |
| tracking | POINTER_MOVE | gesture wins scroll arbitration | dragging | Apply current measured displacement. |
| dragging | POINTER_END | accepted target snap | settling | Choose snap/dismissal and release capture. |
| tracking or dragging | CANCEL | always | settling | Return to valid snap; invalidate stale movement. |
| settling | SETTLE_COMPLETE | current generation | resting | Publish accepted snap/expansion. |
| any attached | RESIZE_OR_STACK_CHANGE | current owner | same or settling | Recompute valid geometry; preserve stack ownership. |
| any attached | DISCONNECT | always | detached | Release capture/timers/stack membership and owned effects. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **SHEET-001** — All physical/logical positions and swipe directions resolve correctly in LTR and RTL.
- **SHEET-002** — Pixel and percentage snap points use sheet-relative size; first point initialises and resize recomputes positions.
- **SHEET-003** — Slow/fast drag release, cancellation and interrupted settling choose a valid snap without stale commits.
- **SHEET-004** — Scroll-versus-swipe arbitration preserves normal content scrolling and takes over only at the defined boundary.
- **SHEET-005** — preventDismissal blocks gesture/outside dismissal while preserving permitted snap movement and explicit close policy.
- **SHEET-006** — Nested sheets maintain stack indices, descendant state, modal focus containment and topmost Escape.
- **SHEET-007** — Removing or reconnecting a sheet during drag/settle releases capture and does not remove another owner's stack effects.
- **SHEET-008** — Reduced motion and missing scroll-driven animation support retain complete functional behaviour.
- **SHEET-009** — Backdrop and content pointer sequences cannot accidentally dismiss after a drag begun inside.
- **SHEET-010** — Geometry and viewport-change cases execute real browser layout measurements under the shared test policy; unsupported evidence is not a pass.
- **SHEET-011** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **SHEET-012** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **SHEET-013** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **SHEET-014** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `modal`.
Shared capabilities: `K04`, `K07`, `K14`, `K15`, `K16`, `K21`, `K24`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Sheet`, `SheetBackdrop`, `SheetBackdropProps`, `SheetContent`, `SheetContentProps`, `SheetOverlay`, `SheetOverlayProps`, `SheetProps`, `SheetRenderProps`, `SheetTrigger`, `SheetTriggerProps`.

- [Sheet.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Sheet.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
