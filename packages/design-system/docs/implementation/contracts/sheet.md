# Sheet contract

Status: **Revision 1 (rulings applied, implemented). The orchestrator's rulings are in section 11; the text below keeps revision 0 where a ruling does not change it.**

Original status line (revision 0): **DRAFT. Not frozen.** Written by the sheet worker for orchestrator review under D-021. Nothing in it is approved until the orchestrator freezes it. Items marked **D-n** need an orchestrator decision (section 9) before implementation starts; no shared file has been changed. Source-behaviour statements cite `Sheet.tsx` (pinned commit `aadf9e27`, fetched raw and read in full, 1212 lines) unless another file is named.

## 1. Identity

| Field | Value |
| --- | --- |
| Family | `sheet`. Tag `ui-sheet` (new element; registered by `src/elements/sheet.ts`). |
| Owned parts | `SheetTrigger` = optional `[data-ui-part="trigger"]`. `SheetOverlay` and `SheetBackdrop` have no element of their own: they are the native `<dialog>`'s modal layer and its `::backdrop` (decision D-1). `Sheet` = `dialog[data-ui-part="sheet"]`. `SheetContent` = `[data-ui-part="content"]`. |
| Closest integrated family | `modal` (`src/behaviours/dialog/index.ts`, `src/elements/dialog.ts`). The consumer doc says a sheet "uses the same controller" (`docs/components/modal.md`, "What sheets and pickers reuse"). |
| Dependencies | `modal`: `attachDialog`, `DialogOptions`, `isTopmostModal`, `OPEN_REASONS` of the dialog. Consumed through its public exports only; not changed. |
| Shared capabilities | K04 (modal, via the dialog), K07 (options and controlled `open`, via the dialog), K14 to K16 (via the dialog), K21 `trackPointer` in `src/internal/gesture.ts`, K24 (presence, via the dialog), K28 (`UiElement`), K29 (`projectTokens`, `projectExtension` in `src/internal/state.ts`). |
| Not used | `attachPosition` (no anchor), `presence` directly (the dialog owns the presence phases), any animation or timeline API. |
| Source | Adobe `react-aria-components` `Sheet.tsx` (1212 lines). Also `useDialog.ts` line 61 (`role` defaults to `'dialog'`). `Modal.tsx` was checked by grep only for the options that the sheet passes through (`isDismissable`, `isKeyboardDismissDisabled`, `restoreFocus`, lines 129, 137, 108). |

## 2. Anatomy and initialisation

```html
<ui-sheet position="bottom" swipe-direction="bottom">
  <button type="button" data-ui-part="trigger">Open sheet</button>
  <dialog data-ui-part="sheet" aria-labelledby="sheet-title">
    <h2 id="sheet-title" data-ui-part="title">Sheet</h2>
    <div data-ui-part="content">Content</div>
  </dialog>
</ui-sheet>
```

Plain JavaScript. Structured values are options only, never attributes:

```js
import '/build/elements/sheet.js';
const sheet = document.querySelector('ui-sheet');
sheet.options = { snapPoints: [120, '50%'] };   // a complete snapshot
sheet.show();                                    // proxies the controller
```

Direct attachment, with no element: `attachSheet(dialog, options)` from `behaviours/sheet/index.ts`, where `dialog` is the native `<dialog>`. Like `attachDialog`, it must be importable without a DOM. The element only supplies the `trigger` and `dialog` parts and the scalar attributes.

## 3. Decisions

Each item says what Keel does and the source line it follows, or the brief line that overrides the source.

**S-01 Placement.** `position` defaults to `bottom` (`Sheet.tsx:230`). `start` and `end` resolve to `left` or `right` from the computed `direction` of the dialog, so `dir` on any ancestor works (`Sheet.tsx:514-525`). The resolved value is projected as `data-ui-position` (needs D-2).

**S-02 Swipe direction.** When not given, it equals the resolved position, and `center` gives `vertical` (`Sheet.tsx:231-235`). The axis and the allowed sides follow `Sheet.tsx:555-569`: `top` and `left` may be dragged off their before side; `bottom` and `right` their after side; `vertical` and `horizontal` both. The resolved value is projected as `data-ui-swipe-direction` (ruling D-2).

