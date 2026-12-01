# ColorWheel

`<ui-color-wheel>` lets a user choose a colour's hue by moving a handle around a circular ring. It works with pointer, touch (through the pointer path) and keyboard, and its range input submits the hue with a form.

The element is light DOM. It needs its parts to be present; it does not create them. The host supplies the markup, and the controller writes only the attributes, properties and functional geometry listed in the contract.

## Markup

```html
<ui-color-wheel aria-label="Hue" outer-radius="100" inner-radius="60" default-value="hsl(0, 100%, 50%)">
  <svg data-ui-part="track" width="200" height="200" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="80"></circle></svg>
  <input type="range" data-ui-part="input" name="hue">
  <span data-ui-part="thumb"><svg width="12" height="12" aria-hidden="true"></svg></span>
</ui-color-wheel>
```

The `track` is the surface the pointer uses, and it must have a real size: the example sizes it with an in-flow SVG, and your own styling can do the same job. The ring is the area between the two radii, measured from the centre of the track. The `thumb` is the handle. The controller places it, so it must be positioned by the controller and not by your CSS. The `input` is the keyboard and form interface. Its name, label and limits come from the controller, and you may hide it with your own CSS.

The element becomes ready (`data-ui-ready="true"`) once it finds exactly one of each part. If the markup is wrong, or the radii or the colour are refused, it stays `data-ui-ready="false"` and the error goes to the page's error channel.

## Options and attributes

| Option | Attribute | Meaning |
| --- | --- | --- |
| `value` | `value` | An HSL or HSB colour string or `Color`. Makes the wheel controlled. |
| `defaultValue` | `default-value` | Initial colour when uncontrolled. Defaults to `hsl(0, 100%, 50%)`. |
| `outerRadius` | `outer-radius` | Required. The outer edge of the ring, in pixels from the track's centre. |
| `innerRadius` | `inner-radius` | Required. The inner edge of the ring. Must be at least 0 and less than `outerRadius`. |
| `disabled` | `disabled` | Ignores presses and keys, and disables the input. |
| `name`, `form` | `name`, `form` | Form field name for the hue, and the id of a form outside the wheel. |
| `locale` | `locale` | Language for the channel name and the value text. Defaults to the nearest `lang`. |

Colour strings use the shared parser. It accepts the hex, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `hsb()` and `hsba()` forms. An RGB colour is converted to HSL, and HSB is kept. Alpha is kept in every case.

Options replace the whole snapshot when you assign `.options`. An attribute still applies while the matching option is absent from that snapshot, so remove the attribute to clear it. A `defaultValue` applies only when the element is created: once the wheel is uncontrolled, the colour it holds is kept.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `ui-value-request` | `{value, reason, originalEvent?}` | Before every proposed change. Cancelable: call `preventDefault()` to reject it. |
| `ui-value-change` | `{value, reason}` | After an uncontrolled change is accepted. Never after `update()`. |
| `ui-value-commit` | `{value, reason}` | Once when an adjustment ends. `reason` is `pointer`, `touch`, `pen`, `keyboard` or `cancel`. |

`reason` on requests and changes is one of `pointer`, `touch`, `pen`, `keyboard`, `native` (a trusted input event on the range input) or `reset` (a form reset).

A controlled wheel never changes on its own. When a request is accepted, it waits for the host to set `value`. If the host sets a colour in the middle of a drag, the drag continues from that colour.

## Keyboard

Arrow Up and Right increase the hue by one degree, and Down and Left decrease it. Shift with an arrow moves a page of 15 degrees. PageUp and PageDown do the same, with no modifier. Each keystroke is one adjustment and commits on its own. Home and End are the native range input's, so they set the hue to 0, and End reports 360, which is the same colour as 0. The arrow keys are not mirrored under right-to-left text, because the ring has no direction.

## Styling

The controller does not draw the ring and does not style the track. It writes `position: relative` on the root, `touch-action` on the track, and the thumb's `position`, `left`, `top`, `transform` and `touch-action` (functional geometry). It also writes one custom property on the thumb, `--ui-color-wheel-preview`, which holds the pure hue at full saturation and half lightness, so your CSS can paint the handle with `background: var(--ui-color-wheel-preview)`.

The gradient and the ring shape are yours to draw, on the track. The controller still enforces the ring for hits, so a press in the hole in the middle does nothing.

## Limits

Only English names ship in the default `aria-valuetext` and label, through the shared colour model (other locales are available there, and are not individually tested here). The thumb is placed from the measured position of the track. If the track moves without changing its size, the thumb is moved at the next pointer move or `refresh()`. The wheel does not keep its colour across a disconnect or a rebuild. It is not validated by the form.
