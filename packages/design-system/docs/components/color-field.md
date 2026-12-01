# ColorField

An editable colour. It works in two modes: **hex** (the default), which edits `#RRGGBB` text, and **channel**, which edits one channel of a colour space, such as the red value or the hue. The field's value is a colour, or `null` when it is empty. An empty field is never black.

```html
<ui-color-field default-value="#336699">
  <label for="brand" data-ui-part="label">Brand colour</label>
  <input id="brand" name="brand" data-ui-part="input">
  <span data-ui-part="status"></span>
  <span data-ui-part="error" hidden></span>
</ui-color-field>
```

The input part is required. The label, status and error parts are optional. In channel mode a `status` part receives the number field's blur announcements. Keyboard steps are not announced in channel mode (see the limits below).

## Choosing a mode

Without `channel` the field edits hex text. With `channel` it edits one channel in a colour space:

```html
<ui-color-field channel="red" default-value="#336699">…</ui-color-field>
<ui-color-field channel="lightness" color-space="hsl" default-value="#336699">…</ui-color-field>
```

Red, green, blue and alpha are in rgb, so `color-space` defaults to `rgb` for them. Hue, saturation, lightness and brightness need `color-space` (`hsl` or `hsb`). A channel that is not in its space is an error, and the field stays unready.

Percent channels (saturation, lightness, brightness) show 0 to 100 per cent. The accepted value is still a colour, so changing the space shows the same colour in the new space.

## Attributes

| Attribute | Meaning |
| --- | --- |
| `default-value` | The reset target, as a colour string. Without it, reset goes to the colour the field had when it was attached |
| `channel` | Edit this channel. Absent means hex mode |
| `color-space` | `rgb`, `hsl` or `hsb`. Required for hue, saturation, lightness and brightness |
| `disabled`, `readonly`, `required` | Native state, passed to the input |
| `wheel-disabled` | Ignore the mouse wheel |
| `validation-behavior` | `native` (default) or `aria` |

## Options and direct attachment

Assigning `element.options` replaces the whole snapshot. An attribute supplies a value only where the snapshot does not give one.

```js
import '@keel/design-system/elements/color-field';

const field = document.querySelector('ui-color-field');
field.options = { value: '#336699' };   // controlled: the host owns the value
```

`value` makes the field controlled. Set it to a colour string, a `Color`, or `null` for the empty value. Without `value` the field is uncontrolled and keeps its own colour. Switching between controlled and uncontrolled, or between hex and channel mode, is refused. An attempt throws and leaves the field as it was.

Without the element, `attachColorField(root, options)` takes the same options as callbacks (`onValueRequest`, `onValueChange`, `onInputRequest`) and returns `update`, `refresh`, `destroy`, `focus`, `value`, `text` and `validation()`.

## Events

| Event | Detail | Cancelable |
| --- | --- | --- |
| `ui-value-request` | `{ value, reason, originalEvent? }`: the proposed colour (or `null`) and why | yes. Preventing it keeps the accepted colour |
| `ui-value-change` | `{ value, reason }`: the new colour, after an accepted uncontrolled change | no |
| `ui-input-request` | `{ value, reason, originalEvent? }`: a proposed edit of the text. Reason `input` or `composition` | yes. Preventing it reverts the text |

`reason` is one of `commit` (blur, Enter, paste), `increment`, `decrement`, `increment-to-max`, `decrement-to-min` or `reset`. One accepted operation makes one request and one change. A controlled field emits a request but no change: the host sets `value` to show the new colour. Setting `options` never emits an event.

## Keyboard and wheel

In hex mode, ArrowUp and PageUp add one to the hex value, ArrowDown and PageDown subtract one, Home goes to `#000000` and End to `#FFFFFF`. Enter commits the text and lets the form submit. In channel mode the keys are the number field's: one step of the channel per key press.

The wheel changes the value only while focus is in the field, and only when the field is editable and `wheel-disabled` is absent. A wheel that moves more sideways than up or down does not step. Holding Control while scrolling does not step either.

## Forms

In hex mode the input carries the form name, and the form submits the text as the user has left it, including text not yet committed. In channel mode the form receives one hidden number, the channel's value in its scale (`51` for red 51, or `0.4` for a 40 per cent lightness). An empty field submits an empty value, and a `required` empty field is missing a value.

Form reset returns the field to its reset target.

## Accessible names

A channel field with no label gets the channel's name as its accessible name (for example "Red"). A labelled field keeps its label. Hex mode has no default name, so give it a label.

## Limits

- The host `validate` callback is not supported. Use `required`, `invalid` or the form's own validation.
- In channel mode, steps made with the keyboard are not announced. Blur still announces through the number field. See the contract, SD-6 and CF-02.
- Host colour strings must be in the supported grammar: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `hsb()` and `hsba()`. Anything else throws a TypeError rather than becoming a colour.
- In hex mode, typing accepts up to six hex digits. Eight-digit colours can come from the host but cannot be typed.
- Channel names come from the English colour names in the colour model. Other languages are not yet ported.
