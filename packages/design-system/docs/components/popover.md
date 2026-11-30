# Popover

A popover is a floating panel anchored to a trigger. Keel's popover is a thin controller around the browser's own `popover` attribute: the browser decides whether the panel is open, stacks nested panels, and handles light dismiss and Escape. The controller adds placement, an open-intent protocol for hosts that want to own the decision, focus policy, and the extra dismissal rules the browser does not offer.

Everything below is exercised by `tests/browser/popover.spec.js` in Chromium, Firefox and WebKit. The binding specification is `docs/implementation/contracts/popover.md` (revision 1).

## Markup

```html
<ui-popover>
  <button type="button" data-ui-part="trigger">Details</button>
  <div id="details" data-ui-part="popup" popover="auto" aria-label="Details">
    <p>Details content</p>
    <input type="text" aria-label="Name">
    <canvas data-ui-part="arrow" width="12" height="12"></canvas>
  </div>
</ui-popover>
```

| Part | Rules |
| --- | --- |
| `trigger` | Exactly one. A native `<button>` (or `<input type="button">`) unless `triggerAction` is `none`. Give it `type="button"`: pressing it is consumed, so a `type="submit"` trigger does not submit its form. |
| `popup` | Exactly one, with a stable, non-empty `id`. The controller writes its `popover` attribute (`auto` or `manual`, see Dismissal). Give it a role and an accessible name if its content needs one: the controller adds neither. |
| `arrow` | Optional, one, inside the popup. See Arrow. |

A `ui-popover` or any `data-ui-root` element inside the popup is a separate instance and keeps its own parts. A nested popup should be a DOM descendant of the parent popup: the browser decides which open `popover="auto"` popups an opening popup may leave open by DOM ancestry.

Without JavaScript, a plain `<button popovertarget="details">` with `<div id="details" popover="auto">` still works. That is the native baseline; the controller adds everything else.

## Using it

Element:

```js
import '@keel/design-system/elements/popover';

const popover = document.querySelector('ui-popover');
popover.options = { placement: 'bottom end', offset: 10 };
popover.addEventListener('ui-open-change', (event) => console.log(event.detail.open));
popover.show();
```

Direct attachment, with the same controller and callbacks instead of events:

```js
import { attachPopover } from '@keel/design-system/behaviours/popover';

const handle = attachPopover(root, {
  side: 'top',
  align: 'center',
  onOpenRequest: (request) => request.reason !== 'outside-press', // false cancels (uncontrolled only)
  onOpenChange: (open) => console.log(open),
});
handle.show();
handle.update({ side: 'bottom' }); // a complete snapshot: omitted options revert to defaults
handle.refresh();
handle.destroy();                  // idempotent; closes silently
```

`.options` and `update()` always take a complete snapshot. Initially an explicit option beats its attribute, which beats the default; a later attribute change updates that one field. Properties assigned before the element upgrades are recovered. Invalid values throw `TypeError` from `attachPopover()`/`update()` and from the `.options` setter, leaving the previous snapshot in force; an invalid attribute value is ignored.

### Options

