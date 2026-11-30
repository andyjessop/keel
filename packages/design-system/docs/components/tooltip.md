# Tooltip

A tooltip describes a control when the pointer rests on it or keyboard focus reaches it. Keel's tooltip is a controller around a native `popover="manual"` popup: the browser owns visibility, the shared positioning service places it, and the controller adds the intent rules the browser does not have: hover delay, departure grace, immediate focus opening, Escape ownership, press closing, a per-document warm-up, and a request protocol for hosts that want to decide.

It is composed on the popover family (`attachPopover` on the same root). The binding specification is `docs/implementation/contracts/tooltip.md` (revision 1); everything below is exercised by `tests/browser/tooltip.spec.js` in Chromium, Firefox and WebKit.

## Markup

```html
<ui-tooltip>
  <button type="button" data-ui-part="trigger">Copy</button>
  <div id="copy-tip" data-ui-part="popup">Copy the reference
    <canvas data-ui-part="arrow" width="8" height="8"></canvas>
  </div>
</ui-tooltip>
```

| Part | Rules |
| --- | --- |
| `trigger` | Exactly one. Any element that can take keyboard focus and pointer events (a button, a link, an input, an element with `tabindex`). It does not need to be a native button. Keep its accessible name your own: the tooltip only describes it. |
| `popup` | Exactly one, text-only. **No focusable content**: a button, link, input, `tabindex` or `contenteditable` descendant makes attachment throw (the element reports it and stays unready). A missing `id` is generated. The controller writes `role="tooltip"` and `popover="manual"`. |
| `arrow` | Optional, one, inside the popup. Placed by the popover. |

Never put essential instructions only in a tooltip, and never let it be the only accessible name: touch users cannot discover it, and the controller writes no `aria-label` or `aria-labelledby`.

## Using it

```js
import '@keel/design-system/elements/tooltip';

const tooltip = document.querySelector('ui-tooltip');
tooltip.options = { delay: 300, closeDelay: 150, placement: 'top', offset: 8 };
tooltip.addEventListener('ui-open-change', (event) => console.log(event.detail.open));
tooltip.show(); // immediate
```

Direct attachment uses the same controller with callbacks:

```js
import { attachTooltip } from '@keel/design-system/behaviours/tooltip';
const handle = attachTooltip(root, { trigger: 'focus', onOpenRequest: (r) => r.reason !== 'hover' });
handle.update({ delay: 100 }); // a complete snapshot
handle.destroy();              // idempotent
```

### Options

| Option | Attribute | Default | Notes |
| --- | --- | --- | --- |
| `disabled` | `disabled` | `false` | Ignores hover, focus and press, cancels a pending open, closes a visible tooltip, and refuses `show()`. |
| `delay` | `delay` | `500` | Milliseconds before hover opens. Alias `hoverDelay`. Skipped while the document is warm. |
| `closeDelay` | `close-delay` | `100` | Departure grace after the pointer leaves. Alias `leaveDelay`. |
| `trigger` | `trigger` | `hover` | `focus` opens only for keyboard focus and ignores hover. |
| `shouldCloseOnPress` | none | `true` | A `pointerdown` or any key on the trigger closes the tooltip and suppresses it until the hover and focus end. |
| `warmup` | none | `true` | Join the per-document warm-up. Ignored when controlled. |
| `open` | none | `undefined` | Controlled open intent, below. |
| `defaultOpen` | `default-open` | `false` | Open once per attachment; stays open until a normal exit. |
| `placement`, `side`, `align` | `placement` | `bottom start` | 22 placement strings, or the legacy `side` and `align`. |
| `offset`, `crossOffset`, `containerPadding`, `shouldFlip`, `arrowBoundaryOffset` | `offset`, `cross-offset`, `container-padding`, `arrow-boundary-offset` | popover defaults | Passed to the shared positioning service. |
| `anchor` | none | the trigger | Element to place against. |

## Behaviour

