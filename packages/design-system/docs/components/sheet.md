# Sheet (`ui-sheet`)

A sheet is a modal dialog that rests on one edge of the viewport and can be dragged off it. It is built on the modal controller: the platform owns the modal layer, focus, Escape, outside dismissal, scroll lock and presence, and the sheet adds the gesture, the snap points and the stack of nested sheets.

## Markup

```html
<ui-sheet position="bottom">
  <button type="button" data-ui-part="trigger">Open sheet</button>
  <dialog data-ui-part="sheet" aria-labelledby="sheet-title">
    <h2 id="sheet-title" data-ui-part="title">Sheet</h2>
    <div data-ui-part="content">Content</div>
    <button type="button" data-ui-part="close">Close</button>
  </dialog>
</ui-sheet>
```

The `sheet` part is a native `<dialog>`. The `trigger`, `title`, `content` and `close` parts are optional. The `dialog` part carries the role: `dialog` by default, and `alertdialog` when the host writes it.

## Options

Scalar attributes map to options. Snap points are an array, so they are set on `.options` only.

| Option | Attribute | Meaning |
| --- | --- | --- |
| `position` | `position` | `bottom` (default), `top`, `left`, `right`, `start`, `end` or `center`. `start` and `end` follow the document direction. |
| `swipeDirection` | `swipe-direction` | The sides the sheet may be dragged off. Defaults to the position; `center` defaults to `vertical`. |
| `snapPoints` | none | Visible sizes in order. A number is pixels; a `%` string is a share of the sheet. The first is the initial rest. |
| `preventDismissal` | `prevent-dismissal` | Blocks swipe, Escape and outside dismissal. The close part still closes. |
| `open`, `defaultOpen`, `onOpenChange`, `onOpenRequest`, `initialFocus`, `restoreFocus`, `invoker`, `presenceTimeout`, `activity`, `result` | some as attributes | As for the modal. |

```js
const sheet = document.querySelector("ui-sheet");
sheet.options = { snapPoints: [120, "50%"] };
sheet.show();
```

`start` and `end` resolve from the computed `direction` of the sheet, so a `dir` attribute on any ancestor is enough.

## Dragging and snapping

A drag starts on a primary-button press on the sheet, except on form controls and the close part. Once the pointer has moved 4 px, the sheet decides whether the movement drags it or scrolls its content. An expanded sheet gives a movement toward expansion to the content, and a movement toward hiding to the sheet only when the content is at its top. A partly revealed sheet drags over its content.

On release, the sheet goes to the nearest candidate: each snap point, fully revealed, and, when dismissal is allowed, fully hidden. A last movement of at least 24 px is a flick and goes to the next candidate in its direction. A cancelled pointer (capture lost) goes to the nearest candidate and never dismisses. Choosing the hidden position emits `ui-open-request` with `reason: "swipe"`; a request that is not cancelled closes an uncontrolled sheet.

## Styling and hooks

The controller writes only geometry. Host CSS does the rest.

| Hook | Meaning |
| --- | --- |
| `--ui-sheet-drag-offset` | The signed offset in pixels from the fully revealed position, along the swipe axis. Host CSS moves the sheet with it, for example `translate: 0 var(--ui-sheet-drag-offset)`. The controller writes no `transform`. |
| `--ui-sheet-stack-index` | The sheet's position among open sheets (0 is the first opened). |
| `data-ui-placement` | The resolved edge, `top`, `bottom`, `left`, `right` or `center`. |
| `data-ui-swipe-direction` | The resolved swipe direction. |
| `data-ui-has-descendants` | Present when a sheet opened after this one is still open. |
| `data-ui-dragging` | Present while a swipe holds the pointer. |
| `data-ui-state="expanded"` | Present when the sheet is fully revealed. |
| `data-ui-transition` | `entering` or `exiting` during presence, as for the modal. |

The controller sets `max-height: 100dvh` and `overflow-y: auto` on the dialog so a tall sheet scrolls inside itself. Without host CSS the sheet is not moved on screen, so the offset is visible only through the custom property.

## Events

`ui-open-request` (cancelable; `reason` includes `swipe`) and `ui-open-change` (observed visibility), as for the modal.

## Direct attachment

`attachSheet(container, options)` attaches to a container that holds one `sheet` part and an optional `trigger` part. The `ui-sheet` element is such a container. It returns a handle with `show`, `hide`, `update`, `refresh`, `destroy` and `open`.

## Limits

Centre and dual-direction swipes do not use snap points: they release to fully revealed or to dismissal. Trusted pointer input is tested with the mouse only; touch and pen are not covered. The animation options of the source (`swipeAnimation`, `stackAnimation`, `overscrollPadding`) are not adopted. Host CSS animates the sheet from the custom properties above.
