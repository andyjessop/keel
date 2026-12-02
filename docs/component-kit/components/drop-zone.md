# DropZone implementation contract

Family ID: `drop-zone`. Browser file: `drop-zone.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

A drop-session controller owns eligibility, target state and one accepted transfer. The host owns persistence/uploading and resulting data changes.

Enhance a labelled light-DOM drop surface with keyboard access and a native/semantic drop control. Do not equate drop receipt with file upload completion.

**Parts owned by this assignment:** `DropZone`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root aria-label="Drop attachments">
  <button type="button" data-ui-part="drop-control">Drop or paste attachments</button>
  <div data-ui-part="status" role="status"></div>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Eligibility | disabled, accepted types and getDropOperation(types, allowedOperations); copy, move, link or cancellation. |
| Events | Enter/move/exit/activate observations and one drop request carry typed text/file/directory items. |
| Keyboard/clipboard | Keyboard drop target navigation and paste are first-class inputs. |
| Data | Files/directories/text remain typed transfer objects; the component does not fetch, upload or delete them. |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Distinguish leaving the surface from moving into its child. Use the actual ownership boundary rather than raw dragleave counts alone.
- Validate allowed operations before indicating acceptance and again before committing a transfer. A disappearing target invalidates its session.
- Represent asynchronous item reads with an operation identity; ignore stale completions after cancellation while disposing of their resources.
- Provide named keyboard-accessible drop affordances and appropriate live announcements without duplicating announcements from the shared drag coordinator.
- For move operations, the source data remains until host acceptance confirms the agreed move.

## Public state projections

Disabled uses the standard token. Drop-target/dragging require the shared named extensions. Loading/working only describe actual asynchronous data reading or host work, with outcome on that owner.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| idle | DRAG_ENTER_OR_KEYBOARD_ACTIVATE | eligible | targeted | Announce eligibility and project target. |
| targeted | MOVE | target still eligible | targeted | Recalculate operation/target once. |
| targeted | DROP | accepted | reading | Read transfer items with generation identity. |
| reading | READ_COMPLETE | current generation | idle | Emit one drop delivery; clear target resources. |
| targeted or reading | CANCEL_OR_DISABLE_OR_DISCONNECT | always | idle or detached | Invalidate completion; clear indicators and listeners. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **DROP-ZONE-001** — Text, file, directory and mixed transfers preserve types and declared metadata.
- **DROP-ZONE-002** — Allowed copy/move/link operations and refusal are checked against source and target constraints.
- **DROP-ZONE-003** — Dragging over descendants does not spuriously clear target state or emit duplicate exit/enter events.
- **DROP-ZONE-004** — Keyboard activation, target navigation, commit and Escape cancellation work without a mouse.
- **DROP-ZONE-005** — Paste reaches the intended target, preserves unrelated native paste paths and respects disabled state.
- **DROP-ZONE-006** — Unsupported types and disabled targets receive no accepted delivery.
- **DROP-ZONE-007** — Dropping while async item reads are pending, cancelling first and removing the target first cover both completion orders.
- **DROP-ZONE-008** — A single drop reaches exactly one specialised/general host handler according to the resolved transfer contract.
- **DROP-ZONE-009** — Drop receipt changes no source collection until a move is accepted by the host.
- **DROP-ZONE-010** — Two zones and nested zones choose one eligible owner and clean up session state after fixture replacement.
- **DROP-ZONE-011** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **DROP-ZONE-012** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **DROP-ZONE-013** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **DROP-ZONE-014** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K06`, `K17`, `K22`, `K23`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `DropZone`, `DropZoneContext`, `DropZoneProps`, `DropZoneRenderProps`.

- [DropZone.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DropZone.tsx)
- [react-aria-components/src/DragAndDrop.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DragAndDrop.tsx)
- [@react-types/shared/src/dnd.d.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/dnd.d.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
