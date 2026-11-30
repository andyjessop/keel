# Popover implementation contract

Family ID: `popover`. Browser file: `popover.spec.js`. Implementation level: **2 to 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The browser owns actual native popup visibility. The controller owns requested opening, dismissal policy, focus policy and the lifetime of the positioning service. Content owns its semantic role.

Use native popover in light DOM with direct attachment or ui-popover. A floating panel does not automatically acquire dialog/menu/listbox semantics.

**Parts owned by this assignment:** `Popover`, `OverlayArrow`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-popover>
  <button type="button" data-ui-part="trigger">Details</button>
  <div id="details" data-ui-part="popup" popover="auto">Details content</div>
</ui-popover>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Open | Default/open-intent requests and actual native observations are separate. Keep show/hide methods and ui-open-change semantics. |
| Geometry | Requested placement, offset, cross-offset, container padding, flipping, boundary/max-height, arrow geometry and custom target rectangle. |
| Source defaults | RAC offset 8, crossOffset 0, containerPadding 12 and shouldFlip true. Preserve existing Keel token-based geometry defaults as an explicit decision rather than silently relabelling them. |
| Observation | Position updates during relevant scrolling, element/viewport resize and visual viewport changes; allow explicit update policy. |
| Focus/dismissal | Nonmodal/modality policy, keyboard dismissal, outside predicate and restoreFocus boolean/target/callback; portal-provider capability maps to the explicit Keel ancestry boundary. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `PopoverProps` | `restoreFocus` | `true` |
| `PopoverProps` | `offset` | `8` |
| `PopoverProps` | `placement` | `'bottom'` |
| `PopoverProps` | `containerPadding` | `12` |
| `PopoverProps` | `crossOffset` | `0` |
| `PopoverProps` | `shouldFlip` | `true` |
| `PopoverProps` | `boundaryElement` | `document.body` |
| `PopoverProps` | `scrollRef` | `overlayRef` |
| `PopoverProps` | `shouldUpdatePosition` | `true` |
| `PopoverProps` | `arrowBoundaryOffset` | `0` |
| `PopoverProps` | `getTargetRect` | `target.getBoundingClientRect()` |
| `PopoverProps` | `isKeyboardDismissDisabled` | `false` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Keep native DOM ancestry. A separate portal integration is a documented boundary and cannot silently move host children.
- Reconcile native toggle events, including coalesced changes. Avoid double toggling through both popovertarget and a scripted click path.
- Resolve placement after collision handling and publish actual placement. Requested placement and resolved placement can differ.
- Open surfaces own geometry observers/listeners/frames. Closing restores only styles/attributes still equal to the controller's last write.
- A disconnected or unusably clipped anchor closes its owned surface. Custom point/selection anchors use the documented rectangle provider.
- Ordinary content retains native Tab order and links. Composite children keep their own focus and role ownership.
- Any requested controlled-open channel is intent control, not a guarantee that browser dismissal can be vetoed.

## Public state projections

Actual open on the owner. Resolved placement and trigger type are structural metadata. Presence phases use the shared extension. Focus/hover use native conditions where possible.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| closed | SHOW_REQUEST | valid anchor and accepted | opening | Request native show; do not project open before observation. |
| opening | NATIVE_OPEN | actual visibility observed | open | Publish actual open and acquire geometry observation. |
| open | GEOMETRY_EVENT | current open generation | open | Batch measurement/writes into owned animation frame. |
| open or opening or closing | NATIVE_CLOSED | observed | closed | Release geometry and reconcile focus/notifications. |
| open or opening | ANCHOR_LOST | anchor unavailable | closing | Request native hide and release geometry effects; wait for actual close observation. |
| any attached | DISCONNECT | always | detached | Cancel frames/observers; restore last-owned writes. |

A native show failure or cancellation returns the pending request to a non-open state. Observations may be sampled immediately after a successful native command and reconciled again on native events; a request alone never establishes actual visibility. Opening/closing intent and suppression are private interaction phases, while the public open token is derived from the native owner.

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **POPOVER-001** — Declarative/native and enhanced opening do not double-toggle or duplicate notifications.
- **POPOVER-002** — Actual visibility follows native toggle, Escape and outside dismissal even after stale host updates.
- **POPOVER-003** — All requested placements, logical RTL alignments, offsets and flip settings produce correct resolved placement.
- **POPOVER-004** — Viewport collisions, custom boundaries, oversized content and arrows respect padding and constraints.
- **POPOVER-005** — Anchor resize, nested scroll and visual viewport changes reposition only the current open generation.
- **POPOVER-006** — Custom target rectangles support point/selection anchors without moving host DOM.
- **POPOVER-007** — Nonmodal/modal focus policies and restoration choices interact correctly with nested composites.
- **POPOVER-008** — Removing/clipping the anchor closes the surface and releases geometry resources.
- **POPOVER-009** — Close/destroy restores controller-owned geometry while preserving newer host style/attribute writes.
- **POPOVER-010** — No theme CSS is required for semantic open/close tests; geometry requirements follow the shared testing contract and cannot be marked passed by stubbing layout.
- **POPOVER-011** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **POPOVER-012** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **POPOVER-013** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **POPOVER-014** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K07`, `K14`, `K15`, `K16`, `K24`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Popover`, `PopoverContext`, `PopoverProps`, `PopoverRenderProps`.

- [Popover.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Popover.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
