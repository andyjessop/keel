# Preview trigger

A preview trigger shows a non-modal popup with interactive content when someone hovers a link, moves keyboard focus onto it, or long-presses it on a touch screen. Unlike a tooltip, the popup can hold buttons, links and fields, so keyboard and pointer users can move into it. The link itself keeps its normal behaviour: a click still navigates.

## Markup

```html
<ui-preview-trigger>
  <a href="/profile" data-ui-part="trigger">Profile</a>
  <div id="profile-preview" data-ui-part="popup">
    <p>Ada Lovelace</p>
    <button type="button">Follow</button>
  </div>
</ui-preview-trigger>
```

The `trigger` part is the element that opens the preview. The `popup` part is the content. Give the popup an `id` if you want to refer to it from elsewhere; otherwise the component creates one. An optional `arrow` part inside the popup points at the trigger.

## Timing

Hovering the trigger, or moving keyboard focus onto it, opens the preview after `delay` milliseconds (600 by default). Touch long press opens it at once after 500 ms, and moves focus into the popup so a screen reader can read it. Once one preview has been shown, the next opens at once while the document is still warm, which lasts until a short cool-down after the last one closes. A quick Tab through the page does not open anything.

When the pointer or focus leaves both the trigger and the popup, the preview stays open for `closeDelay` milliseconds (200 by default), so moving from one to the other does not close it. Moving the pointer through the gap between them keeps it open too.

## Keyboard

Tab from the trigger moves into the popup's first control. Tab out of the popup closes the preview after the grace period. Escape closes it at once and returns focus to the trigger. After Escape, the preview does not reopen until the pointer or focus has left the trigger.

## Options

| Option | Attribute | Default | Meaning |
| --- | --- | --- | --- |
| `disabled` | `disabled` | `false` | Stops the preview opening and closes it if open. The link still navigates. |
| `delay` | `delay` | `600` | Milliseconds before a hover or focus opens the preview. |
| `closeDelay` | `close-delay` | `200` | Milliseconds of grace after both trigger and popup lose the interaction. |
| `warmup` | none | `true` | Whether this preview shares the document's warm-up. |
| `open` | none | `undefined` | Controls the open intent. The host decides whether the preview shows. |
| `defaultOpen` | `default-open` | `false` | Starts open. |
| `placement`, `side`, `align`, `offset`, `crossOffset`, `containerPadding`, `shouldFlip`, `arrowBoundaryOffset` | some as attributes | as the popover | Positioning, forwarded to the popover. |

Structured values (`onOpenChange`, `onOpenRequest`) are properties only, and an options assignment replaces the whole snapshot.

## Events and commands

The element dispatches `ui-open-request` (cancelable, with `value` and `reason`: `hover`, `focus`, `press`, `leave`, `blur`, `escape`, `scroll` or `command`) before it changes visibility, and `ui-open-change` after the popup actually opens or closes. Calling `preventDefault()` on the request cancels it. `show()` and `hide()` request a change.

## Accessibility

The trigger gets `aria-haspopup="dialog"`, `aria-expanded` (true while the popup is actually shown) and `aria-controls` while shown. While the popup is shown the trigger also references it through `aria-describedby`, and on touch devices it references a hidden text describing the long press. The popup gets `role="dialog"` and `tabindex="-1"` unless you provide your own role or tab index.
