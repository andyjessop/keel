# Modal implementation contract

Family ID: `modal`. Browser file: `modal.spec.js`. Implementation level: **3 or 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

Native dialog owns modality and actual open state. A canonical modal controller owns requests, initial focus, dismissal policy, invoker restoration and any optional presence lifecycle.

Use ui-dialog around a named native dialog, or directly attach to the dialog. Modal/overlay/dialog parts are one assignment so focus and visibility cannot gain competing owners.

**Parts owned by this assignment:** `DialogTrigger`, `ModalOverlay`, `Modal`, `Dialog`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-dialog>
  <dialog data-ui-part="dialog" aria-labelledby="dialog-title">
    <h2 id="dialog-title">Confirm action</h2>
    <button type="button" data-ui-part="close">Close</button>
  </dialog>
</ui-dialog>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Opening | default-open plus show(invoker?)/hide; any host-controlled intent is separate from actual native visibility and recorded in the parity ledger. |
| Semantics | dialog or alertdialog, visible meaningful title, optional description. |
| Dismissal | Backdrop dismissal false by default; keyboard dismissal can be disabled through native cancel prevention; outside filtering is explicit. |
| Focus | initialFocus target/callback; explicit invoker; restoreFocus boolean/target/policy callback capability from audited source. |
| Presence | onEnter/onExit completion hooks may be asynchronous; no-animation path completes immediately and reduced motion is supported. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `DialogProps` | `role` | `'dialog'` |
| `ModalOverlayProps` | `restoreFocus` | `true` |
| `ModalOverlayProps` | `isDismissable` | `false` |
| `ModalOverlayProps` | `isKeyboardDismissDisabled` | `false` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Use showModal/close rather than a simulated open attribute or an additional independent focus trap.
- Retain Keel initial focus priority: explicit target, enabled content field, other content focusable, footer focusable; support focusing a heading for long content.
- Outside-dismiss requires press and release outside the content rectangle. Starting inside and ending outside must not dismiss.
- Closing a child widget consumes only its own Escape. Nesting preserves the parent modal and restores the correct preceding active scope.
- Restore focus only to a connected permitted target when the closing interaction still owns restoration. Outside interaction must not be overwritten.
- Release scroll/accessibility effects owned by this modal without undoing another open overlay or later host changes.
- Native dismissal reconciles state even during loading or pending animation. Controlled desired-open does not promise vetoing browser dismissal.

## Public state projections

Actual open on the component owner. Content loading uses a separate activity axis. Optional entering/exiting phase uses the shared presence projection; do not infer actual open solely from animation.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| closed | SHOW_REQUEST | enabled valid dialog and accepted intent | opening | Invoke native showModal; record invoker and generation. |
| opening | NATIVE_OPEN_AND_ENTRY_COMPLETE | current generation | open | Apply the accepted initial-focus policy once. |
| open or opening | CLOSE_OR_NATIVE_CANCEL | dismissal permitted/observed | closing | Close native surface under the chosen presence policy. |
| closing | NATIVE_CLOSED_AND_EXIT_COMPLETE | current generation | closed | Release owned modality effects; restore eligible focus. |
| closing | SHOW_REQUEST | new accepted generation | opening | Invalidate old exit completion. |
| any attached | DISCONNECT | always | detached | Close native surface; release all owned resources. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **MODAL-001** — Closed/default-open, imperative open/close and accepted/refused opening intent expose actual native state.
- **MODAL-002** — dialog and alertdialog names/descriptions are correct, including long content and an explicit focusable heading.
- **MODAL-003** — Initial-focus priority and explicit invoker restoration work for keyboard and pointer opening.
- **MODAL-004** — Native Escape with permitted/prevented cancellation and close buttons produce one observed close notification.
- **MODAL-005** — Backdrop press/release outside dismisses when enabled; inside-to-outside and outside-to-inside drags do not.
- **MODAL-006** — Nested dialogs and child menus/popovers close only the correct scope and recover focus coherently.
- **MODAL-007** — Removed/disabled invokers and outside focus changes prevent invalid focus restoration.
- **MODAL-008** — Scroll and accessibility suppression are restored after close/destroy without undoing another active owner.
- **MODAL-009** — Enter/exit completion before/after close, reopen or disconnect cannot commit stale visibility/focus.
- **MODAL-010** — Content loading/error while open leaves modality independent from data activity/result.
- **MODAL-011** — A native close followed by a stale controlled intent snapshot does not reopen the dialog.
- **MODAL-012** — Reduced-motion and missing animation-completion cases have a deterministic non-hanging path.
- **MODAL-013** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **MODAL-014** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **MODAL-015** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **MODAL-016** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K07`, `K12`, `K14`, `K16`, `K24`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Dialog`, `DialogContext`, `DialogProps`, `DialogRenderProps`, `DialogTrigger`, `DialogTriggerProps`, `Modal`, `ModalContext`, `ModalOverlay`, `ModalOverlayProps`, `ModalRenderProps`, `OverlayTriggerStateContext`.

- [Modal.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Modal.tsx)
- [Dialog.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Dialog.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