**S-03 Visible size and hidden distance.** The controller keeps one number, `h`, the distance the sheet is pushed out of its rest place along its axis. `H` is the sheet's layout size on that axis (`offsetWidth` or `offsetHeight`, which ignore transforms, as `Sheet.tsx:944` and `:973` intend). A snap value `v` is visible size: a number is pixels and a string ending in `%` is a share of `H` (`Sheet.tsx:128-131`, `:622-624`). So `h = clamp(H - visible, 0, H)`. The offset is written to the owned custom property `--ui-sheet-drag-offset` (signed pixels), never to `transform` (ruling, shared rules). Host CSS applies it, for example `translate: 0 var(--ui-sheet-drag-offset)`; the source's inline transform is a difference owned by host CSS. `center` and dual-direction swipes do not use snap points (D-5).

**S-04 Initial and snap order.** The snap points keep the order they were given. The first one is the initial position, and the sheet opens there at once (`Sheet.tsx:372-373`, `:923`). Without snap points the sheet rests fully revealed, `h = 0` (`Sheet.tsx:574`).

**S-05 Expanded.** The `expanded` token is present exactly when `h = 0`. The source sets `data-expanded` when the content's intersection ratio is at least 1 (`Sheet.tsx:292-295`). Its `SheetRenderProps` documentation says "last snap point" (`Sheet.tsx:76-77`); the code wins, and this is recorded as SD-04.

**S-06 Gesture start.** A primary-button `pointerdown` on the sheet starts tracking. It is ignored on a form control or `contenteditable` element (so text selection keeps working) and on a close part. The source has no pointer gesture: it uses native scroll snapping (`Sheet.tsx:878-885`). The brief requires "a dedicated gesture controller", which governs (SD-01).

**S-07 Scroll versus swipe.** Tracking waits for a 4 px slop along the swipe axis. Then it decides between a drag and a scroll:

1. If the sheet is not expanded (`h > 0`), a drag moves the sheet in either direction. The content can only scroll once the sheet is expanded, which is the rule the source documents for `data-expanded` (`Sheet.tsx:292-294`).
2. If the sheet is expanded and the drag moves toward hiding, the drag wins only when the nearest scrollable ancestor of the target inside the sheet is at its start (`scrollTop <= 0`), or when there is no such ancestor.
3. Otherwise the native scroll wins. Tracking ends at once without capturing the pointer, and nothing more is decided until the pointer is released.

Arbitration only concerns scrolling along the swipe axis. A horizontal sheet's vertical scroll never conflicts with a horizontal drag, so the drag always wins there.

**S-08 Capture.** When the drag wins, `trackPointer` (`gesture.ts`) captures the pointer on the sheet and reports positions. Its child scope owns the capture and both listeners, and releases them on end, cancel or destroy (`gesture.ts`, `finish`). The controller measures the delta from the origin, not the absolute position.

**S-09 Release target.** Candidates are the `h` of each snap point, `0` (expanded) and, when dismissal is allowed, `H` (fully hidden). A flick is a last movement segment, between the final two move samples, of at least 24 px in the drag direction. A flick goes to the nearest candidate beyond the current `h` in that direction. Otherwise the target is the nearest candidate, with ties going to the smaller `h`. The flick rule uses distance per event, not time (SD-02).

**S-10 Cancel.** `pointercancel` or lost capture chooses the nearest candidate excluding `H`. A cancelled gesture never dismisses.

**S-11 Settling.** Keel writes no animation. Settling still has its own generation. The target `h` is written at once, and settling completes on the next animation frame (`scope.frame`) with `SETTLE_COMPLETE` carrying that generation. A `pointerdown` before completion cancels the frame and tracks from the `h` currently on screen. A completion for an older generation is dropped.

**S-12 Dismissal request.** When the chosen target is `H`, the controller emits `ui-open-request` with `{value: false, reason: 'swipe', originalEvent: pointerup}` (needs D-3). If the request is not cancelled, an uncontrolled sheet calls the dialog's `hide()`, which closes it without a second request. A controlled sheet does nothing more, and the host sets `open` to false. If the request is cancelled, the sheet settles to the nearest candidate excluding `H`. The browser's `close` event and the exit phase are observed as in the dialog.

**S-13 `preventDismissal`.** This maps to `backdropDismiss: !preventDismissal` and `keyboardDismissDisabled: preventDismissal` (`Sheet.tsx:358-359`). `H` leaves the candidate list, and a drag is clamped at the smallest snap point, not past it (`Sheet.tsx:750-753`). Permitted movement between snap points still works. The explicit close part still closes the sheet. With no snap points, a non-dismissable sheet cannot move at all.