| Option | Attribute | Default | Notes |
| --- | --- | --- | --- |
| `disabled` | `disabled` | `false` | Disables the trigger, vetoes every way of opening, closes an open popup. |
| `defaultOpen` | `default-open` | `false` | Applies once per attachment (also after reconnecting). Ignored when `open` is defined. |
| `open` | none | `undefined` | Host-controlled open intent. See the open protocol. Never an attribute. |
| `side`, `align` | none | `bottom`, `start` | The original placement options. Ignored when `placement` is set. |
| `placement` | `placement` | none | Any of the 22 React Aria strings, for example `bottom start`, `end top`, `left`. |
| `offset` | `offset` | `--ui-popup-gap`, else 6 | Gap in px along the main axis. |
| `crossOffset` | `cross-offset` | `0` | Pixels along the cross axis. The same sign for every alignment. |
| `containerPadding` | `container-padding` | `--ui-popup-viewport-padding`, else 8 | Minimum distance to the boundary. |
| `shouldFlip` | none | `true` | Flip to the opposite side when it has more room. |
| `maxHeight` | `max-height` | viewport minus padding | Upper bound for the popup. |
| `boundaryElement` | none | the visual viewport | Region the popup must stay inside. The anchor must be inside it too. |
| `anchor` | none | the trigger | Element the popup is placed against. |
| `getTargetRect` | none | the anchor's rectangle | A rectangle provider for points and selections. `null`/`undefined` means "use the anchor". |
| `shouldUpdatePosition` | none | `true` | `false` places on open, on `refresh()` and on `update()` only. |
| `arrowBoundaryOffset` | `arrow-boundary-offset` | `0` | Minimum distance between the arrow and the popup's edge. |
| `nonModal` | `non-modal` | `undefined` | Three states, see Dismissal. |
| `keyboardDismissDisabled` | `keyboard-dismiss-disabled` | `false` | Escape does not close the popup. |
| `shouldCloseOnInteractOutside` | none | none | `(element) => boolean`. Selects managed dismissal. |
| `closeOnFocusOut` | `close-on-focus-out` | `true` | Close when focus moves from inside the popup to an element outside it. Set `false` through `.options`. |
| `restoreFocus` | none | `true` | Boolean, element, or a function `({modality, defaultTarget})` returning an element, a boolean or `null`. |
| `initialFocus` | `initial-focus` | `none` | `none`, `first`, `popup`. |
| `skipAnimation` | `skip-animation` | `false` | Do not project `data-ui-transition`. |
| `triggerType` | `trigger-type` | `popover` | Names the opening component: `popover`, `menu`, `select`, `combobox`, `dialog`, `date-picker`, `preview`. |
| `triggerAction` | `trigger-action` | `toggle` | `none`: the controller claims neither the press nor `popovertarget`. |
| `popupType` | `popup-type` | none | `menu` writes `aria-haspopup="true"`, `listbox` writes `aria-haspopup="listbox"`, the rest write nothing. |
| `onOpenChange`, `onOpenRequest` | `ui-open-change`, `ui-open-request` | none | Direct attachment callbacks. The element dispatches events instead. |

## Opening and closing: intent and actual visibility

There are two separate things. The popup's `:popover-open` is the actual visibility and the browser owns it. The host's `open` option is intent: what the host would like. The controller keeps them apart.

* `ui-open-change` (`{open}`, not cancelable) reports actual visibility. It is delivered on the platform's `toggle` event, so several changes in one task coalesce: `hide(); show()` while open produces nothing, because nothing changed by the time the browser reports. It is never emitted by `destroy()` or by removing the element.
* `ui-open-request` (`{value, reason, originalEvent?}`, cancelable) asks for a change. `reason` is `trigger`, `command`, `escape`, `outside-press`, `focus-out`, `scroll` or `native` (something other than this controller, such as another `popovertarget` button or a script, asked the browser to open it). Uncontrolled: not cancelling it lets the change go ahead; cancelling it keeps the popup as it was. Controlled: the controller changes nothing and waits.
* A controlled host answers by assigning `.options` with a changed `open`:

```js
popover.options = { open: false };
popover.addEventListener('ui-open-request', (event) => {
  popover.options = { ...popover.options, open: event.detail.value };
});
popover.addEventListener('ui-open-change', (event) => {
  // The browser can still close the popup (Escape, an outside press); keep the host's intent in step.
  if (event.detail.open !== popover.options.open) popover.options = { ...popover.options, open: event.detail.open };
});
```

Rules worth knowing:

