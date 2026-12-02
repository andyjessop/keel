# Preview trigger contract

Status: **implemented, not frozen.** Written by the preview-trigger worker in one pass with the implementation (assignment `preview-trigger-1`). The orchestrator freezes it. Every item that needs an orchestrator decision is listed in section 8 as a contract issue (C-n) or a proposed difference (P-n). The worker has not approved its own omissions.

## 1. Identity

| Field | Value |
| --- | --- |
| Family ID | `preview-trigger` |
| Public name | PreviewTrigger |
| Tag | `ui-preview-trigger` (new) |
| Owned parts | `PreviewTrigger`: `trigger` (the link or control that opens the preview), `popup` (the non-modal popup with interactive content) and an optional `arrow` inside the popup |
| Closest integrated family | **tooltip** (`src/behaviours/tooltip/`, contract `contracts/tooltip.md`). Followed for the controller shape, the flat interaction machine, the controlled-request routine, the warm-up join, the popover composition and the spec's fixtures and helpers. Differences are in section 3. |
| Dependencies | **popover** (`src/behaviours/popover/`), used only through `attachPopover` and its public options and handle. Shared services: `press.ts` (K02), `modality.ts` (K04), `warmup.ts` (K03), `overlay.ts` (`tabbables`, `isOpen`), `state.ts` (K29), `controller.ts` lifetime (K28), `events.ts` (`ui-open-request`, `ui-open-change`). |
| Source | React Aria at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`: `PreviewTrigger.tsx`, `tooltip/usePreviewTrigger.ts`, `tooltip/useSafeArea.ts`, `interactions/useLongPress.ts`, `interactions/useHover.ts`, `react-stately/tooltip/useTooltipTriggerState.ts`, `react-stately/overlays/useOverlayTriggerState.ts`, `react-aria-components/src/Popover.tsx` (lines 297 to 306, 368 to 369), `interactions/useFocusVisible.ts` (line 321), `@internationalized/string/LocalizedStringDictionary.ts` (lines 107 to 121), `intl/previewtrigger/*.json` (34 files). |
| Capabilities | K02, K03, K04, K07, K14, K15, K16, K28, K29 (assignment list). No new capability ID is needed. |

## 2. Anatomy and initialisation

```html
<ui-preview-trigger>
  <a href="/profile" data-ui-part="trigger">Profile</a>
  <div id="profile-preview" data-ui-part="popup"><button type="button">Follow</button></div>
</ui-preview-trigger>
```

The element adds one hidden `span` inside itself when the window is touch-capable (`'ontouchstart' in window`). Its text is the long-press description, and the trigger refers to it through `aria-describedby` (section 3, D-10). The popup needs an `id` (the controller generates `ui-preview-trigger-<n>` when the host gave none). Nothing else is required.

Plain JavaScript:

```js
// Package exports for ./behaviours/preview-trigger are added at integration; here the module is imported by path.
import { attachPreviewTrigger } from './behaviours/preview-trigger/index.js';
const preview = attachPreviewTrigger(root, { delay: 600, closeDelay: 200, onOpenChange(open) {} });
preview.update({ closeDelay: 0 }); // a complete snapshot: omitted fields revert to their defaults
preview.destroy();
```

The element module is `src/elements/preview-trigger.ts`, which registers `ui-preview-trigger` and imports nothing React-related.

## 3. Decisions

Each decision names the source it follows (file and line at `aadf9e27`) or the brief or Keel rule that overrides the source.

**D-1 Composition.** The popup is attached with `attachPopover(root, …)` using `triggerElement: trigger`, `triggerAction: 'none'`, `triggerAttributes: false`, `triggerType: 'preview'`, `nonModal: true`, `closeOnFocusOut: false`, `initialFocus: 'none'` and `restoreFocus: true`. Popover owns visibility, placement, the arrow, managed dismissal and focus restoration. The preview owns everything that decides *when*. Source: `PreviewTrigger.tsx` lines 70 to 85 (`isNonModal: true`, `trigger: 'PreviewTrigger'`). Keel's `triggerAction: 'none'` leaves link activation native (popover contract, section 3.1, `triggerAction`).

**D-2 Trigger ARIA.** The controller writes `aria-haspopup="dialog"` (always), `aria-expanded` (actual visibility), `aria-controls` (only while visible) and the description and popup tokens of `aria-describedby` through `life.tokens` (D-068). Source: `usePreviewTrigger.ts` lines 244 to 255. `aria-expanded` mirrors actual visibility, not intent (popover contract, section 5.1).

**D-3 Popup role and focus.** The popup gets `role="dialog"` when it has no role and contains no nested `[role=dialog]`, and `tabindex="-1"` when it has no `tabindex`. Source: `Popover.tsx` lines 297 to 306 (`shouldBeDialog` is true for `PreviewTrigger`) and lines 368 to 369. Popover itself gives the popup no role (popover contract P-05), so the preview supplies it.

**D-4 Defaults.** `delay` 600 ms and `closeDelay` 200 ms, the source's declared defaults. Source: `PreviewTrigger.tsx` lines 47 to 48 and the `@default` tags at lines 29 and 35. The brief names the same values. Keel's tooltip timings (500 and 100) do not apply, because the brief sets this family's values (contrast D-064).

**D-5 Hover.** Mouse and pen `pointerenter` on the trigger is a hover start. Touch is ignored. Source: `usePreviewTrigger.ts` lines 126 to 132, and `useHover.ts` line 113 (touch never starts a hover). A hover start while the document is cold waits `delay`; while it is warm (below) it opens at once.

**D-6 Keyboard-visible focus.** Focus on the trigger opens the preview after the same delay, but only when focus is keyboard-visible, meaning the modality is not `pointer` (`useFocusVisible.ts` line 321; `usePreviewTrigger.ts` lines 155 to 160). Pointer focus does nothing. Tab through the trigger opens nothing, because the delay is cancelled by the blur (requirement 001 (c)).

**D-7 Warm-up.** The opening delay is skipped while the document is warm. The warm-up is the per-document service `src/internal/warmup.ts` (K03), joined through `joinWarmup`, so previews and tooltips share one warm-up as the source's `useTooltipTriggerState` shares its module globals (`useTooltipTriggerState.ts` lines 74 to 76 and 164 to 182). The option `warmup` (default `true`, ignored when controlled) opts out. A warm open is immediate and skips its animation.

**D-8 Long press.** Touch only, 500 ms by default, through the press service's `longPress` option (`press.ts` lines 51 to 65 and the track effect). It opens at once (`usePreviewTrigger.ts` lines 205 to 215) and moves focus into the popup when it shows (lines 116 to 124, 211 to 214). Source's focusing of the trigger first (`useLongPress.ts` lines 100 to 103) is not needed because focus ends in the popup. Only a long press that starts from a closed preview focuses the popup. A long press on an already-open preview does nothing (see section 8, P-4).

**D-9 Pointer transfer and the safe area.** While open, the controller samples pointer movement on the window and the pointer leaving the document, and asks `isInSafeArea` (`safe-area.ts`). That is a line-for-line port of `useSafeArea.ts`: an 8 px padded trigger rectangle, an 8 px padded popup rectangle and the convex hull between them (lines 41 to 169). Touch samples are ignored (line 62). While the pointer is inside the area, the preview is held open. Leaving the area starts the departure grace (`closeDelay`). Source: `usePreviewTrigger.ts` lines 220 to 236.

**D-10 Hidden description.** Source: `usePreviewTrigger.ts` lines 205 to 210 and `useLongPress.ts` lines 148 to 150 supply the description through `useDescription`, which appends a hidden `div` to `document.body`, ref-counted by text (`useDescription.ts`). Keel keeps the node inside the root, so the controller writes nothing outside its own attachment (`controller.ts` lifetime rule, recorded as P-2). The description is referenced only when the window is touch-capable, the preview is enabled and the modality is not `keyboard` (`usePreviewTrigger.ts` lines 197 to 201 and `useLongPress.ts` line 149). Text: `strings.ts`, 34 locales, resolved as exact, then language, then English (the `dndStringsFor` precedent, `dnd.ts` lines 234 to 246; source lookup `LocalizedStringDictionary.ts` lines 107 to 121).

**D-11 Escape.** Escape closes the preview at once, with no grace, and asks with reason `escape` (`usePreviewTrigger.ts` lines 179 to 183 close with `state.close(true)`). The machine enters `suppressed` only when the trigger or the popup still holds focus or the pointer. Suppression ends when those let go, so focus that the popover restores to the trigger does not reopen it (`ignoreFocus`, lines 78 to 79 and 143 to 147). Escape is handled only while focus is on the trigger or in the popup (line 171 and the popover's focus scope). The controller calls `preventDefault` only when it handles the key.

**D-12 Tab.** While the preview is open, Tab from the trigger moves focus to the first tabbable control in the popup and cancels the default (`usePreviewTrigger.ts` lines 171 to 178, using `tabbables`, which excludes `tabindex="-1"`). Tabbing out of the popup is observed by the popup's `focusout` and closes the preview after the grace (source: `onBlurWithin: checkClose`, line 260).

**D-13 Departure and reentry.** Leaving both trigger and popup starts `closeDelay`. Reentering either cancels that exact timer (generation and epoch check). A zero `closeDelay` closes at once. Source: `useTooltipTriggerState.ts` lines 130 to 143 (`closeDelay <= 0` closes now), and `usePreviewTrigger.ts` lines 99 to 112 (`checkClose`).

**D-14 Disabled.** A disabled preview never opens on hover, focus or long press (the press service's `longPress` option is removed), cancels a pending open, and closes an open popup at once with no grace and no request. Source: `isDisabled` is passed to `useHover` and `useLongPress` (`usePreviewTrigger.ts` lines 187 and 205 to 210). Unlike the press service's `disabled` option, Keel never suppresses the trigger's click, so a disabled link still navigates, as it does in the source.

**D-15 Scroll.** An ancestor scroll that the popover reports (`reason: 'scroll'`) starts the departure grace with reason `scroll`. This is Keel's rule for a non-modal popover (popover contract A-8). The source closes through `state.close()`, which uses the grace (`useTooltipTriggerState.ts` lines 130 to 143). Other managed popover requests (Escape, outside press, focus out) are refused, because this machine decides them.

**D-16 Controlled intent.** `open` (controlled), `defaultOpen`, `onOpenChange`, `onOpenRequest` and the element's `ui-open-request` follow the tooltip. A request is cancelable. A controlled preview commits nothing by itself, so the host's `open` decides. Source: `useOverlayTriggerState.ts` lines 51 to 65 (controlled state via `useControlledState`).

**D-17 Events.** The family registers no event name and no state token. It uses `ui-open-request` (reasons `hover`, `focus`, `press`, `leave`, `blur`, `escape`, `scroll`, `command`) and `ui-open-change`, both already in the registry (`events.ts`, `overlay.ts` `OPEN_REASONS`). `data-ui-trigger="preview"` is already registered (D-033). Reuse before add: `ui-open-request` already carries cancelable intent for this kind of surface, and the other reasons were registered by tooltip (D-064).

**D-18 Public state.** `data-ui-state` gets `open` (actual visibility, popover rule) and `disabled` on the root. `data-ui-trigger` is `preview` on the popup. Source: none (React Aria has no standalone root state, `audit` "### PreviewTrigger").

**D-19 Style.** The controller writes no style of its own. The popover writes its functional geometry (`POSITION_STYLE_PROPERTIES`) and custom properties, listed in the spec's `styleOwnership`. Source: `usePreviewTrigger.ts` lines 251 to 255 write `-webkit-touch-callout` and `-webkit-user-drag` on the trigger. Keel does not (P-1).

**D-20 Element.** `ui-preview-trigger` maps the scalar attributes `disabled`, `default-open`, `delay`, `close-delay`, `placement`, `offset`, `cross-offset`, `container-padding` and `arrow-boundary-offset`. Structured values are properties only. `show()` and `hide()` proxy to the handle. The adapter emits `ui-open-request` and `ui-open-change` through the registry.

## 4. API mapping

| Source member (`PreviewTriggerProps` and closure) | Keel option, attribute, event or state | Notes |
| --- | --- | --- |
| `children` | parts `trigger` and `popup` | Structure, not an option. |
| `isOpen` | `open` (option) | Controlled. Never an attribute. |
| `defaultOpen` | `defaultOpen` / `default-open` | An initial state: a direct show, so no `ui-open-request`. |
| `onOpenChange` | `onOpenChange`; element event `ui-open-change` | Fires after actual visibility, from the popover. |
| `delay` (600) | `delay` / `delay` | |
| `closeDelay` (200) | `closeDelay` / `close-delay` | |
| `isDisabled` | `disabled` / `disabled` | Also reflected on the root as `disabled`. |
| trigger `aria-haspopup` | written as `dialog` | D-2. |
| trigger `aria-expanded` | written, actual visibility | D-2. |
| trigger `aria-controls` | written while visible | D-2. |
| trigger `aria-describedby` | owned tokens (description, popup) | D-2, D-10. |
| popup `role` | written `dialog` unless present | D-3. |
| popup `id` | host, or generated `ui-preview-trigger-<n>` | |
| `Popover` `placement`, `offset`, `crossOffset`, `containerPadding`, `shouldFlip`, `arrowBoundaryOffset` | the same options (`placement`, `side`, `align` also) | Forwarded to the popover. |
| `ui-open-request` (element) | cancelable, `{value, reason, originalEvent?}` | Registry. |
| `show()` / `hide()` | `show()` / `hide()` (handle and element) | Commands, as tooltip. |
| long press (`useLongPress`) | press service `longPress`, `pointerTypes: ['touch']`, 500 ms | D-8. |
| `shouldCloseOnPress` | not exposed | The source's preview does not close on press. |
| `trigger` (`hover`/`focus`) | not exposed | Both modes are always active, as in the source. |

Inherited members: `PreviewTriggerProps` extends `Omit<TooltipTriggerProps, 'trigger' | 'shouldCloseOnPress'>`, which extends `OverlayTriggerProps`. Those contribute `isOpen`, `defaultOpen`, `onOpenChange`, `isDisabled`, `delay` and `closeDelay`, all mapped above, and `trigger` and `shouldCloseOnPress`, which the omission excludes. The source's `PreviewTriggerProps` adds `children`, `delay` and `closeDelay` itself. The DOM-level members of the rendered element are not part of this closure.

## 5. State machine

One flat machine, `interactionMachine` in `machine.ts`. Its states are `closed`, `waiting`, `opening`, `open`, `leaving`, `closing`, `suppressed` and `stopped`. The context holds three holds: `pointer` (trigger hover or inside the safe area), `focus` (keyboard-visible focus on the trigger) and `popupFocus` (focus inside the popup). `held` means any of the three.

| From | Event | Guard | To | Effects and notes |
| --- | --- | --- | --- | --- |
| closed | TRIGGER_ENTER | enabled | waiting (or opening if warm / delay 0) | pointer true; arm open timer (`delay`) or ask at once |
| waiting | TRIGGER_ENTER, FOCUS_VISIBLE | — | waiting | holds only |
| waiting | TRIGGER_LEAVE, BLUR | not qualifying | closed | cancel timer, unwatch |
| waiting | OPEN_TIMER | epoch/generation current, qualifying, enabled | opening | ask `hover` or `focus` |
| closed or suppressed | LONG_PRESS | enabled | opening (focus on open) | ask `press`; instant if warm |
| waiting | LONG_PRESS | enabled | opening (focus on open) | cancel timer first |
| opening | COMMIT | request current | opening, shows | native show |
| opening | REFUSED | request current | closed | — |
| opening | OBSERVED open | — | open | watch, shown, focus the popup if long press |
| open | AREA false, BLUR, POPUP_FOCUS out, TRIGGER_LEAVE | not held | leaving | arm close (`closeDelay`) with reason |
| open | TRIGGER_LEAVE | held | open | the safe area decides |
| leaving | AREA true, POPUP_FOCUS in, TRIGGER_ENTER, FOCUS_VISIBLE | — | open | cancel close timer |
| leaving | CLOSE_TIMER | epoch current | open if held, else closing | ask with reason |
| open or leaving | ESCAPE | focus in trigger or popup | closing (escape) | cancel timer, ask `escape` |
| open | SCROLL | — | leaving (`scroll`) | arm close |
| closing | OBSERVED closed | `closedByEscape` and held | suppressed | hidden |
| closing | OBSERVED closed | otherwise | closed | unwatch |
| suppressed | AREA false, BLUR, TRIGGER_LEAVE, POPUP_FOCUS out | nothing held | closed | unwatch |
| suppressed | TRIGGER_ENTER, FOCUS_VISIBLE | — | suppressed | no reopen |
| any open state | SHOW / HIDE / INTENT | controlled, intent | as tooltip | command reason |
| open or leaving | YIELD (warm-up) | — | closing, instant, no request | another preview engaged |
| any | UPDATE disabled | becomes disabled | closed (waiting, opening, suppressed) or closing (open, leaving, no request) | |
| any | DESTROY | — | stopped | release |

Rejected and ignored events keep their snapshot and carry a reason: a stale timer, an answer to an earlier request, a stopped machine, an update that switches controlled mode, and an invalid option.

## 6. Ownership

| Element | Controller writes | Restore |
| --- | --- | --- |
| Root | `data-ui-root="preview-trigger"`, `data-ui-state` tokens (`disabled`, `open`) through `projectTokens`; the hidden description node | Restored or removed on destroy; the node is removed |
| Trigger | `aria-haspopup`, `aria-expanded`, `aria-controls` (visible only), `aria-describedby` tokens | Owned tokens removed; attributes restored conditionally (`restoreAttrs`) |
| Popup | `id` (only when absent), `role` (only when absent), `tabindex` (only when absent), `data-ui-trigger="preview"`, and through the popover the popover attribute, `data-ui-transition`, placement and geometry | Conditional restore on destroy |
| Arrow | through the popover (`aria-hidden`, `role=presentation`, geometry) | through the popover |
| Document | Window `pointermove` and document `pointerleave` and `keydown` (capture) listeners while open; warm-up membership | Released by the watch scope or the warm-up service |

Every timer, listener, observer and subscription goes through the lifetime or a child scope. The conditional restore rule is the controller's: a host write after ours is kept.

## 7. Acceptance matrix

Each requirement has the cases below. Every case title starts with its requirement ID. Total: **47 cases** (12 requirements). The spec is `tests/browser/preview-trigger.spec.js`.

| Requirement | Cases | Covers |
| --- | --- | --- |
| PREVIEW-TRIGGER-001 | 5 (a–e) | Hover and focus delay, rapid Tab transit, warm second preview, touch long press |
| PREVIEW-TRIGGER-002 | 3 (a–c) | Slow pointer transfer into the popup, between its controls, grace close |
| PREVIEW-TRIGGER-003 | 5 (a–e) | Tab in and out, Escape from popup and trigger, focus restore does not reopen |
| PREVIEW-TRIGGER-004 | 6 (a–f) | Native link click, modified click, long press cancelled by movement and by scroll, stale long-press flag (fails, see section 8), control |
| PREVIEW-TRIGGER-005 | 5 (a–c) | Reentry within grace (hover, focus), closeDelay boundary at 0, 50 and 200 ms (three cases) |
| PREVIEW-TRIGGER-006 | 4 (a–d) | Disabled, disabled while waiting, disabled while open, disconnect |
| PREVIEW-TRIGGER-007 | 2 (a–b) | A second engaging trigger yields the first |
| PREVIEW-TRIGGER-008 | 3 (a–c) | Controlled request, cancelled request, native dismissal with intent kept |
| PREVIEW-TRIGGER-009 | 5 (a–e) | Options before connection, late popup part, complete replacement, attribute reconciliation, default-open |
| PREVIEW-TRIGGER-010 | 3 (a–c) | Replaced fixture, duplicate attachment, destroyed direct handle |
| PREVIEW-TRIGGER-011 | 3 (a–c) | Two instances, nested trigger, destroy restores only our writes |
| PREVIEW-TRIGGER-012 | 3 | Three scenarios in forward and reverse order on one page, and a repeat |

The matrix states its total as the number of Playwright cases, which is the count of `test()` calls after the loops expand (the closeDelay loop gives three cases).

## 8. Source differences and evidence gaps

**Contract issue C-1, resolved (shared file `src/internal/press.ts`, approved by the orchestrator).** After a long press, `pointerup` used to leave `longPressed` set, so the next keyboard or assistive activation of the link was suppressed. The press machine now clears the flag in three places: on a keyboard press (`KEY_DOWN`), and 100 ms after a release (`POINTER_UP` or `POINTER_CANCEL` from pointer-inside or pointer-outside, which emits a `scheduleClear` effect). The 100 ms is `CLICK_WINDOW_MS`, and the timer is a child timeout on the press scope, so destroy cancels it. The clear event is ignored while a new pointer press is in progress and when stopped. The transitions stay pure, and the effect runner owns the timer. Source: `useLongPress.ts` lines 121 to 131. Evidence: PREVIEW-TRIGGER-004 (e) passes in all three engines. FOUNDATION-051 proves the behaviour the change must keep: a click within the window after a long press is still suppressed, a keyboard activation after a long press is not, the timer is gone once the window closes, and destroy cancels a pending timer. Against the previous `press.ts`, FOUNDATION-051 fails.

**P-1 Trigger touch callout and drag: kept omitted.** Source writes `-webkit-touch-callout: none` and `-webkit-user-drag: none` on the trigger (`usePreviewTrigger.ts` lines 251 to 255). Keel does not write them. The orchestrator's ruling: these are host CSS, not controller geometry, and no engine in the matrix can measure them (there is no iOS engine). They are owned by host CSS: a host that wants the source's suppression of the iOS callout and native drag adds those two properties to its own stylesheet for the trigger.

**P-2 Description node location.** Source appends the hidden description to `document.body` (`useDescription.ts`). Keel keeps it inside the root (D-10). The description text and the reference are the same; the location differs. Engines compute the same accessible description for a referenced hidden element in the root.

**P-3 Warm-up scope.** The source's warm-up is module-global across the whole page. Keel's is per document through `warmup.ts`, shared with tooltips as the source shares it. Two documents do not share warm-up. This matches Keel's K03 service.

**P-4 Long press on an open preview.** The source leaves its focus request pending (`usePreviewTrigger.ts` lines 116 and 122, where the effect depends only on `state.isOpen`), so the request would fire on the next opening. Keel discards it.

**P-5 iOS emulated mouse events.** `useHover.ts` ignores emulated mouse events that follow touch (lines 35 to 62). Keel hovers on `pointerenter` for mouse and pen only, so an emulated mouse `pointerenter` after a touch could open a preview. Not measured: no iOS engine in the matrix.

**P-6 Scroll grace.** Scroll closes through the grace, not at once (D-15). The source's popover closes through its state close, which also has the grace. Recorded for the popover's A-8 behaviour.

**Evidence gaps.**
- Touch long press has no trusted input. `tests/browser/support/input.js` drives the mouse only, so PREVIEW-TRIGGER-001 (e) and 004 (c, d, e) dispatch `PointerEvent`s of type touch on the trigger and the document. These exercise the machine and the press service but not the browser's touch pipeline. Click suppression after a long press is therefore checked with a synthetic `click` (`PREVIEW-TRIGGER-004` (b) also uses a synthetic `MouseEvent`).
- Firefox and WebKit: run on the final code. Preview-trigger 47/47 in each engine; foundation 54/54, button 203/203 and link 75/75 in each engine. Two engine notes are recorded (E-1 and E-2).
- No iOS engine: the iOS callout and emulated mouse events (P-5) are not measured.
- The popover's modal behaviour is not used. `nonModal` is always true here.
- Tab order into a popup that holds an iframe or a nested `ui-*` component is not covered.

**E-1 WebKit does not Tab onto links (native, recorded).** On macOS, WebKit's Tab moves past a link (`<a href>`) rather than onto it. The spec's `tabTo` helper therefore focuses the trigger by script after the Tab keypress has set keyboard modality, and it asserts the same focused element in every engine. Chromium and Firefox reach the link with Tab. The popover contract's engine fact 8 records the same WebKit behaviour.

**E-2 Firefox fires pointerenter under a stationary pointer (test setup, recorded).** When a node appears under a pointer that has not moved, Firefox dispatches `pointerenter` on it, and Chromium does not. Cases that reinsert or replace a trigger move the pointer away first, so each engine starts from the same state.

## Orchestrator review (revision 1)

- Approved shared change recorded as D-074 (press.ts long-press suppression cleared on a key press and 100 ms after release, useLongPress.ts 121-131).
- Accepted: D-1 (popover composition), D-3, D-4 (source delays 600 and 200), D-7 (per-document warm-up), P-2 (the long-press description inside the root), P-3, D-17. P-1 (`-webkit-touch-callout`, `-webkit-user-drag`) is a difference owned by host CSS; no engine here measures it.