**S-14 Default backdrop dismissal.** `backdropDismiss` defaults to `true` for a sheet, because the source's `isDismissable` is `!preventDismissal` and `preventDismissal` defaults to `false` (`Sheet.tsx:228`, `:137`, `:358`). The modal defaults to `false` (`modal.md` options), so this is a deliberate difference (SD-03).

**S-15 Stack.** A document-scoped stack lives in `behaviours/sheet/stack.ts` (no shared file). A sheet joins when it opens and leaves when it closes or is destroyed. Order is opening order. `stackIndex` is the position (0 is the first opened). `hasDescendants` is true when a sheet is not last (`Sheet.tsx:325-336`, `:164-194`). Each change notifies every subscribed sheet, and each re-projects its index and descendants (`Sheet.tsx:167-175`). Escape and outside-press ownership stay in the modal registry (`registerModal`, `isTopmostModal`), which is not duplicated. The source adds a sheet when it mounts (`Sheet.tsx:313`); Keel adds it when it opens (SD-07).

**S-16 Presence and opening.** Entry and exit use the dialog's presence (`onEnter`, `onExit`, `presenceTimeout`, `data-ui-transition`). The sheet adds no entry scroll: it positions itself at the initial snap as it opens (source: `Sheet.tsx:365-415`). Exit restores the transform when the close is observed, as the modal does (modal P-14).

**S-17 Reduced motion and scroll-driven support.** Keel writes no animation, so reduced motion changes no geometry. Presence waits use the modal rule: reduced motion counts as complete (modal P-07). The source's view-timeline path (`Sheet.tsx:196-199`, `:840-855`, `:1058-1080`) and its smooth scrolling (`:1134`, `:1165`) are not adopted, because the snapping is functional in every engine without them.

**S-18 Focus, scroll lock, outside hiding, Escape, naming.** These are the dialog's, unchanged: initial focus, `restoreFocus`, `invoker`, focus containment, `preventScroll`, `hideOutside`, the modal registry, and naming from the title part or the trigger. The sheet adds no focus trap and no `aria-modal`. The role is native: `dialog` by default (`useDialog.ts:61` gives the same default), and `alertdialog` when the host writes it (modal P-25).

**S-19 Scroll region.** A tall sheet is its own scroll container. The controller writes `max-height: 100dvh` and `overflow-y: auto` on the dialog, as listed in section 6. A horizontal sheet writes the same, but S-07 makes its vertical scroll irrelevant to the horizontal drag.

**S-20 Geometry ownership.** The controller writes only functional geometry, as longhands (D-016). For `bottom`: `top: auto`, `bottom: 0`, `left: 0`, `right: 0`. For `top`, `left` and `right`, the matching edges are set and the opposite edge is `auto`. `position: fixed` and `margin-*: 0` are written by the sheet, and the drag offset is `--ui-sheet-drag-offset`. `center` writes no inset or margin, so the modal's own centring stays in place. Every write is restored on destroy and on a close.

**S-21 Projections.** Common tokens: `open` (dialog) and `expanded` (S-05). Extensions: `data-ui-transition` (dialog), `data-ui-dragging: true` while a drag holds the pointer (existing name; sheet listed as an owner), `data-ui-placement` (reused), `data-ui-swipe-direction`, `data-ui-has-descendants` (ruling D-2), and the owned custom property `--ui-sheet-stack-index` for the stack index (ruling D-2, S-15).

**S-22 Lifetime.** `lifetime(root, 'sheet')` owns the sheet's attachment. The gesture is one flat machine (section 5) on a child scope of it. Stack membership is released by the attachment's destroy. A disconnect releases the capture, the frame and the transform, and a reconnect builds a fresh attachment (`UiElement`).

## 4. API mapping