* Intent is edge-triggered. If the browser dismisses the popup while the host's `open` is still `true`, assigning the same `true` again does nothing. Move it to `false` and back to `true`.
* A trigger press whose requested value already equals the host's intent proceeds without a request, so a host that never updated its intent cannot make the popup unreachable.
* Opening is always vetoable (in controlled mode, any open the host has not accepted is cancelled, whoever tried it). Closing by the browser's own light dismiss or Escape is not vetoable; use managed dismissal (below) to turn those into requests.
* `show()` and `hide()` act directly when uncontrolled and are requests (reason `command`) when controlled.
* The control mode is fixed for an attachment. `update()` that switches between defined and `undefined` `open` throws.
* Events bubble and are composed, so a parent `ui-popover` also hears its nested child's events (check `event.target`).

## Placement, flipping and the arrow

The popup is positioned with `position: fixed` using the shared positioning service while it is open: placement, flipping when the other side has more room, shifting inside the padding, constraining oversized content with `max-width`/`max-height` and scrolling, and repositioning on scroll, resize, anchor and popup resizes and visual viewport changes (batched into animation frames). The resolved side is projected as `data-ui-placement` (`top`, `bottom`, `left`, `right`) on the popup and arrow while open. A disconnected, hidden or clipped anchor closes the popup.

Logical alignment follows the anchor's direction, sampled when the popup opens. `resolvePlacement(placement, direction)` is exported with the 22 `PLACEMENTS` for families that build on the popover.

A point or selection anchor, without moving any DOM:

```js
popover.options = {
  placement: 'bottom start',
  getTargetRect: () => new DOMRect(pointerX, pointerY, 0, 0),
};
```

