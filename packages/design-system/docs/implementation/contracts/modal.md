# Modal contract

Status: **DRAFT, revision 0. Not frozen.** Written by the modal worker for orchestrator review under D-021. Nothing here is approved until the orchestrator freezes it. Every proposal that changes a behavioural guarantee, adds or alters a shared-service interface, or removes a source capability is labelled `P-nn` (proposed difference), `B-nn` (breaking change to existing Keel code) or `C-nn` (contract issue), and collected in sections 10 and 11. The worker cannot approve its own omissions.

Three things need an orchestrator decision before anything else can be built, because the dialog cannot meet its brief without them: **C-01** (a shared, reference-counted scroll-prevention service; two families will otherwise write `html` styles independently and undo each other), **C-02** (where the "topmost open modal" registry lives) and **C-03** (a `keepVisible` companion to `hideOutside`, so a child modal inserted while its parent is open is not hidden by the parent). The remaining issues have a recommended default in the draft.

## 1. Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `modal` |
| Public name | Modal (the Keel dialog) |
| Tag | `ui-dialog` (unchanged; decision D-013) |
| Owned parts | `DialogTrigger` (the optional `trigger` part and `trigger` option), `ModalOverlay` and `Modal` (both collapsed into the one native `<dialog>`; its `::backdrop` is the overlay), `Dialog` (the dialog's semantics: role, title, description, close) |
| Contract revision | 0 (draft). Hash: not yet computed (`assignments-modal.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (verified against the working tree) |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (verified) |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (verified) |
| Brief | `docs/component-kit/components/modal.md`, sha256 `afc0dfa23d712561983f8b4b10d1a8a33a0bd81dce94320ef24b3156ae1cb7da` (verified) |
| Keel base commit | `fb38710dc443f878d2d40fdfee2d4f770e04b487` (worktree `HEAD` verified), branch `comp/modal`, integration branch `components/implementation` |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `Dialog`, `DialogContext`, `DialogProps`, `DialogRenderProps`, `DialogTrigger`, `DialogTriggerProps`, `Modal`, `ModalContext`, `ModalOverlay`, `ModalOverlayProps`, `ModalRenderProps`, `OverlayTriggerStateContext`, and the closure listed in section 3.2 (slice `slices/modal.json`: 39 records) |
| Source links | [Modal.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Modal.tsx), [Dialog.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Dialog.tsx), [useModalOverlay.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useModalOverlay.ts), [useOverlay.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useOverlay.ts), [useDialog.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/dialog/useDialog.ts), [useOverlayTrigger.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useOverlayTrigger.ts) |
| Audit section | `reference/react-aria-audit.md` "### Dialog and Modal" |
| Dependencies | None (assignment `dependencies: []`). Shared services consumed through their public interfaces: `controller.ts`, `machine.ts`, `scope.ts`, `events.ts`, `state.ts`, `overlay.ts` (K14 `isOpen`, `tabbables`, `restoreFocus`, `hideOutside`; K16), `presence.ts` (K24; `waitForAnimations` is not used as is, see 6.2 and C-07), `modality.ts` (K04), `elements/base.ts`. Capability IDs from the assignment: K04 focus observation and modality, K07 controlled and uncontrolled value channels, K12 field naming and descriptions, K14 popup visibility, dismissal and stacking, K16 focus containment, entry and restoration, K24 presence, K28 DOM upgrade, cleanup and reconnection, K29 public state projection (`reference/capability-catalogue.json`). |
| Implementation level | Level 3, native enhancement: one native modal `<dialog>` plus a bounded controller. The platform owns modality, the top layer, inertness of the rest of the document and actual visibility. The controller owns requests, dismissal policy, initial focus, restoration, the optional trigger relationship, naming fallbacks, modality side effects (scroll prevention, outside hiding) and the optional presence lifecycle. There is **no level-2 declarative variant**: a modal dialog cannot be opened without script (`commandfor` is not baseline), so the native baseline is `<dialog>` plus `showModal()`. |

### 1.1 Source evidence note

The slice (`slices/modal.json`) holds declarations only (39 records, 415 field rows). Behaviour is in the hooks. I fetched `Modal.tsx`, `Dialog.tsx`, `useModalOverlay.ts`, `useOverlay.ts`, `useDialog.ts` and `useOverlayTrigger.ts` from the pinned commit and base every behavioural statement about the source on them. Source facts used:

* `Modal` standalone wraps itself in `ModalOverlay`; inside one it only renders the content element. `ModalOverlay` creates the underlay `div` (the backdrop), owns open state through `useOverlayTriggerState` (or the trigger's state), runs entry and exit animation tracking (`useEnterAnimation`, `useExitAnimation`, `onEnter`, `onExit`) and writes `--visual-viewport-width/height` and `--page-width/height`.
* `useModalOverlay` composes `useOverlay` (Escape, outside interaction, topmost-only closing), `usePreventScroll` while open, `useOverlayFocusContain` and `ariaHideOutside` (inert) unless entering (then `keepVisible`).
* `useOverlay` closes only the topmost overlay of a module-level stack. Escape closes through `onHide` unless `isKeyboardDismissDisabled`. Outside interaction needs pointer-down and pointer-up outside and calls `shouldCloseOnInteractOutside` with the event target.
* `useDialog` gives `role` (`dialog` default), `tabIndex=-1`, focuses the dialog itself on mount unless focus is already inside (waiting for `isEntering`), labels it by the `title` slot's id (not when `aria-label` is set) and, for `alertdialog` only, gives `aria-describedby` the `description` slot's id. It deliberately avoids `aria-modal` (a WebKit bug).
* `DialogTrigger` provides `OverlayTriggerStateContext`, presses toggle the state, and labels the dialog by the trigger id as a fallback when there is no title or label. `useOverlayTrigger` writes `aria-expanded`, and `aria-controls` only while open; `aria-haspopup` only for `menu` and `listbox`.

### 1.2 Engine facts measured for this draft

I ran throwaway probes (not in the repository) in Playwright 1.65.1 Chromium, Firefox and WebKit against a plain document. All three engines agreed on every item, and the contract depends on them. The spec asserts each in all three engines.

* **N-1.** `HTMLDialogElement` fires `beforetoggle` (cancelable only for `newState: "open"`; `preventDefault()` stops `showModal()` without throwing), `toggle`, `cancel` and `close`. `close()` clears `open` synchronously and queues the `close` event as a task. Removing the `open` attribute fires `toggle` but no `close`.
* **N-2.** `showModal()` on a dialog that is open non-modally (`show()` or an authored `open` attribute) throws `InvalidStateError`; on a dialog that is already modal it is a no-op. A dialog removed while modal keeps its `open` attribute but stops being modal (`:modal` false) and, if re-inserted, is open non-modally. `close()` works on a detached dialog and clears `open`.
* **N-3.** Closing a parent dialog does **not** close a modal child nested inside it. The child stays `open` and `:modal`, is not rendered (`getClientRects().length === 0`), and the document stays inert: `document.elementFromPoint` over the page's own button returns `<html>`. The controller must close descendants itself (P-12).
* **N-4.** Escape closes one close watcher at a time: with a real click between openings, Escape closes a nested child dialog only, or an open `popover="auto"` inside the dialog only, and a second Escape closes the dialog. Openings made in one script task without user activation are grouped and one Escape closes them together, so nesting cases must open with real clicks.
* **N-5.** `preventDefault()` on the Escape `keydown` (at the document) prevents `cancel` and closing in all three engines. `preventDefault()` on `cancel` works once; a later Escape without intervening user activation delivers a **non-cancelable** `cancel` and the dialog closes (all three engines). A `cancel` handler therefore cannot be the only way to refuse Escape.
* **N-6.** A pointer press on the backdrop targets the dialog element, with coordinates outside its rectangle, for `pointerdown`, `pointerup` and `click`. After a drag from inside to outside, `pointerup` and `click` both target the dialog (common ancestor), so a `click` cannot tell the cases apart; the contract uses `pointerdown`/`pointerup` and the rectangle.
* **N-7.** A wheel gesture over a modal dialog scrolls the page behind it (all three engines).
* **N-8.** Native close restores focus to the element focused before `showModal()` in Chromium and Firefox, and in WebKit after a keyboard or programmatic opening. In WebKit, after a mouse opening (the click did not focus the button, D-017) it does not: the closed dialog's inner element stays `document.activeElement` through the `close` event and then falls to the body. Controller restoration is therefore required, and "owned" must include "focus is on the closed dialog or inside it".
* **N-9.** Where the platform restores focus it does so synchronously inside `close()`: the `open` mutation callback and the `close` event already see the restored element, whereas `beforetoggle` with `newState: "closed"` is dispatched synchronously first, while focus is still inside the dialog (measured in the three engines, for Escape, `close()` and `hide()`). A controller that decides ownership from a later callback cannot tell whether the dialog owned focus at close time unless it snapshots at `beforetoggle` or earlier.
* **N-10.** `closedby="any"` produces native light dismiss in all three engines (`cancel` then `close`). `Tab` from the last control moves to the browser UI (`document.body`) and never to a control outside the modal. A native `autofocus` descendant receives the platform's initial focus.
* **N-11.** `getAnimations({subtree: true})` reports Web Animations on a dialog that has just closed (they keep running while the element is not rendered), and an infinite animation reports `endTime` `Infinity`. `matchMedia('(prefers-reduced-motion: reduce)')` reflects `page.emulateMedia({reducedMotion: 'reduce'})`.

## 2. Public anatomy

### 2.1 Enhanced markup

```html
<ui-dialog>
  <button type="button" data-ui-part="trigger">Edit profile</button>
  <dialog data-ui-part="dialog" aria-labelledby="edit-title">
    <h2 id="edit-title" data-ui-part="title">Edit profile</h2>
    <button type="button" data-ui-part="close" aria-label="Close">×</button>
    <div data-ui-part="content">
      <p data-ui-part="description">Changes are saved when you press Save.</p>
      <label>Name <input type="text" name="name"></label>
    </div>
    <div data-ui-part="footer">
      <button type="button">Cancel</button>
      <button type="button">Save</button>
    </div>
  </dialog>
</ui-dialog>
```

| Part | Selector | Cardinality | Requirements | Missing or duplicate |
| --- | --- | --- | --- | --- |
| Root | `ui-dialog` (element), or the native `<dialog>` passed to `attachDialog` (the instance root and the element that carries `data-ui-root="dialog"`) | exactly one | The dialog must be connected, a native `<dialog>`, and not open non-modally | Not connected: direct attachment throws `attachdialog requires a connected root`. A second attachment throws `dialog is already attached`. Not a `<dialog>`: throws `Dialog root must be a native dialog` (existing message). Authored `open`: throws `Dialog must not be open non-modally`. |
| Dialog | `[data-ui-part="dialog"]` inside `ui-dialog` | exactly one | A native `<dialog>`. A stable id is optional (generated when needed, 5.1) | None: the element waits and stays `data-ui-ready="false"` without reporting an error (a late part is legal). Duplicate, or a non-`<dialog>` element: reported once with `reportError`, element stays unready (D-025). |
| Trigger | `[data-ui-part="trigger"]` inside `ui-dialog`, beside the dialog (not inside it) | zero or one | Any element that can be pressed; a native `<button type="button">` is recommended. Direct attachment takes it as the `trigger` option because the dialog root does not contain it | Duplicate: error reported, unready. Absent: no trigger relationship; `show()`, `open` and `defaultOpen` still work. |
| Title | `[data-ui-part="title"]` inside the dialog | zero or one | Host-owned heading. Source `Heading slot="title"` | Duplicate: error reported. Absent: no title naming. |
| Description | `[data-ui-part="description"]` inside the dialog | zero or one | Host-owned text. Source `Text slot="description"` | Duplicate: error reported. |
| Close | `[data-ui-part="close"]` inside the dialog | zero or more | Any pressable element; a native `type="button"` is recommended. Source `Button slot="close"` | Zero is legal. Parts added or removed later are picked up by delegation. |
| Content, footer | `[data-ui-part="content"]`, `[data-ui-part="footer"]`; legacy aliases `.ui-dialog-content`, `.ui-dialog-footer` (P-09) | zero or one each | Regions used only by the default initial-focus search (5.3) | Absent: the search skips them. |
| Everything else | inside the dialog | any | Host-owned. Never rendered, cloned, moved or portalled. | n/a |

Nested instances. A `ui-dialog`, or any element with `data-ui-root`, inside the dialog is a separate instance. Part queries use `owned()`, `part()` and `optionalPart()` from `controller.ts`, so a parent never claims a child's trigger, title, description, close, content or footer. A child dialog should be a DOM descendant of the parent dialog or of a part inside it; it may also be a sibling elsewhere in the document, because nesting for Escape and stacking uses the registry in 5.4, not DOM ancestry (a DOM-nested child that is open when its parent closes is closed by the parent's controller, P-12).

Markup structure changes are handled by `UiElement`: the structural identities are `[dialog, trigger or null]`; a change reattaches (destroy, then attach), and an open dialog is closed by the destroy. Title, description, close, content and footer are dynamic: they are picked up on the next reconciliation (`refresh()`).

### 2.2 Module imports and registration

| Import | Effect |
| --- | --- |
| `@keel/design-system/elements/dialog` | Side-effect import. Exports `DialogElement` and registers `ui-dialog` once. Importing again is a no-op. A different class for `ui-dialog` throws (`register()` in `base.ts`). Imports nothing that touches React, Redux or CSS. |
| `@keel/design-system/behaviours/dialog` | No registration, no top-level `window`, `document` or `HTMLElement`. Exports `attachDialog`, `DialogOptions`, `DialogHandle`, `DialogOpenRequest`, `OpenReason`, `OPEN_REASONS`, `isTopmostModal` and re-exports `Visibility`. Section 9.3 lists what dependants may rely on. |

The package `exports` entries already exist (`./behaviours/dialog`, `./elements/dialog`); the orchestrator owns `package.json`. The browser suite imports `/build/elements/dialog.js` (entry) and `/build/behaviours/dialog.js` (direct attachment cases).

### 2.3 Plain-JavaScript initialisation

Element, uncontrolled, with structured options (before or after connection; both work):

```js
import '@keel/design-system/elements/dialog';

const dialog = document.querySelector('ui-dialog');
dialog.options = {
  backdropDismiss: true,
  initialFocus: () => document.querySelector('#edit-title'),
  restoreFocus: ({ modality, defaultTarget }) => (modality === 'keyboard' ? defaultTarget : true),
};
dialog.addEventListener('ui-open-change', (event) => console.log('visible:', event.detail.open));
dialog.show();            // or press the trigger part
```

Element, controlled open intent (the host owns "should it be open"; the browser owns "is it open", D-018):

```js
dialog.options = { open: false };
dialog.addEventListener('ui-open-request', (event) => {
  // event.detail: { value: boolean, reason, originalEvent? }. Decide, then set the new intent.
  dialog.options = { ...dialog.options, open: event.detail.value };
});
dialog.addEventListener('ui-open-change', (event) => {
  // Platform dismissal that is not a request (host dialog.close(), closedby="any") is observed here.
  if (event.detail.open !== dialog.options.open) dialog.options = { ...dialog.options, open: event.detail.open };
});
```

Presence hooks (the host may await its own exit animation or data):

```js
dialog.options = {
  onEnter: (element) => element.animate([{ opacity: 0 }, { opacity: 1 }], 150).finished,
  onExit: (element) => element.animate([{ opacity: 1 }, { opacity: 0 }], 150).finished,
};
```

Direct attachment (same controller, callbacks instead of DOM events); a dependant that is not an element, such as a drawer:

```js
import { attachDialog, isTopmostModal } from '@keel/design-system/behaviours/dialog';

const handle = attachDialog(dialogEl, {
  trigger: buttonEl,                                      // press opens; aria-expanded and aria-controls are written
  backdropDismiss: true,
  onOpenRequest: (request) => request.reason !== 'outside-press', // return false to cancel (uncontrolled only)
  onOpenChange: (open) => console.log(open),
  onCancel: (event) => { /* synchronous; event.preventDefault() vetoes a platform cancel */ },
});
handle.show(buttonEl);                // explicit invoker
handle.update({ backdropDismiss: false }); // complete snapshot: everything not listed reverts to its default
handle.refresh();
handle.destroy();                     // idempotent
```

## 3. API mapping

### 3.1 Keel options

`DialogOptions` is one complete snapshot. `update()` and `.options` replace it; an omitted field reverts to its default. Preserved legacy options are marked **L**. New options are marked **N**.

| Option | Attribute (on `ui-dialog`) | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `defaultOpen` L | `default-open` (presence) | boolean | `false` | Applied once per attachment (including a reattachment after reconnect or structure change). Ignored when `open` is defined. Never applied by `update()`. | Uncontrolled initial intent | 001, 013, 014 |
| `open` N | none. Never an attribute (`docs/contracts.md`: an `open` attribute must not control native visibility) | boolean or `undefined` | `undefined` | Defined at first attachment selects controlled open intent (section 4). `undefined` is uncontrolled. Control mode is fixed per attachment: an `update()` that switches mode is rejected and leaves state unchanged. Replaces the legacy `controlled` flag (B-03). | Host owns intent; the browser owns actual visibility | 102, 011 |
| `onOpenChange` L | n/a (element: `ui-open-change`) | `(open: boolean) => void` | none | Notification of actual visibility after observation. Direct attachment only. | Host | 001 |
| `onOpenRequest` N | n/a (element: `ui-open-request`) | `(request: DialogOpenRequest) => boolean \| void` | none | Direct attachment: returning `false` cancels (uncontrolled only). Element: replaced by the cancelable event. | Host | 102, 103 |
| `onCancel` L | none. Stays a callback on the element too: cancellation is synchronous (`docs/contracts.md`) | `(event: Event) => void` | none | Called synchronously with the platform's `cancel` event, once per platform cancel, before the controller decides. `event.preventDefault()` vetoes it where the event is cancelable (N-5). Not called for controller-initiated closes. | Host | 004, 101 |
| `backdropDismiss` L | `backdrop-dismiss` (presence) | boolean | `false` | Maps source `isDismissable`. A completed outside press requests closing (5.4). | Controller | 005 |
| `keyboardDismissDisabled` N | `keyboard-dismiss-disabled` (presence) | boolean | `false` | Maps `isKeyboardDismissDisabled`. Escape is consumed and nothing else happens. | Controller | 004, 006 |
| `shouldCloseOnInteractOutside` N | none | `(element: Element) => boolean` | none: every completed outside press dismisses (when `backdropDismiss`) | Consulted once per completed outside press with the pointer-up target (always the dialog element for a backdrop press, P-16). `false` ignores the press. | Controller | 005 |
| `initialFocus` L | none | `HTMLElement`, or `() => HTMLElement \| null`; `undefined` | `undefined` | Section 5.3 priority list. A function is called once per open. A target that is null, disconnected, or outside the dialog falls through to the defaults (P-08). | Controller | 003, 106 |
| `restoreFocus` N | none | `boolean`, `HTMLElement`, or `(details: {modality: Modality \| null, defaultTarget: HTMLElement \| null}) => HTMLElement \| boolean \| null` | `true` | Source `restoreFocus`. Section 5.3. | Controller | 003, 007, 106 |
| `invoker` N | none | `HTMLElement` or `null` | `null` | Explicit restoration target used when opening is not initiated by a trigger press or a `show(invoker)` call (a controlled `open` change, `defaultOpen`); also the platform-independent answer for WebKit pointer opens. | Controller | 003 |
| `trigger` N | none (the element finds its `trigger` part and passes it) | `HTMLElement` or `null` | `null` | The `DialogTrigger`. The controller listens for its `click`, writes `aria-expanded` and `aria-controls`, and uses it as an invoker. Changing it rewires; `null` unwires and restores. | Controller | 104 |
| `onEnter` N | none (stays a function option on the element: a host service that may return a promise, not a notification) | `(element: HTMLElement) => void \| Promise<void>` | none | Called when the dialog starts entering, after it is open. The returned promise ends the entry phase when it settles (a rejection counts as settled). | Host service | 009, 012 |
| `onExit` N | same | `(element: HTMLElement) => void \| Promise<void>` | none | Called when the dialog has closed (the platform has already hidden it). The promise ends the exit phase. Nothing waits on it: visibility, scroll prevention and focus are already final. | Host service | 009, 012 |
| `presenceTimeout` N | `presence-timeout` | finite number ≥ 0 (milliseconds) | `3000` | Upper bound on any entry or exit wait (hook promise or running finite animation). `0` means do not wait. Proposed (C-07). | Controller | 012 |
| `activity` N | `activity` | `idle`, `loading`, `working` | `idle` | Host-reported content activity, projected as `data-ui-activity` on the dialog. It never affects modality, dismissal or focus. Proposed (C-05). | Host input, controller projection | 010 |
| `result` N | `result` | `none`, `success`, `error`, `cancelled` | `none` | Host-reported outcome, projected as `data-ui-result`. | Host input, controller projection | 010 |

Dialog `role` is **not** an option (C-06): the host authors `role="alertdialog"` on the native dialog and the controller reads it. There is no `disabled` option (the source has none); a disabled trigger is the host's native `disabled` attribute. The legacy `controlled` option is removed (B-03).

Validation. A direct `attachDialog()` or `update()` with an invalid value throws `TypeError` naming the option, and an invalid `update()` leaves state unchanged (the machine rejects before commit). Invalid means: a non-boolean for `defaultOpen`, `open`, `backdropDismiss`, `keyboardDismissDisabled`; a non-function where a function is required (`onOpenChange`, `onOpenRequest`, `onCancel`, `shouldCloseOnInteractOutside`, `onEnter`, `onExit`); an `initialFocus` or `restoreFocus` of any other type; a `trigger` or `invoker` that is not an `HTMLElement` or `null`; `presenceTimeout` negative, `NaN`, `Infinity` or not a number; `activity` or `result` outside their enumerations. `undefined` always means "default". Through the element an out-of-range enumerated, numeric or boolean-like attribute is ignored (treated as absent by the base parser). Assigning an invalid `.options` value makes the controller's `update()` throw, and the exception propagates from the setter. In `UiElement` the stored explicit snapshot is then the rejected one, so assigning corrected options recovers (this differs from the wording in the popover contract, which says the previous snapshot stays in force; see C-12).

#### 3.1.1 Open reasons

`OpenReason` (exported with `OPEN_REASONS`, C-04): `trigger`, `command`, `escape`, `outside-press`, `close-button`, `native`. It is a subset of the popover union plus one new member.

| Reason | Source of the request | `originalEvent` |
| --- | --- | --- |
| `trigger` | Press of the trigger part (opening, or closing by a programmatic press) | the `click` |
| `command` | `show()` or `hide()` in controlled mode only (uncontrolled commands act directly and never request) | none |
| `escape` | Escape key (the controller's keydown handling, 5.4) | the `keydown` |
| `outside-press` | Completed backdrop press with `backdropDismiss` | the `pointerup` |
| `close-button` | Activation of a `close` part (new member, C-04) | the `click` |
| `native` | A platform `cancel` that did not come from the Escape key (`requestClose()`, an Android back gesture) while controlled and cancelable | the `cancel` event |

`focus-out` and `scroll` of the popover union do not apply: a modal dialog cannot lose focus to the outside and the page does not scroll.

### 3.2 Source member mapping

Source slice `slices/modal.json`: 39 records, 415 field rows. `DialogProps` has 82 fields (70 inherited DOM and global members, 12 behavioural or rendering); `ModalOverlayProps` has 89 (70 inherited, 19 others). Every behavioural member has its own row. Inherited DOM members are enumerated in native groups. Dispositions: `implement`, `native` (native equivalent), `derived` (a Keel output replaces the input), `integration-deferred`, `appearance-deferred`, `compat-difference` (needs a `P-nn`), `elsewhere`, `omitted` (with a stated reason).

#### Behavioural members

| Source member | Source behaviour and default | Class | Keel surface | Disposition and rule | Requirements |
| --- | --- | --- | --- | --- | --- |
| `DialogTrigger` (component) | Opens the dialog on press; owns state; provides contexts; labels the dialog by the trigger id as a fallback; renders nothing inside a collection | behaviour | `trigger` part and `trigger` option | implement; the collection `useIsHidden` case has no counterpart | 104, 105 |
| `DialogTriggerProps.children` | Trigger and dialog | framework-integration | child nodes of `ui-dialog` | integration-deferred | n/a |
| `DialogTriggerProps.isOpen` (stately `OverlayTriggerProps`) | Controlled open | behaviour | `open` | implement as host intent plus `ui-open-request` (P-01, D-018) | 102 |
| `DialogTriggerProps.defaultOpen` | Uncontrolled initial open | behaviour | `defaultOpen` / `default-open` | implement | 001 |
| `DialogTriggerProps.onOpenChange` | Open state changed | behaviour | `ui-open-change` / `onOpenChange` | implement; fires on observed actual visibility | 001 |
| `OverlayTriggerProps.type` (react-aria) `'dialog'` | Overlay type; drives `aria-haspopup` for `menu` and `listbox` only | behaviour | none | native: `dialog` writes no `aria-haspopup` (P-24) | 104 |
| `Dialog` (component) | `section`, `role` default `dialog`, `tabIndex=-1`, focuses itself on mount unless focus is inside or entering, WebKit re-focus after 500 ms | behaviour | the native `<dialog>` | implement with P-15 (native focusing steps plus the priority list; no `tabindex`, no refocus timer) | 002, 003 |
| `DialogContext`, `ModalContext`, `OverlayTriggerStateContext`, `Modal`'s internal contexts | React contexts supplying props and state | framework-integration | none | integration-deferred. Dependants pass options to `ui-dialog` or `attachDialog`. | n/a |
| `DialogProps.role` | `dialog` or `alertdialog`; default `dialog` | behaviour | the host-authored `role` attribute on the dialog, read by the controller | implement as host-owned markup (C-06); the controller never writes `role` | 002, 105 |
| `DialogProps.isEntering` | Delays moving focus into the dialog until entry ends | behaviour | derived: initial focus waits for the presence phase (6.2) | derived (not an input) | 009, 106 |
| `DialogProps.id` | Element id | native | host `id` on the dialog; generated when `aria-controls` needs one (5.1) | native | 104 |
| `DialogProps['aria-label']` | Names the dialog; wins over the title slot | behaviour | host attribute; the controller writes no naming when present (5.6) | implement | 002, 105 |
| `DialogProps['aria-labelledby']` | Names the dialog; from props only (context supplies a trigger fallback) | behaviour | host attribute; controller fallback via title part then trigger part (5.6) | implement | 002, 105 |
| `DialogProps['aria-describedby']` | Describes; for `alertdialog` defaults to the description slot id | behaviour | host attribute; controller fallback for alertdialog (5.6) | implement | 002, 105 |
| `DialogProps['aria-details']` | Extended description | native | host-owned, never written | native | 002 |
| `DialogProps.children` | Content, or a render function of `DialogRenderProps` | framework-integration | child nodes of the dialog | integration-deferred | n/a |
| `DialogRenderProps.close` | `() => void` that closes the dialog | behaviour | `hide()` on the handle and element; a `close` part that requests closing | implement (the render-function form is deferred) | 004 |
| `Heading slot="title"`, `Text slot="description"`, `Button slot="close"` | Slots that receive ids, `aria-describedby` source and a close press handler | behaviour | `title`, `description`, `close` parts | implement (5.6, 5.4) | 004, 105 |
| `DialogProps.className`, `style` | Class (default `react-aria-Dialog`) and inline style | appearance | host `class`, `style` | appearance-deferred | n/a |
| `DialogProps.slot`, `render` | Slot name; replace the DOM element | framework-integration | none | integration-deferred | n/a |
| `Modal` (component) | Standalone it creates its own `ModalOverlay`; inside one it is the content container | behaviour | the native `<dialog>` | implement; the two-level structure collapses (P-03) | all |
| `ModalOverlay` (component) | Full-viewport underlay; owns state, animation tracking, `--visual-viewport-*` and `--page-*`; portals to `body` | behaviour | the dialog and its `::backdrop` | implement behaviours; backdrop appearance and viewport custom properties are host CSS (P-03, P-18) | all |
| `ModalOverlayProps.isOpen`, `defaultOpen`, `onOpenChange` | as `DialogTriggerProps` | behaviour | `open`, `defaultOpen`, `ui-open-change` | implement | 001, 102 |
| `ModalOverlayProps.isDismissable` | Close on interaction outside; default `false` | behaviour | `backdropDismiss` (legacy name kept, P-02) | implement | 005 |
| `ModalOverlayProps.isKeyboardDismissDisabled` | Escape does not close; default `false` | behaviour | `keyboardDismissDisabled` | implement | 004, 006 |
| `ModalOverlayProps.shouldCloseOnInteractOutside` | Filter outside interactions | behaviour | `shouldCloseOnInteractOutside` | implement; argument is always the dialog element for a backdrop press (P-16) | 005 |
| `ModalOverlayProps.restoreFocus` | boolean, ref or function; default `true` | behaviour | `restoreFocus` | implement (5.3); no tabbable-neighbour fallback (P-06) | 003, 007, 106 |
| `ModalOverlayProps.onEnter`, `onExit` | Start of entry or exit; a returned promise marks completion | behaviour | `onEnter`, `onExit` | implement; exit starts after the platform has closed (P-14) | 009, 012 |
| `ModalOverlayProps.isEntering`, `isExiting` | Controlled animation flags | behaviour | derived `data-ui-transition` | derived | 009, 108 |
| `ModalOverlayProps.UNSTABLE_portalContainer` (deprecated) | Portal target | framework-integration | none | native: the top layer keeps DOM ancestry; not mapped (P-03) | 014 |
| `ModalOverlayProps.UNSTABLE_deferUntilEntered` (private) | Delay hiding the outside and moving focus until the entry animation completes | behaviour | built in: focus entry waits for the presence phase; outside hiding starts at open | partial (P-14) | 009 |
| `ModalOverlayProps.UNSTABLE_overrideFocus` (private) | Make `focus()` not scroll the page | internal-extension | none; the controller focuses with `preventScroll: true` where it moves focus | omitted (private) | n/a |
| `ModalRenderProps.isEntering`, `isExiting` | `data-entering`, `data-exiting` | behaviour | `data-ui-transition` `entering` or `exiting` on the dialog | implement (P-14) | 108 |
| `ModalRenderProps.state` (`OverlayTriggerState`) | The overlay state object | behaviour | the handle | implement through `handle.open`, `show()`, `hide()` | 112 |
| `OverlayTriggerState.isOpen` | Open flag | behaviour | `handle.open` (read-only readout of actual visibility) | implement | 001 |
| `OverlayTriggerState.setOpen`, `open`, `close`, `toggle` | Mutators | behaviour | `show()`, `hide()`; the trigger press toggles | implement; there is no public `toggle()` command | 001, 104 |
| `OverlayTriggerState.point`, `setPoint`, `Point` | Cursor position when triggered, for context menus | behaviour | none | omitted: unused by dialogs, belongs to menus (P-17) | n/a |
| `AriaOverlayProps.isOpen`, `onClose`, `isDismissable`, `isKeyboardDismissDisabled`, `shouldCloseOnInteractOutside` | Overlay hook inputs | behaviour | as above | implement | 004, 005 |
| `AriaOverlayProps.shouldCloseOnBlur` | Close when focus leaves | behaviour | none | omitted: not used by modals (a modal cannot lose focus to the outside); popover owns it | n/a |
| `AriaModalOverlayProps.isEntering`, `UNSTABLE_overrideFocus` | see above | behaviour / internal | derived / omitted | as above | 009 |
| `AriaDialogProps` | `role`, `isEntering`, `id`, labelling props | behaviour | as above | implement | 002, 105 |
| `PortalProviderProps.getContainer`, `UNSAFE_PortalProvider` | Portal target provider | framework-integration | none | native (no portalling), P-03 | n/a |
| `Modality`, `Key` | Type unions | behaviour | `Modality` from `modality.ts`, the argument of the `restoreFocus` function | implement via `currentModality`; `null` when the service has no subscriber | 106 |
| `useOverlayFocusContain`, `usePreventScroll`, `ariaHideOutside`, `keepVisible` (hooks used by the components) | Contain focus, prevent scrolling, hide the outside, keep a child visible | behaviour | native modality; shared `preventScroll` (C-01); `hideOutside`; `keepVisible` (C-03) | implement (5.5) | 008 |

#### Inherited DOM and global members (all 70 for each of `DialogProps` and `ModalOverlayProps`), grouped

| Group | Members | Disposition |
| --- | --- | --- |
| G1 global attributes (6) | `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` | native and host-owned. The controller reads the computed `direction` of nothing (the dialog has no logical-direction behaviour) and never writes `hidden` or `inert`. `suppressHydrationWarning` is React-only, integration-deferred. |
| G2 mouse (20) | `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture`, `onMouseDown`, `onMouseDownCapture`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseMoveCapture`, `onMouseOut`, `onMouseOutCapture`, `onMouseOver`, `onMouseOverCapture`, `onMouseUp`, `onMouseUpCapture` | native: `addEventListener` on the dialog (a `…Capture` name is the capture-phase listener). No Keel surface. |
| G3 touch (8) | `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart` and their `Capture` forms | native, as G2 |
| G4 pointer (18) | `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` with their `Capture` forms; `onPointerEnter`, `onPointerLeave` | native, as G2 |
| G5 scroll (2) | `onScroll`, `onScrollCapture` | native, as G2 |
| G6 wheel (2) | `onWheel`, `onWheelCapture` | native, as G2 |
| G7 animation (6) | `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration` and `Capture` forms | native, as G2 |
| G8 transition (8) | `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart` and `Capture` forms | native, as G2 |
| G9 (count check) | 6 + 20 + 8 + 18 + 2 + 2 + 6 + 8 = 70 | The eight groups account for all 70 inherited DOM members of each props interface. |

#### Slice records that belong to other families or are platform and framework types (no Keel member)

`ChildrenOrFunction`, `ClassNameOrFunction`, `ContextValue`, `DOMRenderFunction`, `DOMRenderProps`, `RenderProps`, `SlotProps`, `StyleOrFunction`, `StyleRenderProps` (React rendering types: integration-deferred); `FocusableElement` (191 inherited `Element` members: the platform's own `HTMLElement`, the type of focus targets); `Node` (collection node, elsewhere: collection services); `Point` (omitted, P-17).

### 3.3 Commands, events and readouts

| Surface | Contract |
| --- | --- |
| `show(invoker?)` | Handle and element. Uncontrolled: opens now (no `ui-open-request`). Controlled: emits `ui-open-request` with reason `command` and changes nothing until the host accepts. The argument is the explicit invoker for restoration. Ignored when already open; inert when not attached. |
| `hide()` | Mirror of `show()`. |
| `update(options)` | Complete snapshot; never emits `ui-open-request`; emits `ui-open-change` only if actual visibility changes as a result (for example a controlled `open` change). |
| `refresh()` | Re-samples native visibility (reports a change that happened behind the controller's back, once), re-evaluates naming relations, close parts, regions and the trigger, re-asserts owned attributes. Emits nothing unless visibility actually changed. |
| `destroy()` | Idempotent. Releases every resource, closes an open dialog silently (no event, no focus restoration driven by the controller) and restores owned writes (5.7). |
| `open` (handle readout) | `true` iff the dialog is open **and** `:modal`. |
| `ui-open-request` | Cancelable, bubbles, composed, dispatched from the `ui-dialog` host. `detail: {value: boolean, reason: OpenReason, originalEvent?: Event}`. |
| `ui-open-change` | Non-cancelable, bubbles, composed, dispatched from the host. `detail: {open: boolean}`. Emitted once per actual visibility transition, after native state has been observed and after owned projections and (for a close) focus restoration are in place. For an open it is emitted after initial focus when nothing is awaited and before it when entry is awaited (B-05). Not emitted for destroy or disconnect, nor for a coalesced observation that leaves visibility unchanged. |
| Event order for a user opening | `ui-open-request {true,'trigger'}`, native open, (focus entry), `ui-open-change {open:true}`. A cancelled request produces neither of the later two. |
| Event order for Escape | `ui-open-request {false,'escape'}`; if not cancelled (uncontrolled): native `cancel`, then `close`, then `ui-open-change {open:false}`. |
| Platform events on the dialog | `cancel`, `close`, `beforetoggle` and `toggle` stay native, host-visible DOM events. Only `cancel` is surfaced through a callback (`onCancel`). |
| Element methods | `show(invoker?)`, `hide()`. No element `open` property is added (an `open` attribute or property on the element must not be confused with native visibility). |

The `ui-open-request` and `ui-open-change` names already exist in `UI_EVENTS`; no new event name is proposed.

## 4. Value channels

### 4.1 Channels

Open intent and actual visibility are separate channels. The dialog has no form submission, no reset behaviour and no validity (a close button inside a native `<form method="dialog">` closes natively and is observed; it submits nothing through Keel).

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Open intent | `open: boolean`, defined at first attachment. Fixed for the attachment. | `defaultOpen` (`default-open`), applied once per attachment | `ui-open-request` (cancelable). Uncontrolled: not cancelling it proceeds. Controlled: the controller changes nothing and waits. | Controlled: the host assigns `.options` or calls `update()` with a changed `open`; the controller then shows or hides. A changed `open` is the only acceptance; there is no timeout. | A new attachment re-applies `defaultOpen` or the initial `open` and clears any pending request. | none |
| Actual visibility | not settable | `dialog.open && dialog.matches(':modal')`, observed through the `open` attribute, `close`, `cancel` and `beforetoggle`, and sampled after every controller command | none (observed, never requested) | `ui-open-change {open}` after observation | cleared by destroy | none |
| Presence phase | derived | `idle` | none | derived from native visibility, hooks and running animations | cleared on close, reopen or destroy | none |
| Activity and result | `activity`, `result` (host-supplied) | `idle`, `none` | none | The host sets them; the controller only projects them | Revert to defaults on a complete snapshot without them | none |

### 4.2 Rules that make the two open channels coexist (shared rules 8)

1. **Intent is edge-triggered.** Each snapshot's `open` is compared with the previous snapshot's. A changed value is a new intent; an unchanged value is not. Stale host intent therefore never reopens a dismissed dialog.
2. **The host reopens by changing its intent.** A host that never moves its intent can still reopen with the trigger: a press whose requested value already equals the host's intent is not sent as a request; it proceeds directly, so the dialog cannot become unreachable.
3. **Requests are sent only when the requested value differs from the intent**, and only in controlled mode. In uncontrolled mode a dismissal or a trigger press always sends the request first. `show()` and `hide()` in uncontrolled mode never request.
4. **A request is single-shot.** At most one is pending. A newer request replaces it; any `update()`, any observed visibility change and destroy clear it. A changed `open` equal to the pending value is acceptance; a changed `open` that differs is a refusal.
5. **Dismissal by Escape, backdrop and close part is a request in both modes (P-01).** Platform closes that are not controller-managed (a host calling `dialog.close()`, `<form method="dialog">`, `closedby="any"`, a non-cancelable `cancel`) are observed, not requested. In controlled mode they leave the host's intent stale (rule 1).
6. **Opening is vetoable only where the controller opens.** An open by someone else (a host calling `showModal()`) is observed and managed, not refused (P-13).

### 4.3 Native visibility observations

The controller observes visibility with a `MutationObserver` on the dialog's `open` attribute (`attributeFilter: ['open']`), the `close` event, the `cancel` event and the `beforetoggle` event, and samples it synchronously after every command. It does not depend on the dialog `toggle` event (C-08). An open that the controller did not start (a host's `showModal()`, or attachment to a dialog that is already open modally) is adopted as open: modality effects start, `ui-open-change {open:true}` is emitted once, and initial focus is not applied (focus is where the host put it). A dialog that is open non-modally is not "open" for this family (N-2): it produces no token, no event and no lock, and a later `show()` fails silently (the dialog stays closed). Authoring `open` before attachment is invalid structure (section 2.1).

## 5. DOM ownership and semantics

### 5.1 Ownership table

"Restore rule" is the shared conditional restore: on destroy (or, where stated, earlier) the controller reinstates the original value only if the current value still equals its last write; a later host write is kept.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| `ui-dialog` host | Content, `class`, `id`, the attribute options (`default-open`, `backdrop-dismiss`, `keyboard-dismiss-disabled`, `presence-timeout`, `activity`, `result`) | `data-ui-ready` (written by `UiElement`) | none | Written by `UiElement` |
| Dialog (instance root) | Content, `class`, `id`, `role`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `closedby`, `tabindex`, `hidden`, `inert`, pre-existing inline `style` | `data-ui-root="dialog"`; `data-ui-state` (token `open`); `data-ui-activity`; `data-ui-result`; `data-ui-transition`; `aria-labelledby` and `aria-describedby` only as fallbacks that the host has not supplied (5.6); `id` only when absent and a relation needs it | `open`, `:modal`, top layer, inertness, `cancel`/`close`, native focusing steps, Escape close request, `::backdrop` | Conditional restore of every attribute. A generated id and a generated relation are removed only if unchanged. |
| Trigger | Content, `type`, `id`, `class`, `disabled`, labelling, `aria-haspopup` | `aria-expanded` (`false`/`true`, actual visibility); `aria-controls` (the dialog id, written while attached); `id` only when absent and the dialog needs the trigger as its name | Native button activation, native `disabled` | Conditional restore; a later host write to either attribute is preserved |
| Title, description | Content, `id` | `id` only when absent and used in a relation | none | Conditional restore |
| Close | everything | nothing (only its `click` is observed through delegation) | Native button activation | n/a |
| Content, footer regions | everything | nothing (read by the focus search) | none | n/a |
| `html` element | everything | inline `overflow-x`, `overflow-y` and `padding-right`, **only through the shared scroll service** (C-01), while the dialog is open | none | Conditional, reference counted: restored when the last holder releases |
| Elements outside the dialog | everything | `aria-hidden="true"` through the shared `hideOutside` while open (D-031) | Native inertness (the platform makes the rest of the document inert) | Reference counted and conditional: restored to the original value or absence |

State roles. The dialog gets no `role`, no `aria-modal` (source parity: avoids a WebKit bug) and no `tabindex` from the controller. The platform exposes `role=dialog` (or the host's `alertdialog`) and modality. The trigger gets no `aria-haspopup` (P-24).

### 5.2 Trigger press

When a `trigger` part (or option) exists the controller listens for `click` on it. It does not call `preventDefault()` and does not write `popovertarget` (that attribute does not apply to dialogs). A click whose `defaultPrevented` is already true is ignored (a host veto). A disabled trigger (native `disabled` or a disabled fieldset) receives no click. The press resolves with the machine: closed opens, open closes (the trigger is inert to users while open; a script's `trigger.click()` is the only way to reach the second branch). The invoker for restoration is the trigger itself, which is how WebKit pointer opens restore correctly although the click did not focus the button (D-017). The controller writes `aria-expanded` from actual visibility and `aria-controls` from the dialog id (generated as `ui-dialog-<n>` through `generateId` when the host supplied none; removed on destroy) while attached, including while closed (the source writes `aria-controls` only while open; P-19).

### 5.3 Focus

Focus is native wherever the platform is sufficient (N-10): `showModal()` runs the platform's focusing steps (an `autofocus` descendant, else the first focusable, else the dialog), the rest of the document is inert, and `Tab` cannot reach it. The controller adds no trap and no sentinel. It adds two things, entry and restoration.

**Entry.** After the dialog is open, and once the presence entry phase is complete (6.2: immediately when nothing is awaited), the controller applies the first rule that yields a focusable, rendered, enabled element inside the dialog and focuses it with `preventScroll: true`:

1. `initialFocus` (an element, or the result of calling the function). A null, disconnected or out-of-dialog result, or one that cannot take focus, falls through (P-08; legacy `null` kept the platform's choice).
2. A native `autofocus` descendant that already holds focus: kept (P-10).
3. The first enabled, rendered form field (`input` other than `type=hidden`, `select`, `textarea`) in the content region (`[data-ui-part="content"]`, else `.ui-dialog-content`), found with `tabbables()` so `hidden`, `inert` and `display:none` candidates are skipped.
4. The first focusable in the content region.
5. The first focusable in the footer region (`[data-ui-part="footer"]`, else `.ui-dialog-footer`). The `close` part is never chosen by 3 to 5.
6. Otherwise nothing: the platform's own choice stands.

The heading case of long content is rule 1 with an `initialFocus` that returns a heading carrying `tabindex="-1"`.

**Restoration.** At the observed close the controller computes `defaultTarget`, in this order: the `invoker` argument of `show()` or the trigger press, else the `invoker` option, else the element that was focused when the dialog opened (if still connected, not the body and not inside the dialog), else the `trigger` part, else none (P-05). Then:

| `restoreFocus` | Result |
| --- | --- |
| `true` (default) | restore to `defaultTarget` |
| `false` | do not restore. Because the platform restores focus on close by itself (Chromium, Firefox), the controller blurs the active element if and only if it is still the element focused at open **and** focus was inside the dialog when the close began. Focus then rests on `document.body`. |
| an `HTMLElement` | restore to that element |
| a function | called once with `{modality, defaultTarget}`, where `modality` is `currentModality(document)` (`null` when the service has no subscriber). A returned element is the target; `true` means `defaultTarget`; `false` or `null` means no restoration, as for `false`. |

Restoration uses `restoreFocus(target, dialog, alsoOwned)` from `overlay.ts` (D-031), passing the element focused at open as `alsoOwned` only when the snapshot below says focus was inside the dialog when the close began (the popover's C-04 rule): it focuses only when the closing interaction still owns focus (focus is on the body, inside the dialog, on the closed dialog itself, or on the element the platform just restored, N-8, N-9) and the target is connected, enabled, not inert. An outside move wins: a host that closes the dialog and focuses another element in the same task keeps its destination, because the controller observes after the host's move. A removed, disabled, inert or hidden target is skipped silently; there is no neighbouring-element fallback (P-06). Restoration runs **before** the change notification (host handlers see the final focus and may override it) and before the exit phase completes; exit never moves focus (P-14).

The ownership snapshot ("focus was inside the dialog when the close began") is taken at the earliest signal the controller sees: its own close command, the Escape keydown it handles, the platform `cancel`, and the `beforetoggle` closing event that the three test engines dispatch synchronously before the platform restores focus (N-9). Where no earlier signal exists (an engine without dialog `beforetoggle` and a host-direct `close()`), ownership is decided at observation time by the rule above, which is exact except that a host move to the very element focused at open cannot be told apart (G-05).

**No focus-out dismissal.** A modal cannot lose focus to the outside. The popover's `closeOnFocusOut` has no counterpart.

### 5.4 Dismissal and nesting

All dismissals of a controller-managed dialog are `ASK(false, reason)` requests (4.2). There are no modes (the popover's native and managed split does not apply): the controller always owns Escape handling, backdrop presses and close parts, and the platform is only consulted for the final close.

**Escape.** While open, a document `keydown` listener (bubble phase, so a host or nested handler that already called `preventDefault()` has been honoured) handles Escape through the following ownership filter, evaluated by the listener with plain DOM reads:

* (a) `event.defaultPrevented` is false and `event.isComposing` is false (IME composition is never dismissed);
* (b) `isTopmostModal(dialog)` (the registry of 5.4, C-02);
* (c) `event.target` is not inside a different open modal dialog that does not contain this one (a foreign modal that is not attached through Keel but holds focus owns the key);
* (d) no open overlay (`dialog[open]` or `:popover-open`) exists inside this dialog: that overlay is innermost and owns the key (N-4).

If the filter passes: with `keyboardDismissDisabled` the controller calls `preventDefault()` and does nothing else (this cancels the platform's dismissal in all three engines, N-5). Otherwise it asks to close with reason `escape`. **Uncontrolled:** the request event is emitted; if the host cancels it the controller calls `preventDefault()` (the platform never tries to close); if not, it leaves the key alone, so the platform's close watcher runs: native `cancel` (observed, `onCancel` called, a host veto of that `cancel` is honoured where cancelable, N-5), then `close`, which the controller observes. **Controlled:** the controller always calls `preventDefault()` (the platform must not close behind the host's back), records the pending request and waits for the host.

**Backdrop press (`backdropDismiss`).** Listeners on the dialog (`pointerdown`, `pointerup`, `pointercancel`) feed the press machine (6.3). A press is **outside** iff the event target is the dialog itself and the point (`clientX`, `clientY`) lies outside `dialog.getBoundingClientRect()` (N-6). It completes only when the same primary-button pointer is outside at both `pointerdown` and `pointerup`. `shouldCloseOnInteractOutside` receives the `pointerup` target. The result is `ASK(false, 'outside-press')`.

**Close part.** A delegated `click` listener on the dialog resolves `event.target.closest('[data-ui-part="close"]')`, keeps it if it is an owned part of this instance (not inside a nested root), and asks `ASK(false, 'close-button')`. The click's default is not consumed (a `type="submit"` close inside `<form method="dialog">` still behaves natively and is then also observed as a native close once).

**Platform cancel.** The `cancel` listener calls `onCancel(event)` synchronously. In controlled mode a cancelable, not-yet-prevented `cancel` is then prevented and sent as `ASK(false, 'native')`. In uncontrolled mode nothing else happens; the platform proceeds unless the host vetoed. `keyboardDismissDisabled` concerns the keyboard only: a `requestClose()` or back-gesture `cancel` still proceeds.

**Nesting and stack (C-02).** A per-document registry of open Keel modal dialogs in opening order (private to `behaviours/dialog` unless C-02 moves it to `overlay.ts`) is written when a dialog is observed open and cleaned when it is observed closed or destroyed. `isTopmostModal(dialog)` is true iff it is the last entry. Only the topmost dialog acts on Escape. A backdrop press lands on the topmost modal's own backdrop, because everything below is inert. Closing a child never closes a parent: the child's controller closes only its own dialog, resolves its own restoration to its own invoker and releases only its own modality writes. **Closing a parent closes every open descendant dialog first** (innermost first, `close()` on each descendant `dialog[open]`), because the platform otherwise leaves an invisible modal child that keeps the whole document inert (N-3, P-12). Each descendant's controller observes its own close and reports once.

**Dismissal while loading or entering.** `activity` and the presence phase never block dismissal. Escape, backdrop and close part work while a dialog is `loading` or `entering`.

### 5.5 Modality side effects and style ownership

While open the controller keeps two reference-counted effects, each released when the dialog is observed closed or destroyed, whichever comes first, and each composing with other open modals in the document:

* **Outside hiding.** `hideOutside(scope, [dialog])` from `overlay.ts` (D-031): `aria-hidden="true"` on the siblings along the dialog's ancestor path up to `body`, including elements inserted while open, restored on the last release only if still equal to the write. A modal inserted while another is open must stay exposed when it opens: `keepVisible(scope, dialog)` (C-03) removes the hiding of that dialog and its ancestors for as long as it is open.
* **Scroll prevention.** `preventScroll(scope, document)` (C-01), a reference-counted shared service that writes `overflow-x: hidden` and `overflow-y: hidden` on `document.documentElement`, plus `padding-right` equal to the original value plus the scrollbar width **only** when `window.innerWidth - documentElement.clientWidth > 0`; restores the originals when the last holder releases, conditionally (a host write made meanwhile wins). Desktop strategy only (P-21).

Functional geometry written by the family, and nothing else (no colours, fonts, borders, transforms or custom properties):

| Selector (harness `styleOwnership`) | Properties | Writer | Value |
| --- | --- | --- | --- |
| `html` | `overflow-x`, `overflow-y`, `padding-right` | the shared scroll-prevention service on behalf of an open dialog | `hidden`, `hidden`, and the original plus scrollbar width when the scrollbar has width |

### 5.6 Naming and description

Controller wiring is a fallback; host markup always wins (re-evaluated on every `UPDATE`, `REFRESH` and reconciliation):

1. If the dialog has a host `aria-label` (non-empty), or a host `aria-labelledby` (an attribute the controller did not write), nothing is written.
2. Else, if a `title` part exists: use its `id` (host-supplied, or generated through `generateId(doc, 'dialog')` and written with `life.attr`) and write the dialog's `aria-labelledby`.
3. Else, if a trigger exists: use its id (generated if absent) and write `aria-labelledby` (the source's `DialogTrigger` fallback).
4. Else nothing: an unnamed dialog is the host's defect. The source warns in development; Keel logs nothing (P-11).

Description: if the dialog's `role` attribute is `alertdialog`, there is no host `aria-describedby`, and a `description` part exists, the controller writes `aria-describedby` with that part's id (generated if absent). A plain `dialog` is never auto-described (source parity). The controller never writes `role`, `aria-modal`, `aria-haspopup` or `aria-details`.

The element observes `aria-label`, `aria-labelledby`, `aria-describedby` and `role` on the subtree (`observedSubtreeAttributes`) so a later host change re-runs the evaluation. The controller's own writes of the two relations produce one extra, idempotent reconciliation and no loop (values are unchanged on the second pass; `UiElement` discards mutation records from its own reconciliation).

### 5.7 Cleanup and restoration

| Event | Effect on owned writes |
| --- | --- |
| Close observed | Dismissal listeners and modality effects released (outside hiding, scroll prevention); `data-ui-state` loses `open`; trigger `aria-expanded` becomes `false`; focus restored; the registry entry removed. `data-ui-transition` stays only while the exit phase runs. |
| Destroy or disconnect | Everything above, plus: listeners are released **before** the dialog is closed so no notification and no restoration is driven by the controller (the platform's own `close()` focus steps may still run while connected); descendant dialogs closed; presence wait cancelled; owners stopped; modality subscription released; `data-ui-root`, `data-ui-state`, `data-ui-activity`, `data-ui-result`, `data-ui-transition`, generated ids and relations, trigger `aria-expanded` and `aria-controls` restored or removed conditionally. A later host write to any of these is preserved. |

## 6. State machines

Three flat owners per attachment (`createOwner`), plus the element's own lifecycle machine that `UiElement` already supplies (`detached`, `waiting`, `attaching`, `ready`, `failed`). Owners do not share state; they send each other events through effects.

| Owner | Purpose |
| --- | --- |
| **V** `visibility` | Intent, requests, native observations, dismissal policy, modality side effects, focus entry and restoration, notifications. One transition authority for everything the dialog does. |
| **P** `presence` | The `entering` and `exiting` phases, the host hooks, running animations and the timeout. Reports entry completion to V. |
| **G** `press` | The backdrop press gesture: armed by an outside pointer-down, completed by an outside pointer-up of the same pointer. Reports a completed press to V. |
| Element lifecycle | Provided by `base.ts`. Not redefined here. |

Modality side effects (outside hiding, scroll prevention) and the dismissal listeners are child resources of V's `open` state, not independent lifecycles: they exist exactly while V is `open` or `closing`. A separate owner for them would only mirror V.

### 6.1 Machine V: `visibility`

States: `closed`, `opening`, `open`, `closing`, `destroyed`.

`opening` and `closing` are the short windows in which the controller has asked the platform to change visibility and has not yet sampled the result. A request alone never establishes visibility: the controller calls `showModal()` or `close()` and immediately samples the dialog (`open && :modal`), reporting `OBSERVED`. A `beforetoggle` listener that cancels the show, or a `showModal()` that throws, returns V to `closed` without any notification.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the complete validated snapshot |
| `controlled` | `options.open !== undefined` at first attachment, then fixed |
| `intent` | last accepted `open` value, or `undefined` when uncontrolled |
| `pending` | `{value, reason}` or `null`: the controlled request awaiting the host |
| `generation` | incremented on every transition into `open`. Guards `ENTERED`, `NOTIFY`, `ESCAPE` and `OUTSIDE`. |
| `entered` | `true` once the entry phase of the current generation completed and focus entry ran |

DOM references (dialog, trigger, parts), the element focused at open, the explicit invoker, the "focus was inside at close" snapshot and the modality release functions live in the controller closure, not in the context. They are written only by effects.

Events (all carry only plain data):

| Event | Source |
| --- | --- |
| `UPDATE {options}` | attach, `update()`, element `.options` and attribute reconciliation |
| `REFRESH` | `refresh()`, element mutation reconciliation |
| `SHOW {reason, invoker?}` / `HIDE {reason}` | `show(invoker?)` and `hide()` (reason `command`); `defaultOpen` at attach (reason `default-open`) |
| `PRESS {event}` | trigger click |
| `ESCAPE {generation, event}` | document keydown, after the ownership filter of 5.4 |
| `OUTSIDE {generation, target, event}` | G reporting a completed outside press |
| `CLOSE_PART {event}` | delegated click on an owned close part |
| `CANCEL {event}` | platform `cancel` on the dialog |
| `BEFORE_CLOSE` | platform `beforetoggle` with `newState: "closed"`, synchronous, before the platform restores focus |
| `OBSERVED {open, source}` | `open` attribute mutation, `close` event, post-command sample or `refresh()` sample. `open` is always the sampled `dialog.open && :modal`. |
| `COMMIT {value, reason, invoker?}` | internal: a request was not cancelled, or the intent already matched, or an intent change |
| `ENTERED {generation}` | from P: the entry phase ended (or completed synchronously) |
| `NOTIFY {generation}` | internal: queued after `enter` so the open notification follows a synchronous focus entry |
| `DESTROY` | `destroy()`, element release |

Effects (executed in listed order, each step's effects after the snapshot is committed and projected):

`project` (the commit projection: `data-ui-state`, `data-ui-activity`, `data-ui-result`, trigger `aria-expanded`/`aria-controls`, dialog id, naming relations; runs on every accepted step); `request(value, reason, event, commit)` (calls `onOpenRequest` or dispatches `ui-open-request`; when not cancelled and `commit` is true it sends `COMMIT`; when cancelled and the reason is `escape` it calls `consume`); `nativeShow(invoker)` (records the focused element and the explicit invoker, calls `showModal()` in try/catch, then samples and sends `OBSERVED`); `nativeHide` (calls `close()`, then samples and sends `OBSERVED`); `closeDescendants` (closes every open `dialog[open]` descendant, innermost first); `startModality` (registers the dialog in the stack, `hideOutside`, `keepVisible`, `preventScroll`); `stopModality` (releases them and removes the stack entry); `startDismissal(generation)` (document `keydown`; dialog `pointerdown`, `pointerup`, `pointercancel` for G; resets G); `stopDismissal`; `enter(generation)` (sends `ENTER` to P; if P completed synchronously, applies `focusEnter` inline; the `ENTERED` event is queued by P); `queueNotify(generation)` (sends `NOTIFY` to V); `focusEnter` (the priority list of 5.3); `snapshotFocus` (records whether focus is inside the dialog now); `focusRestore` (5.3); `exit(generation)` (sends `EXIT` to P); `notify(open)` (`onOpenChange` or `ui-open-change`); `consume` (marks the keydown for `preventDefault()`); `callCancel` (calls `onCancel` with the native `cancel` event); `veto` (marks the `cancel` for `preventDefault()`); `rebind` (re-resolves trigger, close parts, regions); `release` (stops listeners, closes the dialog silently, closes descendants, restores writes, stops owners, leaves the stack).

Helpers used in the table:

* **ASK(v, reason)** (the single request routine): if `v` equals actual visibility (V in `open` for `false`, in `closed` for `true`) then `ignored('already v')`. If `controlled` and `intent !== v` then `pending = {v, reason}`, effect `request(commit: false)`, plus `consume` when the reason is `escape` or the dismissal came from `native`; state unchanged; accepted. If `controlled` and `intent === v` then treat as `COMMIT(v)` without a request. If uncontrolled then effect `request(commit: reason !== 'escape')`; for `escape` the controller does not close, it lets the platform run (5.4).
* **COMMIT(v)**: from `closed` with `true` go to `opening` with `nativeShow`; from `open` with `false` go to `closing` with `snapshotFocus`, `closeDescendants`, `nativeHide`.
* **APPLY(options')**: validate (invalid then `rejected('invalid option …')`, state unchanged); control mode differs from `controlled` then `rejected('control mode cannot change during an attachment')`; otherwise set `options`, clear `pending`, and project. Additionally: effect `rebind` when `trigger` changed; if `controlled` and `options'.open !== intent`, set `intent`; a new `true` is `COMMIT(true)`, a new `false` is `COMMIT(false)`; send `SKIP` to P when `presenceTimeout` became 0 while a phase is waiting.

Transition table. Every unlisted state and event pair is `ignored('<event> has no transition in <state>')` by the runtime.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| (attach) | initial `UPDATE` | options valid | `closed` (or `open` when the dialog is already modal, see the adoption row) | options, `controlled`, `intent` set | `project`; `rebind`; then `SHOW{default-open}` when uncontrolled with `defaultOpen`, or `COMMIT(true)` when controlled with `open: true` | accepted |
| (attach) | initial `UPDATE` | dialog already `open && :modal` | `open` | `generation + 1`, `entered` true | `project`; `startModality`; `startDismissal`; `notify(true)`; no focus entry (adoption, 4.3) | accepted |
| `closed` | `UPDATE` | valid, same mode | `closed` | APPLY | `project`; new intent `true` then `COMMIT(true)` | accepted |
| `closed` | `UPDATE` | invalid, or mode differs | `closed` | none | none | rejected |
| `closed` | `SHOW` | `reason` is `command`, controlled, `intent !== true` | `closed` | `pending` set | `request(commit: false)` | accepted |
| `closed` | `SHOW` | otherwise | `opening` | `pending` cleared | `nativeShow(invoker)` | accepted |
| `closed` | `HIDE` | any | `closed` | none | none | ignored('already closed') |
| `closed` | `COMMIT` | value `true` | `opening` | `pending` cleared | `nativeShow(invoker)` | accepted |
| `closed` | `COMMIT` | value `false` | `closed` | `pending` cleared | none | ignored('already closed') |
| `closed` | `PRESS` | trigger usable | by ASK(true, 'trigger') with the trigger as invoker | per ASK | per ASK | per ASK |
| `closed` | `OBSERVED` | `open` | `open` | `generation + 1`, `pending` cleared, `entered` false | `project`; `startModality`; `startDismissal(generation)`; `enter(generation)`; `queueNotify(generation)` | accepted (a host's `showModal()` or a post-command sample) |
| `closed` | `OBSERVED` | not `open` | `closed` | none | none | ignored('unchanged') |
| `closed` | `REFRESH` | dialog is open and modal | `closed` | none | `project`; `rebind`; sample then `OBSERVED` | accepted |
| `closed` | `REFRESH` | otherwise | `closed` | none | `project`; `rebind` | accepted |
| `closed` | `ESCAPE`, `OUTSIDE`, `CLOSE_PART`, `CANCEL`, `BEFORE_CLOSE`, `ENTERED`, `NOTIFY` | any | `closed` | none | none | ignored('not open') |
| `opening` | `OBSERVED` | `open` | `open` | as `closed` + `OBSERVED(open)` | as above | accepted |
| `opening` | `OBSERVED` | not `open` | `closed` | `pending` cleared | `project` | accepted (`showModal()` threw, a host `beforetoggle` cancelled it, or the dialog was open non-modally; no notification) |
| `opening` | `UPDATE` | valid | `opening` | APPLY (effects deferred to the outcome) | `project` | accepted |
| `opening` | `SHOW`, `HIDE`, `PRESS`, `ESCAPE`, `OUTSIDE`, `CLOSE_PART`, `CANCEL` | any | `opening` | none | none | ignored('transition in progress') |
| `open` | `ENTERED` | `generation` matches, not `entered` | `open` | `entered` true | `focusEnter` | accepted |
| `open` | `ENTERED` | stale generation or already entered | `open` | none | none | ignored('stale or duplicate') |
| `open` | `NOTIFY` | `generation` matches | `open` | none | `notify(true)` | accepted |
| `open` | `NOTIFY` | stale | `open` | none | none | ignored('stale generation') |
| `open` | `SHOW` | any | `open` | none | none | ignored('already open') |
| `open` | `COMMIT` | value `true` | `open` | `pending` cleared | none | ignored('already open') |
| `open` | `HIDE` | `command`, controlled, `intent !== false` | `open` | `pending` set | `request(commit: false)` | accepted |
| `open` | `HIDE` | otherwise | `closing` | `pending` cleared | `snapshotFocus`; `closeDescendants`; `nativeHide` | accepted |
| `open` | `PRESS` | any | by ASK(false, 'trigger') | per ASK | per ASK | per ASK |
| `open` | `ESCAPE` | generation matches, `keyboardDismissDisabled` | `open` | none | `consume` | accepted |
| `open` | `ESCAPE` | generation matches, enabled | by ASK(false, 'escape') | per ASK | per ASK, plus `consume` when controlled | per ASK |
| `open` | `ESCAPE` | stale | `open` | none | none | ignored('stale generation') |
| `open` | `OUTSIDE` | generation matches, `backdropDismiss`, predicate true or absent | by ASK(false, 'outside-press') | per ASK | per ASK | per ASK |
| `open` | `OUTSIDE` | otherwise | `open` | none | none | ignored('not dismissible by this press') |
| `open` | `CLOSE_PART` | any | by ASK(false, 'close-button') | per ASK | per ASK | per ASK |
| `open` | `CANCEL` | uncontrolled | `open` | none | `callCancel` | accepted (the platform proceeds unless the host vetoed) |
| `open` | `CANCEL` | controlled, event cancelable, not prevented after `callCancel` | `open` | `pending = {false, 'native'}` | `callCancel`; `veto`; `request(commit: false)` | accepted |
| `open` | `CANCEL` | controlled, otherwise | `open` | none | `callCancel` | accepted (not cancelable: the platform closes; the close is then observed) |
| `open` | `BEFORE_CLOSE` | any | `open` | none | `snapshotFocus` | accepted |
| `open` | `COMMIT` | value `false` | `closing` | `pending` cleared | `snapshotFocus`; `closeDescendants`; `nativeHide` | accepted |
| `open` | `OBSERVED` | not `open` | `closed` | `pending` cleared | `project`; `stopDismissal`; `stopModality`; `focusRestore`; `exit(generation)`; `notify(false)` | accepted (Escape, a host's `close()`, `<form method="dialog">`, `closedby`) |
| `open` | `OBSERVED` | `open` | `open` | none | none | ignored('unchanged; coalesced observation') |
| `open` | `UPDATE` | valid, same mode | `open` | APPLY | `project`; per APPLY | accepted |
| `open` | `UPDATE` | invalid, or mode differs | `open` | none | none | rejected |
| `open` | `REFRESH` | any | `open` | none | `project`; `rebind`; sample then `OBSERVED` | accepted |
| `closing` | `OBSERVED` | not `open` | `closed` | `pending` cleared | as `open` + `OBSERVED(closed)` | accepted |
| `closing` | `OBSERVED` | `open` | `open` | none | `project` | accepted (the close did not happen; modality was never released) |
| `closing` | `UPDATE` | valid | `closing` | APPLY (effects deferred) | `project` | accepted |
| `closing` | others | any | `closing` | none | none | ignored('transition in progress') |
| not `destroyed` | `DESTROY` | any | `destroyed` | none | `release` | accepted |
| `destroyed` | any | any | `destroyed` | none | none | ignored('destroyed') |

Effect ordering and reentrancy.

1. The owner commits the snapshot, runs the commit projection, then runs the step's effects in the order listed. A host callback invoked by `request`, `notify` or `callCancel` that calls `show()`, `hide()`, `update()` or `destroy()` is queued behind the current step and processed in order after it (shared rules 4).
2. For a user opening: `request` runs inside the step that handles `PRESS`. If the host does not cancel it, the effect sends `COMMIT`; `nativeShow` runs in the next step, `showModal()` opens the dialog synchronously, and the sample reports `OBSERVED`. In the `OBSERVED(open)` step `enter` sends `ENTER` to P. When nothing is awaited P finishes inside that call and queues `ENTERED`; `queueNotify` queues `NOTIFY` after it, so the queue order is `ENTERED` (focus entry) then `NOTIFY` (`ui-open-change {open:true}`): focus is in place when the host is told, as before (B-05). When something is awaited `ENTERED` arrives later and `NOTIFY` is processed first: the host is told at once and focus follows the entry phase.
3. For a close: `snapshotFocus` runs before `close()`, while focus is still where the user left it, so `focusRestore` can decide later. `focusRestore` runs after `stopModality` (so an invoker that `hideOutside` hid is exposed again before it is focused) and before `notify(false)` (host handlers see the final focus).
4. Late observations are harmless: `OBSERVED` always samples the dialog and compares it with the machine's state. The `open` mutation callback (a microtask) and the `close` event (a task) both arrive for one close; the first moves V to `closed`, the second is `ignored('unchanged')`. One close produces exactly one `ui-open-change`.
5. An asynchronous completion (a hook promise, an animation `finished`, the presence timeout) carries a generation or operation id and is dropped when stale. After `DESTROY` the owners are stopped, so late sends are counted by the runtime (`lateCallbacks`) and discarded.
6. Escape in uncontrolled mode runs `request` inside the keydown handler. A host that cancels it makes the controller call `preventDefault()` there. A host that does not, makes the controller do nothing; the platform's default action then runs after the keydown dispatch completes and produces `cancel` and `close`.

### 6.2 Machine P: `presence`

States: `idle`, `entering`, `exiting`. Context `{op, generation, phase}` (`op` is a monotonic operation id). P holds V's `send` and the dialog. Effects: `probe(phase, op)` (reads the DOM and the hook, decides whether anything must be awaited), `project(phase or null)` (writes or removes `data-ui-transition` through `projectExtension`), `start(op)` (starts the waits and the timeout in a child scope), `cancel` (cancels the current waits and timer), `finish(phase, generation)` (for an entry sends `ENTERED {generation}` to V).

`probe` does this, synchronously: it calls `onEnter(dialog)` or `onExit(dialog)` once (a synchronous throw is swallowed and counts as complete). It then decides **nothing to await** when any of these holds: `presenceTimeout` is 0; the user prefers reduced motion (`matchMedia('(prefers-reduced-motion: reduce)').matches`, P-07); the hook returned no thenable **and** `dialog.getAnimations({subtree: true})` contains no animation with a finite `endTime`. Infinite animations (spinners) are ignored (N-11). Otherwise it sends `WAIT`. When it must await, `start` observes the hook promise (a rejection counts as settled; the promise is always handled) and the `finished` promises of the finite animations (a cancelled animation counts as finished), with one timer of `presenceTimeout` ms from `life.timeout`. The first of "everything settled" and "timeout" sends `DONE` or `TIMEOUT`.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| any | `ENTER {generation}` | not stopped | `idle` | `op + 1`, `phase = 'enter'`, `generation` | `cancel`; `project(null)`; `probe('enter', op)` | accepted |
| any | `EXIT {generation}` | not stopped | `idle` | `op + 1`, `phase = 'exit'`, `generation` | `cancel`; `project(null)`; `probe('exit', op)` | accepted |
| `idle` | `WAIT {op}` | `op` current, phase `enter` | `entering` | none | `project('entering')`; `start(op)` | accepted |
| `idle` | `WAIT {op}` | `op` current, phase `exit` | `exiting` | none | `project('exiting')`; `start(op)` | accepted |
| `idle` | `NONE {op}` | `op` current | `idle` | none | `finish(phase, generation)` | accepted |
| `idle`, `entering`, `exiting` | `WAIT` or `NONE` | stale `op` | unchanged | none | none | ignored('stale operation') |
| `entering` | `DONE {op}` or `TIMEOUT {op}` | `op` current | `idle` | none | `cancel`; `project(null)`; `finish('enter', generation)` | accepted |
| `exiting` | `DONE {op}` or `TIMEOUT {op}` | `op` current | `idle` | none | `cancel`; `project(null)`; `finish('exit', generation)` | accepted |
| `entering`, `exiting` | `DONE`, `TIMEOUT` | stale `op` | unchanged | none | none | ignored('stale operation') |
| `idle` | `DONE`, `TIMEOUT` | any | `idle` | none | none | ignored('nothing to complete') |
| any | `SKIP` | `presenceTimeout` became 0 | `idle` | `op + 1` | `cancel`; `project(null)`; `finish(phase, generation)` | accepted |
| any | `DESTROY` | any | stopped | none | `cancel`; `project(null)` | accepted |

`finish('exit', …)` sends nothing to V: the dialog is already closed, restoration has already run and the outside effects are already released. The exit phase is a projection and a hook completion only. The presence phase never feeds back into whether the dialog is open: the `open` token and `aria-expanded` never wait for an animation (P-14).

A dialog that closes while a phase is waiting: V sends `EXIT`, which cancels the entry wait (`op` changes) before `probe('exit')`; the late entry resolution is then a stale `WAIT`/`DONE`/`TIMEOUT` and is dropped. A reopen during `exiting` does the reverse. The old exit hook's promise may still resolve later; its `op` is stale.

### 6.3 Machine G: `press` (backdrop gesture)

States: `idle`, `armed`. Context `{pointerId}`. Events: `DOWN {pointerId, outside, primary}`, `UP {pointerId, outside, target, event}`, `CANCEL {pointerId}`, `RESET`, `DESTROY`. The listeners (on the dialog, created by `startDismissal`, so they exist only while open) compute `outside` from N-6 and `primary` from `event.button === 0`. Effect `report(target, event)` sends `OUTSIDE {generation, target, event}` to V.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `idle` | `DOWN` | `outside` and `primary` | `armed` | `pointerId` | none | accepted |
| `idle` | `DOWN` | otherwise | `idle` | none | none | ignored('press starts inside or is not primary') |
| `idle` | `UP`, `CANCEL` | any | `idle` | none | none | ignored('no press in progress') |
| `armed` | `UP` | same `pointerId`, `outside` | `idle` | cleared | `report(target, event)` | accepted |
| `armed` | `UP` | same `pointerId`, not `outside` | `idle` | cleared | none | ignored('released inside') |
| `armed` | `UP`, `CANCEL` | other `pointerId` | `armed` | none | none | ignored('other pointer') |
| `armed` | `CANCEL` | same `pointerId` | `idle` | cleared | none | accepted |
| `armed` | `DOWN` | `outside` and `primary` | `armed` | new `pointerId` | none | accepted (restart) |
| `armed` | `DOWN` | otherwise | `idle` | cleared | none | accepted |
| any | `RESET`, `DESTROY` | any | `idle` or stopped | cleared | none | accepted |

G is reset by `startDismissal` and stopped with it. Whether the completed press dismisses (`backdropDismiss`, the predicate) is V's decision, so a changed option applies to the next press (MODAL-005).

### 6.4 Initialisation, option changes, refresh, disconnect and destroy

| Situation | Behaviour |
| --- | --- |
| Initialisation | `attachDialog` validates the snapshot, claims the lifetime (`lifetime(root, 'dialog')`), resolves parts, creates owners P, G, then V, subscribes to modality (`observeModality(life, document)`), registers the dialog `cancel`, `close`, `beforetoggle` and delegated `click` listeners, the `open` attribute observer and the trigger `click` listener, sends the initial `UPDATE`, then `SHOW` if `defaultOpen` (uncontrolled) or `COMMIT(true)` if `open` is `true` (controlled). A dialog already open modally is adopted (4.3). |
| Options change | `update()` and `.options` send `UPDATE` with the complete snapshot. Attribute changes recompose the snapshot through `UiElement`. Listeners read the live snapshot at event time, so a changed `backdropDismiss`, predicate or `keyboardDismissDisabled` applies to the next input without restarting them. |
| Refresh | `refresh()` sends `REFRESH`. The element sends it after batched subtree mutations when the structure is unchanged. |
| Structure change | `UiElement` destroys and reattaches (new owners; `defaultOpen` applies again). The destroy closes an open dialog. |
| Disconnect | `UiElement` releases: V receives `DESTROY`. The dialog is closed silently (also when it is detached, N-2) and descendants are closed. Nothing is preserved (`preserve()` returns `{}`). Reconnect starts closed and re-applies `defaultOpen` or the initial `open` of the explicit options. |
| Destroy | Idempotent. A second call is ignored by the stopped owner. A destroyed handle's methods are inert and cannot affect a later attachment on the same root, because every effect checks that its owner is alive and the listener scope is destroyed. |
| Adoption | Disconnect releases the old document's resources (modality, stack, hiding, scroll prevention); connecting in the new document acquires new ones. |

### 6.5 Resources

Held per attachment: owners V, P, G (`machines`), `attachments`, dialog listeners (`cancel`, `close`, `beforetoggle`, `click`), the `open` attribute `MutationObserver`, the trigger `click` listener, the modality subscription. Held per open generation: document `keydown`; dialog `pointerdown`, `pointerup`, `pointercancel`; the stack entry; the `hideOutside` observer and `keepVisible` hold; the scroll-prevention hold; the presence wait (hook subscription, animation `finished` waiters, the `presenceTimeout` timer) while a phase is active. All of it returns to the idle baseline when the dialog closes (the presence wait when its phase ends); everything returns to zero when the instance is removed (`expectReleased`).

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-dialog` | `data-ui-ready` `"true"` or `"false"` | Attached and reconciled, or waiting or invalid | `UiElement` lifecycle machine | none |
| Dialog | `data-ui-root="dialog"` | Instance boundary | `lifetime` | none |
| Dialog | `data-ui-state` token `open` | The dialog is actually open (also during the instant `closing` window, so listeners see the token until the platform has closed it) | V (`open`, `closing`), confirmed by observation | `dialog[open]`, `:modal` |
| Dialog | `data-ui-activity` `idle`, `loading`, `working` | Host-reported content activity. Never affects modality. Written while open and while closed. | the `activity` option | none |
| Dialog | `data-ui-result` `none`, `success`, `error`, `cancelled` | Host-reported outcome. | the `result` option | none |
| Dialog | `data-ui-transition` `entering`, `exiting` | Presence phase; absent otherwise. Not a state token. | P | RAC `data-entering`, `data-exiting` |
| Trigger | `aria-expanded` `"true"`/`"false"` | Actual visibility | V | the semantic attribute is the counterpart |
| Trigger | `aria-controls` = dialog id | The relationship, written while attached | V | |
| Dialog | `aria-labelledby`, `aria-describedby` (fallbacks only) | The naming wiring of 5.6 | V (`project`) | RAC title slot id, description slot id |
| Dialog | `id` (only when absent and needed) | A generated `ui-dialog-<n>` | `generateId` | |

Not projected, on purpose: `data-ui-state` on the trigger, the host or any part (the trigger's own family owns its `data-ui-state`; source `isPressed={state.isOpen}` is covered by `aria-expanded`, P-22); `data-ui-trigger` (the vocabulary `dialog` names the opener of a popup, written by popover; the modal has no source counterpart); `role`, `aria-modal`, `aria-haspopup`, `aria-details`, `tabindex`, `popovertarget`; every state token other than `open`. The CSS-facing aliases that already existed (`dialog[open]`, `.ui-dialog`, `.ui-drawer`, `.ui-dialog-content`, `.ui-dialog-footer`, `::backdrop`) are unchanged. No compatibility alias is created for RAC's `data-entering` or `data-exiting`.

## 8. Acceptance matrix

One spec file, `tests/browser/modal.spec.js`, plain JavaScript, using `componentFile` and `expectReleased` as `verifyReleased`. Entry `/build/elements/dialog.js`, tags `['ui-dialog']`, `controlledClock: true` (the presence timeout and the controlled-request timeout cases need the fake clock). `styleOwnership` is exactly the table in 5.5: `[{selector: 'html', properties: ['overflow-x', 'overflow-y', 'padding-right']}]`. Direct-attachment cases import `/build/behaviours/dialog.js` and may call `destroy()`; they are separate from the element cases that rely on disconnection. Reserved unregistered tags exist for the upgrade case of MODAL-013, one per file attempt.

Totals: **227 matrix rows, 226 of them browser rows producing 335 named browser cases** once the generated rows are expanded (the `Cases` column is the number of generated cases for a row: each option, each press path, each invalid value). One row is non-browser evidence (MODAL-113). Every title begins with its requirement ID, as the conventions require. Per requirement:

| Requirement | Rows | Cases |
| --- | --- | --- |
| MODAL-001 | 8 | 10 |
| MODAL-002 | 7 | 7 |
| MODAL-003 | 13 | 20 |
| MODAL-004 | 12 | 17 |
| MODAL-005 | 10 | 15 |
| MODAL-006 | 11 | 15 |
| MODAL-007 | 8 | 9 |
| MODAL-008 | 12 | 13 |
| MODAL-009 | 13 | 17 |
| MODAL-010 | 7 | 9 |
| MODAL-011 | 5 | 5 |
| MODAL-012 | 8 | 10 |
| MODAL-013 | 12 | 25 |
| MODAL-014 | 11 | 14 |
| MODAL-015 | 7 | 10 |
| MODAL-016 | 3 | 4 |
| MODAL-101 | 7 | 7 |
| MODAL-102 | 12 | 19 |
| MODAL-103 | 7 | 14 |
| MODAL-104 | 10 | 14 |
| MODAL-105 | 9 | 10 |
| MODAL-106 | 9 | 18 |
| MODAL-107 | 4 | 8 |
| MODAL-108 | 5 | 5 |
| MODAL-109 | 4 | 27 |
| MODAL-110 | 6 | 6 |
| MODAL-111 | 4 | 5 |
| MODAL-112 | 2 | 2 |
| MODAL-113 | 1 | 0 |

Brief requirements MODAL-001 to MODAL-016 are each expanded above into independently observable cases. New requirements resolved by this contract: **MODAL-101** legacy compatibility, **102** controlled open intent, **103** request cancellation and the event contract, **104** trigger relationship, **105** naming and description wiring, **106** focus option forms and edge cases, **107** descendant closing and the modal registry, **108** public projections, **109** option validation, **110** native openers, non-modal dialogs and platform dismissal, **111** reentrancy and coalescing, **112** reusable surface, **113** React adapter compatibility (non-browser).

Fixture rules (no authored CSS, per the browser contract):

* **STD fixture.** `<button id="outside-a">`, `<ui-dialog>` containing a `trigger` part, a `dialog` part named by a `title` part, a `close` part, a `content` region with a text input and a button, a `footer` region with two buttons, and a second text input `<input id="outside-input">` after the element. Listeners for `ui-open-request` and `ui-open-change` are attached in the mount `initialise` callback and write to a log; the dialog's `cancel` and `close` are logged the same way.
* Intrinsic geometry only. The UA dialog box is centred and smaller than the viewport, so the backdrop is the remaining viewport and rectangles are read from `getBoundingClientRect()`. A tall page is a `<canvas width height>` spacer; long dialog content is a sized `<canvas>`.
* Nesting cases open every overlay with a **real click** (N-4: scripted back-to-back openings are grouped by the platform). Real mouse input is used for every press path and for the wheel.
* Presence cases use host-owned deferred promises for hooks and real Web Animations started from a hook (`element.animate`) and finished with `animation.finish()`. The clock does not drive them; it drives only `presenceTimeout`.
* Reduced motion uses `page.emulateMedia({reducedMotion: 'reduce'})` with the reset registered through `suite.trackHostCleanup`.
* Tab-order and focus cases use text inputs (WebKit does not tab onto buttons in Playwright, and does not focus a button on a click, D-017). Cases that assert an engine difference carry a comment and still assert something in every engine.
* Synthetic input is used only where trusted input cannot be generated, and the case title says so: `isComposing` Escape (MODAL-004) and `pointercancel` (MODAL-005).

Known evidence gaps (recorded, not hidden, and not counted as passing): **G-01** touch and pen outside presses need a touch project; the matrix uses a mouse. **G-02** assistive-technology behaviour (screen-reader announcement of the dialog, its description, the effect of `aria-hidden` on outside content) is manual evidence only; the role locators prove the accessibility tree, not a screen reader. **G-03** physical Safari and iOS behaviour, including the iOS scroll-prevention strategy (P-21), the 500 ms refocus workaround of the source and VoiceOver cursor movement. **G-04** exit and entry animation driven by authored CSS (`transition-behavior: allow-discrete` as `overlays.css` does) is represented by Web Animations started from hooks; the suite loads no stylesheet. **G-05** an engine without dialog `beforetoggle` and a host-direct `close()` decides focus ownership at observation time (5.3); the three test engines all fire `beforetoggle`, so the fallback is documented but unexercised. **G-06** the native Android back gesture and other non-keyboard `cancel` sources are exercised only through `requestClose()`. **G-07** `UNSTABLE_overrideFocus`, the source's private no-scroll `focus()` override, is not reproducible and is not required.

### Matrix

| Requirement ID | Source or rationale | Setup and input | Observable result | Browser projects | Case title | Cases |
| --- | --- | --- | --- | --- | --- | --- |
| MODAL-001 | Brief 001; native authority | STD fixture, no `default-open`. Record REQ, CHG and the dialog's `cancel`/`close`. Read state without interacting. | `dialog.open` false, `:modal` false, no `data-ui-state` on the dialog, trigger `aria-expanded="false"` and `aria-controls` equal to the dialog id; no REQ, no CHG. | chromium, firefox, webkit | MODAL-001 a closed dialog reports no visibility and sends nothing | 1 |
| MODAL-001 | Brief 001; K07 | STD with the `default-open` attribute; listeners attached in the mount `initialise` callback. | Dialog is open and `:modal`; `data-ui-state="open"`; trigger `aria-expanded="true"`; exactly one CHG `{open:true}`; no REQ; focus is inside the dialog. | chromium, firefox, webkit | MODAL-001 default-open attribute opens the dialog once at attachment | 1 |
| MODAL-001 | Brief 001; shared rules 6 (precedence) | `.options = {defaultOpen:false}` assigned before connection with the `default-open` attribute present; then `.options = {defaultOpen:true}` with the attribute absent. | First: closed (explicit field beats attribute). Second: open. Each case has one CHG at most. | chromium, firefox, webkit | MODAL-001 an explicit defaultOpen option takes precedence over the attribute | 2 |
| MODAL-001 | Brief 001 | STD. `el.show()`, then `el.hide()`. | After `show()`: open, `:modal`, token `open`, trigger `aria-expanded="true"`, CHG `[true]`, no REQ (commands do not request in uncontrolled mode). After `hide()`: closed, token absent, CHG `[true,false]`. | chromium, firefox, webkit | MODAL-001 show and hide open and close the native modal with one change each | 1 |
| MODAL-001 | Brief 001 | STD. `el.show()` twice; separately `el.hide()` on a closed dialog. | No second CHG, no error, state unchanged (the machine ignores the event). | chromium, firefox, webkit | MODAL-001 show when open and hide when closed are ignored | 2 |
| MODAL-001 | Brief 001; shared rules 5 | Direct `attachDialog(dialogEl, {onOpenChange})` on a connected dialog; `handle.show()`, read `handle.open`, `handle.hide()`. | Callback receives `true` then `false`, each once; `handle.open` equals actual visibility at each step; `handle.update(sameOptions)` and `handle.refresh()` emit nothing. | chromium, firefox, webkit | MODAL-001 direct attachment reports actual visibility through onOpenChange and the open readout | 1 |
| MODAL-001 | Brief 001; browser contract (accepted intent) | STD. Click the trigger with the mouse (REQ not cancelled). | One REQ `{value:true, reason:'trigger'}` then native open then one CHG `{open:true}`, in that order; dialog `:modal`. | chromium, firefox, webkit | MODAL-001 an accepted trigger press requests once and opens once | 1 |
| MODAL-001 | Brief 001; native modality (shared rules 8) | STD open. `document.elementFromPoint` at the centre of an outside button; press Tab four times from a text input in the dialog with a text input outside. | Hit test returns the dialog (its backdrop), never the outside button; focus never lands on the outside input; `:modal` matches. | chromium, firefox, webkit | MODAL-001 an open dialog is modal through the browser with no controller focus trap | 1 |
| MODAL-002 | Brief 002; K12 | Dialog with host `aria-labelledby` naming a visible heading. Closed, then open. | `getByRole('dialog', {name})` finds nothing while closed and finds it while open. The controller wrote no `role`, `aria-modal` or `aria-label`. | chromium, firefox, webkit | MODAL-002 a dialog is named by its labelling heading and absent from the tree while closed | 1 |
| MODAL-002 | Brief 002 | Dialog with `aria-label` only (no heading). Open. | `getByRole('dialog', {name:'Edit profile'})` matches. | chromium, firefox, webkit | MODAL-002 a dialog can be named with aria-label | 1 |
| MODAL-002 | Brief 002 | Dialog with `aria-describedby` pointing at a paragraph. Open. | `getByRole('dialog', {name, description})` matches the paragraph text. | chromium, firefox, webkit | MODAL-002 a dialog description is exposed | 1 |
| MODAL-002 | Brief 002; source `role` 'alertdialog' | Dialog authored with `role="alertdialog"`, name and `aria-describedby`. Open and close; update options in between. | `getByRole('alertdialog', {name, description})` matches; the `role` attribute is still `alertdialog` throughout and after destroy (host-owned, never rewritten); `getByRole('dialog')` does not match it. | chromium, firefox, webkit | MODAL-002 an alertdialog is exposed with its name and description and its role stays host-owned | 1 |
| MODAL-002 | Brief 002; long content | Dialog whose content is a tall `<canvas height=2000>` between the heading (`tabindex=-1`, `initialFocus: () => heading`) and a footer button. Open with `show()`. | Focus is on the heading; the dialog's `scrollTop` is 0; the footer button is not focused; the dialog is still named by the heading. | chromium, firefox, webkit | MODAL-002 a focusable heading takes focus for long content | 1 |
| MODAL-002 | Brief 002; long content | Same markup with no `initialFocus`, an input in content after the canvas. Open. | Focus is on that input (the default content-field rule), the dialog is open, and the name is unchanged. | chromium, firefox, webkit | MODAL-002 long content with a default focus target opens without losing the name | 1 |
| MODAL-002 | Brief 002; source dev warning | Dialog with no `aria-label`, no `aria-labelledby`, no title part. Open and close. | It opens and closes; `getByRole('dialog')` exposes an empty name; the controller wrote no naming attribute and logged nothing (the source's development warning is not reproduced, recorded as P-11). The case is also a negative control for 105. | chromium, firefox, webkit | MODAL-002 an unnamed dialog still works and the controller invents no name | 1 |
| MODAL-003 | Brief 003; legacy priority 1 | STD with content field, footer button and `initialFocus: fieldB` (an element). `show()`. | Focus is on `fieldB`, not the first field. | chromium, firefox, webkit | MODAL-003 an explicit initialFocus element wins | 1 |
| MODAL-003 | Brief 003 | `initialFocus` is a function returning a different element on each call; open, close, open. | Each open focuses the element returned for that open (the function is called once per open, after the dialog is open). | chromium, firefox, webkit | MODAL-003 an initialFocus function is evaluated on every open | 1 |
| MODAL-003 | Brief 003; legacy priority 2 | Content has a disabled input, a `type=hidden` input, a link, then an enabled text input; footer has a button. | Focus is on the enabled text input (disabled and hidden skipped; field beats the earlier link). | chromium, firefox, webkit | MODAL-003 the first enabled content field is the default focus target | 1 |
| MODAL-003 | Brief 003; legacy priority 3 | Content has a link and a button but no field; footer has a button. | Focus is on the link (first focusable in content). | chromium, firefox, webkit | MODAL-003 content focusables are used when there is no field | 1 |
| MODAL-003 | Brief 003; legacy priority 4 | Content has text only; footer has Cancel and Confirm; a `close` part sits in the heading before them. | Focus is on Cancel; the close part is not chosen. | chromium, firefox, webkit | MODAL-003 the footer is used when content has nothing focusable | 1 |
| MODAL-003 | Brief 003; legacy class aliases (P-09) | Regions marked only with `.ui-dialog-content` and `.ui-dialog-footer` classes (no `data-ui-part`); one case per region. | Same priorities as with the parts. | chromium, firefox, webkit | MODAL-003 legacy ui-dialog-content and ui-dialog-footer classes still mark the regions | 2 |
| MODAL-003 | Brief 003; legacy `null` | Dialog with a close part and plain text only; no regions. | The controller moves nothing; focus is wherever `showModal()` put it (the first focusable, the close part). | chromium, firefox, webkit | MODAL-003 with no candidate the platform's own focus is kept | 1 |
| MODAL-003 | Brief 003 (heading focus) | `initialFocus` is a heading with `tabindex=-1` in a dialog that also has a field. | The heading is focused (explicit target beats the field). | chromium, firefox, webkit | MODAL-003 a heading can be the explicit initial focus | 1 |
| MODAL-003 | Brief 003; keyboard restoration | Focus the trigger with the keyboard, press Enter, then Escape. | Dialog closes; focus is on the trigger. | chromium, firefox, webkit | MODAL-003 keyboard opening and Escape restore focus to the trigger | 1 |
| MODAL-003 | Brief 003; D-017 pointer restoration | Mouse-click the trigger; then close with the close part. (WebKit does not focus a button on click, so the case asserts restoration to the trigger regardless: the trigger part is the invoker.) | Focus is on the trigger in all engines. | chromium, firefox, webkit | MODAL-003 pointer opening restores focus to the trigger even where the click did not focus it | 1 |
| MODAL-003 | Brief 003; explicit invoker | Opener is an outside button that the pointer clicked (no focus in WebKit); script calls `el.show(button)`; close with Escape. | Focus is on `button` (the explicit argument beats the element focused at open and the trigger part). | chromium, firefox, webkit | MODAL-003 show(invoker) restores focus to the explicit invoker | 1 |
| MODAL-003 | Brief 003; P-05 order of invokers | A: `invoker` option set, focus on body at open, no trigger part. B: element A1 focused at open, `invoker` option B1 set. C: only element focused at open. D: nothing but a trigger part opened by `show()` with focus on body. | Restoration goes to A: option; B: option B1 (explicit beats implicit); C: the focused element; D: the trigger part. | chromium, firefox, webkit | MODAL-003 restoration target precedence is argument, invoker option, focused element, trigger part | 4 |
| MODAL-003 | Brief 003; every dismissal path | Open with the trigger; close through each of: `hide()`, Escape, close part, backdrop press (`backdropDismiss`). | Each path leaves focus on the trigger, restored before the CHG listener runs. | chromium, firefox, webkit | MODAL-003 every dismissal path restores focus before the change notification | 4 |
| MODAL-004 | Brief 004; D-018 | STD open; press Escape. Record REQ, the dialog's `cancel` (with `cancelable`) and `close`, and CHG. | REQ `{value:false, reason:'escape', originalEvent: KeyboardEvent}` once, then `cancel` once, then `close` once, then CHG `{open:false}` once; focus on the trigger. | chromium, firefox, webkit | MODAL-004 Escape closes with one request, one cancel, one close and one change | 1 |
| MODAL-004 | Brief 004 (prevented) | A `ui-open-request` listener cancels the request. Press Escape three times. | Stays open; no `cancel`, no `close`, no CHG; one REQ per press (three in total); the keydown was consumed so the platform never tried to close (Chromium would otherwise close on the second press). | chromium, firefox, webkit | MODAL-004 a cancelled Escape request keeps the dialog open however often it is pressed | 1 |
| MODAL-004 | Brief 004; legacy onCancel (engine note) | Direct attachment with `onCancel(event) {event.preventDefault()}`. Press Escape once, then again without any pointer or key activation in between. | First Escape: `onCancel` called with the native `cancel` event; dialog stays open. Second Escape: `cancel` is no longer cancelable in every engine (anti-abuse rule, measured) and the dialog closes. Documented in the case; REQ and CHG counts asserted for both presses. | chromium, firefox, webkit | MODAL-004 onCancel can veto the first Escape and the platform overrides a repeat | 1 |
| MODAL-004 | Brief 004 | `onCancel` spy; close with `hide()`, with the close part and with the backdrop. | `onCancel` is called only for platform cancels (Escape), never for controller-initiated closes. | chromium, firefox, webkit | MODAL-004 onCancel is not called for hide, close part or backdrop closes | 1 |
| MODAL-004 | Brief 004; `isKeyboardDismissDisabled` | `keyboard-dismiss-disabled` attribute present. Press Escape three times; then `hide()`; reopen; click the close part. | No REQ, no `cancel`, no close from Escape in any engine; `hide()` and the close part still close (one CHG each). | chromium, firefox, webkit | MODAL-004 keyboardDismissDisabled blocks Escape only | 2 |
| MODAL-004 | Brief 004; nested handler | A keydown listener on an input inside the dialog calls `preventDefault()` for Escape. | Dialog stays open; no REQ; no `cancel`. | chromium, firefox, webkit | MODAL-004 an Escape already handled by content does not dismiss | 1 |
| MODAL-004 | Brief 004; K04 composition; SIMULATION (synthetic key event) | Dispatch `keydown` Escape with `isComposing: true` on an input in the dialog (synthetic: trusted IME input cannot be generated). | No REQ and the controller does not call `preventDefault()`. | chromium, firefox, webkit | MODAL-004 Escape during IME composition is ignored (simulated) | 1 |
| MODAL-004 | Brief 004 (close buttons) | STD open; click the close part. | REQ `{false,'close-button', originalEvent: click}` once, close, one CHG, focus restored. | chromium, firefox, webkit | MODAL-004 the close part closes with one request and one change | 1 |
| MODAL-004 | Brief 004 | Close part focused; press Enter, and in a second case Space. | Each closes once (native button activation, one REQ). | chromium, firefox, webkit | MODAL-004 the close part works from the keyboard | 2 |
| MODAL-004 | Brief 004; dynamic parts | Header and footer both carry a close part. Then add a third close part after attachment and remove the first. | Every present close part closes the dialog once; the added one works after reconciliation; the removed one does nothing and has no listener. | chromium, firefox, webkit | MODAL-004 several and dynamically changing close parts all work | 2 |
| MODAL-004 | Brief 004; controller-vs-platform | Cancel the REQ for the close part. | Dialog stays open, no CHG. | chromium, firefox, webkit | MODAL-004 a cancelled close-part request keeps the dialog open | 1 |
| MODAL-004 | Shared rules 8 (platform dismissal); PLATFORM API `requestClose()` | Uncontrolled: `dialogEl.requestClose()` with a cancelling `onCancel`, then without it. Controlled (`open:true`): `requestClose()`. | Uncontrolled: vetoed once, then closes with one CHG. Controlled: REQ `{false,'native'}` when the `cancel` is cancelable, dialog stays open until the host accepts. | chromium, firefox, webkit | MODAL-004 a platform close request is observed and honours the control mode | 3 |
| MODAL-005 | Brief 005; source `isDismissable` default false | STD, backdrop dismissal off (default). Press and release the mouse on the backdrop. | Stays open; no REQ; no CHG; focus unchanged. | chromium, firefox, webkit | MODAL-005 backdrop press is ignored by default | 1 |
| MODAL-005 | Brief 005 | `backdrop-dismiss` attribute. Mouse down and up outside the dialog's rectangle. | REQ `{false,'outside-press', originalEvent: PointerEvent}` once; dialog closes; one CHG; focus on the trigger. | chromium, firefox, webkit | MODAL-005 press and release on the backdrop dismisses when enabled | 1 |
| MODAL-005 | Brief 005 (four press paths) | `backdropDismiss`. Down and up in each combination of inside and outside the content rectangle. | Only outside to outside dismisses; inside to outside, outside to inside and inside to inside leave it open and send no REQ. | chromium, firefox, webkit | MODAL-005 only a press that starts and ends outside dismisses | 4 |
| MODAL-005 | Brief 005; dialog padding | `backdropDismiss`. Press and release 3 px inside the dialog's left edge (the UA padding: the pointer target is the dialog element, but the point is inside its rectangle). | The pointer target is the dialog but the point is inside its rectangle: no dismissal. | chromium, firefox, webkit | MODAL-005 a press on the dialog's own box is not outside | 1 |
| MODAL-005 | Source `useInteractOutside` primary button | `backdropDismiss`; right-button press and release outside. | Ignored: no REQ, stays open. | chromium, firefox, webkit | MODAL-005 a non-primary button press does not dismiss | 1 |
| MODAL-005 | Brief 005; SIMULATION (synthetic pointercancel) | Real pointer down outside, synthetic `pointercancel` on the dialog, then real pointer up outside. | No dismissal (the gesture was cancelled). | chromium, firefox, webkit | MODAL-005 a cancelled press does not dismiss (simulated cancel) | 1 |
| MODAL-005 | Source `shouldCloseOnInteractOutside` | Predicate spy returning `false`, then `true`; `backdropDismiss` on; outside press each time. | The predicate is called once per completed outside press with the pointer-up target (the dialog element). `false`: no REQ. `true`: dismissed. | chromium, firefox, webkit | MODAL-005 shouldCloseOnInteractOutside filters backdrop presses | 2 |
| MODAL-005 | Shared rules 6 (update) | Open with `backdropDismiss: false`; `.options = {backdropDismiss:true}` while open; outside press; then `.options = {}` and press again after a cancelled REQ. | First press dismisses after the update; after reverting to the default the press does nothing. No REQ for the update itself. | chromium, firefox, webkit | MODAL-005 changing backdropDismiss while open applies to the next press | 1 |
| MODAL-005 | Brief 005; repeat | `backdropDismiss`; REQ cancelled; press outside twice. | Two REQs, dialog open, no CHG; the second press is not swallowed by the first. | chromium, firefox, webkit | MODAL-005 a refused backdrop dismissal can be attempted again | 1 |
| MODAL-005 | Brief environment dimension | `<html dir="rtl">` fixture; `backdropDismiss`; the four press paths reduce to outside to outside and inside to outside. | Same results as LTR. | chromium, firefox, webkit | MODAL-005 backdrop dismissal is the same in a right-to-left document | 2 |
| MODAL-006 | Brief 006; engine fact N-4 | Parent STD with a trigger for a DOM-nested child `ui-dialog` inside its dialog. Real clicks open parent then child. Press Escape. | Child closes (one REQ and one CHG on the child); parent stays open (no REQ or CHG on the parent); focus is on the child's trigger inside the parent. | chromium, firefox, webkit | MODAL-006 Escape closes only the nested child dialog | 1 |
| MODAL-006 | Brief 006 | Continue: Escape again. | Parent closes with one REQ and CHG; focus returns to the parent's trigger. | chromium, firefox, webkit | MODAL-006 a second Escape closes the parent dialog | 1 |
| MODAL-006 | Brief 006; stack | Parent and child are siblings in the DOM (child not inside the parent); child opened from a button inside the parent via its `show()`. Escape. | Only the child closes; the parent stays open. | chromium, firefox, webkit | MODAL-006 a sibling child dialog closes alone | 1 |
| MODAL-006 | Brief 006; native popover | Dialog contains `<button popovertarget=p>` and `<div popover=auto id=p>`. Real click on the button opens the popover; press Escape twice. | First Escape closes the popover only (no REQ on the dialog); second Escape closes the dialog. | chromium, firefox, webkit | MODAL-006 a child popover consumes its own Escape | 1 |
| MODAL-006 | Brief 006; `keyboardDismissDisabled` | As above with `keyboard-dismiss-disabled` on the dialog; Escape three times. | First closes the popover; later presses do not close the dialog. | chromium, firefox, webkit | MODAL-006 the popover still closes first when the dialog disables keyboard dismissal | 1 |
| MODAL-006 | Brief 006 | Open the popover; click inside the dialog content outside the popover. | The popover light-dismisses; the dialog stays open; no REQ or CHG on the dialog. | chromium, firefox, webkit | MODAL-006 light-dismissing a child popover leaves the dialog open | 1 |
| MODAL-006 | Brief 006 | Nested child with `backdropDismiss`; parent also `backdropDismiss`. Press and release on the backdrop; then click the child's close part in a second case. | Only the child closes in both cases. | chromium, firefox, webkit | MODAL-006 child backdrop and close-part dismissals leave the parent open | 2 |
| MODAL-006 | Brief 006; K14 stack (C-02) | Child open, focus lost to the body (focused input removed). Press Escape. Then, with `keyboard-dismiss-disabled` on the parent only, repeat. | Escape closes the topmost dialog (child) and not the parent in both cases; the parent's disabled keyboard dismissal is not consulted while the child is topmost, and applies to the next Escape. | chromium, firefox, webkit | MODAL-006 Escape with focus on the body closes the topmost dialog only | 2 |
| MODAL-006 | Brief 006; K07 | Parent controlled (`open:true`), child uncontrolled. Escape. | Child closes with no REQ on the parent. A further Escape sends one REQ `{false,'escape'}` on the parent and the parent stays open. | chromium, firefox, webkit | MODAL-006 a controlled parent is not asked when its child closes | 1 |
| MODAL-006 | Brief 006 | Open the child; record the parent's REQ and CHG. | The parent emits nothing when its child opens or closes. | chromium, firefox, webkit | MODAL-006 opening and closing a child emits nothing on the parent | 1 |
| MODAL-006 | Brief 006; focus recovery | Child closes by Escape, by close part and by `hide()`. | Focus returns to the child's invoker inside the parent in each case, not to the parent's trigger and not to the body. | chromium, firefox, webkit | MODAL-006 focus recovers to the child's own invoker | 3 |
| MODAL-007 | Brief 007 | Invoker removed from the document while the dialog is open; close. | No error; focus is not moved to any stale or new node (`document.activeElement` is the body). | chromium, firefox, webkit | MODAL-007 a removed invoker is not focused | 1 |
| MODAL-007 | Brief 007 | Invoker becomes `disabled` while open; close. | Not focused; no error. | chromium, firefox, webkit | MODAL-007 a disabled invoker is not focused | 1 |
| MODAL-007 | Brief 007 | Invoker gets `inert`; separately `hidden`; close. | Not focused in either case. | chromium, firefox, webkit | MODAL-007 an inert or hidden invoker is not focused | 2 |
| MODAL-007 | Brief 007 | Invoker is moved to another parent (still connected) while open; close. | Focus goes to the moved invoker. | chromium, firefox, webkit | MODAL-007 a moved but connected invoker is still restored | 1 |
| MODAL-007 | Brief 007; ownership | Uncontrolled. Host script: `dialogEl.close(); other.focus()` in one task, where `other` is an outside button. | After the observation the active element is `other`; the controller does not pull focus back to the invoker. | chromium, firefox, webkit | MODAL-007 focus the host moved after a native close is preserved | 1 |
| MODAL-007 | Brief 007; order | Host listener on CHG(false) focuses `other`. | Final focus is `other`: restoration ran before the notification and the host's move came after it. | chromium, firefox, webkit | MODAL-007 restoration happens before the host sees the change | 1 |
| MODAL-007 | Brief 007 | The focused input inside the dialog is removed (focus falls to the body); close. | Restoration still happens (focus was on the body, owned). | chromium, firefox, webkit | MODAL-007 focus lost to the body inside the dialog is still restored | 1 |
| MODAL-007 | Brief 007; modality | While open, the host calls `outside.focus()` on an outside input. | Focus does not leave the dialog (outside is inert); no error. | chromium, firefox, webkit | MODAL-007 outside elements cannot take focus while the dialog is open | 1 |
| MODAL-008 | Brief 008; scroll prevention (C-01) | Tall page (`<canvas height=3000>`), dialog open; `mouse.wheel(0,400)` over the backdrop. | `window.scrollY` stays 0; the `html` element has inline `overflow-x:hidden` and `overflow-y:hidden`. | chromium, firefox, webkit | MODAL-008 an open dialog prevents the document from scrolling | 1 |
| MODAL-008 | Brief 008 | Close the dialog; wheel again. | `html` carries no `style` attribute; the page scrolls (`scrollY` > 0). | chromium, firefox, webkit | MODAL-008 closing restores document scrolling and the style attribute | 1 |
| MODAL-008 | Brief 008; shared rules 5 (original value) | `html` has `style="overflow-y: scroll"` set by the host before opening. Open and close. | While open `overflow-y` is `hidden`; after close it is `scroll` again and nothing else remains. | chromium, firefox, webkit | MODAL-008 a host's original inline overflow is restored | 1 |
| MODAL-008 | Shared rules 5 (restore only own writes) | While open the host sets `html.style.overflowY = 'auto'`. Close. | The host's `auto` is kept (the controller does not overwrite a later host write). | chromium, firefox, webkit | MODAL-008 a host change made while open survives the release | 1 |
| MODAL-008 | Source `usePreventScroll` scrollbar compensation | Read `innerWidth - documentElement.clientWidth`. Open and close. | If it is greater than 0: `padding-right` is the original plus that width while open and restored on close. If 0 (overlay scrollbars): `padding-right` is never written. Both branches assert the same invariant. | chromium, firefox, webkit | MODAL-008 scrollbar width is compensated only when a scrollbar has width | 1 |
| MODAL-008 | Brief 008; `hideOutside` | STD open. | Outside siblings (before/after sentinels, the trigger beside the dialog) have `aria-hidden="true"`; the dialog, its `ui-dialog` host and `main#fixture` do not. | chromium, firefox, webkit | MODAL-008 content outside the dialog is hidden from assistive technology while it is open | 1 |
| MODAL-008 | Brief 008; restoration | An outside sibling already has `aria-hidden="false"`; another has none. Open and close. | On close the first is `false` again and the second has no attribute. | chromium, firefox, webkit | MODAL-008 existing aria-hidden values are restored exactly | 1 |
| MODAL-008 | `hideOutside` observer | While open, the host inserts a new outside element; close. | The inserted element is hidden while open and has no `aria-hidden` after close. | chromium, firefox, webkit | MODAL-008 elements added while open are hidden and then released | 1 |
| MODAL-008 | Brief 008; composition | Parent open, DOM-nested child opens and closes. | After the child closes the parent still holds the scroll lock and its own outside hiding; the parent's content that the child hid is visible again; after the parent closes everything is back to baseline. | chromium, firefox, webkit | MODAL-008 a nested child releases only its own effects | 1 |
| MODAL-008 | Source `keepVisible` (C-03) | Parent open; a new sibling child `ui-dialog` is inserted into the body afterwards (the parent's `hideOutside` observer hides it); open the child, then close it. | While the child is open it is not `aria-hidden` (exposed); after it closes the attribute is back to what the parent's hiding needs; closing the parent restores everything. | chromium, firefox, webkit | MODAL-008 a child dialog added while its parent is open is exposed when opened | 1 |
| MODAL-008 | Brief 008; unordered release | Two sibling dialogs A then B open. A is closed first by the host (`A.close()`), then B. | The scroll lock and hiding stay until B closes (reference counted), then everything is restored. | chromium, firefox, webkit | MODAL-008 closing the earlier of two modals does not release the later one's effects | 1 |
| MODAL-008 | Brief 008; destroy | Open; destroy a direct handle (and in a second case remove the element). | Lock and hiding are released at once; the dialog is closed; baseline attributes and styles are restored. | chromium, firefox, webkit | MODAL-008 destroy and disconnect release the effects while open | 2 |
| MODAL-009 | Brief 009; K24 | `onEnter` returns a host deferred. `show()`. | Dialog is open at once (token `open`, `:modal`, one CHG) while `data-ui-transition="entering"`; initial focus has not been applied (focus is where the platform put it). Resolve: focus applied once, attribute removed. | chromium, firefox, webkit | MODAL-009 entry waits for the host promise before moving focus | 1 |
| MODAL-009 | Brief 009; real animation | `onEnter` starts `dialogEl.animate(…, {duration: 100000})` and returns nothing; the dialog is rendered while it runs. Finish it explicitly with `animation.finish()`. | `entering` is projected until the running finite animation finishes, then focus is applied. (Real Web Animation, not CSS.) | chromium, firefox, webkit | MODAL-009 entry waits for a running finite animation | 1 |
| MODAL-009 | Brief 009 | Entry deferred; close before it settles; then resolve the old promise. | Closed; the late resolution applies no focus, writes no attribute and sends no event. | chromium, firefox, webkit | MODAL-009 closing during entry cancels the deferred focus | 1 |
| MODAL-009 | Brief 009; race order A | Deferred entry 1 pending; close; reopen with deferred entry 2; resolve 1 first, then 2. | Resolving 1 changes nothing (still `entering`, no focus); resolving 2 applies focus once and clears the attribute. | chromium, firefox, webkit | MODAL-009 an old entry resolving before the new one is ignored | 1 |
| MODAL-009 | Brief 009; race order B | Same, resolve 2 first, then 1. | 2 completes the phase; resolving 1 afterwards does nothing (no second focus move, no attribute change). | chromium, firefox, webkit | MODAL-009 an old entry resolving after the new one is ignored | 1 |
| MODAL-009 | Brief 009; K24 | `onExit` returns a host deferred. Open then `hide()`. | At once: closed, token `open` absent, focus on the trigger, one CHG; `data-ui-transition="exiting"` until the promise resolves, then removed. | chromium, firefox, webkit | MODAL-009 exit is projected after the dialog has already closed | 1 |
| MODAL-009 | Brief 009; reopen during exit A/B | Exit deferred; reopen before it settles; resolve the old exit before the new entry completes (case A) and after (case B). | The projection becomes `entering`; the old exit resolution never clears or sets anything; the reopened dialog is open and focused; no extra CHG. | chromium, firefox, webkit | MODAL-009 an old exit resolving after a reopen is ignored | 2 |
| MODAL-009 | Brief 009; focus is not exit-bound | Exit deferred. After the close the host focuses `other`; then resolve the exit. | Focus stays on `other`; exit completion never moves focus. | chromium, firefox, webkit | MODAL-009 exit completion does not move focus | 1 |
| MODAL-009 | Brief 009; disconnect | Entry pending, remove the element; resolve. Exit pending, remove; resolve. | No error, no write to the removed nodes, no focus movement, no unhandled rejection; ledger back to baseline (`verifyReleased`). | chromium, firefox, webkit | MODAL-009 hooks that settle after removal have no effect | 2 |
| MODAL-009 | Brief 009; destroy | Direct handle: entry pending then `destroy()`; exit pending then `destroy()`. | No `data-ui-transition` remains; late resolution inert. | chromium, firefox, webkit | MODAL-009 destroy cancels a pending phase | 2 |
| MODAL-009 | Shared rules 4 (rejected host work) | `onEnter` returns a rejected promise; separately `onExit` throws synchronously. | Both end the phase as complete; the dialog still works; no unhandled rejection (the suite's error collector stays empty). | chromium, firefox, webkit | MODAL-009 a failing hook ends the phase without unhandled errors | 2 |
| MODAL-009 | Source `onEnter`/`onExit` | Spies. Open and close twice. | Each hook is called once per cycle with the dialog element and never while the dialog is in the opposite phase. | chromium, firefox, webkit | MODAL-009 hooks are called once per cycle with the dialog | 1 |
| MODAL-009 | Brief 009 | Entry pending; press Escape. | The dialog closes immediately (dismissal does not wait for entry). | chromium, firefox, webkit | MODAL-009 dismissal is possible while entering | 1 |
| MODAL-010 | Brief 010; activity axis | Open; `.options = {activity:'loading'}`. | Root (the dialog) carries `data-ui-activity="loading"` and `data-ui-result="none"`; the dialog is still open, `:modal` and focus is unchanged. | chromium, firefox, webkit | MODAL-010 loading is projected independently of modality | 1 |
| MODAL-010 | Brief 010 | Loading; press Escape. | Closes with one REQ and one CHG; `data-ui-activity` is still `loading` (host-owned, not reset by closing). | chromium, firefox, webkit | MODAL-010 Escape closes a dialog that is loading | 1 |
| MODAL-010 | Brief 010 | Loading, `backdropDismiss`; backdrop press. Second case: close part. | Closes in both cases. | chromium, firefox, webkit | MODAL-010 the backdrop and the close part dismiss a loading dialog | 2 |
| MODAL-010 | Brief 010; result axis | Open; `.options = {activity:'idle', result:'error'}`. | `data-ui-result="error"`, activity `idle`; still open and modal; Escape still closes. | chromium, firefox, webkit | MODAL-010 an error result does not affect modality | 1 |
| MODAL-010 | Brief 010 | Closed dialog; set `activity:'working'`, `result:'success'`; then open. | Projections are written while closed and unchanged by opening. | chromium, firefox, webkit | MODAL-010 activity and result are independent of visibility | 1 |
| MODAL-010 | Shared rules 6; attributes | `activity="loading"` and `result="error"` attributes on `ui-dialog`; later change; remove; set an invalid value. | Attributes update the projections; removal reverts to `idle`/`none`; an invalid value is ignored (treated as absent). | chromium, firefox, webkit | MODAL-010 activity and result attributes map to options | 2 |
| MODAL-010 | Shared rules 6 (complete snapshot) | `.options = {activity:'loading'}` then `.options = {}`. | Projections revert to `idle` and `none`. | chromium, firefox, webkit | MODAL-010 omitted activity and result revert to their defaults | 1 |
| MODAL-011 | Brief 011; D-018 | Controlled `open:true`; host calls `dialogEl.close()` directly; then `.options = {open:true}` (stale, unchanged intent). | Stays closed; no REQ; one CHG `{open:false}`; no reopen. | chromium, firefox, webkit | MODAL-011 a stale controlled intent does not reopen a natively closed dialog | 1 |
| MODAL-011 | Brief 011; order | Same, but the stale `.options = {open:true}` is assigned in the same task, before the platform's `close` event is delivered. | Same result: closed, one CHG, no reopen, no duplicate notification. | chromium, firefox, webkit | MODAL-011 a stale snapshot assigned before the close event is delivered is also ignored | 1 |
| MODAL-011 | Brief 011; reentrancy | The host's CHG(false) handler assigns `.options = {open:true}` again. | No reopen and no loop. | chromium, firefox, webkit | MODAL-011 a host that echoes the stale intent from the change handler does not reopen it | 1 |
| MODAL-011 | Brief 011; edge-triggered | After the native close the host assigns `{open:false}`, then `{open:true}`. | `false`: nothing visible happens. `true`: the dialog reopens (a changed intent), one REQ is not sent, one CHG `{open:true}`. | chromium, firefox, webkit | MODAL-011 a changed intent reopens the dialog | 1 |
| MODAL-011 | Brief 011; Escape under controlled intent | Controlled `open:true`; Escape; the host ignores the REQ; then the host `dialogEl.close()`. | Dialog stayed open after the Escape; the later direct close is observed once. | chromium, firefox, webkit | MODAL-011 a refused request leaves the dialog open and a native close is still observed | 1 |
| MODAL-012 | Brief 012; no animation path | No hooks, no animations. `show()` then read focus immediately in the same task. | Initial focus is already applied when `show()` returns; no `data-ui-transition` was ever written (observed with a MutationObserver started before). | chromium, firefox, webkit | MODAL-012 with nothing to wait for entry completes synchronously | 1 |
| MODAL-012 | Brief 012; reduced motion (P-07) | `page.emulateMedia({reducedMotion:'reduce'})` (restored with `trackHostCleanup`). `onEnter` returns a never-settling promise and a long finite animation runs. `show()`. | Entry is treated as complete at once: focus applied, no `entering` projection. Same for exit with a never-settling `onExit`. | chromium, firefox, webkit | MODAL-012 reduced motion completes entry and exit immediately | 2 |
| MODAL-012 | Brief 012; missing completion | `onEnter` returns a promise that never settles; controlled clock; `suite.advance(2999)` then `suite.advance(1)`. | `entering` and no focus until 3000 ms; at 3000 ms (the default `presenceTimeout`) the phase completes, focus is applied once, the attribute is removed. | chromium, firefox, webkit | MODAL-012 a never-settling entry hook times out at the default presenceTimeout | 1 |
| MODAL-012 | Brief 012 | Same for `onExit`. | `exiting` is removed at 3000 ms. | chromium, firefox, webkit | MODAL-012 a never-settling exit hook times out at the default presenceTimeout | 1 |
| MODAL-012 | Brief 012; option | `presence-timeout="50"`; then `presenceTimeout: 0`. | 50: completes at 50 ms. 0: completes immediately without waiting (hook called, not awaited). | chromium, firefox, webkit | MODAL-012 presenceTimeout bounds and disables the wait | 2 |
| MODAL-012 | Brief 012 | A paused animation (`animation.pause()`) runs on the dialog; open. | The phase ends at the timeout; focus applied. | chromium, firefox, webkit | MODAL-012 a paused animation cannot hang entry | 1 |
| MODAL-012 | Brief 012 | An infinite animation runs inside the dialog (a spinner stand-in) and nothing else; open. | Infinite animations are not waited for: entry completes synchronously. | chromium, firefox, webkit | MODAL-012 an infinite animation is ignored by presence | 1 |
| MODAL-012 | Brief 012 | Timeout pending, then close before it fires; advance the clock past it. | No late focus, no write; the timer was released at close (ledger). | chromium, firefox, webkit | MODAL-012 closing cancels the presence timeout | 1 |
| MODAL-013 | Brief 013; browser contract (upgrade) | Reserved unregistered tag with `.options = {backdropDismiss:true, keyboardDismissDisabled:true}` set before registering a subclass of the production class. | After upgrade the options are in force (`backdrop-dismiss` behaviour and Escape blocked), `data-ui-ready="true"`, no duplicate requests. | chromium, firefox, webkit | MODAL-013 options assigned before upgrade are recovered | 1 |
| MODAL-013 | Brief 013 | `ui-dialog` mounted without the dialog part: `data-ui-ready="false"`, no error. Insert the dialog part later. | Becomes ready once; opens normally. | chromium, firefox, webkit | MODAL-013 a late dialog part is awaited without an error | 1 |
| MODAL-013 | Brief 013; D-025 | Mount with two dialog parts, a non-dialog element marked as the dialog part, a duplicate trigger, a duplicate title and a duplicate description (one case each); `consumeBrowserErrors` for the message; then fix the markup. | Each reports one error and stays `data-ui-ready="false"`; fixing the structure makes it ready. | chromium, firefox, webkit | MODAL-013 invalid structure is reported and recovers when corrected | 5 |
| MODAL-013 | Brief 013; shared rules 6 | Dialog authored with the `open` attribute (non-modal) at attachment; `consumeBrowserErrors`. | Reports an error naming the non-modal `open` attribute and stays unready; removing the attribute recovers. | chromium, firefox, webkit | MODAL-013 a dialog authored open is invalid structure | 1 |
| MODAL-013 | Brief 013; complete snapshots | For each of `backdropDismiss`, `keyboardDismissDisabled`, `initialFocus`, `restoreFocus`, `invoker`: set a non-default value, then assign a complete `.options` that omits it. | The omitted field is back to its default behaviour at once. | chromium, firefox, webkit | MODAL-013 omitted options revert on complete replacement | 5 |
| MODAL-013 | Brief 013; synchronous reconciliation | `.options = {keyboardDismissDisabled:true}` while open and connected; press Escape in the same task flow. | The new snapshot is in force synchronously (no wait for a frame or a mutation). | chromium, firefox, webkit | MODAL-013 assigning options reconciles synchronously | 1 |
| MODAL-013 | Brief 013; no duplicate requests | Open; reassign `.options` three times and add an unrelated child to the dialog; press Escape once. | Exactly one REQ and one CHG. | chromium, firefox, webkit | MODAL-013 reconciliation churn does not duplicate user requests | 1 |
| MODAL-013 | Brief 013; attributes | For each of `backdrop-dismiss`, `keyboard-dismiss-disabled`, `presence-timeout`, `activity`, `result`: absent, present, changed later, removed later. | The field follows the attribute through the element's lifecycle machine; removal reverts to the default. | chromium, firefox, webkit | MODAL-013 each scalar attribute updates its option | 5 |
| MODAL-013 | Brief 013; `default-open` is attach-only | Open then close; add `default-open` afterwards; reconnect later. | Adding the attribute after attachment does not open the dialog; only a new attachment applies it. | chromium, firefox, webkit | MODAL-013 default-open is applied once per attachment | 1 |
| MODAL-013 | Shared rules 6 | `backdrop-dismiss=""` and `backdrop-dismiss="false"`; absent. | Presence semantics: both present values enable it; absence disables it. | chromium, firefox, webkit | MODAL-013 boolean attributes use presence semantics | 1 |
| MODAL-013 | Brief 013; removed attributes (B-04) | `ui-dialog` with `disabled`, `value`, `input-value` attributes. | None has any effect and none is observed (no reconciliation, no error). | chromium, firefox, webkit | MODAL-013 the legacy dead attributes are ignored | 1 |
| MODAL-013 | Brief 013; late optional parts | Add a title part, a description part and a trigger part after attachment (separate cases for title and trigger). | Title: naming wiring appears after reconciliation. Trigger part: structural change, reattach, trigger wired. | chromium, firefox, webkit | MODAL-013 optional parts added later are picked up | 2 |
| MODAL-014 | Brief 014; browser contract cleanup | Open dialog (with html lock and aria-hidden effects, a pending entry hook and a pending timeout); the harness replaces `fixture.innerHTML`. | `verifyReleased`: every counted resource is back to baseline; `html` has no style attribute; no `aria-hidden` remains; no open dialog remains. (The next case starts clean.) | chromium, firefox, webkit | MODAL-014 removing an open dialog releases every effect | 1 |
| MODAL-014 | Brief 014; stale work | Remove an open dialog whose `onExit`/`onEnter` promises and `close` event are pending; mount a replacement with the same IDs; resolve the old promises and advance past the old timer. | The replacement receives no old change, no extra REQ or CHG, and its focus and projections are untouched; `lateCallbacks` may rise but nothing commits. | chromium, firefox, webkit | MODAL-014 work from a removed instance cannot reach its replacement | 1 |
| MODAL-014 | Brief 014; reconnect | Open, move the element to another parent (disconnect then connect). | Dialog is closed after the move (the destroy closed it silently: no CHG), `html` is clean, and the instance works again. | chromium, firefox, webkit | MODAL-014 disconnecting an open dialog closes it silently and reconnect starts closed | 1 |
| MODAL-014 | Brief 014 | Reconnect with `default-open` and, separately, with `.options = {open:true}`. | Each new attachment re-applies its initial intent once. | chromium, firefox, webkit | MODAL-014 a new attachment applies the initial intent again | 2 |
| MODAL-014 | Brief 014; adoption | Move a closed `ui-dialog` into an iframe document (same origin) and open it there. | It attaches in the new document, opens, scroll prevention and hiding work in that document and not in the old one. | chromium, firefox, webkit | MODAL-014 adopting an element into another document releases and reacquires | 1 |
| MODAL-014 | Brief 014; duplicate attachment | Direct: attach twice to one dialog; destroy the first; attach again. | Second attach throws `dialog is already attached`; after destroy a new attach works and the first handle stays inert. | chromium, firefox, webkit | MODAL-014 a second attachment throws and a replacement is isolated from the old handle | 1 |
| MODAL-014 | Brief 014; obsolete handle | Direct: `destroy()` handle A, attach B to the same dialog, call A's `show()`, `hide()`, `update()` and `refresh()`. | B's state, attributes and listeners are untouched; A's calls do nothing. | chromium, firefox, webkit | MODAL-014 an obsolete handle cannot mutate its replacement | 1 |
| MODAL-014 | Shared rules 5 | `destroy()` twice; destroy while open; destroy inside a CHG handler. | Idempotent; no CHG for the destroy-time close; no error. | chromium, firefox, webkit | MODAL-014 destroy is idempotent and silent | 3 |
| MODAL-014 | Brief 014; late native event | Open, `destroy()`, then the platform's `close` event is delivered (it was queued by the destroy's own `close()`). | No notification and no write. | chromium, firefox, webkit | MODAL-014 the close event queued by destroy is not observed | 1 |
| MODAL-014 | Brief 014; removal timing | Remove the host while the dialog is open with `restoreFocus` default. | No controller-driven focus restoration happens on removal (documented: the host owns focus after it removes the surface); no error. | chromium, firefox, webkit | MODAL-014 removing an open dialog does not drive focus | 1 |
| MODAL-014 | Brief 014; the `close()` of a detached dialog | Remove the dialog element only (not the host) while open, then re-insert it. | The structure change reattaches; the re-inserted dialog is closed (not left half-open); `open` attribute absent. | chromium, firefox, webkit | MODAL-014 replacing the dialog part leaves no half-open dialog | 1 |
| MODAL-015 | Brief 015 | Two sibling `ui-dialog` instances A and B. Open A; check B; press Escape; open B and A in turn. | B's state, projections and listeners never change because of A; Escape closes only the open one. | chromium, firefox, webkit | MODAL-015 two instances are independent | 1 |
| MODAL-015 | Brief 015; nested root exclusion | Parent `ui-dialog` contains a child `ui-dialog` with its own close, title and description parts, and a trigger. | Parent's close part does not close the child and the child's close part does not close the parent; the parent's naming wiring ignores the child's title; parent never claims the child's trigger. | chromium, firefox, webkit | MODAL-015 a nested ui-dialog's parts are not claimed by its ancestor | 3 |
| MODAL-015 | Shared rules 5 (conditional restore) | After attach the host rewrites the dialog's `aria-labelledby`; then destroy. | The host's value is kept; the generated id is removed only if unchanged. | chromium, firefox, webkit | MODAL-015 destroy keeps a host change to aria-labelledby | 1 |
| MODAL-015 | Shared rules 5 | After attach the host sets trigger `aria-expanded="mixed"` and a custom `data-ui-state` on the dialog; destroy. | Both host writes survive; unchanged controller writes are removed. | chromium, firefox, webkit | MODAL-015 destroy keeps later host writes to owned attributes | 2 |
| MODAL-015 | Shared rules 5 | Host sets its own `id` on a title part that had none after attachment; destroy. | Host id kept; no stale generated id elsewhere. | chromium, firefox, webkit | MODAL-015 a host id assigned after a generated one wins | 1 |
| MODAL-015 | Brief 015; ownership | Destroy A while B (same document) is open. | B's lock, hiding and listeners continue; only A's writes are restored. | chromium, firefox, webkit | MODAL-015 destroying one instance does not undo another | 1 |
| MODAL-015 | Brief 015; originals | Elements with pre-existing `aria-labelledby`, `aria-expanded`, `id` and `aria-describedby` values attached then destroyed. | Original values (and absence) are exactly restored. | chromium, firefox, webkit | MODAL-015 original attributes are restored on destroy | 1 |
| MODAL-016 | Brief 016 | A scenario list (open and Escape, trigger and close part, backdrop dismissal, destroy while open, nested child, hook race) run in order, then again in reverse order on the same page, with a ledger snapshot after each scenario. | Each scenario passes both times; after each the ledger equals the recorded baseline; no listener, timer, observer, hide, lock or stack entry survives. | chromium, firefox, webkit | MODAL-016 scenarios pass twice and in reverse order on one page | 2 |
| MODAL-016 | Brief 016; black box | After the scenario list, mount a fresh dialog and run Escape, backdrop and nested behaviours. | Behaves exactly as on a clean page (counts of REQ, CHG, focus); the modal stack and `html` styles are clean. | chromium, firefox, webkit | MODAL-016 a fresh instance after many cases is uncontaminated | 1 |
| MODAL-016 | Brief 016; ledger | Open, close, destroy 20 times in a loop (direct and element). | Ledger totals equal the baseline after the loop and `lateCallbacks` does not increase. | chromium, firefox, webkit | MODAL-016 repeated open and destroy returns the ledger to the baseline | 1 |
| MODAL-101 | Existing Keel contract (docs/contracts.md Dialog) | Direct attachment with only the five legacy options `{defaultOpen, onOpenChange, onCancel, initialFocus, backdropDismiss}`: open at attach, `show(invoker)`, `hide()`. | Behaves as the legacy controller for every option (callbacks receive booleans; `defaultOpen` opens once). | chromium, firefox, webkit | MODAL-101 the five legacy options keep their meaning | 1 |
| MODAL-101 | Existing handle shape | `typeof handle.update/refresh/destroy/show/hide`; `update(options)` replaces the snapshot; `refresh()` with a host-direct `showModal()` in between. | Shape unchanged; `refresh()` reports a native visibility change that happened behind the controller's back, once. | chromium, firefox, webkit | MODAL-101 the handle shape is unchanged and refresh samples native state | 1 |
| MODAL-101 | Legacy `controlled` option removed (B-03) | Pass `{controlled: true}` (a field that no longer exists) to a direct attachment, and `controlled` on `.options`. | Ignored without error; behaves as uncontrolled (a changed key set is not an error). | chromium, firefox, webkit | MODAL-101 the removed controlled field is ignored | 1 |
| MODAL-101 | Legacy element behaviour | A `ui-dialog` with only a dialog part (no trigger, title, description): `show()`/`hide()` and `ui-open-change`. | Works as before (the new parts are optional); `data-ui-ready` is now present (additive, B-06). | chromium, firefox, webkit | MODAL-101 a legacy ui-dialog with one part still works | 1 |
| MODAL-101 | Legacy dismiss notification order (B-05) | Open with a CHG listener reading `document.activeElement` for the no-animation path. | Focus is inside the dialog when CHG(true) is delivered (initial focus precedes the notification in the synchronous path, as before). | chromium, firefox, webkit | MODAL-101 the initial focus still precedes the open notification when nothing is awaited | 1 |
| MODAL-101 | Legacy close notification | `hide()` with a CHG(false) listener reading `document.activeElement`. | Focus has already been restored (restoration precedes the notification), as before. | chromium, firefox, webkit | MODAL-101 focus restoration still precedes the close notification | 1 |
| MODAL-101 | Existing `Visibility` surface | `el.show(invoker)` with an element and with `undefined`. | Both accepted; the element wins when given. | chromium, firefox, webkit | MODAL-101 show accepts an optional invoker | 1 |
| MODAL-102 | D-018; K07 | `.options = {open:true}` before connection; and a second case `{open:false}`. | True: opens at attachment, CHG once, no REQ. False: closed, no events. | chromium, firefox, webkit | MODAL-102 the initial controlled intent opens or keeps closed | 2 |
| MODAL-102 | D-018 | Controlled `open:false`; click the trigger; the host does nothing for 10 000 ms of controlled clock. | One REQ `{true,'trigger'}`; dialog never opens (no timeout transfers ownership). | chromium, firefox, webkit | MODAL-102 an ignored request leaves the dialog closed | 1 |
| MODAL-102 | D-018 | Controlled `open:false`; click the trigger; the host answers with `.options = {open:true}`. | Dialog opens; one CHG; no second REQ. | chromium, firefox, webkit | MODAL-102 an accepted open request opens the dialog | 1 |
| MODAL-102 | D-018 | Controlled open; Escape (and a second case: outside press; third: close part). | One REQ each with its reason; the dialog stays open; keydown consumed; the host answers `{open:false}` and it closes once with one CHG. | chromium, firefox, webkit | MODAL-102 dismissals are requests that the host accepts | 3 |
| MODAL-102 | D-018 | Controlled open; the host answers a dismissal with `{open:true}` (refusal). | Stays open; no CHG; no pending request survives. | chromium, firefox, webkit | MODAL-102 a refused dismissal leaves the dialog open | 1 |
| MODAL-102 | Popover rule 4 (single-shot) | Two requests in a row (close part then Escape) without a host answer; then the host answers `{open:false}`. | Two REQs; one close; one CHG. | chromium, firefox, webkit | MODAL-102 a newer request replaces the pending one | 1 |
| MODAL-102 | Popover rule 2 | Controlled `open:true`, dialog dismissed natively (host-direct `close()`), host intent still `true`; click the trigger. | The press proceeds directly (requested value equals the intent) and opens with no REQ. | chromium, firefox, webkit | MODAL-102 a stale true intent cannot make the dialog unreachable | 1 |
| MODAL-102 | Command protocol | Controlled: `el.show()` and `el.hide()`. | Each sends one REQ with reason `command`; nothing changes until accepted. | chromium, firefox, webkit | MODAL-102 commands in controlled mode are requests | 1 |
| MODAL-102 | Shared rules 7 | `update` from `{open:true}` to `{}` (undefined), and from `{}` to `{open:true}`. | Both rejected: state, intent and visibility unchanged. | chromium, firefox, webkit | MODAL-102 the control mode cannot change during an attachment | 2 |
| MODAL-102 | Shared rules 7 | `update({open:…})` with a changed value. | No REQ is sent for update-driven changes; CHG only when visibility changes. | chromium, firefox, webkit | MODAL-102 update never emits a request | 1 |
| MODAL-102 | Contract 3.1 | `open=""` attribute on `ui-dialog`. | Ignored: not an option, not reflected, dialog unchanged (`open` attribute must not control native visibility). | chromium, firefox, webkit | MODAL-102 an open attribute on the element is ignored | 1 |
| MODAL-102 | Request detail | Trigger click, Escape, outside press, close part. | `originalEvent` is the MouseEvent/KeyboardEvent/PointerEvent/MouseEvent respectively, `value` is the requested boolean, event bubbles, is composed and cancelable. | chromium, firefox, webkit | MODAL-102 request details carry the original event | 4 |
| MODAL-103 | Shared rules 7 | Uncontrolled; REQ cancelled; click the trigger. | Stays closed; no CHG; the press produced one REQ. | chromium, firefox, webkit | MODAL-103 a cancelled open request keeps the dialog closed | 1 |
| MODAL-103 | Shared rules 7 | Uncontrolled; REQ cancelled for the backdrop press; for the close part. | Stays open; one REQ each; no CHG. | chromium, firefox, webkit | MODAL-103 cancelled backdrop and close-part requests keep the dialog open | 2 |
| MODAL-103 | Direct callbacks | `onOpenRequest` returns `false`; returns `true`; returns `undefined`. | `false` cancels; the others proceed. | chromium, firefox, webkit | MODAL-103 onOpenRequest can cancel by returning false | 3 |
| MODAL-103 | Shared rules 7 | Spy on all REQ; `show()` and `hide()`. | Commands never emit REQ in uncontrolled mode. | chromium, firefox, webkit | MODAL-103 uncontrolled commands do not request | 1 |
| MODAL-103 | Events registry | Inspect one REQ event. | Name `ui-open-request`, bubbles, composed, cancelable; target is the `ui-dialog` host; detail has `value`, `reason`, `originalEvent`. | chromium, firefox, webkit | MODAL-103 the request event has the registered shape | 1 |
| MODAL-103 | Events registry | One open cycle. | CHG is not cancelable, bubbles, composed, detail `{open}` only. | chromium, firefox, webkit | MODAL-103 the change event has the registered shape | 1 |
| MODAL-103 | Shared rules 7 | Reason coverage: trigger, escape, outside-press, close-button, native. | Each reason appears only in its documented situation. | chromium, firefox, webkit | MODAL-103 each reason is produced by exactly its documented source | 5 |
| MODAL-104 | Source `DialogTrigger`; `useOverlayTrigger` | STD: closed, open, close with Escape. | Trigger `aria-expanded` follows actual visibility (`false`, `true`, `false`); `aria-controls` is the dialog id; no `aria-haspopup`. | chromium, firefox, webkit | MODAL-104 the trigger mirrors actual visibility | 1 |
| MODAL-104 | Contract 5.1; K12 | Dialog without an `id`; attach; destroy. Second case: host-supplied id. | A generated `ui-dialog-N` id is written and removed on destroy; a host id is used and kept. | chromium, firefox, webkit | MODAL-104 a missing dialog id is generated and removed on destroy | 2 |
| MODAL-104 | Source `PressResponder` | Open with mouse click, Enter and Space on the focused trigger (a case each). | Each opens once with one REQ `{true,'trigger'}`. | chromium, firefox, webkit | MODAL-104 the trigger opens from mouse, Enter and Space | 3 |
| MODAL-104 | Native `disabled` | Disabled trigger; Playwright click with `trial` and a programmatic press check. | No REQ, no open. | chromium, firefox, webkit | MODAL-104 a disabled trigger does nothing | 1 |
| MODAL-104 | Host veto | A click listener on the trigger calls `preventDefault()` before the controller's. | No REQ and no open. | chromium, firefox, webkit | MODAL-104 a press the host cancelled does not open | 1 |
| MODAL-104 | Contract 5.2 | While open, `trigger.click()` from script (the trigger is inert for users). | Toggles: REQ `{false,'trigger'}` then close. | chromium, firefox, webkit | MODAL-104 a programmatic trigger press while open closes | 1 |
| MODAL-104 | Structure | Replace the trigger part with another button while closed, and while open. | Reattach: old trigger's `aria-expanded`/`aria-controls` restored; new trigger wired; an open dialog is closed by the destroy (no CHG). | chromium, firefox, webkit | MODAL-104 replacing the trigger rewires without leaving attributes | 2 |
| MODAL-104 | Direct `trigger` option | `attachDialog(dialog, {trigger: button})`; then `update({trigger: null})`. | Press opens; attributes written; after null the listener and attributes are gone. | chromium, firefox, webkit | MODAL-104 direct attachment can bind and unbind a trigger | 1 |
| MODAL-104 | Trigger ownership | Trigger that is a `ui-*` custom element's part is not claimed when it belongs to a nested instance. | Not claimed by the ancestor. | chromium, firefox, webkit | MODAL-104 a trigger inside a nested instance is not claimed | 1 |
| MODAL-104 | No trigger | `ui-dialog` with no trigger part; `show()` from script. | Works; restoration uses the focused element. | chromium, firefox, webkit | MODAL-104 the trigger part is optional | 1 |
| MODAL-105 | Source `Heading slot=title`; K12 | Dialog with a title part (no id) and no host naming. | Title gets a generated id; dialog `aria-labelledby` is that id; `getByRole('dialog',{name})` is the title text; ids removed on destroy. | chromium, firefox, webkit | MODAL-105 a title part names the dialog with a generated id | 1 |
| MODAL-105 | Source | Title part with a host id. | That id is used; nothing written on the title. | chromium, firefox, webkit | MODAL-105 a host id on the title part is used | 1 |
| MODAL-105 | Source precedence (`aria-label` wins) | Host `aria-label`, and separately host `aria-labelledby`, plus a title part. | The controller writes no `aria-labelledby` in either case. | chromium, firefox, webkit | MODAL-105 host naming beats the title part | 2 |
| MODAL-105 | Source `DialogTrigger` fallback | No title, no host naming; trigger part has no id. | Trigger gets a generated id and the dialog is labelled by the trigger. | chromium, firefox, webkit | MODAL-105 the trigger names the dialog when nothing else does | 1 |
| MODAL-105 | Source `useDialog` | Role `alertdialog` (host-authored) with a description part (no id) and no host `aria-describedby`. | `aria-describedby` is the generated description id; `getByRole('alertdialog',{description})`. | chromium, firefox, webkit | MODAL-105 an alertdialog is described by its description part | 1 |
| MODAL-105 | Source `useDialog` | Role `dialog` with a description part. | No `aria-describedby` is written (source parity). | chromium, firefox, webkit | MODAL-105 a plain dialog is not auto-described | 1 |
| MODAL-105 | Host precedence | Host adds `aria-label` after attachment. | The controller removes its own `aria-labelledby` (only if still its write) at the next reconciliation; the host's `aria-label` names the dialog. | chromium, firefox, webkit | MODAL-105 a later host label removes the controller's relation | 1 |
| MODAL-105 | Dynamic | The title part is removed, then another added. | Relation follows (removed, then re-created with a new id). | chromium, firefox, webkit | MODAL-105 the naming relation follows the title part | 1 |
| MODAL-105 | No aria-modal | Open. | `aria-modal` is never written (source avoids it; native modality is exposed by the platform). | chromium, firefox, webkit | MODAL-105 aria-modal is not written | 1 |
| MODAL-106 | Source `restoreFocus`; popover 5.3 | `restoreFocus: true` (default and explicit) with trigger as invoker. | Restores to the default target. | chromium, firefox, webkit | MODAL-106 restoreFocus true restores to the default target | 1 |
| MODAL-106 | Source; popover 5.3 | `restoreFocus: false`. Open from the trigger, close with Escape (focus was inside at close). Second case: `hide()` after the host moved focus to an outside element while the dialog was closed behind the controller. | First: focus rests on the body (the controller blurs the element the platform restored, because focus was inside the dialog when the close began). Second: nothing is blurred or moved (focus was not inside). | chromium, firefox, webkit | MODAL-106 restoreFocus false leaves focus unrestored only when the dialog owned it | 2 |
| MODAL-106 | Source | `restoreFocus: otherButton`. | Focus goes to that element. | chromium, firefox, webkit | MODAL-106 restoreFocus accepts an element | 1 |
| MODAL-106 | Source | `restoreFocus: ({modality, defaultTarget}) => …` returning an element, `true`, `false` and `null` in four cases; spy on arguments. | Element: that element. `true`: default target. `false`/`null`: no restoration. Arguments: `modality` is `keyboard`, `pointer` or `virtual` from the real input used to close, `defaultTarget` is the computed default. | chromium, firefox, webkit | MODAL-106 restoreFocus accepts a function of modality and default target | 4 |
| MODAL-106 | Shared rules 8 (explicit unusable) | `restoreFocus` returns a disabled element and, separately, a disconnected one. | No focus move, no error. | chromium, firefox, webkit | MODAL-106 an unusable restoreFocus target is skipped | 2 |
| MODAL-106 | Contract 5.3 (P-08) | `initialFocus` returns `null`, a disconnected element, an element outside the dialog. | Falls through to the default priorities (differs from legacy where `null` kept the platform's focus; recorded). | chromium, firefox, webkit | MODAL-106 an unusable initialFocus falls through to the defaults | 3 |
| MODAL-106 | Contract 5.3 (P-10) | A descendant with the native `autofocus` attribute and fields in content. | Focus is on the `autofocus` element (platform choice kept). | chromium, firefox, webkit | MODAL-106 a native autofocus descendant is respected | 1 |
| MODAL-106 | Contract 5.3 | A field with `hidden`; a field inside `inert`; a field with `disabled`. | Skipped as default candidates. | chromium, firefox, webkit | MODAL-106 non-rendered fields are not focus candidates | 3 |
| MODAL-106 | Contract 5.3 (entry deferred) | Entry hook pending; the platform focused the first control. | The controller does not move focus until entry completes (then applies the priority once). | chromium, firefox, webkit | MODAL-106 focus entry is deferred while entering | 1 |
| MODAL-107 | Contract 5.4 (P-12); engine fact N-3 | Parent open, DOM-nested child open; the host calls `parent.hide()` (or `dialogEl.close()` on the parent). | The child is closed first (innermost first) so no invisible modal keeps the page inert; each controller reports its own change once; the page is interactive afterwards. | chromium, firefox, webkit | MODAL-107 closing a parent closes its open child dialogs | 2 |
| MODAL-107 | Contract 5.4 | Destroy the parent handle while the nested child dialog (not destroyed) is open. | The child is closed; no invisible blocking dialog remains. | chromium, firefox, webkit | MODAL-107 destroying a parent closes its open descendants | 1 |
| MODAL-107 | Contract 9 exports | `isTopmostModal(dialog)` for open parent and child, siblings, closed dialog, and after destroy. | True only for the innermost open modal of the document; false for closed or destroyed. | chromium, firefox, webkit | MODAL-107 the modal stack reports the topmost modal | 4 |
| MODAL-107 | Contract 9 | Open three siblings A, B, C; close B, then C, then A (host `close()`). | `isTopmostModal` follows opening order; Escape closes the topmost each time. | chromium, firefox, webkit | MODAL-107 the stack follows opening order when closed out of order | 1 |
| MODAL-108 | K29; shared rules 10 | Element lifecycle: waiting, ready. | `ui-dialog` has `data-ui-ready="false"` while waiting and `"true"` when attached; the dialog never has `data-ui-ready`. | chromium, firefox, webkit | MODAL-108 readiness is projected on the element only | 1 |
| MODAL-108 | K29 | Open and close. | The dialog's `data-ui-state` is `open` while open and absent when closed; the trigger and the host never get `data-ui-state`. | chromium, firefox, webkit | MODAL-108 the open token is projected on the dialog only | 1 |
| MODAL-108 | K29 | Inspect attributes after attach (closed). | Dialog: `data-ui-root="dialog"`, `data-ui-activity="idle"`, `data-ui-result="none"`; nothing else written (`role`, `aria-modal`, `aria-haspopup`, `data-ui-trigger`, `tabindex`, `style` untouched). | chromium, firefox, webkit | MODAL-108 the controller writes only its documented attributes | 1 |
| MODAL-108 | K24 | Presence cycle (hooks). | `data-ui-transition` is only ever `entering` or `exiting` and removed otherwise; never a `data-ui-state` token. | chromium, firefox, webkit | MODAL-108 the transition phase uses the registered extension | 1 |
| MODAL-108 | K29 | Destroy. | All projections removed; host attributes preserved. | chromium, firefox, webkit | MODAL-108 destroy removes every projection | 1 |
| MODAL-109 | Contract 3.1 validation | Direct `attachDialog` with an invalid value for each of: `defaultOpen`, `open`, `backdropDismiss`, `keyboardDismissDisabled` (not boolean); `onOpenChange`, `onOpenRequest`, `onCancel`, `shouldCloseOnInteractOutside`, `onEnter`, `onExit` (not functions); `initialFocus`, `restoreFocus` (wrong types); `trigger`, `invoker` (not elements); `presenceTimeout` (negative, `NaN`, `Infinity`, string); `activity`, `result` (not in enumeration). | Each throws a `TypeError` naming the option; the lifetime is destroyed (a later valid attach works). | chromium, firefox, webkit | MODAL-109 direct attachment rejects an invalid option | 20 |
| MODAL-109 | Shared rules 4 | `update()` with an invalid snapshot while open. | Throws `TypeError`; state, listeners and visibility unchanged; a later valid update works. | chromium, firefox, webkit | MODAL-109 an invalid update leaves the attachment unchanged | 1 |
| MODAL-109 | Contract 3.1 | Attributes `presence-timeout="-1"`, `"abc"`, `""`; `activity="busy"`; `result="x"`. | Ignored as absent. | chromium, firefox, webkit | MODAL-109 an invalid attribute value is ignored | 5 |
| MODAL-109 | Contract 3.1 | `.options = {presenceTimeout: -1}` on a connected element. | The setter's exception propagates and the dialog keeps working with its last valid behaviour once corrected options are assigned. | chromium, firefox, webkit | MODAL-109 an invalid options property is reported and recoverable | 1 |
| MODAL-110 | Contract 4.3 (P-13); engine fact N-1 | Host script calls `dialogEl.showModal()` directly. | Observed: `data-ui-state="open"`, CHG `{open:true}` once, scroll prevention and hiding active, Escape then handled by the controller. No REQ (opening is not vetoed). | chromium, firefox, webkit | MODAL-110 a native showModal is observed and fully managed | 1 |
| MODAL-110 | Engine fact N-2 | Host script calls `dialogEl.show()` (non-modal). | Not open for this family: no token, no CHG, no lock; a later `el.show()` fails silently (stays closed). | chromium, firefox, webkit | MODAL-110 a non-modal open dialog is not treated as open | 1 |
| MODAL-110 | Contract 4.3 | Direct attach to a dialog that is already open modally. | The attachment adopts it as open: modality effects start, one CHG `{open:true}`, no focus move. | chromium, firefox, webkit | MODAL-110 attaching to an already open modal adopts it | 1 |
| MODAL-110 | Platform `closedby` | `closedby="any"` authored by the host; outside press. | The platform closes it; observed as a native close: one CHG, focus restored, no REQ (not controller-managed dismissal). | chromium, firefox, webkit | MODAL-110 a host-authored closedby=any dismissal is observed | 1 |
| MODAL-110 | Platform `<form method=dialog>` | A native `<form method="dialog">` inside the dialog with a submit button; press it. | The platform closes the dialog; observed once as a native close: focus restored, one CHG, no REQ. | chromium, firefox, webkit | MODAL-110 a method=dialog form submission is observed as a native close | 1 |
| MODAL-110 | Shared rules 8 | The host removes the `open` attribute from an open dialog. (Platform quirk: the dialog stays `:modal` in the engines measured.) | Controller observes `open` false and closes its effects; documented as unsupported host behaviour with the observed engine result; no hang. | chromium, firefox, webkit | MODAL-110 removing the open attribute does not leave controller effects behind | 1 |
| MODAL-111 | Shared rules 4 | Host `hide()` inside the CHG(true) handler. | Closed afterwards, CHG `[true,false]` in order, no recursion error. | chromium, firefox, webkit | MODAL-111 hide inside the open handler is queued | 1 |
| MODAL-111 | Shared rules 4 | Host `show()` inside the CHG(false) handler. | Reopens once; CHG `[true,false,true]`. | chromium, firefox, webkit | MODAL-111 show inside the close handler reopens once | 1 |
| MODAL-111 | Shared rules 4 | Host `update()` and `destroy()` inside a REQ handler (two cases). | The request resolves against the state at dequeue; destroy inside the handler stops cleanly with no CHG. | chromium, firefox, webkit | MODAL-111 update and destroy inside a request handler are queued | 2 |
| MODAL-111 | Shared rules 4 | Escape and the close part in the same task. | One REQ per source; one close; one CHG. | chromium, firefox, webkit | MODAL-111 two dismissals in one task close once | 1 |
| MODAL-112 | Orchestrator note (dependants) | Dynamically `import('/build/behaviours/dialog.js')` and compare `customElements` definitions before and after. | The namespace exports `attachDialog`, `isTopmostModal`, `OPEN_REASONS` and no element class or default export; importing registers nothing and touches no document state. (Import without a DOM is proved by the non-browser check in MODAL-113.) | chromium, firefox, webkit | MODAL-112 the behaviour module exposes the reusable surface without side effects | 1 |
| MODAL-112 | Sheet/date picker use | A drawer-like dialog (no `ui-dialog` element) attached directly with `trigger`, `initialFocus`, nested date-picker-like child dialog. | Full open protocol, restoration and nesting work through the direct API alone. | chromium, firefox, webkit | MODAL-112 a dependant can compose the protocol through the direct API | 1 |
| MODAL-113 | Conventions 1 (bounded edits) | `npx tsc -p tsconfig.json --noEmit`, `biome check` on the two adapters, and the existing React Strict Mode lifecycle spec; no new exports. | Compiles and lints; `DialogProps`/`ConfirmDialogProps` keys unchanged; adapters pass `open`/`invoker` through. NON-BROWSER evidence, reported separately. | none | MODAL-113 the React adapters compile and keep their props | 0 |

## 9. Assignment boundary

### 9.1 Files and commands

* Allowed paths (assignment `allowedPaths`): `packages/design-system/src/behaviours/dialog/`, `src/elements/dialog.ts`, `tests/browser/modal.spec.js`, `docs/components/modal.md`, `docs/implementation/contracts/modal.md`, `docs/implementation/reports/modal.json`, `src/react/dialog.tsx`, `src/react/confirm-dialog.tsx`. Forbidden: `package.json`, `package-lock.json`, `src/internal/`, `src/elements/base.ts`, `tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, and everything else under `docs/implementation/`.
* One component browser test: `packages/design-system/tests/browser/modal.spec.js`. Test port 43228.
* Commands (conventions section 10), from `<worktree>/packages/design-system`: `npm run build:browser`; `KEEL_TEST_PORT=43228 KEEL_TEST_OUTPUT=test-results/modal npx playwright test -c playwright.config.js tests/browser/modal.spec.js --workers=1 --project=chromium`, then without `--project` for the three engines; `npx tsc -p tsconfig.json --noEmit`; `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/dialog src/elements/dialog.ts src/react/dialog.tsx src/react/confirm-dialog.tsx tests/browser/modal.spec.js`.
* Documentation output: `docs/components/modal.md` (public usage, options, events, parts, nesting, hooks, migration notes). Evidence output: `reports/modal.json` per `templates/worker-report.json`, with the requirement results, the three-engine run and every gap above.
* The legacy `src/behaviours/dialog/dialog.spec.ts` (Vitest browser mode; never ran, D-009) is superseded. It lies inside an allowed path; the implementation updates or removes it as a bounded edit and records that in the report.
* **Blocked on the orchestrator:** C-01, C-02 and C-03 (shared-service additions in forbidden `src/internal/`). Everything else in this draft has a recommended default.

### 9.2 Bounded React adapter edits (C-15)

`src/react/dialog.tsx`: `DialogProps` is narrowed to the five legacy options plus `controlled` (a React-only prop) so the new options do not leak into React types; `open` and `invokerId` keep their meaning. The adapter passes `open: open ?? (controlled ? true : undefined)` and `invoker` (the element named by `invokerId`) to the controller instead of calling `show()`/`hide()` from an effect, and maps controlled dismissal to the user's `onOpenChange`: in controlled mode `onOpenRequest` calls `onOpenChange(request.value)` and the controller's own `onOpenChange` is not passed (the legacy contract: "dismiss UI calls onOpenChange(false) only; the host closes"). In uncontrolled mode `onOpenChange` receives actual visibility as before. `src/react/confirm-dialog.tsx` is expected to need no change; it is covered by the same compile and lint evidence. No new React API is added; the exported prop keys are unchanged (MODAL-113).

### 9.3 Reusable surface for dependants (sheet, date pickers, any modal surface)

Exported by `behaviours/dialog` and promised stable:

```ts
export type OpenReason = 'trigger' | 'command' | 'escape' | 'outside-press' | 'close-button' | 'native';
export const OPEN_REASONS: readonly OpenReason[];
export interface DialogOpenRequest { value: boolean; reason: OpenReason; originalEvent?: Event }
export interface DialogOptions { /* every row of 3.1 */ }
export interface DialogHandle extends Controller<DialogOptions>, Visibility { readonly open: boolean }
export function attachDialog(root: HTMLElement, options?: DialogOptions): DialogHandle;
/** True iff `dialog` is the last (innermost) open modal registered in its document. */
export function isTopmostModal(dialog: HTMLElement): boolean;
```

* **Trigger relationship.** `trigger` (option) or a `[data-ui-part="trigger"]` part: press opens or, programmatically, closes; `aria-expanded` and `aria-controls` mirror actual visibility; the trigger is the default invoker; a disabled or default-prevented press does nothing.
* **Open protocol.** Intent (`open`, `defaultOpen`) and actual visibility are separate; requests (`ui-open-request` or `onOpenRequest`) precede every dismissal and every trigger press; `ui-open-change` or `onOpenChange` observes actual visibility; `reason` is one of `OPEN_REASONS`. A dependant composes these rather than re-implementing them.
* **Nested overlays.** A child modal (built on `attachDialog`) closes alone on Escape, backdrop press and close part, restores focus to its own invoker, releases only its own scroll and hiding writes, and is closed by its parent when the parent closes. A native `popover="auto"` inside the dialog consumes its own Escape. `isTopmostModal` lets a dependant that handles its own keys defer to the topmost modal.
* **Extension points a dependant may use:** `initialFocus`, `restoreFocus`, `invoker`, `onEnter`/`onExit`, `shouldCloseOnInteractOutside`, `activity`/`result`. A dependant must not write `popovertarget`, `role` or `aria-modal` on the dialog it attaches, and must not attach a second `dialog` behaviour to the same element (it throws).

## 10. Differences and approval

The worker cannot approve any of these. Authority is "proposed" until the orchestrator decides.

### 10.1 Source differences and proposals

| ID | Difference or proposal | Source and Keel | Why | Authority | Affected cases |
| --- | --- | --- | --- | --- | --- |
| P-01 | Controlled open is host intent plus requests; platform closes are observed | Source `isOpen` fully controls visibility. Keel: `open` is intent. Escape, backdrop press and close part are requests that a controlled host can refuse (the controller consumes the key and keeps the dialog open). Platform closes the controller did not request (host `close()`, `<form method="dialog">`, `closedby`, a non-cancelable `cancel`) are observed and leave a controlled host's intent stale (4.2). | D-018 | D-018 (existing), extended by this draft to dismissals | 001, 011, 102 |
| P-02 | Option names | `isDismissable` is `backdropDismiss` (legacy Keel name kept); `isKeyboardDismissDisabled` is `keyboardDismissDisabled`; `isOpen` is `open`; `isEntering`/`isExiting` are derived | Preserve the existing option; follow the popover naming | Existing Keel decision plus proposed | 004, 005 |
| P-03 | One native element replaces `ModalOverlay`, `Modal` and `Dialog`; no portal; no `DismissButton`; no generated underlay | Source: `ModalOverlay` underlay `div` portalled to `body`, `Modal` content `div`, `Dialog` `section`, and a visually hidden `DismissButton` inside a dismissable modal. Keel: the `<dialog>` and its `::backdrop`; DOM ancestry is kept (shared rules 8); the host supplies a visible `close` part; the dismissal rectangle is the dialog's own box (C-10) | Shared rules 3 and 8 | Existing Keel decision (native dialog, D-013) | 002, 005, 013 |
| P-04 | Outside content is hidden with `aria-hidden` plus native inertness, not the source's `inert` | Source: `ariaHideOutside(..., {shouldUseInert: true})`. Keel: the platform makes everything outside inert; `hideOutside` additionally writes `aria-hidden` (D-031); `inert` is never written to host DOM | Writing `inert` on host content breaks ownership; native modality already provides it | Proposed | 008 |
| P-05 | Restoration target precedence | Source default: the element focused at open. Keel: the explicit `show(invoker)`/trigger argument, then the `invoker` option, then the element focused at open (not the body), then the trigger part. | WebKit does not focus a button on click (D-017); the React adapter's `invokerId` | Existing Keel behaviour (explicit invoker) plus proposed (`invoker` option, trigger fallback) | 003, 106 |
| P-06 | No neighbour fallback on a removed target | Source `FocusScope` restores to the next tabbable near a removed element. Keel: skip silently; focus stays where the platform left it | Native-first; no heuristics | Proposed | 007, 106 |
| P-07 | Presence waits are bounded and skipped under reduced motion | Source waits for animations without a bound. Keel adds `presenceTimeout` (default 3000 ms; `0` disables waiting) and does not await hooks or animations when `prefers-reduced-motion: reduce` matches | Brief MODAL-012: a deterministic non-hanging path | Proposed (C-07) | 012 |
| P-08 | An unusable `initialFocus` falls through | Legacy: a function returning `null` kept the platform's focus. Keel: null, disconnected, out-of-dialog or unfocusable results fall through to the default rules (B-09) | Never end with the focus nowhere useful because a ref was empty | Proposed | 003, 106 |
| P-09 | Legacy region classes stay accepted | `.ui-dialog-content` and `.ui-dialog-footer` work as aliases of `[data-ui-part="content"]` and `[data-ui-part="footer"]` | Existing markup and CSS (`overlays.css`) | Existing Keel behaviour | 003 |
| P-10 | A native `autofocus` descendant is respected | Legacy overrode it with the content field. Keel keeps the platform's `autofocus` choice (rule 2 of 5.3) | Native-first | Proposed | 106 |
| P-11 | No development warning for an unnamed dialog | Source warns once in development. Keel logs nothing and writes no invented name | The controller does not log; browser tests treat console output as failures | Proposed | 002 |
| P-12 | Closing a dialog closes its open descendant dialogs | Source unmounts children. Keel closes every open `dialog[open]` descendant (innermost first) because the platform leaves an invisible modal child that keeps the document inert (N-3) | Correctness (N-3) | Proposed (C-16) | 006, 107 |
| P-13 | An open by someone else is observed, not vetoed | Source: only the state owner opens. Keel: a host's `showModal()` is adopted (state, hiding, scroll prevention, Escape handling) with a `ui-open-change`; there is no request. | Dialog `beforetoggle` cannot be relied on across versions (C-08); opening is rarely contested | Proposed | 110 |
| P-14 | Presence semantics | Source `data-entering` and `data-exiting` on the overlay and on the modal, and controlled `isEntering`/`isExiting`. Keel: one `data-ui-transition` on the dialog. The exit hook starts after the platform has closed; restoration, scroll release and outside-hiding release happen at the observed close, not at exit completion. Entry defers only initial focus, not hiding (private `UNSTABLE_deferUntilEntered` is partly adopted). | Native modality ends at `close()`; keeping `aria-hidden` and a scroll lock through an exit would leave the page inaccessible with no modal | Proposed (differs from the brief's row `closing -> closed` which releases at exit completion) | 009, 012 |
| P-15 | Focusing the dialog | Source `useDialog` focuses the `section` (`tabIndex=-1`) on mount when focus is not inside, with a 500 ms WebKit refocus. Keel: the platform's focusing steps plus the priority list of 5.3; no `tabindex`, no timer | Native-first; the Safari workaround is evidence gap G-03 | Proposed | 003 |
| P-16 | `shouldCloseOnInteractOutside` argument | Source: any outside element that is pressed. Keel: outside content is inert, so a backdrop press targets the dialog and the argument is the dialog element; the predicate can only distinguish pointer-up targets that are not the dialog (rare) | Native modality | Proposed | 005 |
| P-17 | `OverlayTriggerState.point` and `setPoint` | Source records where a context menu was triggered. Keel: omitted, unused by dialogs | Belongs to menus | Proposed | n/a |
| P-18 | `--visual-viewport-*` and `--page-*` are not written | Source writes four custom properties on the overlay for sizing. Keel writes none (layout is host CSS: `dvh` units, `::backdrop`) | Functional geometry is listed in 5.5 and these are layout; appearance deferred | Proposed (C-14) | n/a |
| P-19 | `aria-controls` is written while closed | Source writes it only while open | Stable relationship; same choice as the popover trigger | Proposed | 104 |
| P-20 | `activity` and `result` inputs | Not in the source. New options so the host can report content loading and failure on the activity and result axes the brief requires | Brief: "Content loading uses a separate activity axis" | Proposed (C-05) | 010 |
| P-21 | Scroll prevention is desktop only | Source has a separate iOS strategy (`touchmove` handling). Keel writes `overflow` and `padding-right` on `html` | Evidence boundary (G-03) | Proposed | 008 |
| P-22 | The trigger shows no pressed state while open | Source `PressResponder isPressed={state.isOpen}` gives the trigger `data-pressed`. Keel writes only `aria-expanded` and `aria-controls` | The trigger's own family owns `data-ui-state`; two controllers must not write one attribute | Proposed | 108 |
| P-23 | Escape acts on the topmost modal wherever focus is | Source handles Escape only through the overlay's own `onKeyDown` (focus must be inside) | The platform closes the topmost modal on Escape from anywhere; consuming it correctly (for `keyboardDismissDisabled` and controlled hosts) requires acting on the same dialog (5.4) | Proposed | 006 |
| P-24 | No `aria-haspopup` | Source `type: 'dialog'` writes none either (only `menu`, `listbox`); the audit's expectation that triggers carry `aria-haspopup="dialog"` is not adopted | Source parity | Existing source behaviour | 104 |
| P-25 | `role` is host-owned markup | Source `role` prop writes the attribute. Keel reads the host's `role` and never writes it (C-06) | Native-first: a native `<dialog>` already has the role | Proposed | 002, 105 |

### 10.2 Changes to the existing Keel dialog (migration)

These are observable changes for current consumers. React consumers are unaffected apart from the items marked with React.

| ID | Old behaviour | New behaviour | Notes |
| --- | --- | --- | --- |
| B-01 | Dismissals (Escape, backdrop, close part) closed the dialog with no host-visible request in uncontrolled mode. | Each sends a cancelable `ui-open-request` (element) or `onOpenRequest` (direct) first; not cancelling proceeds exactly as before. | Additive for listeners; adds a veto. |
| B-02 | In legacy controlled mode Escape produced a `cancel`, `onCancel(event)` and a `preventDefault()` there; Chromium closed the dialog anyway on a second Escape (N-5). | In controlled mode the Escape keydown is consumed and turned into a request; the platform never produces a `cancel` for that key and `onCancel` is not called for it. Uncontrolled Escape still produces `cancel` and `onCancel` exactly as before. | Fixes the double-Escape hole. React with `controlled` or `open`. |
| B-03 | `DialogOptions.controlled`: dismissals only called `onOpenChange(false)`; the host called `show()`/`hide()`. | Removed. `open` selects controlled intent; `show()`/`hide()` in that mode are requests (B-12). The React adapter maps `controlled` and `open` (9.2). | Direct callers that passed `controlled: true` must switch to `open`. |
| B-04 | `ui-dialog` observed `disabled`, `value`, `input-value`, `default-open`. | Observes `default-open`, `backdrop-dismiss`, `keyboard-dismiss-disabled`, `presence-timeout`, `activity`, `result`. `disabled`, `value` and `input-value` never had an effect. | No behavioural change. |
| B-05 | `onOpenChange(true)` always followed the initial focus. | Unchanged when nothing is awaited (the synchronous path). When an entry hook or running animation is awaited, `ui-open-change {open:true}` is delivered immediately and initial focus follows the entry phase. | Hosts that rely on focus being inside inside the handler while using entry hooks must wait for the phase (`data-ui-transition` removed). |
| B-06 | `ui-dialog` had no `data-ui-ready`; the dialog had no public state. | Adds `data-ui-ready` on the element, and `data-ui-state="open"`, `data-ui-activity`, `data-ui-result`, `data-ui-transition` on the dialog, and `aria-expanded`/`aria-controls` on a trigger part. | Additive. |
| B-07 | The page scrolled behind an open dialog (N-7). | `html` gets inline `overflow-x`/`overflow-y: hidden` (and `padding-right` with a scrollbar) while open. | Visible change; hosts that styled `html` inline see their value restored on close. |
| B-08 | Outside content was reachable by AT only through native inertness. | Outside siblings get `aria-hidden="true"` while open. | Additive and reversible. |
| B-09 | Initial focus candidates were not checked for rendering or `inert`; a function returning `null` kept the platform's choice; a native `autofocus` was overridden. | Candidates must be rendered, enabled and focusable; unusable explicit targets fall through; `autofocus` is respected (P-08, P-10). | Slight behaviour change in edge cases. |
| B-10 | Closing a dialog left an open nested child dialog open and invisible (N-3). | The parent closes its open descendants first (P-12). | Bug fix. |
| B-11 | Restoration used the invoker only when focus was on the body or inside the dialog. | Also when focus is on the element the platform just restored (N-8, N-9). | Makes the explicit invoker win where the platform restored somewhere else; no change when the platform restored to the same element. |
| B-12 | In controlled mode `show()`/`hide()` acted directly (they were the host's accept path). | In controlled-intent mode they send a `command` request and wait. React `ref.show()`/`ref.hide()` on a controlled dialog therefore request rather than act. | Direct callers who want the legacy behaviour assign `open`. |

No export is removed except `DialogOptions.controlled`. `attachDialog`, `DialogOptions`, `ui-dialog`, `show(invoker?)`, `hide()`, `ui-open-change`, `defaultOpen`, `onCancel`, `initialFocus` and `backdropDismiss` keep their meaning. `Visibility` is still exported from the module.

## 11. Contract issues for the orchestrator

Each needs a decision before freeze. "Proposed interface" is exact so it can be implemented centrally. C-01 to C-03 block implementation.

### C-01 Shared, reference-counted scroll prevention (`internal/overlay.ts`) — blocks MODAL-008

The popover freeze (A-7) has a modal popover write `overflow-x`, `overflow-y` and `padding-right` on `html`, and the dialog needs the same. Two independent writers through `life.style` cannot compose: A writes (`before` null), B writes (`before` `hidden`), A restores (removes), B still open without a lock, B restores to `hidden` and the page is stuck. Proposed interface, mirroring `hideOutside`:

```ts
/** Style properties written to `document.documentElement` by `preventScroll`. Families list them in their style ownership tables. */
export const SCROLL_STYLE_PROPERTIES = ['overflow-x', 'overflow-y', 'padding-right'] as const;

/**
 * Prevent the document from scrolling until the returned function is called. Reference counted per document:
 * the first holder records the original value and priority of each property, writes `overflow-x: hidden` and
 * `overflow-y: hidden`, and writes `padding-right` (original computed value plus the scrollbar width) only when
 * `win.innerWidth - documentElement.clientWidth > 0`. Later holders only count. The last release restores each property
 * only if its current value still equals the service's write (a host write made meanwhile wins) and removes an empty
 * `style` attribute. `scope.defer` releases a holder whose scope ends. The release is idempotent.
 */
export function preventScroll(scope: Scope, doc: Document): () => void;
```

If declined, the dialog cannot meet MODAL-008 without a private copy of a shared capability, which the conventions forbid; the case is then a named gap.

### C-02 Modal stack (where `isTopmostModal` lives)

Escape must act on exactly one dialog even when focus is on the body (5.4, MODAL-006). Draft default: a module-private `WeakMap<Document, HTMLDialogElement[]>` in `behaviours/dialog`, written by V at `startModality`/`stopModality`, exported read-only as `isTopmostModal(dialog)`. Dependants built on `attachDialog` join it automatically; a modal surface that is not (a modal popover) is not in it. Alternative: put it in `overlay.ts` so popover's modal mode joins too:

```ts
/** Register `surface` as the innermost open modal of its document until released. */
export function registerModal(scope: Scope, surface: HTMLElement): () => void;
/** True iff `surface` is the last registered, unreleased modal of its document. */
export function isTopmostModal(surface: Element): boolean;
```

I recommend the shared form so the popover's modal mode and the dialog agree about who owns Escape. Both forms are free of counted resources (the map is keyed by document and cleaned by release).

### C-03 `keepVisible` (`internal/overlay.ts`)

`hideOutside` hides nodes inserted while it is active. A sibling child modal inserted into `body` while its parent is open is hidden by the parent; when it opens it stays `aria-hidden` (the source's `keepVisible` exists for this). Proposed:

```ts
/**
 * Exempt `el` and its ancestors from every active and future hideOutside hold until the returned function is
 * called. If one of them is currently hidden by a hold, its `aria-hidden` is withdrawn (original recorded) and
 * reinstated on release if a hold still wants it hidden. Reference counted; idempotent release.
 */
export function keepVisible(scope: Scope, el: Element): () => void;
```

A DOM-nested child needs nothing (the parent's holds never hide its ancestors' descendants of the kept element). If declined, the "sibling child dialog added while its parent is open" case (MODAL-008) is a named gap and the sibling pattern is not supported; nested children are unaffected.

### C-04 `OpenReason` union

Popover's union (A-5 and the freeze): `trigger`, `command`, `escape`, `outside-press`, `focus-out`, `native`, `scroll`. The dialog needs `close-button` and uses a subset. Proposed: define one registry-wide union in `overlay.ts` (`trigger | command | escape | outside-press | focus-out | scroll | close-button | native`) that popover, menu, select, combobox and the dialog narrow; the dialog exports its own `OpenReason`/`OPEN_REASONS` for the six it produces (3.1.1). If the orchestrator prefers no `close-button`, the dialog reports a close-part press as `command`; I recommend keeping it, because a host often treats an explicit close differently from Escape.

### C-05 `activity` and `result` inputs

The brief requires "content loading uses a separate activity axis" and MODAL-010, but nothing in the source or brief says who supplies the value. Draft: host-supplied options `activity` (`idle|loading|working`) and `result` (`none|success|error|cancelled`), attributes of the same names on the element, projected on the dialog and never read by any behaviour. Alternative: drop them and cover MODAL-010 with host-written attributes the controller leaves alone (the controller would then have no activity or result axis to project). I recommend the draft.

### C-06 `role` is host-owned

Source `role` is a prop that writes the attribute. A native `<dialog>` already carries the role and `role="alertdialog"` is valid markup, so an option would only duplicate the attribute. Draft: no `role` option; the controller reads the host's attribute (for the alertdialog description fallback) and never writes it. An attribute named `role` on `ui-dialog` would also give the wrapper a role, which is another reason not to add it. Alternative: option `role` with attribute `dialog-role` that writes the dialog's `role` conditionally. Choose one.

### C-07 `presenceTimeout` option and the reduced-motion rule

The brief asks for a deterministic non-hanging path for "missing animation-completion" (a paused animation, a never-settling hook). A bound is the only way to guarantee it. Draft: option `presenceTimeout` (default 3000 ms, `0` disables waiting, finite numbers only), plus skipping waits under `prefers-reduced-motion: reduce` (P-07). Implementation note on `presence.ts`: `waitForAnimations` waits for every running animation including infinite ones (a spinner would hold entry until the timeout) and always completes in a microtask, which would make the no-animation path asynchronous and break the synchronous focus guarantee (B-05, MODAL-012). The draft's presence owner therefore filters to finite animations and awaits their `finished` promises itself. If you prefer reuse, extend the service additively: `waitForAnimations(scope, el, done, {ignoreInfinite?: boolean})` and a synchronous `finiteAnimations(el): Animation[]` helper. Alternative: no timeout and a documented requirement that hooks settle; then the paused-animation and never-settling cases of MODAL-012 are removed. I recommend the draft. Please also confirm the default value.

### C-08 Observing visibility without the dialog `toggle` event

The three test engines fire dialog `beforetoggle` and `toggle` (N-1), but the repository's stated floor is "native dialog and popover support", not the newer dialog toggle events. Draft: observe through the `open` attribute (`MutationObserver`), `close`, `cancel`, and sample after commands; use `beforetoggle` closing only as the earliest focus-ownership signal where it exists (5.3, G-05). Confirm this is acceptable, or require dialog `toggle` support and simplify.

### C-09 Trigger design

Draft: an optional `trigger` part of the element (any pressable element) and a `trigger` option for direct attachment; the controller listens for `click`, does not consume it, ignores a default-prevented click, writes `aria-expanded` and `aria-controls`, and uses it as the invoker. It writes no `popovertarget` (not applicable) and no `aria-haspopup`. A press toggles. Alternative: reuse `popovertarget`-style declarative opening through the Invoker Commands API (`commandfor`/`command="show-modal"`); not baseline, so not adopted. Confirm.

### C-10 No `modal` part

The source's `Modal` inside `ModalOverlay` lets a full-viewport overlay surround a content box. An optional `[data-ui-part="modal"]` could define the dismissal rectangle for hosts that style the dialog itself as the full-viewport overlay. Draft: not provided; the rectangle is the dialog's own box, and a host that wants an overlay-style dialog puts its own element inside and handles that press itself. Say if the part is wanted (about four extra cases).

### C-11 Escape design

Draft (5.4): the controller handles Escape at a document `keydown` listener under an ownership filter, consumes the key when the host refuses, when controlled, or when keyboard dismissal is disabled, and otherwise lets the platform produce `cancel` and `close`. This keeps `cancel` and `onCancel` alive for uncontrolled hosts while making refusal deterministic in all three engines (N-5); it is the dialog analogue of the popover contract's C-18. The alternative, working only from `cancel`, cannot refuse a repeated Escape. Confirm.

### C-12 Invalid `.options` at the element

`UiElement`'s setter stores the new explicit options before the controller's `update()` runs; a controller that throws on invalid input therefore leaves the rejected snapshot stored (and the exception propagates from the setter). The popover contract says "leaves the previous snapshot in force". The two cannot both be true without a base change. This contract states the observed base behaviour (3.1) and tests only that corrected options recover and the dialog keeps working. Please confirm or amend `base.ts`.

### C-13 Legacy markup aliases

P-09 keeps `.ui-dialog-content` and `.ui-dialog-footer` as region aliases. `overlays.css` and the React adapter use them, and `.ui-dialog-heading` and `.ui-dialog-sectioned` stay presentational. Confirm the aliases (no new CSS is written).

### C-14 Viewport custom properties

Source `ModalOverlay` writes `--visual-viewport-width/height` and `--page-width/height`. They are layout, not behaviour, and appear in no frozen style table; draft: not written (P-18). If wanted, they need a style-ownership entry and a resize observer.

### C-15 React adapter edit

Section 9.2. Needs confirmation that the controlled-mode `onOpenChange` mapping (requests only) is the compatibility the orchestrator wants, and that `ref.show()`/`ref.hide()` becoming requests for a controlled dialog (B-12) is acceptable.

### C-16 Closing descendants (P-12) and `closedby`

Decide whether the controller closes open descendant dialogs when a dialog closes (draft: yes; N-3 shows the alternative leaves the page inert). The controller neither reads nor writes `closedby`; a host's `closedby="any"` is observed as a native close and `closedby="none"` is honoured by the platform (the request is still emitted for Escape, the dialog just stays open). Confirm.

### C-17 Notification timing (B-05)

`ui-open-change {open:true}` follows the synchronous initial focus (legacy order) but precedes it when entry is awaited. Confirm, or fix one order for both (the alternative, always notify first, changes the legacy order).

### Not issues

Engine behaviour the draft relies on is recorded as measured facts in 1.2 and will be asserted in the three engines by the cases that depend on it. If an engine disagrees during implementation I will return the exact case and observation rather than weaken a requirement. K07 and K28 are defined in `capability-catalogue.json` (the popover freeze, A-4); the open-intent and element-lifecycle cases cover them.

## 12. Status

Draft for review. `contract-ready` is not set. After the orchestrator resolves C-01 to C-17 and the differences in section 10, I will implement against the frozen text and produce the spec, the documentation and the report.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit d55bf02. These amendments override anything above that conflicts with them.

- **A-1 (C-01).** Use the shared `preventScroll(scope, doc)` in `src/internal/overlay.ts` (reference counted per document; `html` → `overflow-x`, `overflow-y`, `padding-right` compensation; conditional restore; decision D-037). Do not write root styles yourself.
- **A-2 (C-02, C-11).** The modal registry is shared: `registerModal(scope, dialog)` while open and `isTopmostModal(dialog)` for Escape and outside-press ownership. Popover's modal mode uses the same registry.
- **A-3 (C-03).** No `keepVisible` is added. `hideOutside` is now a per-document stack where the newest caller wins and the previous isolation is recomputed when it ends (FOUNDATION-032), which exposes a child modal inserted after its parent opened. Call `hideOutside(scope, [dialog, …])` on open.
- **A-4 (C-04).** `OPEN_REASONS` in `overlay.ts` is the registry-wide union and includes `close-button`.
- **A-5 (C-07).** Use the extended `waitForAnimations(scope, el, done, {timeout, includeInfinite})` from `src/internal/presence.ts` (infinite animations ignored by default; timeout counted as a timer) instead of a private wait. Keep the `presenceTimeout` option (default 3000 ms; 0 disables the timeout) and treat reduced motion as complete.
- **A-6 (C-12).** Fixed centrally (decision D-038): a refused `update()` keeps the last accepted snapshot and the error is thrown to the `.options` setter or attribute change.
- **A-7.** C-05, C-06, C-08, C-09, C-10, C-13, C-14, C-15, C-16 and C-17 are accepted as written.
- **A-8.** P-01 to P-25 (including P-14, restoration at the observed close rather than at exit completion) and B-01 to B-12 are recorded as orchestrator-classified compatibility differences and breaking changes, not user-approved deviations.
- **A-9.** Under heavy machine load Playwright's WebKit click point can drift (decision D-039). Keep pointer input where a requirement is about the pointer (backdrop dismissal is); use keyboard activation elsewhere.
- **A-10.** Before implementing: delete your untracked draft of this contract, then `git merge --ff-only components/implementation`.

## Orchestrator correction (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control. Text corrections only; no behaviour or requirement changes, so revision 1 evidence is retained.

- **R2-1 (Escape event order, section 3.3 and MODAL-004).** Measured in all three engines: the order is `ui-open-request`, then the platform's `cancel`, then `ui-open-change` and the platform's `close` in either order. The controller observes the close from the dialog's `open` attribute (a microtask) while `close` is a later task. MODAL-004 asserts this order.
- **R2-2 (engine veto limit, N-5).** The number of consecutive `cancel` vetoes a platform allows without user activation varies (two on a clean page, six or more after earlier activation). The contract no longer promises that a second Escape is non-cancelable. Deterministic refusal comes from cancelling `ui-open-request` or `keyboardDismissDisabled`, which MODAL-004 asserts.
