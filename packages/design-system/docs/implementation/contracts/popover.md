# Popover contract

Status: **DRAFT, revision 0. Not frozen.** Written by the popover worker for orchestrator review under D-021. Nothing here is approved until the orchestrator freezes it. Every proposal that changes a behavioural guarantee, adds a shared-service interface or removes a source capability is labelled `P-nn` (proposed difference) or `C-nn` (contract issue) and is collected in sections 10 and 11. The worker cannot approve its own omissions.

## 1. Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `popover` |
| Public name | Popover |
| Tag | `ui-popover` (unchanged) |
| Owned parts | `Popover` (the `ui-popover` root, its `trigger` part and its `popup` part) and `OverlayArrow` (`data-ui-part="arrow"`, inside the popup) |
| Contract revision | 0 (draft). Hash: not yet computed (`assignments-popover.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (verified against the working tree) |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (verified) |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (verified) |
| Brief | `docs/component-kit/components/popover.md`, sha256 `62b5b8115aa13cf2c5025bfc966844ca50d7384549466a72e516c598fd930011` (verified) |
| Keel base commit | `e4d13af1991615ae6609ac578dd7b6b62fceccff` (worktree `HEAD` verified), branch `comp/popover` |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `Popover`, `PopoverContext`, `PopoverProps`, `PopoverRenderProps`, and the closure listed in section 3.2 |
| Source links | [Popover.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Popover.tsx), [OverlayArrow.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/OverlayArrow.tsx), [usePopover.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/usePopover.ts), [useOverlay.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useOverlay.ts), [useOverlayTrigger.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useOverlayTrigger.ts), [useOverlayPosition.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useOverlayPosition.ts), [calculatePosition.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/calculatePosition.ts) |
| Audit sections | `reference/react-aria-audit.md` "### Popover" and "### Dialog and Modal" |
| Dependencies | None (assignment `dependencies: []`). Shared services consumed through their public interfaces: `controller.ts`, `machine.ts`, `scope.ts`, `events.ts`, `state.ts`, `overlay.ts` (K14, K15, K16), `presence.ts` (K24), `modality.ts` (K04), `navigation.ts` (`directionOf`), `elements/base.ts`. Capability IDs `K07` and `K28` are in the assignment but not defined anywhere in the repository (C-06). |
| Implementation level | Native popover enhancement (shared rules level 3). A popup that hosts a menu, listbox or other composite is level 4 for that composite; the composite's own controller owns that. The declarative variant (a native `<button popovertarget>` plus `<div popover>`) is level 2 and needs no controller; section 8 includes a native baseline case for it. |

### Source evidence note

The API slice (`slices/popover.json`) contains no record for `OverlayArrow`, and it contains none of the hook behaviour (dismissal, focus, arrow geometry). I fetched the seven pinned source files listed above directly from the pinned commit and based every behavioural statement about them on those files. The orchestrator should confirm that is acceptable evidence (C-07).

### Engine facts measured for this draft

I ran throwaway experiments (not part of the repository) in Playwright Chromium, Firefox and WebKit. All three engines agreed on each of these, and the contract depends on them:

1. A scripted `click` handler that toggles a `popover="auto"` popup does not close it on the second trigger press. Light dismiss closes the popup at pointer-down or pointer-up, before `click`; the handler then sees "closed" and reopens it (`beforetoggle open>closed`, handler, `beforetoggle closed>open`, `toggle open>open`). A trigger carrying a valid `popovertarget` is exempt from light dismiss, so native toggling works. This is the double-toggle hazard in POPOVER-001.
2. `beforetoggle` with `newState: "open"` is cancelable and `showPopover()` then returns without throwing and without opening. `beforetoggle` with `newState: "closed"` is not cancelable.
3. `toggle` events coalesce. `showPopover(); hidePopover()` in one task produces one `toggle` with `closed>closed`; `hidePopover(); showPopover()` produces `open>open`. Handlers must read actual visibility, never `newState`.
4. `preventDefault()` on the `keydown` for Escape stops native popover dismissal in all three engines. `preventDefault()` on `pointerdown`, `mousedown`, `pointerup`, `mouseup` or `click` does not stop light dismiss.
5. Light dismiss on an outside press happens at pointer-up in Chromium and at pointer-down in Firefox and WebKit, in both cases before `click`.
6. Hiding a popup that contains focus makes the engine restore focus to the element that was focused when the popup was shown (the trigger or another element). If nothing was focused, focus is not moved.
7. Removing an open popup from the document fires no `beforetoggle` or `toggle`.
8. In Playwright WebKit, `Tab` does not move focus onto buttons or links (it reaches `BODY`) and a pointer press does not focus a button. Tab-order cases use text inputs; pointer-focus cases follow D-017.
9. The controller's own trigger design works: a button with `popovertarget`, whose `click` is cancelled in the capture phase and which then calls `showPopover()` or `hidePopover()` itself, toggles exactly once per press (mouse, Enter, Space) and never pre-closes on the second press, in all three engines.
10. A document-level `keydown` handler (bubble phase) that calls `preventDefault()` on Escape keeps an auto popover open whether focus is on the trigger or inside the popup, in all three engines.

## 2. Public anatomy

### 2.1 Enhanced markup

```html
<ui-popover>
  <button type="button" data-ui-part="trigger">Details</button>
  <div id="details" data-ui-part="popup" popover="auto" aria-label="Details">
    <p>Details content</p>
    <input type="text" aria-label="Name">
    <span data-ui-part="arrow"></span>
  </div>
</ui-popover>
```

| Part | Selector | Cardinality | Requirements | Missing or duplicate |
| --- | --- | --- | --- | --- |
| Root | `ui-popover`, or any connected element passed to `attachPopover` | exactly one | Carries `data-ui-root="popover"` while attached | Not connected: direct attachment throws `attachpopover requires a connected root`; a second attachment throws `popover is already attached` |
| Trigger | `[data-ui-part="trigger"]` | exactly one | Must be a native `<button>` or `<input type="button">`/`submit`/`reset`/`image` when `triggerAction` is `toggle` (the platform only honours `popovertarget` on these). With `triggerAction: "none"` any element is accepted (C-11, P-13) | None: the element waits and stays `data-ui-ready="false"` without reporting an error (a late part is legal). Direct attachment throws `Expected one trigger part in …, found 0`. Duplicate: throws `Expected one trigger part in …, found 2` (reported by the element, which stays unready). A non-button trigger with `toggle`: throws `popover trigger must be a native button`. |
| Popup | `[data-ui-part="popup"]` | exactly one | A stable, nonempty `id`. The controller writes `popover` (section 5). It need not be a `div`. | Missing: as trigger. Duplicate: as trigger. No `id`: throws `popup part requires a stable ID` (existing behaviour of `requireId`, kept). The controller does not generate IDs. |
| Arrow | `[data-ui-part="arrow"]` | zero or one | A descendant of the popup. Content is host-owned. | Duplicate: throws `Expected at most one arrow part in …`; the element reports it and stays unready. An arrow inside a nested instance root is not this instance's arrow. |
| Content | anything else inside the popup | any | Host-owned. Never rendered, cloned, moved or portalled. | n/a |

Nested instances. A `ui-popover`, or any element with `data-ui-root`, inside the popup is a separate instance. Part queries use `owned()`/`part()`/`optionalPart()` from `controller.ts`, so the parent never claims the child's trigger, popup or arrow. A child popup should be a DOM descendant of the parent popup: native top-layer stacking decides which open `popover="auto"` popups an opening popup may leave open by DOM ancestry (or by an invoker relationship created through `popovertarget`), and DOM ancestry is the relationship this contract supports (section 5.4).

Markup structure changes are handled by `UiElement`: required structural identities are `[trigger, popup, arrow-or-null]`. A change reattaches (destroy, then attach); the popup is closed by the destroy.

### 2.2 Declarative variant (level 2, no controller)

```html
<button type="button" popovertarget="details">Details</button>
<div id="details" popover="auto">Details content</div>
```

This is native and fully functional without JavaScript or an element. It has no placement, no `ui-open-*` events, no dismissal policy and no focus policy beyond the platform's. Upgrading it means wrapping the same two elements in `ui-popover` with the `data-ui-part` markers; the controller then claims `popovertarget` (section 5).

### 2.3 Module imports and registration

| Import | Effect |
| --- | --- |
| `@keel/design-system/elements/popover` | Side-effect import. Exports `PopoverElement`, registers `ui-popover` once. Importing again is a no-op. A different class for `ui-popover` throws (`register()` in `base.ts`). Imports nothing that touches React, Redux or CSS. |
| `@keel/design-system/behaviours/popover` | No registration, no top-level `window`/`document`/`HTMLElement`. Exports `attachPopover`, `PopoverOptions`, `PopoverHandle`, `PopoverOpenRequest`, `OpenReason`, `Placement`, `PLACEMENTS`, `resolvePlacement`, `TriggerType`, `TRIGGER_TYPES`. Section 9 lists what dependants may rely on. |

The package `exports` entries are added by the orchestrator (conventions section 2). The browser suite imports `/build/elements/popover.js` (entry) and `/build/behaviours/popover.js`.

### 2.4 Plain-JavaScript initialisation

Element, uncontrolled, with structured options (set before or after connection; both work):

```js
import '@keel/design-system/elements/popover';

const popover = document.querySelector('ui-popover');
popover.options = {
  placement: 'bottom end',
  offset: 10,
  restoreFocus: ({ modality, defaultTarget }) => (modality === 'keyboard' ? defaultTarget : false),
};
popover.addEventListener('ui-open-change', (event) => console.log('visible:', event.detail.open));
popover.show();
```

Element, controlled open intent (the host owns "should it be open"; the browser still owns "is it open"):

```js
popover.options = { open: false };
popover.addEventListener('ui-open-request', (event) => {
  // event.detail: { value: true | false, reason, originalEvent? }. Decide, then set the new intent.
  popover.options = { ...popover.options, open: event.detail.value };
});
popover.addEventListener('ui-open-change', (event) => {
  // Browser dismissal (Escape, outside press) is not vetoable; keep the intent in step with reality.
  if (event.detail.open !== popover.options.open) popover.options = { ...popover.options, open: event.detail.open };
});
```

Point anchor (a context menu or a text selection) without moving host DOM:

```js
popover.options = {
  placement: 'bottom start',
  getTargetRect: () => new DOMRect(pointerX, pointerY, 0, 0),
};
```

Direct attachment (same controller, callbacks instead of DOM events):

```js
import { attachPopover } from '@keel/design-system/behaviours/popover';

const handle = attachPopover(root, {
  side: 'top',
  align: 'center',
  defaultOpen: false,
  onOpenRequest: (request) => request.reason !== 'outside-press', // return false to cancel (uncontrolled only)
  onOpenChange: (open) => console.log(open),
});
handle.show();
handle.update({ side: 'bottom' });   // complete snapshot: everything not listed reverts to its default
handle.refresh();
handle.destroy();                    // idempotent
```

## 3. API mapping

### 3.1 Keel options

`PopoverOptions` is one complete snapshot. `update()` and `.options` replace it; an omitted field reverts to its default. Defaults marked "token" resolve through the shared positioning service from `--ui-popup-gap` and `--ui-popup-viewport-padding` on the popup, and fall back to the stated number when the custom property is unset (the unstyled suite always sees the fallback).

Preserved legacy options are marked **L**. New options are marked **N**.

| Option | Attribute (on `ui-popover`) | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `disabled` L | `disabled` (presence; `disabled="false"` is still disabled) | boolean | `false` | Disabled closes an open popup (observed close, `ui-open-change`), vetoes opening, and makes `show()` and trigger presses rejected. Reflected as `disabled` on the trigger (controller-owned, as before) and as the `disabled` token on the root. | Controller writes trigger `disabled`; host disables through this option, not by writing the trigger | 104, 101 |
| `defaultOpen` L | `default-open` (presence) | boolean | `false` | Applied once per attachment, including reattachment after reconnect or structure change. Ignored when `open` is defined. Never applied by `update()`. | Uncontrolled initial intent | 001, 101, 012 |
| `side` L | none (kept options-only, as before) | `top`, `bottom`, `left`, `right` | `bottom` | Requested side. Ignored when `placement` is defined. | Input to the positioning service | 101, 003 |
| `align` L | none | `start`, `center`, `end` (logical: `start` is inline-start for top/bottom sides and block-start for left/right) | `start` | Ignored when `placement` is defined. | Input to the positioning service | 101, 003 |
| `onOpenChange` L | n/a (element: `ui-open-change`) | `(open: boolean) => void` | none | Notification of actual visibility after observation. Direct attachment only; the element replaces it with the event. | Host | 001, 101 |
| `open` N | none. Never an attribute (an `open` attribute must not control native top-layer visibility, `contracts.md`) | boolean or `undefined` | `undefined` | Defined at first attachment selects controlled open intent (section 4). `undefined` is uncontrolled. Control mode is fixed per attachment: an `update()` that switches mode is rejected. | Host owns intent; the browser owns actual visibility | 102 |
| `onOpenRequest` N | n/a (element: `ui-open-request`) | `(request: PopoverOpenRequest) => boolean \| void` | none | Direct attachment: returning `false` cancels (uncontrolled only). Element: replaced by the cancelable event. | Host | 102, 103 |
| `placement` N | `placement` | one of the 22 `Placement` strings (section 3.1.1) | unset | When defined it replaces `side` and `align`. Invalid value: direct attachment throws `TypeError`; an invalid attribute value is ignored (the base parser treats it as absent). | Input to the positioning service | 003 |
| `offset` N | `offset` | finite number, CSS px, negative allowed | token `--ui-popup-gap`, fallback 6 (P-01) | Main-axis gap between anchor and popup. | Positioning service | 003, 004 |
| `crossOffset` N | `cross-offset` | finite number, CSS px | `0` | Moves the popup along the cross axis by this many pixels. Sign follows the shared service today: positive moves a `start`-aligned or `center`-aligned popup towards the end of the cross axis, and an `end`-aligned popup towards its start. RAC applies the value in one direction whatever the alignment, so this is a difference unless the service is changed (C-12). | Positioning service | 003 |
| `containerPadding` N | `container-padding` | finite number ≥ 0, CSS px | token `--ui-popup-viewport-padding`, fallback 8 (P-01) | Minimum distance from the boundary edges. Maps to the service's `padding`. | Positioning service | 004 |
| `shouldFlip` N | none (a default-true boolean has no presence form) | boolean | `true` | Whether the popup may move to the opposite side when that side has more room. | Positioning service | 004 |
| `maxHeight` N | `max-height` | finite number > 0, CSS px | none (viewport height minus padding) | Upper bound of the popup's `max-height`. | Positioning service | 004 |
| `boundaryElement` N | none | `Element` or `null` | `null`: the visual viewport (P-03) | Region the popup must stay inside, intersected with the visual viewport. Needs C-02. | Positioning service | 004 |
| `anchor` N | none | `HTMLElement` or `null` | `null`: the `trigger` part | Element the popup is positioned against. Maps `triggerRef`. | Controller | 105 |
| `getTargetRect` N | none | `(target: Element) => DOMRectReadOnly \| null \| undefined` | none: `target.getBoundingClientRect()` | Replaces the anchor's rectangle for placement. `null`/`undefined` falls back to the anchor rectangle. A zero-sized rectangle is a valid point. Called on every measurement. Needs C-02. | Positioning service | 006 |
| `shouldUpdatePosition` N | none | boolean | `true` | `false`: place when opened and on `refresh()`/`update()` only; ignore scroll, resize and observer triggers. Needs C-02. | Positioning service | 005 |
| `arrowBoundaryOffset` N | `arrow-boundary-offset` | finite number ≥ 0, CSS px | `0` | Minimum distance between the arrow's edge and the popup's edge. | Arrow effect (section 5) | 004, 107 |
| `nonModal` N | `non-modal` (presence) | boolean | `false` | `true` selects managed dismissal: outside presses do not dismiss (section 5.4). | Controller | 007, 109 |
| `keyboardDismissDisabled` N | `keyboard-dismiss-disabled` (presence) | boolean | `false` | Escape does not close the popup. | Controller | 007 |
| `shouldCloseOnInteractOutside` N | none | `(element: Element) => boolean` | none: every outside interaction dismisses | Defining it selects managed dismissal. Consulted for outside presses and for focus moving out. Ignored when `nonModal` is true. | Controller | 007, 109, 110 |
| `closeOnFocusOut` N | `close-on-focus-out` (presence) | boolean | `false` (P-10) | Close when focus moves from inside the popup to a non-null element outside it. | Controller | 007 |
| `restoreFocus` N | none | `boolean`, `HTMLElement`, or `(details: { modality: Modality \| null; defaultTarget: HTMLElement \| null }) => HTMLElement \| boolean \| null` | `true` | Section 5.3. | Controller | 007 |
| `initialFocus` N | `initial-focus` | `none`, `first`, `popup` | `none` (P-06) | Where focus goes after the popup is open and positioned, only when focus is not already inside the popup. | Controller | 007 |
| `skipAnimation` N | `skip-animation` (presence) | boolean | `false` | Do not project `data-ui-transition` and do not wait for animations. Maps `shouldSkipAnimation`. | Controller | 106 |
| `triggerType` N | `trigger-type` | one of `popover`, `menu`, `select`, `combobox`, `dialog`, `date-picker`, `preview` (C-01) | `popover` | Projected as `data-ui-trigger` on the popup. Maps `trigger` (a name for the component that opened the popover). | Controller | 108 |
| `triggerAction` N | `trigger-action` | `toggle`, `none` | `toggle` | `none`: the controller does not claim `popovertarget` or the trigger press; the host (a combobox input, say) opens and closes through `show()`, `hide()` or `open`. Reusable surface for dependants (P-13). | Controller | 105 |
| `popupType` N | `popup-type` | `dialog`, `menu`, `listbox`, `tree`, `grid` | unset | Maps `OverlayTriggerProps.type`. `menu` writes `aria-haspopup="true"` on the trigger, `listbox` writes `aria-haspopup="listbox"`, the others write nothing, exactly as `useOverlayTrigger` does. | Controller writes trigger `aria-haspopup` | 105 |

Validation. A direct `attachPopover()` or `update()` with an invalid value throws `TypeError` naming the option, and an invalid `update()` leaves state unchanged (the machine rejects before commit). Invalid means: a string outside its enumeration; a non-finite number; `containerPadding` or `arrowBoundaryOffset` below 0; `maxHeight` ≤ 0; a function-typed option that is not a function; a `restoreFocus` of any other type; `side`, `align` or `placement` given with the wrong type. Through the element, an out-of-range enumerated or numeric attribute is ignored (treated as absent); an invalid property on `.options` throws from the setter and leaves the previous snapshot in force.

#### 3.1.1 Placement vocabulary

`Placement` is the 22-value string union from `react-aria/Placement`: `bottom`, `bottom left`, `bottom right`, `bottom start`, `bottom end`, `top`, `top left`, `top right`, `top start`, `top end`, `left`, `left top`, `left bottom`, `start`, `start top`, `start bottom`, `right`, `right top`, `right bottom`, `end`, `end top`, `end bottom`. `PLACEMENTS` is the readonly array in that order. `resolvePlacement(placement, direction)` is a pure function returning `{ side, align }` in the shared service's vocabulary (`Side` and logical `Align`). `direction` is the computed `direction` of the anchor at the time the popup opens, read with `directionOf` from `navigation.ts`.

| Placement | LTR `side` / `align` | RTL `side` / `align` | Meaning |
| --- | --- | --- | --- |
| `bottom`, `top` | same side, `center` | same | Centred on the anchor |
| `bottom left`, `top left` | `bottom`/`top`, `start` | `bottom`/`top`, `end` | Popup's left edge on the anchor's left edge, physically |
| `bottom right`, `top right` | `end` | `start` | Right edge on right edge, physically |
| `bottom start`, `top start` | `start` | `start` | Inline-start edges align (the service swaps start and end in RTL itself) |
| `bottom end`, `top end` | `end` | `end` | Inline-end edges align |
| `left`, `right` | same side, `center` | same | Physical side, centred |
| `left top`, `right top` | `left`/`right`, `start` | same | Top edges align |
| `left bottom`, `right bottom` | `end` | same | Bottom edges align |
| `start` | `left`, `center` | `right`, `center` | Inline-start side, centred |
| `start top` | `left`, `start` | `right`, `start` | |
| `start bottom` | `left`, `end` | `right`, `end` | |
| `end` | `right`, `center` | `left`, `center` | Inline-end side, centred |
| `end top` | `right`, `start` | `left`, `start` | |
| `end bottom` | `right`, `end` | `left`, `end` | |

Resolution rule for options: if `placement` is defined, `resolvePlacement(placement, dir)`. Otherwise `{ side: side ?? 'bottom', align: align ?? 'start' }`. The legacy default is therefore `bottom start`, whereas the RAC default `placement` is `bottom` (centred). That is a recorded difference (P-02). The direction is sampled when the popup opens and again on `update()`; a direction change while the popup is open takes effect at the next open or `update()` (documented limitation; physical-left and physical-right alignments are the only ones affected).

### 3.2 Source member mapping

Source slice `slices/popover.json`: 68 records, 492 field rows. `PopoverProps` has 107 fields, of which 74 are inherited DOM/global members. Every behavioural member has its own row. Inherited DOM members are enumerated in native groups (G1 to G10). Dispositions: `implement`, `native` (native equivalent), `derived` (a Keel output replaces the input), `integration-deferred`, `appearance-deferred`, `compat-difference` (needs a `P-nn`), `elsewhere` (belongs to another family).

#### Behavioural members of `PopoverProps` and its closure

| Source member | Source behaviour and default | Class | Keel surface | Disposition and rule | Requirements |
| --- | --- | --- | --- | --- | --- |
| `Popover` (component) | Positioned overlay; renders `role=dialog` unless `isNonModal` or a dialog is nested; focuses itself; inert outside when modal; underlay; two `DismissButton`s | behaviour | `ui-popover` + `attachPopover` | implement, with P-05 and P-06 (no automatic role, no automatic focus, no inert/underlay/dismiss buttons) | all |
| `PopoverContext` | React context supplying props from a trigger component | framework-integration | none | integration-deferred. Dependants pass options to `ui-popover` directly. | n/a |
| `PopoverProps.className` | CSS class; default `react-aria-Popover` | appearance | host `class` on the popup | appearance-deferred | n/a |
| `PopoverProps.trigger` | Name of the opening component; `data-trigger`; `SubmenuTrigger` and `PreviewTrigger` change role/focus rules | behaviour | `triggerType` option, `data-ui-trigger` on popup | implement the name projection; the role/focus rules for submenu and preview belong to menu and preview-trigger (elsewhere). `data-ui-trigger` needs C-01. | 108 |
| `PopoverProps.triggerRef` | Anchor element ref; required standalone | behaviour | `trigger` part is the default anchor; `anchor` option overrides | implement | 105 |
| `PopoverProps.isEntering` | Controlled entry-animation flag | behaviour | derived `data-ui-transition="entering"` | derived (not an input; Keel observes real animations, `presence.ts`) | 106 |
| `PopoverProps.isExiting` | Controlled exit-animation flag | behaviour | derived `data-ui-transition="exiting"` | derived | 106 |
| `PopoverProps.shouldSkipAnimation` | No automatic entry or exit animation | behaviour | `skipAnimation` | implement | 106 |
| `PopoverProps.UNSTABLE_portalContainer` (deprecated) | Portal target; default `document.body` | framework-integration | none | native: the top layer replaces portalling and keeps DOM ancestry. Not mapped. See P-12. | 013 |
| `PopoverProps.restoreFocus` | boolean / ref / function; default `true` | behaviour | `restoreFocus` | implement (section 5.3) | 007 |
| `PopoverProps.offset` | Main-axis offset; Popover default 8 | behaviour | `offset` | implement; default is the token (P-01) | 003 |
| `PopoverProps.placement` | `Placement`; default `bottom` | behaviour | `placement` | implement; default alignment difference (P-02) | 003 |
| `PopoverProps.containerPadding` | Padding to the boundary; default 12 | behaviour | `containerPadding` | implement; token default (P-01) | 004 |
| `PopoverProps.crossOffset` | Cross-axis offset; default 0 | behaviour | `crossOffset` | implement | 003 |
| `PopoverProps.shouldFlip` | Flip when there is insufficient room; default true | behaviour | `shouldFlip` | implement; the flip rule is the shared service's (P-11) | 004 |
| `PopoverProps.boundaryElement` | Positioning boundary; default `document.body` | behaviour | `boundaryElement` | implement (needs C-02); default viewport (P-03) | 004 |
| `PopoverProps.arrowRef` | Ref to the arrow element | behaviour | arrow part `[data-ui-part="arrow"]` | implement | 107 |
| `PopoverProps.scrollRef` | Scrollable region within the overlay; default the overlay | behaviour | none | compat-difference P-09. The popup itself is the scroll region; the controller does not keep a custom scroll region's offset stable across repositioning. | n/a |
| `PopoverProps.shouldUpdatePosition` | Automatic position updates; default true | behaviour | `shouldUpdatePosition` | implement (needs C-02) | 005 |
| `PopoverProps.maxHeight` | Max height of the overlay | behaviour | `maxHeight` | implement | 004 |
| `PopoverProps.arrowBoundaryOffset` | Min arrow-edge distance; default 0 | behaviour | `arrowBoundaryOffset` | implement | 004, 107 |
| `PopoverProps.getTargetRect` | Overrides the target rectangle | behaviour | `getTargetRect` | implement (needs C-02) | 006 |
| `PopoverProps.isNonModal` | Outside remains interactive; no dismiss on outside press | behaviour | `nonModal` | implement dismissal semantics; the inert/aria-hidden/scroll-lock half is P-05 | 007, 109 |
| `PopoverProps.isKeyboardDismissDisabled` | Escape does not close; default false | behaviour | `keyboardDismissDisabled` | implement | 007 |
| `PopoverProps.shouldCloseOnInteractOutside` | Filter outside interactions (also focus-out targets) | behaviour | `shouldCloseOnInteractOutside` | implement via managed dismissal (section 5.4) | 007, 110 |
| `PopoverProps.isOpen` | Controlled open | behaviour | `open` | implement as host intent plus `ui-open-request`; browser dismissal is not vetoable (D-018, P-08) | 102 |
| `PopoverProps.defaultOpen` | Uncontrolled initial open | behaviour | `defaultOpen` | implement (legacy option kept) | 001 |
| `PopoverProps.onOpenChange` | Open state changed | behaviour | `ui-open-change` / `onOpenChange` | implement; fires on observed actual visibility | 001 |
| `PopoverProps.onFocusWithin`, `onBlurWithin`, `onFocusWithinChange` | Focus-within notifications | behaviour | native `focusin`/`focusout` on the popup; CSS `:focus-within` | native. Hosts listen on the popup; Keel adds no event. | 007 |
| `PopoverProps.children` | Content, or a render function of `PopoverRenderProps` | framework-integration | child nodes of the popup | integration-deferred; the render-prop values are the projections in section 7 | n/a |
| `PopoverProps.style` | Inline style or function | appearance | host-owned inline style, subject to the restore rule | appearance-deferred; controller geometry is separate (section 5.5) | 009 |
| `PopoverProps.render` | Replace the DOM element | framework-integration | none | integration-deferred | n/a |
| `PopoverProps.slot` | Slot name for context | framework-integration | none | integration-deferred | n/a |
| `PopoverRenderProps.trigger` | Opening component name or `null` | behaviour | `data-ui-trigger` | implement (C-01) | 108 |
| `PopoverRenderProps.placement` | Resolved axis `top/bottom/left/right/center` or `null` | behaviour | `data-ui-placement` on popup and arrow | implement for the four sides; `center` is unreachable in the shared service (P-04) | 003, 108 |
| `PopoverRenderProps.isEntering` | Entering | behaviour | `data-ui-transition="entering"` | implement | 106 |
| `PopoverRenderProps.isExiting` | Exiting | behaviour | `data-ui-transition="exiting"` | implement | 106 |
| `Placement`, `PlacementAxis`, `Axis` | Type unions | behaviour | `Placement`, `PLACEMENTS`, `resolvePlacement` | implement (axis `center`: P-04) | 003 |
| `Modality` (`keyboard`, `pointer`, `virtual`) | Argument of the `restoreFocus` function | behaviour | `Modality` from `modality.ts` | implement via `currentModality`; `null` is passed when the service has no subscriber | 007 |
| `AriaPopoverProps.popoverRef` | The popup ref | behaviour | the `popup` part | implement | n/a |
| `AriaPopoverProps.groupRef` | Group of popovers (submenus) for outside detection | behaviour | none | compat-difference P-15: nesting is by DOM ancestry | 007 |
| `AriaPositionProps.arrowSize` | Arrow cross size, default 0 (omitted from `PopoverProps`; RAC measures the arrow) | behaviour | measured from the arrow element's width | derived | 107 |
| `AriaPositionProps.targetRef`, `overlayRef`, `onClose` | Refs and close callback | framework-integration | parts, `ui-open-request` | integration-deferred / mapped | n/a |
| `PositionProps.isOpen` | Whether the element is rendered | behaviour | none | omitted from `PopoverProps` upstream; actual visibility is native | n/a |
| `OverlayTriggerProps.type` (react-aria) | Overlay type; drives `aria-haspopup` | behaviour | `popupType` | implement | 105 |
| `PortalProviderProps.getContainer`, `UNSAFE_PortalProvider` | Portal target provider | framework-integration | none | native (no portalling), P-12 | n/a |
| `OverlayArrow` (component, no slice record, C-07) | `position:absolute`; `transform: translateX(-50%)` or `translateY(-50%)`; `style[placement]='100%'`; `data-placement`; `aria-hidden="true"` and `role="presentation"` from the position hook; cross-axis `left`/`top` from `arrowOffsetLeft/Top` | behaviour | `[data-ui-part="arrow"]` | implement. Keel measures the arrow and writes its edge offset instead of using `transform` (section 5.5). | 004, 107 |
| `OverlayArrowRenderProps.placement` | Placement axis | behaviour | `data-ui-placement` on the arrow | implement | 107 |
| `OverlayArrowProps` DOM props, `className`, `style`, `render`, `children` | Same classes as the popover's | appearance / integration | host markup | appearance-deferred / integration-deferred | n/a |

#### Inherited DOM and global members (all 74), grouped

| Group | Members | Disposition |
| --- | --- | --- |
| G1 labelling (4) | `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | native, host-owned attributes on the popup. The controller never writes them. (The React adapter renders `aria-label` on both trigger and popup; that stays in the adapter.) |
| G2 global attributes (6) | `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` | native and host-owned, except `suppressHydrationWarning` (React-only, integration-deferred). The controller reads the computed `direction` rather than a `dir` prop. `hidden` and `inert` on the popup are the host's; they are never written. |
| G3 mouse (20) | `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture`, `onMouseDown`, `onMouseDownCapture`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseMoveCapture`, `onMouseOut`, `onMouseOutCapture`, `onMouseOver`, `onMouseOverCapture`, `onMouseUp`, `onMouseUpCapture` | native: `addEventListener` on the popup (a `…Capture` name is the capture-phase listener). No Keel surface. |
| G4 touch (8) | `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart` and their `Capture` forms | native, as G3 |
| G5 pointer (18) | `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` with their `Capture` forms; `onPointerEnter`, `onPointerLeave` | native, as G3 |
| G6 scroll (2) | `onScroll`, `onScrollCapture` | native, as G3 |
| G7 wheel (2) | `onWheel`, `onWheelCapture` | native, as G3 |
| G8 animation (6) | `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration` and `Capture` forms | native, as G3 |
| G9 transition (8) | `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart` and `Capture` forms | native, as G3 |
| G10 (count check) | 4 + 6 + 20 + 8 + 18 + 2 + 2 + 6 + 8 = 74 | The nine groups account for all 74 inherited DOM members. |

#### Slice records that belong to other families (not popover members)

Pulled in by the slice's conservative type closure; each has a named owner and nothing further to implement here: `DialogTrigger`, `DialogTriggerProps` (modal); `MenuTrigger`, `MenuTriggerProps` (both packages), `MenuTriggerAction`, `MenuTriggerType` (menu); `Select`, `SelectProps` (both packages), `SelectRenderProps`, `AriaSelectProps` (select); `ComboBox`, `ComboBoxProps` (both packages), `ComboBoxRenderProps`, `AriaComboBoxProps`, `ComboBoxValidationValue` (combobox); `PreviewTrigger`, `PreviewTriggerProps`, `AriaPreviewTriggerProps` (preview-trigger); `TooltipTriggerProps` (both packages, tooltip); `Filter`, `useFilter` (both packages; autocomplete); `Node`, `Key`, `SelectionMode`, `ValueType`, `ChangeValueType`, `ValidationState`, `ValidationResult` (collection and field services); `FocusableElement`, `FocusableProps`, `FocusableOptions`, `FocusWithinProps`, `KeyboardEvent` (platform types; the focus-within members are G-native above); `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderProps`, `DOMRenderFunction`, `ContextValue`, `RenderProps`, `StyleRenderProps`, `SlotProps` (React rendering types, integration-deferred); `OverlayTriggerProps` (react-stately: `isOpen`, `defaultOpen`, `onOpenChange`, mapped above).

### 3.3 Commands, events and readouts

| Surface | Contract |
| --- | --- |
| `show(invoker?)` | Handle and element. Requests that the popup open. The argument is accepted for the shared `Visibility` shape and ignored. Uncontrolled: acts directly, no `ui-open-request`. Controlled: emits `ui-open-request` with reason `command` and changes nothing until the host accepts. Rejected while `disabled`, while not attached, and when the anchor is unusable. |
| `hide()` | Mirror of `show()`. |
| `update(options)` | Complete snapshot; never emits `ui-open-request`; emits `ui-open-change` only if actual visibility changes as a result (for example `disabled` closing an open popup, or a controlled `open` change). |
| `refresh()` | Reconciles ordinary DOM changes: re-asserts owned attributes (a changed popup `id` updates `aria-controls` and `popovertarget`), re-samples native visibility, repositions if open. Emits nothing unless visibility actually changed. |
| `destroy()` | Idempotent. Closes an open popup silently (no `ui-open-change`), restores owned writes (section 5.6). |
| `ui-open-request` | Cancelable, bubbles, composed, dispatched from the root. `detail: { value: boolean, reason: OpenReason, originalEvent?: Event }`. `OpenReason` is `trigger`, `command`, `escape`, `outside-press`, `focus-out`, `native` (C-09). `native` means something other than this controller asked the platform to open the popup (another `popovertarget` button, a script calling `showPopover()`); `originalEvent` is then the `beforetoggle` event. `escape`, `outside-press` and `focus-out` are emitted only for controller-managed dismissal (section 5.4); native dismissal in the default mode is observed, not requested. |
| `ui-open-change` | Non-cancelable, bubbles, composed. `detail: { open: boolean }`. Emitted once per actual visibility transition, after native state has been observed and after owned projections (`aria-expanded`, `data-ui-state`, geometry on open, focus restoration on close) are in place. Not emitted for a coalesced native `toggle` that leaves visibility unchanged, nor on destroy or disconnect. |
| Event order for a user opening | `ui-open-request {value:true, reason:'trigger'}` then native open, then `ui-open-change {open:true}`. A cancelled request produces neither of the later two. |
| Readouts | The popup's `:popover-open` is the authority. Public projections are in section 7. No `open` property or attribute is added. |

The `ui-open-request` and `ui-open-change` names already exist in `UI_EVENTS`; no new event name is proposed.

## 4. Value channels

Open intent and actual visibility are separate channels. Nothing else in this family has a value channel: there is no form submission, no reset behaviour and no validity (the trigger is a plain button; it should have `type="button"`).

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Open intent | `open: boolean`, defined at first attachment. Fixed for the attachment. | `defaultOpen` (attribute `default-open`), applied once per attachment | `ui-open-request` (cancelable). Uncontrolled: not cancelling it proceeds. Controlled: the controller changes nothing and waits. | Controlled: the host assigns `.options` or calls `update()` with a changed `open`. The controller then shows or hides. A changed `open` is the only acceptance; there is no timeout, and a host that does nothing leaves the popup as it is. | A new attachment (reconnect, structure change) re-applies `defaultOpen` and clears any pending request. No form reset participates. | none |
| Actual visibility | not settable | The popup's `:popover-open`, observed on `toggle` and sampled after every controller command | none (observed, never requested) | `ui-open-change {open}` after observation | cleared by destroy | none |
| Disabled | `disabled` | `false` | none | n/a | n/a | none. The trigger's own `disabled` attribute never submits anything. |
| Presence phase | derived | `idle` | none | derived from native visibility and running animations | cleared on close or destroy | none |

Rules that make the two open channels coexist (shared-rules section 8):

1. **Intent is edge-triggered.** The controller compares each snapshot's `open` with the previous snapshot's. A changed value is a new intent; an unchanged value is not. Therefore stale host intent never reopens a dismissed popup: if the browser closes the popup (Escape, outside press) while the host's `open` is still `true`, a later `update()` that still says `true` does nothing.
2. **The host re-opens by making its intent change.** After browser dismissal the host is expected to move `open` to `false` in response to `ui-open-change`, and later to `true` to reopen. A host that never moves it can still reopen the popup with the trigger: a trigger press whose requested value already equals the host's intent is not sent as a request; it proceeds directly, so the popup cannot become unreachable.
3. **Requests are sent only when the requested value differs from the intent**, and only for controlled mode. Uncontrolled mode always sends the request first.
4. **A request is single-shot.** At most one request is pending. A newer request replaces it; any `update()`, any observed visibility change, and destroy clear it. A changed `open` equal to the pending value is acceptance; a changed `open` that differs is a refusal.
5. **Browser dismissal is not vetoable in the default dismissal mode** (D-018, P-08). The controller reports the actual change and expects the host to follow it. Managed dismissal (section 5.4) routes Escape, outside press and focus-out through `ui-open-request`, so a controlled host can refuse them.
6. **Opening is always vetoable.** A cancelable `beforetoggle` handler vetoes any open that a controlled host has not accepted, and any uncontrolled open whose request was cancelled, regardless of which party tried to open (the trigger, another `popovertarget` button, a script).

## 5. DOM ownership and semantics

### 5.1 Ownership table

"Restore rule" is the shared conditional restore: on destroy (or, for geometry, on close) the controller reinstates the original value only if the current value still equals its last write; a later host write is kept.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root (`ui-popover` or the attach root) | Content, `class`, `id`, and the element's attributes (`disabled`, `default-open`, and the other attribute options) | `data-ui-root="popover"`; `data-ui-state` (tokens `disabled`, `open`); on the element only, `data-ui-ready` (written by `UiElement`) | none | Removed or restored on destroy |
| Trigger | Content, `type`, `id`, `class`, labelling, `popovertargetaction` (honoured, section 5.2) | `aria-expanded`, `aria-controls`, `popovertarget` (when `triggerAction` is `toggle`), `disabled`, `aria-haspopup` (when `popupType` is `menu` or `listbox`) | Native button activation, native `disabled` | Conditional restore of every one. `disabled` and `aria-controls` keep their legacy behaviour (always written). |
| Popup | Content, `id`, `class`, labelling attributes, `hidden`/`inert`, `tabindex` (unless `initialFocus` is `popup`), pre-existing inline `style` | `popover` (`auto` or `manual`, derived in 5.4); `data-ui-placement`; `data-ui-transition`; `data-ui-trigger`; `tabindex="-1"` when `initialFocus` is `popup` and the host set none; the inline geometry in 5.5 | Actual visibility (`:popover-open`), top-layer promotion, native light dismiss and Escape (default dismissal mode), native stacking, native focus restore | Conditional restore. `popover` is restored to its original value or removed. Geometry is restored on close as well as on destroy. |
| Arrow | Content, `id`, `class` | `aria-hidden="true"`, `role="presentation"`, `data-ui-placement`, inline `position`, `top`, `right`, `bottom`, `left` | none | Conditional restore on close and on destroy |
| Elements outside the root | Everything | Nothing. The controller writes no `inert`, `aria-hidden` or scroll lock outside the popup (P-05). | n/a | n/a |

State roles. The popup gets no role from the controller (P-05): a floating panel is not automatically a dialog, menu or listbox. The host supplies `role` and a name (`aria-label`, `aria-labelledby`) on the popup when the content warrants it. The trigger's accessible name is the host's. `aria-expanded` mirrors actual visibility, never intent.

### 5.2 Trigger press

When `triggerAction` is `toggle` the controller writes `popovertarget="<popup id>"` on the trigger and listens for `click` in the capture phase on the trigger. The `popovertarget` attribute exists for one reason the controller cannot supply itself: a trigger with a valid `popovertarget` is exempt from native light dismiss, which is what stops the engine closing the popup at pointer-down and the click handler then reopening it (engine fact 1). The click listener then calls `preventDefault()` on the click so the platform's own popover activation does not also run (no double toggle), and routes the press to the machine as `PRESS`. The press resolves with the trigger's `popovertargetaction`: `toggle` (the default, and the value when the attribute is absent or invalid) flips the state; `show` only opens; `hide` only closes. Pressing the trigger is consumed: the default action of the click is cancelled, so a trigger that is also a `type="submit"` button does not submit its form (P-14).

A disabled trigger (native `disabled`, a disabled `fieldset`, or the `disabled` option) receives no click and so produces no request.

With `triggerAction: "none"` the controller neither writes `popovertarget` nor listens for presses. `show()`, `hide()` and `open` are then the only openers.

### 5.3 Focus

Focus is native wherever the platform is sufficient. The controller adds three things.

**Entry (`initialFocus`).** After the popup is open and positioned, and only if focus is not already inside it (a native `autofocus` descendant has already won), `first` focuses the first element returned by `tabbables(popup)` with `preventScroll`, `popup` focuses the popup itself (writing `tabindex="-1"` when it has no `tabindex`), and `none` does nothing. The default is `none` (P-06): a popover opened with a pointer must not steal focus, and a keyboard user reaches the content with the platform's own Tab order (measured in Chromium and Firefox; see engine fact 8 for WebKit).

**Restoration (`restoreFocus`).** At close, the controller computes `defaultTarget`: the element that was focused when the popup opened if it is still connected and is not `document.body`, otherwise the trigger. Then:

| `restoreFocus` | Result |
| --- | --- |
| `true` (default) | restore to `defaultTarget` |
| `false` | do not restore. Because the platform restores focus on hide by itself, the controller blurs the active element if and only if it is still the element the platform restored (the element focused at open) and focus was inside the popup at close. Focus then rests on `document.body`. |
| an `HTMLElement` | restore to that element |
| a function | called once with `{ modality, defaultTarget }`, where `modality` is `currentModality(document)` (`null` when the service has no subscriber) and `defaultTarget` is as above. A returned element is the target; `true` means `defaultTarget`; `false` or `null` means no restoration, as for `false`. |

Restoration happens only when the closing interaction still owns focus: focus was inside the popup, or on `document.body`, at close, or it sits on the element the platform just restored. This is `restoreFocus(target, surface)` from `overlay.ts` with the extra input in C-04. A target that is disconnected, disabled or inert is not focused and raises no error. An outside press that moved focus to another focusable element keeps that destination. Because Chromium light-dismisses at pointer-up (after the pointer-down that already moved focus) and Firefox and WebKit light-dismiss at pointer-down (before it), the controller snapshots "focus is inside the popup" at `beforetoggle` of the closing change and does not decide from the later `toggle`.

**Dismissal by focus (`closeOnFocusOut`).** When `true`, a `focusout` from inside the popup whose `relatedTarget` is a non-null element outside the popup (nested open popups are inside it by DOM ancestry) is an `ASK(false, "focus-out")`. A `relatedTarget` of `null` (focus lost to the body, a window switch) is ignored. If `shouldCloseOnInteractOutside` is defined it must return `true` for the `relatedTarget`.

### 5.4 Dismissal modes

Two modes, derived from options and fixed per open (changing the derivation on an open popup closes it):

| Mode | Derivation | Native `popover` | Who dismisses |
| --- | --- | --- | --- |
| Native (default) | `nonModal` is false and `shouldCloseOnInteractOutside` is undefined | `auto` | The platform: light dismiss (outside press), Escape through the close watcher, native nested stacking. The controller observes the result. The only veto is Escape (see below), and only when `keyboardDismissDisabled` is true. |
| Managed | `nonModal` is true, or `shouldCloseOnInteractOutside` is defined | `manual` | The controller. A manual popover has no light dismiss and no Escape, so the controller adds Escape, outside press and (optionally) focus-out, each as a cancelable `ui-open-request`. Nothing is dismissed natively, so a controlled host can refuse. |

`nonModal` wins over the predicate: with `nonModal` true, outside presses never dismiss and the predicate is consulted only for focus-out. The document `keydown` listener described next exists only in managed mode or when `keyboardDismissDisabled` is true; in native mode with Escape enabled the controller adds nothing and the platform closes the popup. The controller writes the derived value to the popup's `popover` attribute whenever it differs; the platform hides an open popup when its `popover` attribute changes state, which is why a mode change on an open popup closes it (observed close, `ui-open-change`).

**Escape.** While open, a document `keydown` listener (bubble phase, so a host or nested handler that already called `preventDefault()` has been honoured) handles `Escape` only when `event.defaultPrevented` is false and `event.isComposing` is false (IME composition is never dismissed). The listener ignores the event when an open overlay (`:popover-open` or `dialog[open]`) exists inside this popup: that overlay is innermost and owns the key. Otherwise the press belongs to this popup. If `keyboardDismissDisabled` is true the controller calls `preventDefault()` and does nothing else, which cancels the platform's own dismissal in all three engines and also protects an ancestor native popover from receiving the same key. If it is false, in managed mode the controller calls `preventDefault()` (so an ancestor native popover does not also close) and asks to close with reason `escape`; in native mode it does nothing and the platform closes the popup. A nested child consuming the key with `preventDefault()` therefore leaves the parent open, in either registration order.

**Outside press (managed, not `nonModal`).** Document capture listeners record a `pointerdown` whose target is outside the popup and outside the trigger; the matching `pointerup` completes it. Both ends must be outside. If `shouldCloseOnInteractOutside(element)` is defined it receives the `pointerup` target, and a `false` result ignores the press. The trigger is never "outside" (its own press toggles). Nested popups are inside by DOM ancestry. The result is `ASK(false, "outside-press")`.

**Native outside press and Escape (native mode).** Observed on `toggle`, never requested. In controlled mode the host's intent is now stale (section 4).

**Nesting.** Native mode nests natively. Managed mode nests through the rules above: Escape belongs to the innermost, and an outside press whose target is inside any descendant popup is inside this popup. Closing a parent hides its descendant popups natively and each controller reports its own change once. Closing a child never closes a parent: the child's controller closes only its own popup, and Escape and outside presses are resolved to the innermost popup before any request is made.

### 5.5 Functional geometry (style ownership)

Written only while the popup is open and only through `life.style`, with longhands. Restored on close and on destroy, conditionally.

| Selector (harness `styleOwnership`) | Properties | Writer | Value |
| --- | --- | --- | --- |
| `[data-ui-part="popup"]` | exactly `POSITION_STYLE_PROPERTIES` from `overlay.ts`: `position`, `top`, `right`, `bottom`, `left`, `margin-top`, `margin-right`, `margin-bottom`, `margin-left`, `max-width`, `max-height`, `overflow-x`, `overflow-y` | the shared positioning service | as the service writes them: `position: fixed`, `right` and `bottom` `auto`, margins `0px`, `max-width` and `max-height` in px, `overflow-x`/`overflow-y` `auto`, `left` and `top` rounded px |
| `[data-ui-part="popup"]` | `--ui-trigger-width`, `--ui-trigger-anchor-point` (custom properties) | popover controller, on each placement | Anchor rectangle width as `Npx`; the point on the popup's anchor-facing edge nearest the anchor centre (or the arrow centre when an arrow exists) as `Xpx Ypx`, popup-relative. Maps RAC's `--trigger-width` and `--trigger-anchor-point` (Popover.tsx). Optional, C-13: drop both if the orchestrator does not want them. |
| `[data-ui-part="arrow"]` | `position`, `top`, `right`, `bottom`, `left` | popover controller, on each placement | `position: absolute`. On the cross axis the edge offset in px: `left` for `top`/`bottom` sides, `top` for `left`/`right` sides. On the main axis, for resolved side S, the longhand named S is `100%` (side `bottom` writes `bottom: 100%`, as OverlayArrow's `style[placement] = '100%'`). The other two longhands are removed (written `null`). No `transform` is written. |

Arrow cross offset. Let `A` be the anchor rectangle used for placement, `P` the popup rectangle after the service has written `left` and `top`, `w` the arrow's measured width (RAC's `arrowSize`), `b` = `arrowBoundaryOffset`. For top/bottom sides: `centre = A.left + A.width/2 − P.left`. Clamp `centre` first so the arrow stays within the anchor's span (`A.left − P.left + w/2` to `A.right − P.left − w/2`), then so it stays within the popup (`w/2 + b` to `P.width − w/2 − b`); the arrow's `left` is `centre − w/2` (no `transform`). Left/right sides use `top`, heights and `A.top`. This is `calculatePosition`'s arrow rule without the transform.

Nothing here is appearance. No colour, border, font, transform or transition is written.

### 5.6 Cleanup and restoration

| Event | Effect on owned writes |
| --- | --- |
| Close observed (or anchor lost) | Geometry on popup and arrow restored; `data-ui-placement`, `data-ui-transition` (after presence completes), arrow `aria-hidden`/`role` retained (they are attachment-lifetime writes, not geometry); `data-ui-state` loses `open`; `aria-expanded` becomes `false`. Document listeners of the dismissal scope and the positioning scope are released. |
| Destroy | Everything above plus: popup closed silently (listeners are released before the closing change can notify); `popover`, `tabindex`, trigger attributes, `data-ui-root`, `data-ui-state` restored or removed conditionally; presence wait cancelled; owners stopped; modality subscription released. A later host write to any of these is preserved. |

## 6. State machines

Two flat owners per attachment (`createOwner`), plus the element's own lifecycle machine that `UiElement` already supplies (`detached`, `waiting`, `attaching`, `ready`, `failed`). Owners do not share state; they send each other events through effects.

| Owner | Purpose |
| --- | --- |
| **V** `visibility` | Intent, requests, native observations, dismissal policy, geometry and dismissal lifetimes, focus effects, notifications. One transition authority for everything a popover does. |
| **P** `presence` | The `entering`/`exiting` projection only. V sends it `ENTER` and `EXIT`; it reports nothing back. |
| Element lifecycle | Provided by `base.ts`. Not redefined here. |

Geometry is a child resource of V's `open` state, not an independent lifecycle: it exists exactly while V is `open`, and its two reports (`PLACED`, `ANCHOR_LOST`) are events of V. Dismissal listeners likewise. This is why there is no third machine; a separate geometry machine would only mirror V's state.

### 6.1 Machine V: `visibility`

States: `closed`, `opening`, `open`, `closing`, `destroyed`.

`opening` and `closing` are the short windows in which the controller has asked the platform to change visibility and has not yet sampled the result. A request alone never establishes visibility: the controller calls `showPopover()` or `hidePopover()` and immediately samples `isOpen(popup)`, reporting `OBSERVED`. A `beforetoggle` handler that cancels the show, or a show that throws, returns V to `closed` without any notification.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the complete validated snapshot |
| `controlled` | `options.open !== undefined` at first attachment, then fixed |
| `intent` | last accepted `open` value, or `undefined` when uncontrolled |
| `pending` | `{value, reason}` or `null`: the controlled request awaiting the host |
| `generation` | incremented on every transition into `open`. Guards dismissal events and `READY`. |
| `epoch` | incremented every time geometry starts or restarts. Guards `PLACED` and `ANCHOR_LOST`. |
| `reported` | last visibility published through `ui-open-change`, used to suppress duplicates from coalesced `toggle` events |

DOM references (popup, trigger, anchor, arrow), the element focused at open, the "focus was inside at close" snapshot and the position handle live in the controller closure, not in the context. They are written only by effects.

Events (all carry only plain data):

| Event | Source |
| --- | --- |
| `UPDATE {options}` | attach, `update()`, element `.options`/attribute reconciliation |
| `REFRESH` | `refresh()`, element mutation reconciliation |
| `SHOW {reason}` / `HIDE {reason}` | `show()` / `hide()` (reason `command`), `update()` intent changes (reason `intent`), `defaultOpen` (reason `default-open`) |
| `PRESS {action}` | trigger click, with the trigger's resolved `popovertargetaction` |
| `ESCAPE {generation, event}` | document keydown, managed or native-with-disabled-flag |
| `OUTSIDE {generation, target, event}` | managed outside press |
| `FOCUS_OUT {generation, target, event}` | `focusout` from the popup |
| `NATIVE_BEFORE_OPEN {event}` | popup `beforetoggle`, `newState: "open"` |
| `NATIVE_BEFORE_CLOSE {event}` | popup `beforetoggle`, `newState: "closed"` |
| `OBSERVED {open, source}` | popup `toggle`, post-command sample, or `refresh()` sample. `open` is always `isOpen(popup)`, never the event's `newState`. |
| `COMMIT {value, reason}` | internal: a request was not cancelled, or intent already matched |
| `READY {generation}` | internal: queued after the first placement so the first placement lands before notification |
| `PLACED {epoch, side, anchor, popup}` | positioning service `onPlaced` |
| `ANCHOR_LOST {epoch}` | positioning service `onAnchorLost` |
| `DESTROY` | `destroy()`, element release |

Effects (executed in listed order, each step's effects after the snapshot is committed and projected):

`project` (write `aria-expanded`, `aria-controls`, `popovertarget`, `disabled`, `aria-haspopup`, `popover`, `data-ui-state`, `data-ui-trigger`); `request(value, reason, event)`; `nativeShow` (records the focused element, calls `showPopover()` in try/catch, then samples); `nativeHide` (calls `hidePopover()` in try/catch, then samples); `startDismissal(generation)`; `stopDismissal`; `startGeometry(epoch)`; `stopGeometry` (stops the service and restores popup and arrow geometry); `applyPlacement` (arrow offsets, custom properties, `data-ui-placement` on the arrow); `snapshotFocus` (reads whether focus is inside the popup); `focusEnter`; `focusRestore`; `presence(ENTER/EXIT)`; `notify` (`onOpenChange`/`ui-open-change`, only when visibility differs from `reported`); `veto` (marks the `beforetoggle` for `preventDefault()`); `consume` (marks the keydown for `preventDefault()`); `release` (hide silently, restore, stop owners).

Helpers used in the table:

* **ASK(v, reason)** (the single request routine): if `v` and `disabled` → `rejected('disabled')`. If `v` equals actual visibility → `ignored('already v')`. If `controlled` and `intent !== v` → `pending = {v, reason}`, effect `request`; state unchanged; `accepted`. If `controlled` and `intent === v` → treat as `COMMIT`. If uncontrolled → effect `request`; the effect sends `COMMIT` unless the host cancelled.
* **COMMIT(v)**: from `closed` → `opening` with `nativeShow`; from `open` → `closing` with `nativeHide`.
* **APPLY(options')**: validate (invalid → `rejected('invalid option …')`, state unchanged); control mode differs from `controlled` → `rejected('control mode cannot change during an attachment')`; otherwise set `options`, clear `pending`, and emit `project`. In `open`, additionally: `stopGeometry` + `startGeometry` when any placement option, the anchor or the arrow-affecting options changed (new `epoch`); restart dismissal when a dismissal option changed; `nativeHide('disabled')` when `disabled` became true. If `controlled` and `options'.open !== intent`: set `intent`; a new `true` → `COMMIT(true)` (rejected if `disabled`), a new `false` → `COMMIT(false)`.

Transition table. `*` means "any listed state". Every unlisted state/event pair is `ignored('<event> has no transition in <state>')` by the runtime.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| (attach) | initial `UPDATE` | options valid | `closed` | options, `controlled`, `intent` set | `project`; then `SHOW{default-open}` when uncontrolled with `defaultOpen`, or `COMMIT(true)` when controlled with `open: true` | accepted |
| `closed` | `UPDATE` | valid, same mode | `closed` | APPLY | `project`; new intent `true` and not disabled → `COMMIT(true)` | accepted |
| `closed` | `UPDATE` | mode differs | `closed` | none | none | rejected |
| `closed` | `UPDATE` | invalid | `closed` | none | none | rejected |
| `closed` | `SHOW` | `disabled` | `closed` | none | none | rejected |
| `closed` | `SHOW` | `reason` is `command`, controlled, `intent !== true` | `closed` | `pending` set | `request` | accepted |
| `closed` | `SHOW` | otherwise | `opening` | `pending` cleared | `nativeShow` | accepted |
| `closed` | `HIDE` | any | `closed` | none | none | ignored('already closed') |
| `closed` | `COMMIT` | value `true`, not `disabled` | `opening` | `pending` cleared | `nativeShow` | accepted |
| `closed` | `COMMIT` | value `true`, `disabled` | `closed` | `pending` cleared | none | rejected |
| `closed` | `COMMIT` | value `false` | `closed` | `pending` cleared | none | ignored('already closed') |
| `closed` | `PRESS` | `disabled` and action opens | `closed` | none | none | rejected |
| `closed` | `PRESS` | action `hide` | `closed` | none | none | ignored('trigger action is hide') |
| `closed` | `PRESS` | otherwise | by ASK(true,'trigger') | per ASK | per ASK | per ASK |
| `closed` | `NATIVE_BEFORE_OPEN` | `disabled` | `closed` | none | `veto` | rejected |
| `closed` | `NATIVE_BEFORE_OPEN` | uncontrolled | `closed` | none | `request(true,'native')`; `veto` if cancelled | accepted |
| `closed` | `NATIVE_BEFORE_OPEN` | controlled, `intent !== true` | `closed` | `pending = {true,'native'}` | `request`; `veto` always | rejected (the platform open is refused; the host may accept) |
| `closed` | `NATIVE_BEFORE_OPEN` | controlled, `intent === true` | `closed` | none | none | accepted |
| `closed` | `OBSERVED` | `open` | `open` | `generation + 1`, `pending` cleared | `project`; `startDismissal`; `startGeometry` (new `epoch`); `READY` queued | accepted |
| `closed` | `OBSERVED` | not `open` | `closed` | none | none | ignored('unchanged') |
| `closed` | `READY`, `PLACED`, `ANCHOR_LOST`, `ESCAPE`, `OUTSIDE`, `FOCUS_OUT`, `NATIVE_BEFORE_CLOSE` | stale or not open | `closed` | none | none | ignored('not open') |
| `closed` | `REFRESH` | native popup is open | `closed` | none | `project`; sample, then `OBSERVED` | accepted |
| `closed` | `REFRESH` | native popup is closed | `closed` | none | `project` | accepted |
| `opening` | `OBSERVED` | `open` | `open` | as `closed`+`OBSERVED(open)`, `reported` unchanged until `READY` | as above | accepted |
| `opening` | `OBSERVED` | not `open` | `closed` | `pending` cleared | `project` | accepted (show cancelled by a host `beforetoggle`, or `showPopover()` threw; no notification) |
| `opening` | `NATIVE_BEFORE_OPEN` | self-initiated | `opening` | none | none | accepted |
| `opening` | `UPDATE` | valid | `opening` | APPLY (its `open` and placement effects deferred to the outcome) | `project` | accepted |
| `opening` | `SHOW`, `HIDE`, `PRESS`, `ESCAPE`, `OUTSIDE`, `FOCUS_OUT` | any | `opening` | none | none | ignored('transition in progress') |
| `open` | `READY` | `generation` matches | `open` | none | `focusEnter`; `presence(ENTER)` unless `skipAnimation`; `notify(open)` | accepted |
| `open` | `READY` | stale generation | `open` | none | none | ignored('stale generation') |
| `open` | `PLACED` | `epoch` matches | `open` | none | `applyPlacement` | accepted |
| `open` | `PLACED` | stale | `open` | none | none | ignored('stale epoch') |
| `open` | `ANCHOR_LOST` | `epoch` matches | `closing` | none | `stopGeometry`; `snapshotFocus`; `nativeHide('anchor-lost')` | accepted (never a request) |
| `open` | `ANCHOR_LOST` | stale | `open` | none | none | ignored('stale epoch') |
| `open` | `SHOW` | any | `open` | none | none | ignored('already open') |
| `open` | `COMMIT` | value `true` | `open` | `pending` cleared | none | ignored('already open') |
| `open` | `HIDE` | controlled, `reason` `command`, `intent !== false` | `open` | `pending` set | `request` | accepted |
| `open` | `HIDE` | otherwise | `closing` | `pending` cleared | `snapshotFocus`; `nativeHide` | accepted |
| `open` | `PRESS` | action `show` | `open` | none | none | ignored('trigger action is show') |
| `open` | `PRESS` | otherwise | by ASK(false,'trigger') | per ASK | per ASK | per ASK |
| `open` | `ESCAPE` | generation matches, `keyboardDismissDisabled` | `open` | none | `consume` | accepted |
| `open` | `ESCAPE` | generation matches, managed | by ASK(false,'escape') | per ASK | `consume`; per ASK | per ASK |
| `open` | `ESCAPE` | generation matches, native mode | `open` | none | none (the platform closes it) | ignored('native dismissal handles escape') |
| `open` | `ESCAPE` | stale | `open` | none | none | ignored('stale generation') |
| `open` | `OUTSIDE` | managed, not `nonModal`, predicate true or absent | by ASK(false,'outside-press') | per ASK | per ASK | per ASK |
| `open` | `OUTSIDE` | otherwise | `open` | none | none | ignored('not dismissible by this press') |
| `open` | `FOCUS_OUT` | `closeOnFocusOut`, predicate true or absent | by ASK(false,'focus-out') | per ASK | per ASK | per ASK |
| `open` | `FOCUS_OUT` | otherwise | `open` | none | none | ignored('focus-out dismissal off') |
| `open` | `COMMIT` | value `false` | `closing` | `pending` cleared | `snapshotFocus`; `nativeHide` | accepted |
| `open` | `NATIVE_BEFORE_CLOSE` | any | `open` | none | `snapshotFocus` | accepted |
| `open` | `OBSERVED` | not `open` | `closed` | `pending` cleared | `project`; `stopDismissal`; `stopGeometry`; `presence(EXIT)` unless `skipAnimation`; `focusRestore`; `notify(closed)` | accepted |
| `open` | `OBSERVED` | `open` | `open` | none | none | ignored('unchanged; coalesced toggle') |
| `open` | `UPDATE` | valid, same mode | `open` | APPLY | per APPLY | accepted |
| `open` | `UPDATE` | mode differs or invalid | `open` | none | none | rejected |
| `open` | `REFRESH` | native popup is closed | `open` | none | `project`; sample, then `OBSERVED` | accepted (closed behind our back, for example by removal and restoration of the `popover` attribute) |
| `open` | `REFRESH` | native popup is open | `open` | none | `project`; `update` positioning | accepted |
| `closing` | `OBSERVED` | not `open` | `closed` | `pending` cleared | as `open`+`OBSERVED(closed)` | accepted |
| `closing` | `OBSERVED` | `open` | `open` | none | `project`; `startGeometry` (new `epoch`) if geometry is not running | accepted (the hide failed; the popup is still open) |
| `closing` | `UPDATE` | valid | `closing` | APPLY (deferred effects) | `project` | accepted |
| `closing` | others | any | `closing` | none | none | ignored('transition in progress') |
| `*` (not `destroyed`) | `DESTROY` | any | `destroyed` | none | `release` (stop geometry and dismissal, hide silently, stop P, restore writes, stop V) | accepted |
| `destroyed` | any | any | `destroyed` | none | none | ignored('destroyed') |

Effect ordering and reentrancy.

1. The owner commits the snapshot, runs `project`, then runs the step's other effects in the order listed in each row. A host callback invoked by `request` or `notify` that calls `show()`, `hide()`, `update()` or `destroy()` is queued behind the current step and is processed in order after it.
2. For a user opening: `request` runs inside the step that handles `PRESS`. If the host does not cancel it, the effect sends `COMMIT`; `nativeShow` runs in the next step, `showPopover()` fires `beforetoggle`/`toggle` synchronously or asynchronously as the platform decides, and the sample reports `OBSERVED`. `ui-open-change {open:true}` is emitted only at `READY`, which is queued after `startGeometry` so the first `PLACED` (applied in its own step) has already run. A popup whose anchor is unusable at the first measurement yields `ANCHOR_LOST` before `READY`; `READY` is then stale and neither notification is emitted, because the popup was never usefully open (`reported` is still `false`).
3. For a close: `snapshotFocus` runs before the platform hides the popup (focus is still inside it), so `focusRestore` can decide later.
4. Late `toggle` events from a previous generation are harmless: `OBSERVED` always samples `isOpen(popup)` and compares it with the machine's state; a coalesced event yields `ignored('unchanged; coalesced toggle')`.
5. An asynchronous completion (an animation `finished` promise, an animation frame, a positioning callback) carries a generation or epoch and is dropped when stale. After `DESTROY` the owner is stopped, so late sends are counted by the runtime (`lateCallbacks`) and discarded.

### 6.2 Machine P: `presence`

States: `idle`, `entering`, `exiting`. Context `{op: number}` (monotonic operation id). Effects: `project(phase | null)` (writes or removes `data-ui-transition` through `projectExtension`), `wait(op)` (starts `waitForAnimations(scope, popup, () => send DONE{op})` in a child scope), `cancel` (cancels the current wait). Without a running animation `waitForAnimations` completes in the next microtask, so the attribute is visible for at most one microtask.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `idle` | `ENTER` | not skipping | `entering` | `op + 1` | `project('entering')`; `wait(op)` | accepted |
| `idle` | `EXIT` | not skipping | `exiting` | `op + 1` | `project('exiting')`; `wait(op)` | accepted |
| `idle` | `DONE` | any | `idle` | none | none | ignored('nothing to complete') |
| `entering` | `DONE` | `op` matches | `idle` | none | `project(null)` | accepted |
| `entering` | `DONE` | stale `op` | `entering` | none | none | ignored('stale operation') |
| `entering` | `EXIT` | any | `exiting` | `op + 1` | `cancel`; `project('exiting')`; `wait(op)` | accepted |
| `entering` | `ENTER` | any | `entering` | none | none | ignored('already entering') |
| `exiting` | `DONE` | `op` matches | `idle` | none | `project(null)` | accepted |
| `exiting` | `DONE` | stale `op` | `exiting` | none | none | ignored('stale operation') |
| `exiting` | `ENTER` | any | `entering` | `op + 1` | `cancel`; `project('entering')`; `wait(op)` | accepted |
| `exiting` | `EXIT` | any | `exiting` | none | none | ignored('already exiting') |
| `*` | `SKIP` | `skipAnimation` became true | `idle` | none | `cancel`; `project(null)` | accepted |
| `*` | `DESTROY` | any | stopped | none | `cancel`; `project(null)` | accepted |

The presence phase never feeds back into V: whether the popup is open is whatever the platform says, and the `open` token never waits for an animation. Because the platform hides a popup immediately on `hidePopover()`, an exit animation can only be observed when the host's stylesheet keeps the element rendered (`transition-behavior: allow-discrete` on `display` and `overlay`, as the existing `overlays.css` does). The suite starts real Web Animations from a `beforetoggle` handler to exercise the same path without authored CSS.

### 6.3 Initialisation, option changes, refresh, disconnect and destroy

| Situation | Behaviour |
| --- | --- |
| Initialisation | `attachPopover` validates the snapshot, claims the lifetime (`lifetime(root, 'popover')`), resolves parts, creates owners P then V, subscribes to modality (`observeModality(life, document)`), registers `beforetoggle` and `toggle` on the popup and the trigger `click` capture listener, sends the initial `UPDATE` and then `SHOW` if `defaultOpen` (uncontrolled) or `open` is `true` (controlled; initial intent). |
| Options change | `update()` and `.options` send `UPDATE` with the complete snapshot. Attribute changes recompose the snapshot through `UiElement`. |
| Refresh | `refresh()` sends `REFRESH`. The element sends it after batched subtree mutations when the structure is unchanged. |
| Structure change | `UiElement` destroys and reattaches (new owners; `defaultOpen` applies again). |
| Disconnect | `UiElement` releases: V receives `DESTROY`. The popup is closed silently. Nothing is preserved (`preserve()` returns `{}`); reconnect starts closed and re-applies `defaultOpen`. |
| Destroy | Idempotent. A second call is ignored by the stopped owner. A destroyed handle's methods are inert and cannot affect a later attachment on the same root, because every effect checks that its owner is alive. |
| Adoption | Disconnect releases the old document's resources; connecting in the new document acquires new ones. Modality is subscribed per document. |

### 6.4 Resources

Held per attachment: owners (`machines`), `attachments`, popup `beforetoggle`/`toggle` and trigger `click` listeners, the modality subscription. Held per open generation: dismissal listeners (document `keydown`; managed mode adds document `pointerdown`/`pointerup`; `focusout` on the popup when `closeOnFocusOut`), the positioning scope (a `ResizeObserver`, `scroll`/`resize`/`visualViewport` listeners, a frame while a measurement is pending), the presence wait while a phase is active. All of it returns to the idle baseline when the popup closes; everything returns to zero when the instance is removed (`expectReleased`).

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-popover` | `data-ui-ready` `"true"` or `"false"` | Attached and reconciled, or waiting or invalid | `UiElement` lifecycle machine | none |
| Root | `data-ui-state` tokens `open`, `disabled` (canonical order `disabled open`) | `open`: the popup is actually open. `disabled`: the `disabled` option. Both can never be present together after a step settles (disabling closes). | `open`: `isOpen(popup)` observed through V; `disabled`: V context | `:popover-open` on the popup, `disabled` on the trigger |
| Trigger | `aria-expanded` `"true"`/`"false"` | Actual visibility | V | the semantic attribute is the counterpart |
| Trigger | `aria-controls` = popup id | The relationship (written while attached, as the legacy controller did) | V | |
| Trigger | `aria-haspopup` | `true` for `popupType: "menu"`, `listbox` for `"listbox"`, otherwise untouched | options | |
| Popup | `data-ui-placement` `top`, `bottom`, `left`, `right` | Resolved side after flipping, present only while open | the positioning service (`projectExtension`) | none |
| Popup | `data-ui-transition` `entering`, `exiting` | Presence phase | P | none. Not a state token. |
| Popup | `data-ui-trigger` | `triggerType`, always present while attached (default `popover`) | options | RAC `data-trigger`. Needs C-01. |
| Arrow | `data-ui-placement`, `aria-hidden="true"`, `role="presentation"` | Mirrors the popup's resolved side; presentation-only | V (`applyPlacement`) | RAC `data-placement` on `OverlayArrow` |
| Popup | `--ui-trigger-width`, `--ui-trigger-anchor-point` | See 5.5 (C-13) | V (`applyPlacement`) | RAC `--trigger-width`, `--trigger-anchor-point` |
| Root | `data-ui-activity`, `data-ui-result` | **Not applicable.** No asynchronous operation belongs to this family. They are never written. | n/a | n/a |

The CSS-facing aliases that already existed (`popover`, `:popover-open`, `aria-expanded`, `.ui-popover`) are unchanged. No compatibility alias is created for RAC's `data-placement`, `data-trigger`, `data-entering` or `data-exiting`: Keel's attribute names are the `data-ui-*` forms above.

## 8. Acceptance matrix

One spec file, `tests/browser/popover.spec.js`, plain JavaScript, using `componentFile` and `expectReleased` as `verifyReleased`. Entry `/build/elements/popover.js`, tags `['ui-popover']`, `controlledClock: true` (a placed popup re-measures in animation frames, which the fake clock owns, so a case advances it with `suite.advance(16)` after the scroll, resize or option change it is testing; the synchronous first placement needs no advance). `styleOwnership` is exactly the table in section 5.5. Direct-attachment cases import `/build/behaviours/popover.js` and may call `destroy()`; they are separate from the element cases that rely on disconnection.

Totals: **181 matrix rows, 180 of them browser rows producing 320 named browser cases** once the generated rows are expanded (the `Cases` column is the number of generated cases for a row: every placement and direction, every legacy side and align pair, every key). One row is non-browser evidence (POPOVER-113). Every title begins with its requirement ID, as the conventions require. Per requirement:

| Requirement | Rows | Cases |
| --- | --- | --- |
| POPOVER-001 | 9 | 12 |
| POPOVER-002 | 8 | 8 |
| POPOVER-003 | 7 | 55 |
| POPOVER-004 | 14 | 20 |
| POPOVER-005 | 9 | 9 |
| POPOVER-006 | 6 | 7 |
| POPOVER-007 | 26 | 39 |
| POPOVER-008 | 7 | 7 |
| POPOVER-009 | 7 | 8 |
| POPOVER-010 | 3 | 3 |
| POPOVER-011 | 11 | 19 |
| POPOVER-012 | 8 | 9 |
| POPOVER-013 | 4 | 4 |
| POPOVER-014 | 2 | 2 |
| POPOVER-101 | 5 | 22 |
| POPOVER-102 | 9 | 13 |
| POPOVER-103 | 6 | 9 |
| POPOVER-104 | 6 | 7 |
| POPOVER-105 | 5 | 14 |
| POPOVER-106 | 7 | 8 |
| POPOVER-107 | 5 | 8 |
| POPOVER-108 | 5 | 12 |
| POPOVER-109 | 5 | 9 |
| POPOVER-110 | 3 | 7 |
| POPOVER-111 | 2 | 8 |
| POPOVER-112 | 1 | 1 |
| POPOVER-113 | 1 | 0 |

Brief requirements POPOVER-001 to POPOVER-014 are each expanded above into independently observable cases. New requirements resolved by this contract: **POPOVER-101** legacy migration and compatibility, **102** controlled open intent, **103** cancellation of uncontrolled requests, **104** disabled, **105** trigger relationship and anchor, **106** presence phases, **107** OverlayArrow semantics, **108** public projections, **109** dismissal modes, **110** managed dismissal protocol, **111** option validation, **112** reusable exports, **113** React adapter compatibility (non-browser).

Fixture rules (no authored CSS, per the browser contract):

* Intrinsic geometry only: `<canvas width height>` spacers place an anchor mid-viewport or near an edge; text content changes an anchor's width; a sized `<canvas>` is a custom boundary; `dir="rtl"` is a native attribute.
* A nested scroll container is a parent `ui-popover` whose popup the shared service constrains (`max-height` plus `overflow:auto`) and fills with a tall spacer; the child anchor scrolls with it. No stylesheet is needed.
* Exit animations are real Web Animations started from a `beforetoggle` handler and finished explicitly with `animation.finish()`; the clock does not drive them.
* Tab-order cases use text inputs (engine fact 8). Pointer-focus assertions follow D-017.
* Cases that assert on an engine difference carry a comment and still assert something in every engine.

Known evidence gaps (recorded, not hidden, and not counted as passing): **G-01** pinch zoom and virtual-keyboard visual viewport changes cannot be generated as trusted input in desktop Playwright; the viewport-resize case covers `resize` only. **G-02** touch and pen outside presses need a touch project; the matrix uses mouse. **G-03** assistive-technology behaviour (screen-reader announcement of the popover, effect of absent `aria-hidden` on outside content) is manual evidence only. **G-04** physical Safari pointer-focus behaviour. **G-05** exit animation driven by authored CSS (`allow-discrete`) is represented by Web Animations. **G-06** `POPOVER-004` custom boundary and `POPOVER-006` point/range anchors, and `shouldUpdatePosition`, cannot pass unless C-02 is approved and integrated; if C-02 is declined the capability is a named gap, not a pass.

### Matrix

| Requirement ID | Source or rationale | Setup and input | Observable result | Browser projects | Case title | Cases |
| --- | --- | --- | --- | --- | --- | --- |
| POPOVER-001 | Brief 001; engine fact 1 | Standard `ui-popover`. Count `ui-open-request` and `ui-open-change` on the root. Click the trigger. | Popup `:popover-open`; one request `{value:true, reason:'trigger'}`; one change `{open:true}`; trigger `aria-expanded` `true`; trigger has `popovertarget` equal to the popup id. | chromium, firefox, webkit | POPOVER-001 trigger click opens once with one request and one change | 1 |
| POPOVER-001 | Brief 001; engine fact 1 | Open, then click the trigger again. | Popup closes and stays closed (no pre-close then reopen); requests `[true, false]` with reasons `trigger`; changes `[true, false]`; no third change after settling. | chromium, firefox, webkit | POPOVER-001 second trigger click closes without reopening | 1 |
| POPOVER-001 | Brief 001 | Focus the trigger programmatically; press Enter, then Space (a case for each key). | Each press toggles once with one request and one change. | chromium, firefox, webkit | POPOVER-001 Enter and Space on the trigger each toggle once | 2 |
| POPOVER-001 | Brief 001 (declarative/native and enhanced) | Trigger authored with `popovertarget=<popup id>` and `popovertargetaction=toggle` before attachment. Click twice. | Single toggle per click; request and change counts as above; the attribute value is unchanged by attach and is not removed by destroy. | chromium, firefox, webkit | POPOVER-001 host-authored popovertarget is claimed without a second toggle | 1 |
| POPOVER-001 | Brief 001 | Trigger `popovertargetaction` set to `show`, then `hide`. Click when closed and when open. | `show`: opens when closed, ignored when open. `hide`: closes when open, ignored when closed. One request per effective press. | chromium, firefox, webkit | POPOVER-001 trigger honours popovertargetaction show and hide | 2 |
| POPOVER-001 | Brief 001; ownership of native openers | A second `<button popovertarget=<popup id>>` outside the root. Click it. | Opens once; request `{value:true, reason:'native'}`; one change; closing it with the same button closes once. | chromium, firefox, webkit | POPOVER-001 an external native invoker opens once with reason native | 1 |
| POPOVER-001 | Engine fact 3 | Open popup. In one task call `el.hide(); el.show()`; separately, from closed, `el.show(); el.hide()`. | Open then hide-then-show: stays open, no `ui-open-change`. Closed then show-then-hide: stays closed, no `ui-open-change`. `reported` never diverges from `:popover-open`. | chromium, firefox, webkit | POPOVER-001 coalesced toggle events produce no duplicate notifications | 2 |
| POPOVER-001 | Brief 001; legacy defaultOpen | `default-open` attribute; listener attached before connection (via `suite.mount` initialise). | Opens at attach; exactly one `ui-open-change {open:true}`; no request (initial state is not a user action). | chromium, firefox, webkit | POPOVER-001 defaultOpen opens once and notifies once | 1 |
| POPOVER-001 | Level 2 baseline | Plain `<button popovertarget>` and `<div popover>` in a plain container, no element. | Click toggles natively; no `data-ui-*` attributes appear. Records that the declarative variant needs no JavaScript. | chromium, firefox, webkit | POPOVER-001 declarative native popover works without the controller | 1 |
| POPOVER-002 | Brief 002; engine fact 4 | Open; focus an `<input>` in the popup; press Escape. | Native close; one change `{open:false}`; no `ui-open-request` (native dismissal is observed, not requested); trigger `aria-expanded` `false`; focus returns to the trigger. | chromium, firefox, webkit | POPOVER-002 Escape closes natively and restores focus to the trigger | 1 |
| POPOVER-002 | Brief 002 | Open with focus on the trigger; press Escape. | Closes natively; one change; focus stays on the trigger. | chromium, firefox, webkit | POPOVER-002 Escape closes with focus on the trigger | 1 |
| POPOVER-002 | Brief 002; engine fact 5 | Open; press the pointer on a focusable `<input>` outside the popup. | Closes natively; one change; no request; focus is on the clicked input (not restored to the trigger). | chromium, firefox, webkit | POPOVER-002 outside press closes natively and keeps the focus destination | 1 |
| POPOVER-002 | Brief 002 | Host calls `popup.hidePopover()` directly while open. | One change `{open:false}` after `toggle`; owned projections updated; geometry released. | chromium, firefox, webkit | POPOVER-002 external hidePopover is observed | 1 |
| POPOVER-002 | Brief 002; shared rules section 8 | Controlled `open:true`. Press Escape (native close). Host assigns `.options = {open:true}` again, unchanged. | Change `{open:false}` delivered; popup stays closed after the unchanged assignment; no request, no reopen. | chromium, firefox, webkit | POPOVER-002 stale controlled intent does not reopen a dismissed popup | 1 |
| POPOVER-002 | Brief 002 | As above, then the host sets `open:false`, then `open:true`. | Popup reopens on the `true` edge; one change for each actual transition. | chromium, firefox, webkit | POPOVER-002 host reopens by moving intent false then true | 1 |
| POPOVER-002 | Engine fact 3 | External `hidePopover(); showPopover();` in one task while open. | Coalesced `toggle open>open`: no notification, no geometry restart (`data-ui-placement` unchanged, one observer set). | chromium, firefox, webkit | POPOVER-002 coalesced external hide and show leave state unchanged | 1 |
| POPOVER-002 | Brief 002; engine fact 2 | Host `beforetoggle` listener (registered after the controller's) cancels an external `showPopover()`. | Popup stays closed; no change; machine remains `closed`; later opens still work. | chromium, firefox, webkit | POPOVER-002 a host beforetoggle veto leaves the popup closed | 1 |
| POPOVER-003 | Brief 003; section 3.1.1 | Anchor centred in the viewport by native spacers; open each of the 22 placements, in `dir=ltr` and `dir=rtl` (44 cases). | `data-ui-placement` equals the expected side; the aligned edge or centre matches the table in 3.1.1 within 1 px; gap equals the default offset. | chromium, firefox, webkit | POPOVER-003 placement resolves to the expected side and alignment | 44 |
| POPOVER-003 | Section 3.1.1 | No `placement`, `side` or `align`. | Side `bottom`; inline-start edges aligned (P-02). | chromium, firefox, webkit | POPOVER-003 default placement is bottom start | 1 |
| POPOVER-003 | Section 3.1.1 | `placement:'top'` together with `side:'bottom'` and `align:'end'`. | `placement` wins: side `top`, centred. | chromium, firefox, webkit | POPOVER-003 placement takes precedence over side and align | 1 |
| POPOVER-003 | Brief 003 | `offset` of 0, 20 and -4 (three cases), side `bottom`. | Gap between anchor and popup equals `offset` exactly (±1). | chromium, firefox, webkit | POPOVER-003 offset sets the main-axis gap | 3 |
| POPOVER-003 | Brief 003; C-12 | `crossOffset` 0 and 30, align `start` and `center`, then align `end` with 30 (records the service's sign). | Popup shifts by 30 along the cross axis for `start` and `center`; for `end` the observed sign is asserted and recorded. | chromium, firefox, webkit | POPOVER-003 crossOffset shifts along the cross axis | 3 |
| POPOVER-003 | Brief 003 | `dir=rtl` on the root, legacy `align:'start'` and `'end'`, side `bottom`. | `start` aligns the popup's right edge with the anchor's right edge; `end` aligns left edges. | chromium, firefox, webkit | POPOVER-003 logical alignment follows the anchor direction | 2 |
| POPOVER-003 | Brief 003 | Direction attribute `dir=rtl` set on an ancestor while closed, then open. | Direction is sampled at open: physical `left` alignment resolves against RTL. | chromium, firefox, webkit | POPOVER-003 direction is sampled when the popup opens | 1 |
| POPOVER-004 | Brief 004 | Anchor near the viewport bottom, side `bottom`, content taller than the room below. | Resolved side `top`; popup entirely inside the viewport. | chromium, firefox, webkit | POPOVER-004 flips to the opposite side when it has more room | 1 |
| POPOVER-004 | Brief 004 | Anchor near the bottom but the opposite side has less room. | No flip. | chromium, firefox, webkit | POPOVER-004 does not flip when the opposite side has less room | 1 |
| POPOVER-004 | Brief 004 | `shouldFlip:false`, anchor near the bottom. | Side stays `bottom`; popup shifted or constrained inside the padding. | chromium, firefox, webkit | POPOVER-004 shouldFlip false keeps the requested side | 1 |
| POPOVER-004 | Brief 004 | Sides `left` and `right` with the anchor near the left and right viewport edges. | Flip behaviour mirrors the vertical case. | chromium, firefox, webkit | POPOVER-004 horizontal sides flip at the viewport edge | 2 |
| POPOVER-004 | Brief 004 | Anchor near the right edge, align `start`, wide content. | Popup right edge is at most viewport width minus `containerPadding` (shift on the cross axis). | chromium, firefox, webkit | POPOVER-004 popup shifts to stay inside the cross-axis boundary | 1 |
| POPOVER-004 | Brief 004 | `containerPadding` 24, then default (fallback 8), then 0. | Minimum distance to every viewport edge equals the padding. | chromium, firefox, webkit | POPOVER-004 containerPadding is honoured at every edge | 3 |
| POPOVER-004 | Brief 004 | Content taller than the viewport; content wider than the viewport. | `max-height` and `max-width` equal viewport size minus twice the padding; `overflow-y`/`overflow-x` `auto`; `scrollHeight > clientHeight`. | chromium, firefox, webkit | POPOVER-004 oversized content is constrained and scrollable | 2 |
| POPOVER-004 | Brief 004 | `maxHeight` smaller than the room available. | `max-height` equals the option. | chromium, firefox, webkit | POPOVER-004 maxHeight bounds the popup | 1 |
| POPOVER-004 | Brief 004; C-02 | `boundaryElement` set to a sized native element (a `<canvas width height>`); anchor inside its span. | Popup stays inside the boundary rectangle (plus padding) and flips relative to it. | chromium, firefox, webkit | POPOVER-004 a custom boundary constrains placement | 1 |
| POPOVER-004 | Brief 004 | `containerPadding` larger than half the viewport. | No negative or NaN size; `max-width` and `max-height` are at least 0; popup does not throw. | chromium, firefox, webkit | POPOVER-004 padding larger than the viewport degrades without errors | 1 |
| POPOVER-004 | Brief 004; section 5.5 | Arrow present, side `bottom`, anchor and popup of different widths. | Arrow centre is within 1 px of the anchor centre (clamped inside the popup). | chromium, firefox, webkit | POPOVER-004 arrow is centred on the anchor | 1 |
| POPOVER-004 | Section 5.5 | Narrow anchor at the far edge of a wide popup; `arrowBoundaryOffset` 0 and 12. | Arrow edge distance from the popup edge is at least `arrowBoundaryOffset`. | chromium, firefox, webkit | POPOVER-004 arrow respects arrowBoundaryOffset | 2 |
| POPOVER-004 | Section 5.5 | Left and right sides with an arrow. | Cross offset written as `top`; main-axis longhand is `left: 100%` or `right: 100%`. | chromium, firefox, webkit | POPOVER-004 arrow on horizontal sides uses top | 2 |
| POPOVER-004 | Brief 004 | Both sides short of room. | Side with more room chosen; popup constrained; no overflow beyond the padding. | chromium, firefox, webkit | POPOVER-004 chooses the side with more room when both are short | 1 |
| POPOVER-005 | Brief 005 | Open; change the anchor's size (edit its text). | Popup alignment tracks the new anchor edge within one frame. | chromium, firefox, webkit | POPOVER-005 anchor resize repositions the popup | 1 |
| POPOVER-005 | Brief 005 | Open; scroll the document by 40 px. | Popup stays attached to the anchor. | chromium, firefox, webkit | POPOVER-005 document scroll repositions the popup | 1 |
| POPOVER-005 | Brief 005; fixture rule | Parent `ui-popover` whose positioned popup (service-written `max-height` and `overflow:auto`) holds a tall spacer and a child `ui-popover`; open both; scroll the parent popup. | Child popup follows its anchor. (No authored CSS is needed: the service makes the parent scrollable.) | chromium, firefox, webkit | POPOVER-005 nested scroll container repositions the child popup | 1 |
| POPOVER-005 | Brief 005 | Open; resize the viewport with `page.setViewportSize`. | Popup repositions and stays inside the new viewport. Pinch zoom and the on-screen keyboard are an evidence gap (G-01). | chromium, firefox, webkit | POPOVER-005 viewport resize repositions the popup | 1 |
| POPOVER-005 | Brief 005; stale generation | Open and close; scroll and resize afterwards; observe style mutations on the popup for two frames. | No writes after close; geometry resource counts equal the pre-open baseline. | chromium, firefox, webkit | POPOVER-005 a closed popup receives no position updates | 1 |
| POPOVER-005 | Brief 005; stale generation | Open, close, reopen quickly (two cycles). | Exactly one set of listeners, one observer and at most one pending frame while open. | chromium, firefox, webkit | POPOVER-005 only the current open generation observes geometry | 1 |
| POPOVER-005 | Brief 005 | `shouldUpdatePosition:false`; scroll and resize; then `refresh()`. | Scroll and resize leave the popup; `refresh()` repositions once. | chromium, firefox, webkit | POPOVER-005 shouldUpdatePosition false defers to explicit refresh | 1 |
| POPOVER-005 | Brief 005 | Burst of 20 scroll events inside one frame. | At most one placement write for the frame. | chromium, firefox, webkit | POPOVER-005 repositioning is batched into animation frames | 1 |
| POPOVER-005 | Brief 005 | Change `offset` through `update()` while open. | Popup moves to the new gap in the same task; one observer set remains. | chromium, firefox, webkit | POPOVER-005 placement options change while open | 1 |
| POPOVER-006 | Brief 006 | `getTargetRect` returns `new DOMRect(x, y, 0, 0)` with a point mid-viewport; placement `bottom start`. | Popup left edge at `x`, top at `y + offset` (±1). | chromium, firefox, webkit | POPOVER-006 a point rectangle positions the popup | 1 |
| POPOVER-006 | Brief 006 | Rectangle from `Range.getBoundingClientRect()` over text in a paragraph (no selection is created). | Popup sits below the text range. | chromium, firefox, webkit | POPOVER-006 a text range rectangle positions the popup | 1 |
| POPOVER-006 | Brief 006 | Provider returns `null`, then `undefined`. | Falls back to the anchor's rectangle. | chromium, firefox, webkit | POPOVER-006 a missing rectangle falls back to the anchor | 2 |
| POPOVER-006 | Brief 006 | Provider returns a moving rectangle; scroll the document. | Provider is called with the anchor element on each measurement; popup follows. | chromium, firefox, webkit | POPOVER-006 the provider is re-read on each measurement | 1 |
| POPOVER-006 | Brief 006; C-02 | Zero-sized rectangle with a connected anchor. | Not treated as anchor loss: popup stays open. | chromium, firefox, webkit | POPOVER-006 a zero-sized rectangle is a valid point | 1 |
| POPOVER-006 | Brief 006 | Point anchor open and closed. | Popup, anchor and trigger keep parent and sibling position; `document.body.children` unchanged. | chromium, firefox, webkit | POPOVER-006 custom rectangles move no host DOM | 1 |
| POPOVER-007 | Brief 007; D-017 | Open by pointer and by keyboard with no `initialFocus`. | Focus does not move into the popup. (WebKit pointer: focus stays on the body, per D-017.) | chromium, firefox, webkit | POPOVER-007 opening does not steal focus | 2 |
| POPOVER-007 | Brief 007 | `initialFocus` `none`, `first`, `popup`; popup with two inputs. | `none`: unchanged. `first`: first input. `popup`: the popup, with `tabindex=-1` written if it had none and restored on destroy. | chromium, firefox, webkit | POPOVER-007 initialFocus places focus after opening | 3 |
| POPOVER-007 | Brief 007 | Popup has an `autofocus` input; `initialFocus:'first'` with a different first input. | The `autofocus` element keeps focus (focus already inside). | chromium, firefox, webkit | POPOVER-007 native autofocus is not overridden | 1 |
| POPOVER-007 | Brief 007 | Default `restoreFocus`; element A focused, open, focus input in popup, Escape. | Focus returns to A (the element focused at open), not the trigger. | chromium, firefox, webkit | POPOVER-007 default restoration returns to the element focused at open | 1 |
| POPOVER-007 | Brief 007; D-017 | Open with nothing focused (body), then close from inside. | Focus restored to the trigger. | chromium, firefox, webkit | POPOVER-007 default restoration falls back to the trigger | 1 |
| POPOVER-007 | Brief 007 | `restoreFocus:false`, close from inside. | No restoration; focus rests on `document.body`. | chromium, firefox, webkit | POPOVER-007 restoreFocus false releases focus | 1 |
| POPOVER-007 | Brief 007 | `restoreFocus` an `HTMLElement` elsewhere. | Focus goes to that element. | chromium, firefox, webkit | POPOVER-007 restoreFocus accepts an element | 1 |
| POPOVER-007 | Brief 007 | `restoreFocus` function; keyboard-closed and pointer-closed; returning an element, `true`, `false` and `null`. | Receives `{modality, defaultTarget}`; each return value behaves as in 5.3. | chromium, firefox, webkit | POPOVER-007 restoreFocus function receives modality and default target | 4 |
| POPOVER-007 | Brief 007 | Restore target removed, disabled or inert before close. | No focus move, no error. | chromium, firefox, webkit | POPOVER-007 an unusable restore target is skipped | 3 |
| POPOVER-007 | Brief 007; engine fact 5 | Outside press on a focusable input. | Focus destination preserved. | chromium, firefox, webkit | POPOVER-007 outside press preserves the focus destination | 1 |
| POPOVER-007 | Brief 007 | Outside press on a non-focusable area while focus was inside. | Focus is on the body, then restored to the default target. | chromium, firefox, webkit | POPOVER-007 outside press on blank space restores focus | 1 |
| POPOVER-007 | Brief 007 | `nonModal`; outside press. | Popup stays open; no request. | chromium, firefox, webkit | POPOVER-007 nonModal ignores outside presses | 1 |
| POPOVER-007 | Brief 007 | `nonModal`; focus inside; Escape. | Request `{false, 'escape'}` then close; one change. | chromium, firefox, webkit | POPOVER-007 nonModal still closes on Escape | 1 |
| POPOVER-007 | P-10 | Default `closeOnFocusOut` false; Tab out of the last input. | Popup stays open. (Tab target: an input after the popup, because of engine fact 8.) | chromium, firefox, webkit | POPOVER-007 tabbing out leaves the popup open by default | 1 |
| POPOVER-007 | P-10 | `closeOnFocusOut:true`; Tab out. | Request `{false, 'focus-out'}`; closes. | chromium, firefox, webkit | POPOVER-007 closeOnFocusOut closes when focus moves outside | 1 |
| POPOVER-007 | P-10 | `closeOnFocusOut:true`; focus to body (`blur()`); focus into a nested popup. | Neither closes the parent. | chromium, firefox, webkit | POPOVER-007 closeOnFocusOut ignores body focus and nested popups | 2 |
| POPOVER-007 | Brief 007 | Native parent with a child `ui-popover` inside; open both; Escape twice. | First Escape closes the child only, focus on the child's trigger; second closes the parent. | chromium, firefox, webkit | POPOVER-007 Escape closes nested native popovers innermost first | 1 |
| POPOVER-007 | Brief 007 | Press inside the child popup; press in the parent outside the child. | Parent not closed by the first; child (only) closed by the second. | chromium, firefox, webkit | POPOVER-007 outside presses resolve to the innermost popup | 1 |
| POPOVER-007 | Brief 007 | Managed parent (`nonModal`) with a managed child; Escape. | Child closes; parent stays open (defaultPrevented marker). | chromium, firefox, webkit | POPOVER-007 managed nested popovers close innermost first | 1 |
| POPOVER-007 | Brief 007 | Close the parent while a child is open. | Each controller reports one change; no stale child state. | chromium, firefox, webkit | POPOVER-007 closing a parent closes its child once | 1 |
| POPOVER-007 | Brief 007; section 5.4 | Host listener inside the popup calls `preventDefault()` on Escape; native and managed mode. | Popup stays open. | chromium, firefox, webkit | POPOVER-007 a handled Escape keeps the popup open | 2 |
| POPOVER-007 | Brief 007; engine fact 4 | `keyboardDismissDisabled`; Escape in native and managed mode; then trigger press and outside press. | Escape keeps it open in all engines; trigger and outside press still close. | chromium, firefox, webkit | POPOVER-007 keyboardDismissDisabled keeps Escape from closing | 2 |
| POPOVER-007 | Brief 007; labelled simulation | Synthetic `keydown` Escape with `isComposing:true` in a text input, then a real Escape. | Composition Escape does not dismiss; the real Escape does. The synthetic event is a platform observation, not trusted IME input. | chromium, firefox, webkit | POPOVER-007 IME composition Escape does not dismiss | 1 |
| POPOVER-007 | Brief 007 | `shouldCloseOnInteractOutside` returning false for one element and true for another; also pointer down outside and up inside. | Predicate called with the pointer-up target; false ignores; true closes; not called for presses inside the popup or on the trigger; a split press does not close. | chromium, firefox, webkit | POPOVER-007 shouldCloseOnInteractOutside filters outside presses | 3 |
| POPOVER-007 | Brief 007 | Inputs and a link inside the popup. | Tab moves through the content in native order and links stay reachable. Uses inputs where WebKit would skip buttons (fact 8). | chromium, firefox, webkit | POPOVER-007 ordinary content keeps native tab order | 1 |
| POPOVER-007 | P-05 | Open default and managed popovers. | No `inert`, `aria-hidden` or scroll-lock written outside the popup; `document.body` children unchanged. | chromium, firefox, webkit | POPOVER-007 no host DOM outside the popup is modified | 1 |
| POPOVER-008 | Brief 008 | Remove the trigger (and anchor) from the DOM while open. | Popup closes; one change `{open:false}`; no request; geometry resources return to idle. | chromium, firefox, webkit | POPOVER-008 removing the anchor closes the popup | 1 |
| POPOVER-008 | Brief 008 | `hidden` on the trigger while open. | Anchor measures zero-sized; popup closes at the next measurement. | chromium, firefox, webkit | POPOVER-008 an unrendered anchor closes the popup | 1 |
| POPOVER-008 | Brief 008; fixture rule | Child popover whose anchor scrolls out of its scrolling parent popup. | Child closes when clipped; parent stays open. | chromium, firefox, webkit | POPOVER-008 an anchor clipped by an overflow ancestor closes the popup | 1 |
| POPOVER-008 | Brief 008 | Scroll the document until the anchor leaves the viewport. | Popup closes. | chromium, firefox, webkit | POPOVER-008 an anchor scrolled out of the viewport closes the popup | 1 |
| POPOVER-008 | Brief 008 | `anchor` option element removed while the trigger remains. | Popup closes. | chromium, firefox, webkit | POPOVER-008 removing a custom anchor closes the popup | 1 |
| POPOVER-008 | Brief 008 | Close by anchor loss, then restore the anchor and reopen. | Reopens normally; resource counts equal the first open's. | chromium, firefox, webkit | POPOVER-008 the popup reopens cleanly after anchor loss | 1 |
| POPOVER-008 | Brief 008 | Anchor lost at the very first measurement. | No `ui-open-change {open:true}`; no stuck listeners; state `closed`. | chromium, firefox, webkit | POPOVER-008 an unusable anchor at open never notifies open | 1 |
| POPOVER-009 | Brief 009 | Host sets `popup.style.maxHeight='123px'` before open; open; close. | While open `max-height` is the service's; after close it is `123px`; the `style` attribute otherwise equals its original. | chromium, firefox, webkit | POPOVER-009 close restores a pre-existing host inline style | 1 |
| POPOVER-009 | Brief 009 | While open the host writes `top` and `max-height`; close. | The host's newer values remain; the controller does not remove them. | chromium, firefox, webkit | POPOVER-009 a newer host style write survives close | 1 |
| POPOVER-009 | Brief 009 | Direct attachment: open, then `handle.destroy()`. | Popup hidden, no `ui-open-change`/`onOpenChange`, style and attributes restored. | chromium, firefox, webkit | POPOVER-009 destroy while open closes silently and restores | 1 |
| POPOVER-009 | Brief 009 | Open and close. | `data-ui-placement`, `data-ui-transition`, arrow inline geometry and `--ui-trigger-width` removed from popup and arrow; `data-ui-trigger` remains while attached. | chromium, firefox, webkit | POPOVER-009 close removes placement projections | 1 |
| POPOVER-009 | Brief 009 | Destroy; host rewrites `aria-controls` after attach. | Trigger attributes restored to their originals; the host's later `aria-controls` kept. | chromium, firefox, webkit | POPOVER-009 destroy restores trigger attributes conditionally | 1 |
| POPOVER-009 | Brief 009 | Popup authored with `popover=manual`, and with no `popover` attribute; attach, then destroy. | Original value or absence restored; the host's change after attach preserved. | chromium, firefox, webkit | POPOVER-009 the popover attribute is restored | 2 |
| POPOVER-009 | Brief 009 | Destroy. | `data-ui-root`, `data-ui-state` removed from the root (and `data-ui-ready` handling left to the element). | chromium, firefox, webkit | POPOVER-009 destroy removes root projections | 1 |
| POPOVER-010 | Brief 010 | Open and close with no stylesheet. | Works; the harness style boundary passes. | chromium, firefox, webkit | POPOVER-010 opens and closes in the unstyled harness | 1 |
| POPOVER-010 | Brief 010 | Open at a known anchor rect. | `getComputedStyle(popup).position` is `fixed`; positions compare with real `getBoundingClientRect` values (no stubbed rectangles). | chromium, firefox, webkit | POPOVER-010 geometry is measured from real layout | 1 |
| POPOVER-010 | Brief 010; section 5.5 | While open, list the popup's and arrow's inline style properties. | Every property is in the style ownership table. | chromium, firefox, webkit | POPOVER-010 inline style writes stay inside the ownership table | 1 |
| POPOVER-011 | Brief 011; browser contract | Unregistered reserved tag; set `.options` (`offset`, `open`); register a subclass of the production class. | Properties recovered; honoured at first attachment. | chromium, firefox, webkit | POPOVER-011 properties assigned before upgrade are recovered | 1 |
| POPOVER-011 | Brief 011 | Mount with no popup; add it later; then add the trigger first in another case. | `data-ui-ready` `false` then `true`; no error while parts are late. | chromium, firefox, webkit | POPOVER-011 late required parts attach when complete | 2 |
| POPOVER-011 | Brief 011 | `.options={offset:30}` then `.options={}`. | Second snapshot restores the default offset. | chromium, firefox, webkit | POPOVER-011 options replacement reverts omitted fields | 1 |
| POPOVER-011 | Brief 011 | Set `.options` while connected. | Owned attributes (`disabled`) update synchronously. | chromium, firefox, webkit | POPOVER-011 options reconcile synchronously | 1 |
| POPOVER-011 | Brief 011 | Attribute and property for a number (`offset`), a boolean (`non-modal`) and an enum (`placement`); later attribute change. | Explicit option beats attribute beats default; later attribute change updates that field. | chromium, firefox, webkit | POPOVER-011 attribute and option precedence | 3 |
| POPOVER-011 | Brief 011 | `disabled="false"`; then remove the attribute. | Disabled while present, enabled after removal. | chromium, firefox, webkit | POPOVER-011 boolean attributes use presence semantics | 1 |
| POPOVER-011 | Brief 011; conventions 6 | Missing popup; popup without id; duplicate trigger; duplicate arrow; non-button trigger; then fix the structure. | Missing popup waits silently; others report an error (`consumeBrowserErrors`) and stay `data-ui-ready="false"`; fixing recovers. | chromium, firefox, webkit | POPOVER-011 invalid structure reports an error and recovers | 5 |
| POPOVER-011 | Brief 011 | Open; replace `.options`; reattach the structure; press the trigger. | Exactly one request per press; no duplicates after reconciliation. | chromium, firefox, webkit | POPOVER-011 reconciliation never duplicates user requests | 1 |
| POPOVER-011 | Section 3.1 | `attachPopover` then `update({open:true})` (uncontrolled); and the reverse. | Rejected; state unchanged; `update` throws `TypeError`. | chromium, firefox, webkit | POPOVER-011 control mode cannot change during an attachment | 2 |
| POPOVER-011 | Conventions 2 | Import `/build/behaviours/popover.js` in a module `Worker` (no DOM). | Imports without error. | chromium, firefox, webkit | POPOVER-011 the behaviour module imports without a DOM | 1 |
| POPOVER-011 | Conventions 2 | Import the element entry again. | Same exported class; `customElements.get('ui-popover')` unchanged; no error. | chromium, firefox, webkit | POPOVER-011 re-importing the element entry is idempotent | 1 |
| POPOVER-012 | Brief 012 | Open; replace the fixture with the same ids; listeners on the old root keep counting. | New instance closed; old events never reach it; harness baseline holds. | chromium, firefox, webkit | POPOVER-012 fixture replacement while open leaves nothing behind | 1 |
| POPOVER-012 | Brief 012 | Move the root (disconnect then reconnect) while open; with and without `default-open`. | Popup closed after reconnect (reopens only with `default-open`); no preserved visibility. | chromium, firefox, webkit | POPOVER-012 reconnect resets visibility | 2 |
| POPOVER-012 | Brief 012 | `attachPopover` twice on one root; then destroy and attach again. | Second attach throws `popover is already attached`; the first handle still works; reattach after destroy works. | chromium, firefox, webkit | POPOVER-012 duplicate direct attachment is rejected | 1 |
| POPOVER-012 | Brief 012 | Keep the old handle, destroy, attach again; call old `show/hide/update/refresh/destroy`. | Old handle is inert; the new attachment is unaffected; `destroy()` twice is safe. | chromium, firefox, webkit | POPOVER-012 an obsolete handle cannot affect a replacement | 1 |
| POPOVER-012 | Brief 012 | Controlled mode, pending request, remove, mount a replacement with the same ids, then the removed element's host handler calls `.options`. | Replacement is not opened; no request delivered to it. | chromium, firefox, webkit | POPOVER-012 a pending request does not transfer to a replacement | 1 |
| POPOVER-012 | Brief 012 | Open, remove the root, advance the clock past any frame, dispatch scroll and resize. | No writes to the detached popup; `lateCallbacks` accounted; resources released. | chromium, firefox, webkit | POPOVER-012 late frames and events after removal are inert | 1 |
| POPOVER-012 | Brief 012 | Remove the root inside a `ui-open-change` handler. | No error; resources released. | chromium, firefox, webkit | POPOVER-012 removal inside a notification is safe | 1 |
| POPOVER-012 | Shared rules 5 | Adopt an open root into a same-origin iframe document. | Old document resources released; no error. | chromium, firefox, webkit | POPOVER-012 adoption into another document releases resources | 1 |
| POPOVER-013 | Brief 013 | Two sibling instances; open A then B. | A closes natively (one change); B open; styles written only to each own popup. | chromium, firefox, webkit | POPOVER-013 two instances are isolated | 1 |
| POPOVER-013 | Brief 013 | Two `nonModal` instances. | Both can be open; each has its own requests. | chromium, firefox, webkit | POPOVER-013 managed instances are independent | 1 |
| POPOVER-013 | Brief 013 | Child `ui-popover` inside the parent popup. | Parent's `part()` queries exclude the child's parts; each trigger's `aria-controls` is its own popup; child has its own `data-ui-root`. | chromium, firefox, webkit | POPOVER-013 a nested instance keeps its own parts | 1 |
| POPOVER-013 | Brief 013 | Destroy A; host writes to B. | B's writes and the host's changes are untouched. | chromium, firefox, webkit | POPOVER-013 destroying one instance leaves the other intact | 1 |
| POPOVER-014 | Brief 014 | Open, move, close three times on one page; read resources before and after each cycle. | Snapshot equals the pre-open baseline every time. | chromium, firefox, webkit | POPOVER-014 repeated open and close returns to the baseline | 1 |
| POPOVER-014 | Brief 014 | Run a fixed list of scenarios forward then reversed in one case, remounting between each. | Each scenario returns resources and document baseline to the recorded values. | chromium, firefox, webkit | POPOVER-014 scenarios in a different order leave the same baseline | 1 |
| POPOVER-101 | Migration (new) | Markup exactly as `react/popover.tsx` renders it (trigger `disabled`, `aria-controls`, `aria-expanded=false`, popup `popover=auto`, `data-ui-root=popover`) wrapped in a `ui-popover`. | Enhances: trigger enabled, open and close work, ids and aria as before. | chromium, firefox, webkit | POPOVER-101 React-rendered markup shape enhances unchanged | 1 |
| POPOVER-101 | Migration (new) | Legacy `side` x `align` (12 combinations) in LTR, and the 6 vertical-side combinations in RTL. | Resolves as `resolvePlacement` for the equivalent `placement`. | chromium, firefox, webkit | POPOVER-101 legacy side and align combinations place as before | 18 |
| POPOVER-101 | Migration (new) | `attachPopover(root, {onOpenChange})`; `show()` then `hide()`; `show(invokerElement)`. | Callback receives a boolean once per transition; the argument is ignored. | chromium, firefox, webkit | POPOVER-101 direct attachment onOpenChange and handle methods keep their contract | 1 |
| POPOVER-101 | Migration (new) | Element `show()`/`hide()` before ready and after. | No-ops before ready; effective after. | chromium, firefox, webkit | POPOVER-101 element show and hide proxy to the handle | 1 |
| POPOVER-101 | Migration (new) | Legacy `value` and `input-value` attributes on `ui-popover`. | Ignored without error. | chromium, firefox, webkit | POPOVER-101 retired attributes are ignored | 1 |
| POPOVER-102 | D-018; shared rules 7 | Controlled `open:false`; press the trigger. | One request `{true,'trigger'}`; popup stays closed (no optimistic change). | chromium, firefox, webkit | POPOVER-102 controlled open waits for the host | 1 |
| POPOVER-102 | Shared rules 7 | Host accepts by assigning `open:true`, later than the event; then another case where it assigns synchronously inside the handler. | Opens once in both; one change. | chromium, firefox, webkit | POPOVER-102 controlled acceptance, delayed and synchronous | 2 |
| POPOVER-102 | Shared rules 7 | Host ignores the request; press again. | Stays closed; a second request is emitted. | chromium, firefox, webkit | POPOVER-102 a refused controlled request leaves the popup closed | 1 |
| POPOVER-102 | Shared rules 7 | Controlled open; press the trigger; host refuses (keeps `true`) / accepts (`false`). | Close request `{false,'trigger'}`; refused keeps it open, accepted closes. | chromium, firefox, webkit | POPOVER-102 controlled close can be refused or accepted | 2 |
| POPOVER-102 | Section 4 | `open:true` at attach, with `defaultOpen` also set. | Opens once; `defaultOpen` ignored. | chromium, firefox, webkit | POPOVER-102 initial controlled intent opens once | 1 |
| POPOVER-102 | Section 4 rule 6 | Controlled `open:false`; external `showPopover()` and external `popovertarget` invoker. | Vetoed (`beforetoggle` prevented); request `{true,'native'}`. | chromium, firefox, webkit | POPOVER-102 controlled intent vetoes an external native open | 2 |
| POPOVER-102 | Section 4 rule 2 | Controlled `open:true`, popup dismissed natively, host intent still `true`; press the trigger. | Opens directly with no request and one change (cannot become unreachable). | chromium, firefox, webkit | POPOVER-102 a trigger press reopens when intent already matches | 1 |
| POPOVER-102 | Section 4 | Request pending, then `update()` that changes an unrelated option. | Request is cleared; no open. | chromium, firefox, webkit | POPOVER-102 any update clears a pending request | 1 |
| POPOVER-102 | Shared rules 7 | `show()` and `hide()` in controlled mode. | Requests with reason `command`; nothing changes until accepted. | chromium, firefox, webkit | POPOVER-102 commands are requests in controlled mode | 2 |
| POPOVER-103 | Shared rules 7 | Uncontrolled; cancel the request when pressing the trigger. | Stays closed; no change; the platform's own toggle is also suppressed. | chromium, firefox, webkit | POPOVER-103 cancelling an open request keeps the popup closed | 1 |
| POPOVER-103 | Shared rules 7 | Open; cancel the close request from the trigger. | Stays open. | chromium, firefox, webkit | POPOVER-103 cancelling a close request keeps the popup open | 1 |
| POPOVER-103 | Shared rules 7 | Cancel the request for an external native opener. | Popup stays closed. | chromium, firefox, webkit | POPOVER-103 cancelling a native opener request vetoes it | 1 |
| POPOVER-103 | Shared rules 7 | Managed mode; cancel the Escape and the outside-press request. | Stays open. | chromium, firefox, webkit | POPOVER-103 cancelling a managed dismissal keeps the popup open | 2 |
| POPOVER-103 | Conventions 4 | Direct attachment `onOpenRequest` returning `false`, `undefined`, `true`. | `false` cancels; the others proceed. | chromium, firefox, webkit | POPOVER-103 the direct callback returns false to cancel | 3 |
| POPOVER-103 | Shared rules 7 | Refuse, then accept the next press. | One request per press either way. | chromium, firefox, webkit | POPOVER-103 one request per eligible action even when refused | 1 |
| POPOVER-104 | Legacy; shared rules 9 | `disabled` on the root. | Trigger has `disabled`; presses and `show()` produce no request and no open; root token `disabled`. | chromium, firefox, webkit | POPOVER-104 disabled blocks opening | 1 |
| POPOVER-104 | Legacy | Disable while open. | Popup closes (observed), one change, token set to `disabled` only. | chromium, firefox, webkit | POPOVER-104 disabling while open closes the popup | 1 |
| POPOVER-104 | Legacy | Disabled; external native invoker and controlled `open:true`. | Both vetoed; no open. | chromium, firefox, webkit | POPOVER-104 disabled vetoes every opener | 2 |
| POPOVER-104 | Legacy | Re-enable. | Trigger `disabled` removed; opens again. | chromium, firefox, webkit | POPOVER-104 re-enabling restores opening | 1 |
| POPOVER-104 | Shared rules 9 | Trigger inside a disabled `fieldset`. | Trigger is `:disabled`; a programmatic click does nothing. | chromium, firefox, webkit | POPOVER-104 a disabled fieldset disables the trigger natively | 1 |
| POPOVER-104 | Section 5.1 | Host toggles the trigger's `disabled` directly. | Reconciled back to the option on refresh (the attribute is controller-owned). | chromium, firefox, webkit | POPOVER-104 the trigger's disabled attribute follows the option | 1 |
| POPOVER-105 | Section 5.1 | Open and close by each path (trigger, Escape, outside press, `hide()`, anchor loss). | `aria-expanded` mirrors actual visibility after each. | chromium, firefox, webkit | POPOVER-105 aria-expanded mirrors actual visibility | 5 |
| POPOVER-105 | Source `useOverlayTrigger` | `popupType` `menu`, `listbox`, `dialog`, `tree`, `grid`, unset. | `true`, `listbox`, then nothing written for the other four. | chromium, firefox, webkit | POPOVER-105 popupType maps aria-haspopup as the source does | 6 |
| POPOVER-105 | P-13 | `triggerAction:'none'` with an `<input>` trigger; `show()`/`hide()`. | No `popovertarget` written, no press handling; commands work; `aria-expanded` still projected. | chromium, firefox, webkit | POPOVER-105 triggerAction none leaves the trigger alone | 1 |
| POPOVER-105 | Section 3.1 | `anchor` set to another element, then `null`, via `update()` while open. | Popup follows the anchor, then returns to the trigger. | chromium, firefox, webkit | POPOVER-105 anchor overrides the trigger for positioning | 1 |
| POPOVER-105 | Section 5.1 | Host changes the popup's `id` after attach. | `aria-controls` and `popovertarget` follow. | chromium, firefox, webkit | POPOVER-105 a changed popup id is reconciled | 1 |
| POPOVER-106 | K24 | A `beforetoggle` handler starts a long Web Animation; open; then `finish()` it. | `data-ui-transition=entering` while running; absent afterwards. | chromium, firefox, webkit | POPOVER-106 entering is projected while animations run | 1 |
| POPOVER-106 | K24 | Same on close. | `exiting` while running, `:popover-open` already false; absent after finish. | chromium, firefox, webkit | POPOVER-106 exiting is projected while animations run | 1 |
| POPOVER-106 | K24 | No animation. | Attribute absent after settling, both directions. | chromium, firefox, webkit | POPOVER-106 no animation leaves no transition attribute | 1 |
| POPOVER-106 | K24 | Close during entering; reopen during exiting; finish the old animation last in each. | Phase follows the newest transition; the old completion is ignored. | chromium, firefox, webkit | POPOVER-106 interrupted phases ignore stale completions | 2 |
| POPOVER-106 | Source shouldSkipAnimation | `skipAnimation` with a running animation. | Never projected. | chromium, firefox, webkit | POPOVER-106 skipAnimation suppresses the phases | 1 |
| POPOVER-106 | K24 | Destroy while exiting. | Attribute removed; wait released; resources zero. | chromium, firefox, webkit | POPOVER-106 destroy during a phase releases the wait | 1 |
| POPOVER-106 | Brief (open independent of presence) | During an exit animation. | Root `open` token already absent; `ui-open-change` already emitted. | chromium, firefox, webkit | POPOVER-106 open does not wait for the exit animation | 1 |
| POPOVER-107 | OverlayArrow source | Arrow present, open. | `aria-hidden=true`, `role=presentation`, `data-ui-placement` equals the popup's; removed attributes restored on destroy. | chromium, firefox, webkit | POPOVER-107 arrow carries presentation semantics and the resolved side | 1 |
| POPOVER-107 | OverlayArrow source | Sides `top`, `bottom`, `left`, `right`. | Main-axis longhand named the side is `100%`; other longhands removed; `position:absolute`. | chromium, firefox, webkit | POPOVER-107 arrow edge follows the resolved side | 4 |
| POPOVER-107 | OverlayArrow source | Anchor so close to an edge that the popup flips. | Arrow mirrors the flipped side. | chromium, firefox, webkit | POPOVER-107 arrow follows a flip | 1 |
| POPOVER-107 | Section 2.1 | No arrow; then arrow added later. | Works without; adding reattaches and positions it. | chromium, firefox, webkit | POPOVER-107 the arrow part is optional and may arrive late | 1 |
| POPOVER-107 | Section 2.1 | Nested instance with its own arrow. | Parent does not claim it. | chromium, firefox, webkit | POPOVER-107 a nested instance's arrow is not the parent's | 1 |
| POPOVER-108 | Section 7 | Open, close, disable. | Root `data-ui-state`: absent, `open`, `disabled`; no `data-ui-activity` or `data-ui-result`. | chromium, firefox, webkit | POPOVER-108 root state tokens follow actual visibility and disabled | 1 |
| POPOVER-108 | Section 7 | Valid then invalid structure. | `data-ui-ready` `true`/`false`. | chromium, firefox, webkit | POPOVER-108 readiness is projected on the element | 1 |
| POPOVER-108 | C-01 | Default and each `triggerType`. | `data-ui-trigger` equals the value, `popover` by default; removed on destroy; unknown value rejected. | chromium, firefox, webkit | POPOVER-108 data-ui-trigger names the opening component | 8 |
| POPOVER-108 | Section 7 | Closed and open. | `data-ui-placement` only while open. | chromium, firefox, webkit | POPOVER-108 data-ui-placement exists only while open | 1 |
| POPOVER-108 | C-13 | Resize the anchor while open. | `--ui-trigger-width` follows its width. | chromium, firefox, webkit | POPOVER-108 trigger width is projected | 1 |
| POPOVER-109 | Section 5.4 | Default; `nonModal`; predicate; both. | `popover` attribute `auto`, `manual`, `manual`, `manual`. | chromium, firefox, webkit | POPOVER-109 the popover mode is derived from the options | 4 |
| POPOVER-109 | Section 5.4 | Open; `update()` changes the derived mode. | Popup closes (observed), one change, attribute updated. | chromium, firefox, webkit | POPOVER-109 changing the dismissal mode closes an open popup | 1 |
| POPOVER-109 | Section 5.1 | Host authored the opposite `popover` value. | Overwritten on attach, original restored on destroy. | chromium, firefox, webkit | POPOVER-109 a host popover attribute is claimed and restored | 1 |
| POPOVER-109 | Section 5.4 | Native mode outside press vs managed outside press. | Native: observed, no request. Managed: request `{false,'outside-press'}`. | chromium, firefox, webkit | POPOVER-109 outside presses are observed natively and requested when managed | 2 |
| POPOVER-109 | Section 5.4 | Managed mode; down outside, up on the trigger; down on trigger. | Trigger presses never count as outside. | chromium, firefox, webkit | POPOVER-109 the trigger is not an outside target | 1 |
| POPOVER-110 | Section 6.1 | Managed mode; Escape, outside press, focus-out. | Each emits exactly one `ui-open-request` with `{value:false, reason, originalEvent}`; `originalEvent` is the DOM event. | chromium, firefox, webkit | POPOVER-110 managed dismissal requests carry reason and original event | 3 |
| POPOVER-110 | Section 4 | Controlled managed mode; refuse each of the three. | Stays open. | chromium, firefox, webkit | POPOVER-110 a controlled host can refuse managed dismissal | 3 |
| POPOVER-110 | Section 6.1 | Anchor lost. | No request; closes. | chromium, firefox, webkit | POPOVER-110 anchor loss is never requested | 1 |
| POPOVER-111 | Section 3.1 | Direct attach and update with each invalid class (enum, non-finite number, negative padding, non-positive maxHeight, wrong function type, bad restoreFocus). | `TypeError` naming the option; `update` leaves state unchanged. | chromium, firefox, webkit | POPOVER-111 invalid options are rejected | 6 |
| POPOVER-111 | Section 3.1 | Element with an out-of-range enum and number attribute. | Ignored; defaults apply. | chromium, firefox, webkit | POPOVER-111 invalid attribute values are ignored | 2 |
| POPOVER-112 | Section 9 | Import the behaviour module; call `resolvePlacement` for all 22 values in both directions; check `PLACEMENTS` and `TRIGGER_TYPES`. | Match the table in 3.1.1. | chromium, firefox, webkit | POPOVER-112 exported placement helpers match the contract | 1 |
| POPOVER-113 | Conventions 1 (bounded React compatibility) | Not a browser case. `npx tsc -p tsconfig.json --noEmit`, plus the existing string-level `src/contracts.spec.ts` assertions on `react/popover.tsx`. | React adapter compiles; `PopoverProps` surface unchanged; rendered markup unchanged. | none (typecheck) | POPOVER-113 React adapter keeps compiling and renders unchanged markup (non-browser evidence) | 0 |

## 9. Assignment boundary

Allowed files (from `assignments-popover.json`):

* `packages/design-system/src/behaviours/popover/` (more files in the directory are allowed)
* `packages/design-system/src/elements/popover.ts`
* `packages/design-system/tests/browser/popover.spec.js`
* `packages/design-system/docs/components/popover.md`
* `packages/design-system/docs/implementation/contracts/popover.md`
* `packages/design-system/docs/implementation/reports/popover.json`
* `packages/design-system/src/react/popover.tsx` (bounded compatibility edit only; no new React API)

Forbidden: everything in `forbiddenSharedPaths` of the assignment, including `src/internal/` (so C-02, C-03, C-04, C-05, C-08 must be integrated by the orchestrator before the matching cases can pass), `src/elements/base.ts`, `tests/browser/support/`, `package.json` files, `src/index.ts`, and the rest of `docs/implementation/`. `src/internal/position.ts` stays untouched for the legacy families that still use it; the new code uses `overlay.ts` only.

React adapter. The adapter keeps rendering the same markup and keeps using `useController(attachPopover, options)`. The only expected edit is narrowing its prop type so the new options do not become new React API: `PopoverProps` extends `Pick<PopoverOptions, 'defaultOpen' | 'disabled' | 'onOpenChange' | 'side' | 'align'>` instead of the whole `PopoverOptions` (C-16). `useController` already refuses owned keys; none of the new option names collide with them. Strict-mode double attach keeps working because attach and destroy are idempotent and symmetric.

Reusable surface for dependants (menu, select, combobox, tooltip, preview-trigger, date pickers). What they may rely on, once the contract is frozen:

| Surface | Contract |
| --- | --- |
| Trigger relationship | Parts `trigger` and `popup`; `aria-expanded`, `aria-controls`, optional `aria-haspopup` (`popupType`); `triggerAction: "none"` for an input or composite that opens through its own logic; `anchor` for a positioning element other than the trigger |
| Placement | `Placement`, `PLACEMENTS`, `resolvePlacement(placement, direction)`, plus `offset`, `crossOffset`, `containerPadding`, `shouldFlip`, `maxHeight`, `boundaryElement`, `getTargetRect`, `shouldUpdatePosition`; resolved side projected as `data-ui-placement` |
| Arrow | Optional `[data-ui-part="arrow"]`, geometry in 5.5 |
| Dismissal | `nonModal`, `shouldCloseOnInteractOutside`, `keyboardDismissDisabled`, `closeOnFocusOut`; native versus managed derivation in 5.4; nested popups by DOM ancestry; closing a child never closes a parent |
| Focus | `initialFocus`, `restoreFocus` with the modality-aware function form |
| Open protocol | `open`/`defaultOpen`, cancelable `ui-open-request` with the `OpenReason` union, non-cancelable `ui-open-change`, `show()`/`hide()`, intent-versus-visibility rules in section 4 |
| Presence | `data-ui-transition`, `skipAnimation` |

Commands (from a worktree root; `ln -s /Users/andy/dev/keel/node_modules node_modules` once):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43231 KEEL_TEST_OUTPUT=test-results/popover npx playwright test -c playwright.config.js tests/browser/popover.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43231 KEEL_TEST_OUTPUT=test-results/popover npx playwright test -c playwright.config.js tests/browser/popover.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/popover src/elements/popover.ts tests/browser/popover.spec.js
```

Evidence outputs: the spec file, `docs/components/popover.md`, `reports/popover.json` in the `templates/worker-report.json` shape, and the passing three-engine run with one Playwright worker. Nothing in this draft depends on a package, a version, or a dependency the repository does not already have.

Blocked or contract-dependent items at dispatch: C-02, C-03, C-04, C-05 and C-08 change orchestrator-owned shared files. Without them the following cases cannot pass and the implementation will report them as gaps, not as passing: custom boundary, point and range anchors, `shouldUpdatePosition`, per-close geometry restoration, custom focus restoration targets after native restoration, and token lengths other than plain pixels.

## 10. Differences and approval

The worker cannot approve any of these. Authority is "proposed" until the orchestrator decides. "Evidence" is what the contract currently relies on.

| ID | Difference or proposal | Old and new, or source and Keel | Why | Authority | Affected cases |
| --- | --- | --- | --- | --- | --- |
| P-01 | Geometry defaults are token-based, not RAC's | Source `offset` 8, `containerPadding` 12. Keel `offset` resolves `--ui-popup-gap` (6 if unset), `containerPadding` resolves `--ui-popup-viewport-padding` (8 if unset) | Brief: preserve existing Keel token defaults as an explicit decision. `docs/contracts.md` "Positioning and CSS". | Existing Keel decision, listed for the ledger | 003, 004 |
| P-02 | Default alignment is `start`, not centred | Keel default is `{bottom, start}`; RAC default `placement` is `bottom` (centred). An explicit `placement:'bottom'` is centred. | Preserves existing public behaviour | Existing Keel behaviour | 003, 101 |
| P-03 | Default boundary is the visual viewport | RAC boundary defaults to `document.body`; Keel uses the visual viewport; `boundaryElement` is available but needs C-02 | The shared service constrains to the visual viewport | Proposed | 004 |
| P-04 | Resolved axis `center` is not produced | `PlacementAxis` includes `center`; the service yields the four sides only | The service has no centre placement | Proposed | 003 |
| P-05 | A modal popover does not make outside content inert | RAC (modal): `ariaHideOutside` with inert, an underlay, scroll lock, two `DismissButton`s, automatic `role="dialog"`. Keel: none of these. Outside content is never written to; `nonModal` changes dismissal only. | Native popover is non-modal; writing `inert` or `aria-hidden` on host DOM outside the popup breaks ownership, and modality belongs to the modal family. A true modal is a `<dialog>` with `showModal()`. | Proposed (shared rules section 8 requires the difference to be recorded) | 007 |
| P-06 | No automatic focus into the popup and no automatic role | RAC focuses the popup itself and gives it `role=dialog`. Keel: `initialFocus` default `none`, no role | Brief: a floating panel does not automatically acquire dialog semantics; a pointer-opened popover must not steal focus | Proposed | 007 |
| P-07 | Scroll behaviour | RAC prevents scrolling for modal popovers and closes a non-modal popover when a scrollable ancestor of the trigger scrolls. Keel repositions on scroll and closes only when the anchor is lost or fully clipped | Existing Keel behaviour and the shared service | Existing Keel behaviour, plus proposed | 005, 008 |
| P-08 | Controlled open is vetoable only for opening and managed dismissal | RAC `isOpen` fully controls visibility. Keel: `open` is intent; native Escape and outside press in the default mode are observed, not requested | D-018 | D-018 (existing) | 002, 102 |
| P-09 | `scrollRef` is not supported | The popup is the scroll region; a custom scroll region's offset is not held steady across repositioning | The service owns the popup's overflow | Proposed | n/a |
| P-10 | `closeOnFocusOut` defaults to `false` | RAC's popover always closes when focus leaves it (`shouldCloseOnBlur: true`). Legacy Keel never did. | Preserves existing behaviour; the option is available | Proposed (C-14 asks the orchestrator to choose the default) | 007 |
| P-11 | Flip and clamp rule is the shared service's | RAC flips when the overlay's size exceeds the space and the flipped side has more; the service flips when the available room is below the needed size and the opposite has more. Results agree in the cases covered, not in every geometry. | One shared positioning service | Proposed | 004 |
| P-12 | No portalling | RAC `UNSTABLE_portalContainer` and `UNSAFE_PortalProvider`; Keel keeps DOM ancestry and top-layer promotion | Shared rules section 8 | Existing Keel decision | 013 |
| P-13 | New trigger-relationship surface | `triggerAction: "none"` and `anchor` let dependants reuse the popover without the trigger toggling | Orchestrator note: later families reuse the trigger relationship | Proposed | 105 |
| P-14 | The trigger press consumes the click | The controller calls `preventDefault()` on the trigger's click so the platform's toggle does not also run; a `type="submit"` trigger does not submit | Avoids the double toggle (engine fact 1) while keeping the light-dismiss exemption that `popovertarget` gives | Proposed | 001, 103 |
| P-15 | Popover groups use DOM ancestry | `groupRef` (submenu group) has no counterpart | Native stacking and the Escape and outside rules in 5.4 cover the use | Proposed | 007, 013 |
| P-16 | Attribute names | RAC `data-placement`, `data-trigger`, `data-entering`, `data-exiting` become Keel `data-ui-placement`, `data-ui-trigger`, `data-ui-transition` | Registered extension vocabulary; no compatibility aliases | Proposed (`data-ui-trigger` needs C-01) | 108 |
| P-17 | `aria-controls` is written while closed | RAC writes it only while open | Preserves the legacy controller | Existing Keel behaviour | 105 |
| P-18 | Arrow geometry writes an edge offset, not a centre plus `transform` | RAC arrow: centre offset with `translateX(-50%)`; Keel measures the arrow and writes the edge, no transform | The harness allows only listed longhands and forbids decorative transforms | Proposed | 004, 107 |

### Changes to the existing Keel popover (migration)

These are observable changes for current consumers. React consumers are unaffected apart from B-1 and B-2.

| ID | Old behaviour | New behaviour | Notes |
| --- | --- | --- | --- |
| B-1 | A second trigger press while open does not close the popup in the engines (light dismiss closes it, then the scripted click handler reopens it). Reproduced with an equivalent scripted handler in Chromium, Firefox and WebKit; the legacy controller itself has not been run in a browser. | A second press closes it, once. | Bug fix; the old handler read visibility after light dismiss had changed it. |
| B-2 | The controller removed `popovertarget` from the trigger. | The controller writes `popovertarget=<popup id>` (when `triggerAction` is `toggle`). | `docs/contracts.md` listed `popovertarget` among owned attributes without stating the direction. Needed for the light-dismiss exemption. |
| B-3 | Trigger `click` was not cancelled. | The controller cancels the click's default action (P-14). | Affects only a `type="submit"` trigger. |
| B-4 | Geometry came from `internal/position.ts` (margin shorthand, `padding-top` probe, `overflow` shorthand, `position-area: none`, unrounded pixels). | Geometry comes from `internal/overlay.ts` (longhands, `overflow-x/y`, integer pixels, no `position-area` write unless C-05 is approved). | Token lengths that are not plain pixels fall back to 6 and 8 unless C-08 is fixed. This could change real themed output: `--ui-popup-gap` is `var(--ui-space-2)` which is `calc(...)` in `theme.css`. |
| B-5 | `ui-popover` observed `disabled`, `value`, `input-value`, `default-open`. | Observes `disabled`, `default-open` and the new attributes; `value` and `input-value` are dropped (they never had an effect). | No behavioural change. |
| B-6 | Disconnect, destroy: popup hidden, no notification. | Same. | Unchanged. |
| B-7 | `ui-popover` had no `data-ui-ready`. | It carries `data-ui-ready` like every enhanced root. | Additive. |
| B-8 | Reconnect and structure change re-applied `default-open` through the attribute read. | Same, now defined: `defaultOpen` applies to every new attachment. | Unchanged in effect. |

No export is removed. `attachPopover`, `PopoverOptions`, `PopoverElement`, `ui-popover`, `show()`, `hide()`, `ui-open-change` and `disabled`/`default-open` keep their meaning.

## 11. Contract issues for the orchestrator

Each needs a decision before freeze. "Proposed interface" is exact so it can be implemented centrally.

### C-01 Register `data-ui-trigger` (new state extension)

`STATE_EXTENSIONS` in `internal/state.ts` has no way to name the opening component. Proposed entry (closed vocabulary, matching the registry's style): `'data-ui-trigger': ['popover', 'menu', 'select', 'combobox', 'dialog', 'date-picker', 'preview']`, owner "popover (written by the family that opens the popup)". `TRIGGER_TYPES` in the behaviour module repeats the list. If declined, `triggerType` and `data-ui-trigger` are dropped and `PopoverRenderProps.trigger` becomes a recorded gap. Affects 108.

### C-02 Positioning service additions (`internal/overlay.ts`)

Needed for `boundaryElement`, `getTargetRect`, `shouldUpdatePosition` and for the controller to learn each placement. Proposed interface (additive; existing callers unaffected):

```ts
export interface Placed {
    /** Resolved side after flipping. */
    readonly side: Side;
    /** The rectangle placed against: the targetRect result, else anchor.getBoundingClientRect(). */
    readonly anchor: DOMRectReadOnly;
    /** The popup's rectangle after left and top were written. */
    readonly popup: DOMRectReadOnly;
}
export interface PlacementOptions {
    // ...existing fields unchanged...
    /** Region the popup must stay inside, intersected with the visual viewport. Default: the visual viewport. */
    readonly boundary?: Element | null;
    /** Replaces anchor.getBoundingClientRect() for placement and for clipping tests. null or undefined: use the anchor's rectangle. A zero-sized rectangle is a valid point anchor and is not "lost". The anchor must still be connected. */
    readonly targetRect?: (anchor: Element) => DOMRectReadOnly | null | undefined;
    /** false: place at start and on update(); ignore scroll, resize, observer and visual viewport triggers. Default true. */
    readonly autoUpdate?: boolean;
    /** Called after each successful placement, after the styles are written, in the measuring frame (and once synchronously at start). */
    readonly onPlaced?: (placed: Placed) => void;
}
```

My controller maps `boundaryElement` to `boundary`, `getTargetRect` to `targetRect`, `shouldUpdatePosition` to `autoUpdate`, and uses `onPlaced` to drive arrow geometry and custom properties. If declined, those three options become named gaps (G-06) and the arrow and `--ui-trigger-*` effects need another feed.

### C-03 Per-close restoration (`internal/controller.ts`)

`life.style` and `life.attr` restore only when the whole lifetime is destroyed, so the service's inline geometry would stay on a closed popup until destroy, which fails POPOVER-009. Proposed `LifetimeControls` additions:

```ts
/** Restore now, conditionally, the listed style properties on el (all properties previously written on el when omitted) and forget them. Each property: if its current value still equals the last write, reinstate the original value and priority (or remove it); otherwise leave the host's newer value. Removes an empty style attribute. */
restoreStyles: (el: HTMLElement | SVGElement, properties?: readonly string[]) => void;
/** The same rule for attributes. */
restoreAttrs: (el: Element, names?: readonly string[]) => void;
```

The controller calls `restoreStyles(popup, POSITION_STYLE_PROPERTIES)`, `restoreStyles(arrow, …)` and `restoreAttrs(popup, ['data-ui-placement'])` when geometry stops.

### C-04 Focus restoration after native restoration (`internal/overlay.ts`)

The platform restores focus on hide before any `toggle` handler runs (engine fact 6), so `restoreFocus(target, surface)` sees focus on the previous element, concludes the surface no longer owns focus, and refuses a custom target. Proposed signature: `restoreFocus(target, surface, alsoOwned?: Element | null): boolean`, where an `active` element equal to `alsoOwned` counts as still owned in addition to the existing rule (null, body, inside `surface`). The controller passes `alsoOwned` only when it snapshotted focus inside the popup at `beforetoggle`. Without it the `restoreFocus` element and function forms cannot override the platform.

### C-05 Neutralise host `position-area` (`internal/overlay.ts`)

The legacy `position.ts` wrote `position-area: none`; `overlay.ts` does not, and `overlays.css` sets `position-area: block-end` and `margin` under `@supports`. Inline longhand margins win, and without an anchor `position-area` has no effect, but a host that sets `position-anchor` could be placed by the browser instead. Proposal: add `'position-area'` to `POSITION_STYLE_PROPERTIES` and write `none` while positioned. Low risk; the harness allowlist follows the constant.

### C-06 Capability IDs `K07` and `K28`

The assignment lists them; no file in the repository defines them (`conventions.md` names K02, K04, K05, K06, K08, K09, K12 to K17, K19, K20, K21, K24, K29 only). I covered K04, K14, K15, K16, K24 and K29. I cannot tell whether K07 and K28 add a requirement I have not met. Please state them.

### C-07 Source evidence outside the slice

`OverlayArrow` has no record in `slices/popover.json`, and dismissal, focus and arrow behaviour are in hook sources, not declarations. I used the seven pinned files in section 1. Please confirm that is acceptable, or add them to the slice.

### C-08 Token length resolution (`internal/overlay.ts`)

`cssNumber()` accepts only values matching `/^-?[\d.]+(px)?$/`. Custom properties are not resolved to pixels by `getComputedStyle`, so `--ui-popup-gap: var(--ui-space-2)` (which is `calc(var(--ui-space-unit) * 2)` in `theme.css`) is returned as text and silently replaced by the fallback 6. Legacy `position.ts` resolved arbitrary lengths by reading a computed margin. This is an unrequested behaviour change for every themed consumer. Proposed fix: resolve the length through a probe (write the custom property into a registered length property on the popup, such as `margin-top`, read the computed pixel value and restore it) or register the two properties with `@property`. The unstyled suite cannot observe this (the fallback is always used there), so I will not be able to test it without authored CSS, and I recommend the orchestrator covers it in the integrated tree.

### C-09 `ui-open-request` reasons

The event name exists; the family-level `reason` union proposed here is `trigger`, `command`, `escape`, `outside-press`, `focus-out`, `native`. `intent` and `anchor-lost` and `disabled` close the popup without a request. Please confirm the union, or supply a registry-wide one for menu, select and combobox.

### C-10 Where the placement vocabulary lives

I export `Placement`, `PLACEMENTS` and `resolvePlacement` from the popover behaviour module because menu, select, combobox, tooltip and date pickers depend on popover. If you prefer them in `overlay.ts` (so tooltip, which has no popover dependency, can share them), the function and the table in 3.1.1 move there unchanged.

### C-11 Trigger element types

`popovertarget` is honoured only on `<button>` and `<input type="button|submit|reset|image">`. With `triggerAction: "toggle"` anything else is invalid structure. Dependants with other triggers use `triggerAction: "none"`. Confirm.

### C-12 `crossOffset` sign for `end` alignment

In `overlay.ts` the `end` branch subtracts `crossOffset` (`x = a.right - b.width - cross`), so a positive value moves an end-aligned popup the opposite way to a start-aligned one; RAC adds it uniformly. Proposed service change: `x = a.right - b.width + cross`, `y = a.bottom - b.height + cross`. Until then the contract tests the observed sign for `end` and records it (POPOVER-003).

### C-13 Custom properties `--ui-trigger-width` and `--ui-trigger-anchor-point`

Source Popover writes `--trigger-width` and `--trigger-anchor-point` and the audit calls them public. Writing them is functional geometry and needs a style ownership entry (section 5.5), plus C-02's `onPlaced`. Approve both, one, or neither; neither removes the 5.5 row and the related cases (POPOVER-108 width, POPOVER-009 removal of the properties).

### C-14 Default for `closeOnFocusOut`

RAC closes a popover when focus leaves it; legacy Keel does not. I defaulted to `false` (P-10). Choose `false` (preserve) or `true` (source parity, a behaviour change).

### C-15 Notification timing

`ui-open-change {open:true}` is emitted after the first placement (`READY`), so a host listener sees a positioned popup, and is not emitted at all if the anchor is unusable at the first measurement. The platform's own `toggle` still fires. Confirm that is acceptable for a family that promises to mirror actual visibility.

### C-16 React adapter edit

Narrow `PopoverProps` to the five legacy options so the new options do not leak into React types. No other change planned.

### C-17 Trigger press design

The controller both writes `popovertarget` (for the light-dismiss exemption) and cancels the click default (so the platform does not also toggle). The alternative, observing the native toggle and vetoing only `beforetoggle` for opening, makes closing by the trigger unvetoable in controlled and cancelable-request flows. Confirm the chosen design; it is P-14 and B-1 to B-3.

### C-18 Escape ownership in native mode

With `keyboardDismissDisabled` the controller consumes Escape at the document (bubble phase) while the popup is open and no inner overlay exists. That also protects an ancestor native popover from receiving the same key. Confirm this scope; the alternative, a listener on the popup only, would not catch an Escape pressed while focus sits on the trigger.

### Not issues

Engine behaviour that the draft relies on is recorded as measured facts in section 1 and will be asserted in the three engines by the cases that depend on it. If any engine disagrees during implementation, I will return the exact case and observation rather than weaken a requirement.

## 12. Status

Draft for review. `contract-ready` is not set. After the orchestrator resolves C-01 to C-18 and the differences in section 10, I will implement against the frozen text and produce the spec, the documentation and the report.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 039dae5. These amendments override anything above that conflicts with them.

- **A-1 (C-01).** `data-ui-trigger` is registered with the proposed closed vocabulary (decision D-033).
- **A-2 (C-02, C-03, C-04, C-05, C-08, C-12).** Implemented centrally in commit 039dae5 (decisions D-031, D-032), with exactly the proposed interfaces: `boundary`, `targetRect`, `autoUpdate`, `onPlaced`/`Placed`; `life.restoreStyles` and `life.restoreAttrs`; `restoreFocus(target, surface, alsoOwned)`; `position-area` in `POSITION_STYLE_PROPERTIES`; themed length resolution; uniform `crossOffset`. `Positioning.stop()` now restores the popup's position geometry and `data-ui-placement` itself; call `restoreStyles` only for the arrow and custom properties. POPOVER-003 tests the uniform sign.
- **A-3 (C-10).** `Placement`, `PLACEMENTS` and `resolvePlacement` live in `src/internal/overlay.ts` (table as section 3.1.1, proved by FOUNDATION-030). The popover behaviour module re-exports them.
- **A-4 (C-06).** K07 is "Controlled and uncontrolled value channels" and K28 is "DOM upgrade cleanup and reconnection" (`docs/component-kit/reference/capability-catalogue.json`). Your open-intent channel and element lifecycle cases cover them; add any missing case.
- **A-5.** C-07, C-09, C-11, C-13 (both custom properties), C-15, C-16, C-17 and C-18 are accepted as written. Add `scroll` to the C-09 reason union (A-8).
- **A-6 (C-14).** Source parity: `closeOnFocusOut` defaults to `true`. Record it as breaking change B-9 with old/new behaviour and cases.
- **A-7 (P-05 partly rejected).** `nonModal` keeps Keel's existing default (non-modal; recorded compatibility difference), but `nonModal: false` must provide the source's modal behaviour: focus containment within the popup while open (Tab and Shift+Tab wrap), `hideOutside` from `src/internal/overlay.ts` keeping the popup (and its trigger) exposed, and scroll prevention on the document element (`overflow-x`, `overflow-y` longhands, plus `padding-right` scrollbar compensation only when the scrollbar has width), all restored on close. Style ownership adds `html` → `overflow-x`, `overflow-y`, `padding-right` while a modal popover is open. The source's underlay element is host rendering and is not generated. Add cases for each behaviour and its restoration, including nested modal and non-modal popovers.
- **A-8 (P-06 rejected).** Source parity: an open non-modal popover closes when a scroll occurs in an ancestor scroll container of its trigger (or the document), not when the scroll happens inside the popup itself, with reason `scroll` through the managed request path. A modal popover prevents document scrolling instead. Repositioning on resize and visual-viewport changes remains.
- **A-9.** All other P-n and B-n items are recorded as orchestrator-classified compatibility differences or breaking changes, not user-approved deviations.
- **A-10.** `suite.consumeBrowserErrors(pattern)` is async (decision D-026).
- **A-11.** Before implementing: delete your untracked draft of this contract, then `git merge --ff-only components/implementation`.

## Orchestrator correction (revision 2)

- **A-12 (D-064).** `TRIGGER_TYPES` (and the `data-ui-trigger` vocabulary) gains `tooltip`, appended last so existing values keep their order. Tooltip reuses the popover's trigger relationship with `triggerType: "tooltip"`. POPOVER-112 now expects `["popover", "menu", "select", "combobox", "dialog", "date-picker", "preview", "tooltip"]`. No other popover behaviour changes.