| Source member | Keel | Notes |
| --- | --- | --- |
| `SheetOverlay.position` | `position` option; attribute `position` | S-01 |
| `SheetOverlay.swipeDirection` | `swipeDirection` option; attribute `swipe-direction` | S-02 |
| `SheetOverlay.snapPoints` | `snapPoints` option only | Array: never an attribute. S-03, S-04. |
| `SheetOverlay.preventDismissal` | `preventDismissal` option; boolean attribute `prevent-dismissal` | S-13 |
| `ModalOverlayProps.isOpen`, `defaultOpen`, `onOpenChange` | `open`, `defaultOpen` (attribute `default-open`), `ui-open-change` / `onOpenChange` | Modal, unchanged. |
| `ModalOverlayProps.isDismissable` | `backdropDismiss` (derived) | S-13, S-14 |
| `ModalOverlayProps.isKeyboardDismissDisabled` | `keyboardDismissDisabled` (derived) | S-13 |
| `ModalOverlayProps.shouldCloseOnInteractOutside` | `shouldCloseOnInteractOutside` | Modal |
| `ModalOverlayProps.restoreFocus`, `UNSTABLE_*` | `restoreFocus`, `initialFocus`, `invoker` | Modal |
| `SheetOverlay.onEnter`, `onExit` | `onEnter`, `onExit`, `presenceTimeout` | Modal presence (S-16) |
| `SheetTriggerProps` (`DialogTriggerProps`) | `trigger` part, `show(invoker)`, `hide()` | Modal |
| `SheetProps.swipeAnimation`, `swipeAnimationRange`, `stackAnimation`, `overscrollPadding` (and `SheetBackdropProps.swipeAnimation`, `swipeAnimationRange`) | not adopted | SD-05 |
| `SheetProps.className`, `style`, `render`, `children` | native | The host styles the parts. |
| `SheetContentProps.role` | native `role` on the dialog, host-owned (S-18) | Default `dialog` |
| `SheetContentProps` other DOM members | native | Passed through as the modal does. |
| `SheetRenderProps.position`, `swipeDirection`, `stackIndex`, `hasDescendants`, `isExpanded` | `data-ui-position`, `data-ui-swipe-direction`, `data-ui-stack-index`, `data-ui-descendants`, token `expanded` | Projections (S-21) |
| Inherited DOM and global members (`DialogProps`, `ModalOverlayProps`, `SheetBackdropProps`) | native | Not mapped one by one. |

Events: `ui-open-request` (reason `swipe` added, needs D-3), `ui-open-change` (modal). No new event name is requested.

## 5. State machines

**Machine S (gesture, one per attachment).** States: `resting`, `tracking`, `dragging`, `settling`. Context holds the pointer id, the origin, the `h` at the start, the drag direction, the last two samples, the chosen target and the settle generation.

| State | Event | Guard | Next | Effect |
| --- | --- | --- | --- | --- |
| resting | START | primary button, eligible target, dialog open | tracking | record pointer, origin, start `h` |
| settling | START | as above | tracking | cancel the frame; start from the `h` on screen |
| tracking | START, MOVE or END with another pointer id | | tracking | ignored |
| tracking | MOVE | movement < 4 px on the swipe axis | tracking | none |
| tracking | MOVE | drag wins (S-07) | dragging | capture the pointer (`trackPointer`); set `data-ui-dragging` |
| tracking | MOVE | scroll wins (S-07) | resting | forget the pointer; native scroll owns the gesture |
| tracking | END | | resting | none: a press, not a drag |
| dragging | MOVE | | dragging | write the clamped `h` as `transform` |
| dragging | END | | settling | choose target (S-09); if `H` and allowed, emit the request (S-12) |
| tracking or dragging | CANCEL | same pointer | settling | target excludes `H` (S-10); release capture |
| settling | SETTLE_COMPLETE | generation current | resting | commit `h`; project `expanded`; if the target was `H` and the request was accepted, close |
| settling | SETTLE_COMPLETE | stale generation | settling | dropped |
| any open state | RESIZE | | same, or settling | recompute `H` and candidates; a drag in progress is abandoned, and the sheet settles to the nearest valid candidate for the new size (no stale commit) |
| any | STACK_CHANGE | | same | re-project index and descendants |
| any | CLOSED or DISCONNECT | | resting | release capture and frame; restore `transform` |

Machine V, P and G are the dialog's and are unchanged (modal contract section 6). The stack is a plain service with subscriptions, not a machine.

## 6. Ownership

