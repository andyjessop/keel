# Slider

`<ui-slider>` lets a user choose one value, or several values that stay in order, along a track. Each value is a native range input (a thumb), so the browser still provides focus, keyboard stepping for most keys, and form submission. The element adds what a native range cannot do alone: several thumbs that cannot cross, a track press that moves the closest thumb, a drag from the track or a thumb, a formatted output, and the form family's validation and reset.

The contract is `docs/implementation/contracts/slider.md` (revision 1, frozen). This page describes the behaviour the code and tests establish, and says where it differs from the source.

## Markup

Every thumb is an `<input type="range">` inside the track, with a `data-ui-key` that is unique within the slider. The key is the thumb's identity. Its position among the thumbs in document order is its index in the value array.

```html
<ui-slider>
  <label data-ui-part="label" id="price-label">Price range</label>
  <output data-ui-part="output"></output>
  <div data-ui-part="track">
    <div data-ui-part="fill"></div>
    <input data-ui-part="thumb" data-ui-key="minimum" type="range" name="minimum" aria-label="Minimum price">
    <input data-ui-part="thumb" data-ui-key="maximum" type="range" name="maximum" aria-label="Maximum price">
  </div>
</ui-slider>
```

| Part | Count | Notes |
| --- | --- | --- |
| `track` | exactly one | Required. Every thumb and the fill must be inside it. |
| `thumb` | one or more | Native range inputs with a unique non-empty `data-ui-key`. |
| `fill` | zero or one | Derived geometry only. It is never a value owner. |
| `output` | zero or one | Shows the formatted value. The controller writes its text. |
| `label` | zero or one | Names the group. A click on it focuses the first enabled thumb. |

A missing track, a thumb without a key, a duplicate key, a thumb outside the track, or a value array whose length differs from the thumb count leaves the element not ready (`data-ui-ready="false"`) and reports the problem. Correcting the markup retries the attachment.

## Setting the value

```html
<script type="module">
  import '/build/elements/slider.js';
  const slider = document.querySelector('ui-slider');
  slider.options = { defaultValue: [20, 80], minValue: 0, maxValue: 100, step: 1 };
</script>
```

A number gives a single thumb's value, and an array gives one entry per thumb. The shape is fixed for the life of the attachment. Pass `value` for a controlled slider. Pass `defaultValue` (or put a `value` attribute on a thumb) for an uncontrolled one. With no option, each thumb starts at its `value` attribute, or at `minValue`.

| Option | Attribute | Default | Meaning |
| --- | --- | --- | --- |
| `value` | none | omitted | Controlled value. Omitting it means uncontrolled. |
| `defaultValue` | none | omitted | Uncontrolled starting value and the reset baseline. |
| `minValue`, `maxValue` | `min-value`, `max-value` | `0`, `100` | Limits. |
| `step` | `step` | `1` | Snapping step. Must be greater than zero. |
| `orientation` | `orientation` | `horizontal` | `horizontal` or `vertical`. |
| `disabled` | `disabled` | `false` | Disables the whole group. |
| `formatOptions`, `locale` | `locale` (attribute) | `{}`, nearest `lang` | Output and `aria-valuetext` formatting. |
| `fillOffset` | `fill-offset` | `minValue` | Where the fill starts for a single thumb. |
| `validate`, `invalid`, `validationBehavior` | none | none | Passed to the form family's field. |

Assigning `options` replaces the whole snapshot. An omitted field reverts to its default. Switching between controlled and uncontrolled, or changing the shape, is refused: the assignment throws and the previous snapshot stays in place.

## Events

Each event bubbles and is composed.

| Event | Cancelable | Detail | When |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `{value, index, key, reason, originalEvent?}` | Each proposed change. Cancel it (`preventDefault()`) to refuse an uncontrolled change. A controlled host decides by assigning the next value. |
| `ui-value-change` | no | `{value, index, key, reason}` | An accepted uncontrolled change. Never for controlled acceptance, and never for an options assignment. |
| `ui-value-commit` | no | `{value, index, key, reason}` | The end of one adjustment: a pointer release, a cancel, or one key press. It fires even when the value did not change, as the source does. |

`reason` is `pointer`, `touch`, `pen`, `keyboard`, `native`, `reset` or `command`. The commit's reason can also be `cancel`.

The native `input` and `change` events are dispatched on the thumb. A native key step produces them itself. The controller dispatches them for pointer and takeover changes, so a form's dirty and touched tracking sees the same sequence. Those events are untrusted, because the controller made the change.

## Keyboard

Plain arrow keys in LTR and vertical orientation, and Home and End, are the browser's own behaviour. The controller takes over the keys where the browser's behaviour differs from the source: Shift with any arrow, PageUp and PageDown (which use a tenth of the whole track, not the thumb's own neighbour span), and Left and Right in right-to-left text. Those are taken over in every engine. Alt, Ctrl and Meta with a key are left to the browser.

## Pointer

A press on a thumb drags that thumb, and keeps the grab offset. A press on the track or the fill moves the closest thumb to the pressed value, then drags it. When two thumbs are equally close, the later one moves. A press on a disabled closest thumb does nothing: it does not fall back to another thumb. Only the primary button starts a drag, and only without Alt, Ctrl or Meta for a mouse.

Pointer cancel, lost pointer capture and disabling the group during a drag each end the drag with its last accepted value, and emit one `ui-value-commit` with reason `cancel`. Disconnecting the element emits nothing. Reconnecting it keeps the uncontrolled values.

## Form

Each enabled thumb with a `name` submits `name=value`, in document order. A disabled thumb or a disabled group submits nothing. The output is not submitted. Native form reset restores each thumb's baseline, and the controller then sends a `ui-value-request` with reason `reset` for each thumb that changes.

The form family provides validity, server errors, dirty, touched and the invalid state on the root. `aria-invalid` is written on the root, not on each thumb.

## Styling and state

The controller writes only the functional geometry it needs: the track's `position` and `touch-action`, each thumb's `position`, `left` or `top`, `transform` and `touch-action`, and the fill's `position`, `inset-inline-start` or `bottom`, `width` and `height`. It writes no colour, font, border or animation. Hover and focus are the browser's `:hover`, `:focus` and `:focus-visible`.

The root and the track, fill and output carry `data-ui-orientation` and, when disabled, `data-ui-state="disabled"`. A thumb being dragged has `data-ui-dragging="true"`.

## Differences from the source

These are recorded in the contract (section 13). Most matter to a consumer:

- Keys: the browser handles plain arrows, Home and End, which measured the same as the source. The controller takes over the other keys (see above).
- Events are `ui-value-request`, `ui-value-change` and `ui-value-commit`, not `onChange` and `onChangeEnd`.
- Drag position is stored as a fraction of the track, so a resize during a drag keeps the thumb where it was relative to the track.
- Input is pointer events only. There are no separate touch handlers.
- A thumb's `aria-invalid` is not written; the root carries it.
- A `NumberField` bound to a thumb is not part of this family. A host can use the handle's `setThumbValue` command for that.

## Verification

The browser suite, `tests/browser/slider.spec.js`, has one case per row of the contract's acceptance matrix (124 rows). It runs in Chromium, Firefox and WebKit, and the form spec passes unmodified alongside it. Two cases dispatch synthetic pointer events, and their titles say so. One engine difference is recorded: in Firefox, a refused key step that restores the last committed value dispatches no `change` event. The rest of the matrix passes in all three engines. The suite runs in the browser only. Assistive technology, touch dragging and physical devices are not covered.