* **Hover** opens after `delay`, for a mouse or pen only (never touch). If the last interaction was a key press, a hover counts from the first real pointer movement; an enter without movement is ignored. **Focus** opens at once when it comes from the keyboard or a script, not from a pointer press.
* **Departure.** The tooltip stays while the pointer is over the trigger or the tooltip itself; it closes `closeDelay` after both are left. Keyboard focus keeps it open, and a blur closes it at once unless the pointer is still over it.
* **Escape** closes the visible tooltip, is consumed (`preventDefault` and `stopPropagation`), and so leaves a parent dialog or popover open; a second Escape reaches the parent. Nothing is consumed while no tooltip is visible. Reopening is suppressed until the hover and focus that were active end; a new kind of interaction clears it.
* **Press, scroll.** A press (when `shouldCloseOnPress`), a scroll in an ancestor scroll container or the document, and a script hiding the popup all close and suppress the same way. A lost anchor closes it without a request.
* **Warm-up.** After one tooltip has been shown, the next one in the same document opens at once and skips its animation until 500 ms (or `closeDelay`, if longer) after the last one hid. Only one tooltip is visible at a time. The service is per document and released with its last member.
* **Focus never moves.** The controller never calls `focus()` or `blur()`.

## Controlled open

`open` follows the same intent and visibility split as the popover. `ui-open-request` (`{value, reason, originalEvent?}`, cancelable) asks; `ui-open-change` (`{open}`) reports what the browser actually did.

```js
tooltip.options = { open: false };
tooltip.addEventListener('ui-open-request', (e) => { tooltip.options = { ...tooltip.options, open: e.detail.value }; });
```

Reasons: `hover`, `focus` (opening), `leave`, `blur`, `press`, `escape`, `scroll` (closing), `command` (`show()` and `hide()` while controlled). A hover requests only after the delay has elapsed. Intent is edge-triggered, so a stale `true` never reopens a tooltip that was closed by Escape acceptance, a script or a lost anchor. A script calling `popup.showPopover()` is refused. Not requests: disabling, yielding to another tooltip, a lost anchor, a script's `hidePopover()`.

## What the controller writes

Trigger: one token in `aria-describedby` (present for the whole attachment; the host's other tokens are preserved and a token the host already had is not removed on destroy). Popup: `role`, `popover`, `data-ui-placement`, `data-ui-transition`, `data-ui-trigger="tooltip"`, a generated `id`, and positioning geometry. Root: `data-ui-root`, `data-ui-state` (`open`, `disabled`), and on the element `data-ui-ready`. No `aria-expanded`, `aria-controls`, `aria-haspopup` or `popovertarget`.

## Migration from the first tooltip

| Was | Now |
| --- | --- |
| Any focus event opened, including a click's | Only keyboard or script focus opens; click focus does not |
| A press did nothing | `pointerdown` or any key on the trigger closes and suppresses (`shouldCloseOnPress`) |
| Blur closed after `leaveDelay` | Blur closes at once |
| Many tooltips could be open, each with its own delay | One visible per document; warm-up opens the next at once |
| Positioned by `internal/position.ts` | Shared positioning through the popover: flipping, shifting, themed lengths, closes on scroll |
| Attachment threw without a popup `id` | An id is generated |
| Invalid options were ignored | `TypeError` (negative delays included) |
| `show()` and `hide()` on the element did nothing | They work, immediately |
| `value` and `input-value` attributes observed | No longer observed |
| `hoverDelay`, `leaveDelay`, `side`, `align`, `disabled` | Unchanged (the first two are aliases of `delay` and `closeDelay`) |

The React `Tooltip` and `Instant` keep their five options (`hoverDelay`, `leaveDelay`, `disabled`, `side`, `align`) and render the same markup.

## Limits

* Trusted pen and touch input cannot be generated in every engine: pen hover and touch events are covered by labelled simulations, and real taps run in Chromium and WebKit only.
* Screen-reader behaviour of the always-present `aria-describedby` and of `role="tooltip"` is manual evidence only.
* `scrollRef`, `shouldUpdatePosition`, `maxHeight`, `boundaryElement`, `getTargetRect` and portals from the React Aria source are not provided.