Written attributes: `data-ui-root="sheet"` (lifetime), `data-ui-state` tokens `expanded` and `open` (merged with the dialog's), `data-ui-transition` (dialog), `data-ui-dragging` (sheet, while a drag is captured), `data-ui-position`, `data-ui-swipe-direction`, `data-ui-stack-index`, `data-ui-descendants` (sheet, on the dialog), and the dialog's own aria attributes.

Written styles, all longhand, all restored on destroy or close by `life.style`/`restoreStyles`:

| Element | Properties | When |
| --- | --- | --- |
| dialog | `position`, `top`, `right`, `bottom`, `left`, `margin-top`, `margin-right`, `margin-bottom`, `margin-left` | placement (S-20); not `center` |
| dialog | `max-width`, `max-height`, `overflow-x`, `overflow-y` | S-19: `max-height: 100dvh` for vertical sheets, `max-width: 100dvw` for horizontal; `overflow-y: auto` for vertical |
| dialog | `--ui-sheet-drag-offset` | only while the offset is non-zero (signed pixels along the swipe axis); removed at rest |
| dialog | `--ui-sheet-stack-index` | while open, the stack position (integer) |

## 7. Acceptance matrix

Every case title starts with its requirement ID and a space. Rows marked **[D-4]** need trusted pointer drags, which the shared helpers do not provide (decision D-4). Until D-4 is decided, they are blocked, not passing. Synthetic `PointerEvent`s are not used as evidence (brief, section "Completion record").

| ID | Rows (case count) | Total |
| --- | --- | --- |
| SHEET-001 | (a) 7 positions × LTR and RTL: resolved `data-ui-position` and `data-ui-swipe-direction` and the physical edge of the dialog's box (14). (b) `swipe-direction` `start` and `end` in LTR and RTL (2). | 16 |
| SHEET-002 | (a) pixel snap visible size equals the pixel value (1). (b) percentage snap visible size is that share of the measured `H` (1). (c) the first point is the initial rest when it is a pixel value (1). (d) an empty list rests fully revealed and projects `expanded` (1). | 4 |
| SHEET-003 | (a) slow drag releases at the nearest snap **[D-4]** (1). (b) fast flick goes to the expanded rest **[D-4]** (1). (c) a release past the smallest snap with dismissal allowed emits the swipe request and closes **[D-4]** (1). (d) cancel (lost capture, released from the page while the button is held) settles to the nearest snap and never dismisses **[D-4]** (1). (e) dropped: see section 11, deviation 2. | 4 |
| SHEET-004 | (a) expanded sheet: a drag toward expansion over content leaves the sheet alone **[D-4]** (1). (b) expanded sheet with content at its top: a drag toward hiding drags the sheet **[D-4]** (1). (c) a partly revealed sheet is dragged by a movement over its content **[D-4]** (1). | 3 |
| SHEET-005 | (a) a drag to dismiss clamps at the smallest snap and emits no request **[D-4]** (1). (b) Escape is consumed and does not close (1). (c) a backdrop press does not dismiss (1). (d) the close part closes with reason `close-button` (1). (e) movement between snaps still works **[D-4]** (1). | 5 |
| SHEET-006 | (a) parent `data-ui-stack-index` 0, `data-ui-descendants` set; child index 1 (1). (b) Escape closes the child only (1). (c) focus stays inside the child after the child opens (1). (d) closing the child clears the parent's descendants (1). | 4 |
| SHEET-007 | (a) removing a sheet during a drag releases its pointer capture **[D-4]** (1). (b) removing the first of two open sheets keeps the second one's stack entry (1). (c) removing the top of two open sheets leaves the first with no descendants (1). | 3 |
| SHEET-008 | (a) reduced motion: snap and dismissal assertions pass (1). (b) no-preference: the same assertions pass (1). | 2 |
| SHEET-009 | (a) a drag begun inside and released over the backdrop does not dismiss **[D-4]** (1). (b) a press begun on the backdrop dismisses once (1). | 2 |
| SHEET-010 | (a) the percentage snap is recomputed when the content height changes (ResizeObserver) (1). (b) a viewport width change re-resolves the right edge (1). (c) an expanded bottom sheet's rendered box matches its measured height (1). | 3 |
| SHEET-011 | (a) `options` set before upgrade apply at attachment (1). (b) a trigger or sheet part added after connection attaches (1). (c) a complete `options` replacement removes `snapPoints` at once (1). (d) one press makes one `ui-open-request` (1). | 4 |
| SHEET-012 | (a) fixture replacement leaves no listener, capture or stack entry (1). (b) disconnect and reconnect restore the `transform` (1). (c) a second `attachSheet` on the same dialog throws (1). (d) `show()` on an obsolete handle does nothing (1). | 4 |
| SHEET-013 | (a) two instances keep separate offsets (1). (b) a nested native dialog attached with the dialog behaviour leaves the sheet's stack unchanged (1). (c) destroy keeps a host value written after attachment (1). | 3 |
| SHEET-014 | (a) the SHEET-001 loop runs twice on one page (1). (b) the SHEET-003 subset in reverse order (1). (c) the shared reset and leak assertions return to baseline after each `innerHTML` replacement (1). | 3 |

**Total: 14 requirements, 60 matrix cases per engine (as built; section 11).** Across the three engines, 180 case runs, all passing. Case titles are `SHEET-nnn (x) …`, so the suite gate can match them. Rows marked D-4 ran after ruling D-4 (trusted drags through `pointerDrag`).

## 8. Source differences and evidence gaps

* **SD-01** Pointer gesture instead of native scroll snapping and an `IntersectionObserver`-driven close (`Sheet.tsx:287-306`, `:878-885`). The brief requires a gesture controller; it governs.
* **SD-02** Flick is measured per event (24 px), not by velocity. The source relies on native momentum.
* **SD-03** `backdropDismiss` defaults to `true` for a sheet (S-14).
* **SD-04** `expanded` follows the code (`Sheet.tsx:295`), not the documentation (`:76-77`).
* **SD-05** The four animation inputs are not adopted. The brief classes them as presentation, not application-visible requirements. Hosts style the sheet through `data-ui-*` attributes.
* **SD-06** Dismissal is decided by the controller at release, not by the content leaving the viewport (`Sheet.tsx:299-303`).
* **SD-07** A sheet joins the stack on open, not on mount (`Sheet.tsx:313`).
* **SD-08** The source writes a document-level `timeline-scope` (`Sheet.tsx:171-172`). Keel writes no document style for the stack.
* **Gap G-1** Trusted drags need decision D-4. Without it, 16 matrix cases are blocked.
* **Gap G-2** Touch and pen input are not covered by the shared helpers, so the touch arbitration in S-07 is unmeasured.
* **Gap G-3** The shared rules (`docs/component-kit/contracts/shared-rules.md`) and browser contract (`browser-tests.md`) are outside this worker's read list. The orchestrator should check this draft against them.

## 9. Decisions for the orchestrator

**D-1 Part mapping.** Collapse `SheetOverlay` and `SheetBackdrop` into the native dialog's modal layer and `::backdrop`, as the modal does for `ModalOverlay` (modal P-03). *Recommendation: accept.* A separate overlay element would duplicate the modal's own layer, and the platform already supplies the backdrop. Alternative: add `[data-ui-part="overlay"]` and `[data-ui-part="backdrop"]` elements, which would need bounded geometry and extra inertness work.

**D-2 State extensions (`src/internal/state.ts`).** Proposed additions to `STATE_EXTENSIONS`:

```ts
'data-ui-position': ['top', 'bottom', 'left', 'right', 'center'],           // owner: sheet
'data-ui-swipe-direction': ['top', 'bottom', 'vertical', 'left', 'right', 'horizontal'], // owner: sheet
'data-ui-descendants': ['true'],                                             // owner: sheet
'data-ui-stack-index': 'integer',                                            // owner: sheet (see below)
```

`data-ui-dragging` (existing) gains `sheet` as an owner in its comment. The stack index is a number, and `projectExtension` only accepts listed strings, so a shared change is needed: accept a non-negative integer when the registry entry is `'integer'`. *Recommendation: accept all four.* The brief requires these as separate projections, and none of the existing names fits: `data-ui-placement` belongs to popups, and the stack index cannot be a token. Alternative: write `data-ui-stack-index` with `life.attr` and no registry entry, which the convention forbids.

**D-3 Open reason (`src/internal/overlay.ts`).** Add `'swipe'` to `OPEN_REASONS`. A pointer drag that closes the surface is not a press, and `press` describes an ordinary activation. The sheet's own reason list is then the dialog's list plus `swipe`. *Recommendation: accept.*

**D-4 Trusted drag helper (`tests/browser/support/input.js`, a shared path).** Add:

```js
export async function pointerDrag(page, locator, { dx = 0, dy = 0, steps = 8, release = true, attempts = 8 } = {})
```

It should use the same aim, press and verify steps as `pointerPress` (D-073), then move in `steps` real `page.mouse.move` steps by `(dx, dy)` and release unless `release` is false. Sheet's test file uses `pointerPress` for taps; this helper covers the 16 rows marked D-4. The brief rules out synthetic drag evidence, and the worker rule against direct `page.mouse` use leaves no other route. *Recommendation: accept, and make it generic so other families can use it.*

**D-5 Centre and dual-direction snapping.** The brief lists snap points without a placement limit, but the source's dual-direction stage (`Sheet.tsx:550-554`, `:889-890`) is a separate geometry. *Recommendation: not in this pass.* A sheet with `center` or a dual swipe direction ignores `snapPoints`; a drag releases to expanded or to dismissal, the nearer one, and the source difference is recorded. Alternative: a later pass with its own measured dual-direction cases.

## 10. Status

Draft for review. `contract-ready` is not set. No shared file is changed, and no implementation exists yet. The next step is the orchestrator's answer to D-1 to D-5. Once the decisions are recorded, I will freeze this text, implement `behaviours/sheet/`, `elements/sheet.ts` and the spec, and run the three engines.

## 11. Revision 1: rulings applied and as built

The orchestrator ruled on sections 9 and 3 (no freeze step under process revision 2). What changed:

* **D-1 accepted.** The overlay and backdrop are the native dialog's modal layer and `::backdrop`.
* **D-2 accepted with changes.** `data-ui-placement` is reused and gains `center`. `data-ui-swipe-direction` is added. The "descendants" projection is `data-ui-has-descendants`, the source's own word (`data-has-descendants`). The stack index is the owned custom property `--ui-sheet-stack-index`, not a registry extension, and `projectExtension` is unchanged. The sheet is listed as an owner of `data-ui-dragging`.
* **D-3 accepted.** `swipe` is added to `OPEN_REASONS` in `overlay.ts`.
* **D-4 accepted.** `pointerDrag(page, locator, { dx, dy, steps, release, attempts })` is added to `tests/browser/support/input.js`, purely additive. FOUNDATION-052 proves that it delivers a verified press, real moves and a release.
* **D-5 deferred.** Centre and dual-direction snapping is not implemented; a sheet with either ignores snap points, and that is recorded as a difference.
* **Shared rules.** No transform, transition or animation is written. The drag offset is `--ui-sheet-drag-offset`, and the source's inline transform is recorded as a difference owned by host CSS.

Deviations from revision 0, as built:

1. **Deviation 1 (one direct mouse move).** Chromium dispatches `lostpointercapture` with the next pointer event, not at the release call. The cancel case (SHEET-003 (d)) therefore moves the still-held pointer once with `page.mouse.move` after releasing capture. The press still comes from `pointerDrag`.
2. **Deviation 2 (SHEET-003 (e) dropped).** The settle lasts a single frame, and no trusted input can land inside it reliably. The stale-generation path has no test.
3. **Deviation 3 (no scroll above zero).** SHEET-004 does not scroll the content. Scroll versus swipe is checked at scroll top and at rest.
4. **Deviation 4 (numbers and percentages only).** A snap value is a number or a percentage string. The source accepts any CSS length string (for example `"120px"`); this controller rejects it.
5. **Deviation 5 (no rendered motion).** Without host CSS the dragged sheet is not moved on screen. SHEET-010 (c) measures the rest position and the layout height only.

Stack, descendants and the stack index are projected only while the sheet is open. Closing restores every owned style and attribute.


## Orchestrator review (revision 1)

- Shared changes as ruled: `data-ui-placement` gains `center`; `data-ui-swipe-direction` and `data-ui-has-descendants` are added; sheet co-owns `data-ui-dragging`; `swipe` joins OPEN_REASONS; `--ui-sheet-stack-index` and `--ui-sheet-drag-offset` are owned custom properties; `pointerDrag` is added to the shared helpers and proved by FOUNDATION-052 (renumbered at merge, because preview-trigger's press fix took FOUNDATION-051).
- Accepted: deviation 1 (one direct pointer move after a release, which is not a press), 2 (the one-frame settle window is untestable with trusted input; the stale-generation path is a gap), 3, 4 (snap values are numbers or percentages; the source accepts any CSS length) and 5. D-5 (centre and dual-direction snapping) deferred. No transform, transition or animation is written.