The arrow's edge facing the anchor gets the named side set to `100%` (`bottom: 100%` for a popup below the anchor) and `position: absolute`; its cross-axis `left` or `top` is measured so the arrow points at the anchor's centre, kept inside the anchor's span and inside the popup by `arrowBoundaryOffset`. No `transform` is written. The popup also receives `--ui-trigger-width` (the anchor's width) and `--ui-trigger-anchor-point` (the anchor point in the popup's own coordinates, for a transform origin).

### What the controller writes

Only functional geometry, only while open, restored on close and on destroy only if the value is still the controller's own:

| Element | Properties |
| --- | --- |
| popup | `position`, `top`, `right`, `bottom`, `left`, `margin-top`, `margin-right`, `margin-bottom`, `margin-left`, `max-width`, `max-height`, `overflow-x`, `overflow-y`, `position-area`, `--ui-trigger-width`, `--ui-trigger-anchor-point` |
| arrow | `position`, `top`, `right`, `bottom`, `left` |
| `html` (modal popovers only) | `overflow-x`, `overflow-y`, `padding-right` |

Trigger: `aria-expanded`, `aria-controls`, `popovertarget`, `disabled`, and `aria-haspopup` when `popupType` asks for it. Popup: `popover`, `data-ui-placement`, `data-ui-transition`, `data-ui-trigger`, and `tabindex="-1"` when `initialFocus` is `popup`. Arrow: `aria-hidden`, `role="presentation"`, `data-ui-placement`. Root: `data-ui-root`, `data-ui-state` (`open`, `disabled`), and, on the element, `data-ui-ready`. A newer host write to any of these is never overwritten on cleanup.

An unstyled popup is `box-sizing: content-box`, so its border and padding add to `max-height`. The Keel stylesheet uses `border-box`.

## Dismissal, modality and scrolling

The popup's `popover` attribute is derived from the options:

| Options | Native mode | Who dismisses |
| --- | --- | --- |
| default | `auto` | The browser: light dismiss on an outside press, Escape, native stacking. The controller observes the result. |
| `nonModal: true` or a `shouldCloseOnInteractOutside` | `manual` (managed) | The controller. Escape, an outside press (unless `nonModal: true`) and focus-out each become a cancelable `ui-open-request`, so a controlled host can refuse them. |

`nonModal` has three states because Keel's existing popover is non-modal by default:

* `undefined` (default): non-modal with native light dismiss. Closes when a scroll happens in an ancestor scroll container of the trigger or the document (reason `scroll`); scrolling inside the popup does not close it. A scroll within 500 ms after a resize is treated as part of the resize.
* `true`: non-modal with managed dismissal: outside presses never dismiss. Also closes on scroll.
* `false`: the source's modal behaviour. While open: Tab and Shift+Tab wrap inside the popup; everything outside the popup, the trigger and their ancestors gets `aria-hidden="true"` (restored afterwards; composes with nested modals); document scrolling is prevented with `overflow-x` and `overflow-y` hidden on `html` (plus `padding-right` for the scrollbar only if the scrollbar has width). Repositions instead of closing on scroll. Set it through `.options`; the attribute can only say `non-modal`. The source's underlay element is host rendering and is not generated.

Escape handling is per innermost popup: an open popup or dialog inside this popup owns the key, a handler that already called `preventDefault()` keeps the popup open, and an IME composition Escape never dismisses. With `keyboardDismissDisabled`, Escape is consumed (`preventDefault()`) and nothing closes, in every engine, including when focus is on the trigger.

## Focus

* Opening never moves focus by itself. Use `initialFocus` (`first` focuses the first tabbable element, `popup` focuses the popup) or a native `autofocus` element, which is left alone.
* On close, focus goes back only if the closing interaction still owns it: focus was inside the popup, was lost to the body, or sits on the element the browser just restored. The default target is the element that was focused when the popup opened, else the trigger. An outside press on another focusable element, and a focus-out close, keep their own destination.
* `restoreFocus: false` releases focus to the body. An element, or a function receiving `{modality, defaultTarget}`, chooses another target; a disconnected, disabled or inert target is skipped.

## Presence

While the popup has running animations after it opens or closes, it carries `data-ui-transition="entering"` or `"exiting"`; the attribute disappears when they finish. `open` never waits for the animation: the popup is already closed natively while an exit plays, which only stays visible if your stylesheet keeps the element rendered (`transition-behavior: allow-discrete` on `display` and `overlay`, as the Keel stylesheet does). Interrupted phases follow the newest change and ignore old completions.

## What dependent families reuse

Menu, select, combobox, date pickers, tooltip and preview-trigger build on these surfaces:

* The trigger relationship: `trigger` and `popup` parts, `aria-expanded`, `aria-controls`, `popupType`, `triggerType`; `triggerAction: "none"` for a combobox input or any trigger that opens through its own logic; `anchor` for a positioning element other than the trigger.
* `Placement`, `PLACEMENTS`, `resolvePlacement`, and the placement options above.
* The arrow part and its geometry.
* The open protocol: `open`/`defaultOpen`, `ui-open-request` with its reasons, `ui-open-change`, `show()`/`hide()`.
* The dismissal modes and the focus options, with nesting by DOM ancestry: closing a child never closes its parent.
* `data-ui-transition` and `skipAnimation`.

## Migration from the first popover

* A second trigger press now closes the popup. The old scripted toggle read visibility after the browser's light dismiss had already closed it, and reopened it.
* The controller now writes `popovertarget` on the trigger (it used to remove it) and cancels the trigger's click default.
* Positioning comes from the shared overlay service instead of `internal/position.ts`: longhand properties, integer pixels, themed `calc()`/`var()` gaps resolved properly.
* `closeOnFocusOut` defaults to `true`: moving focus out of the popup closes it. Set `closeOnFocusOut: false` for the old behaviour.
* A non-modal popup closes on a scroll in an ancestor scroll container of the trigger or the document.
* `ui-open-change` and `onOpenChange` are delivered on the platform's `toggle` event rather than synchronously inside `show()`/`hide()`, and coalesce.
* `value` and `input-value` attributes on `ui-popover` were never used and are no longer observed. Nothing is removed from the API; the React `Popover` renders the same markup and keeps its five options.

## Limits

* Pinch zoom and the on-screen keyboard are not covered by automated evidence.
* A direct attachment must be destroyed explicitly; an element is cleaned up by disconnecting it.
* `scrollRef`, portals and a `center` placement axis from the React Aria source are not provided; see the contract's difference table.
