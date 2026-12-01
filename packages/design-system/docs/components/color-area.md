# ColorArea

`<ui-color-area>` lets a user choose a colour by adjusting two of its channels at once: one along the horizontal axis and one along the vertical. It works with pointer, touch and keyboard, and it submits its two channel values with a form.

The element is light DOM. It needs its parts to be present; it does not create them. The host supplies the markup, and the controller writes only the attributes, properties and functional geometry listed in the contract.

## Markup

```html
<ui-color-area aria-label="Choose colour" default-value="#808080">
  <div data-ui-part="area">
    <svg width="200" height="200" aria-hidden="true"></svg>
    <input type="range" data-ui-part="x-input" name="hue-x">
    <input type="range" data-ui-part="y-input" name="hue-y">
    <span data-ui-part="thumb"></span>
  </div>
</ui-color-area>
```

The `area` part is the surface the pointer uses. Give it a real size: the fixture uses an in-flow SVG, but your own styling can do the same job. The `thumb` is the handle; the controller positions it with `left` and `top`. The two inputs are the keyboard and form interface. They sit beside the thumb, not inside it.

The element becomes ready (`data-ui-ready="true"`) once it finds exactly one of each part, with both inputs inside the area. If the markup is wrong, or the colour or channel configuration is refused, the element stays `data-ui-ready="false"` and the error goes to the page's error channel.

## Options and attributes

| Option | Attribute | Meaning |
| --- | --- | --- |
| `value` | `value` | Colour string or `Color`. Makes the area controlled. |
| `defaultValue` | `default-value` | Initial colour when uncontrolled. Defaults to white. |
| `colorSpace` | `color-space` | `rgb`, `hsl` or `hsb`. The colour is converted to it. |
| `xChannel`, `yChannel` | `x-channel`, `y-channel` | The two channels of the space. Defaults follow the shared colour model. |
| `xName`, `yName` | `x-name`, `y-name` | Form field names for the two channels. |
| `form` | `form` | Id of a form, for an area outside its form. |
| `disabled` | `disabled` | Ignores pointer and keyboard input and disables both inputs. |
| `locale` | `locale` | Language for channel names and values. Only English strings ship. |

Colour strings use the shared parser. It accepts the hex, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `hsb()` and `hsba()` forms. It does not accept every CSS colour syntax, and an unsupported string makes the area unready.

Options replace the whole snapshot when you assign `.options`. An attribute still applies while the matching option is absent from that snapshot, so remove the attribute to clear it.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `ui-value-request` | `{value, reason, originalEvent?}` | Before every proposed change. Cancelable: call `preventDefault()` to reject it. |
| `ui-value-change` | `{value, reason}` | After an uncontrolled change is accepted. Never after `update()`. |
| `ui-value-commit` | `{value, reason}` | Once when an adjustment ends. `reason` is `pointer`, `touch`, `pen`, `keyboard` or `cancel`. |

`reason` on requests and changes is one of `pointer`, `touch`, `pen`, `keyboard`, `native` (a trusted input event on a range input) or `reset` (a form reset).

A controlled area never changes on its own. When a request is accepted, it waits for the host to set `value`. Each commit carries the colour the area has accepted, not the colour that was proposed last.

## Keyboard

Arrow keys move the focused channel by its step. Shift with an arrow uses the page step when that step is larger. PageUp and PageDown move the vertical channel by a page; Home and End move the horizontal channel by a page, mirrored under RTL. Each keystroke is one adjustment and commits on its own.

## Styling

The controller does not style the area. It writes `position`, `touch-action` and the thumb's `left`, `top`, `transform` (functional geometry) and one custom property, `--ui-color-area-preview`. That property holds the thumb's opaque colour, so your CSS can paint the handle with `background: var(--ui-color-area-preview)`.

The visible gradient of the colour space is not drawn by the controller. Paint it yourself on the `area` part, using the current colour. The source draws its gradient in the area's background, and this family leaves that to the host's theme.

## Limits

Only English names ship. The mobile interaction branch is not implemented, so touch uses the desktop rules. The area does not keep its accepted colour across a disconnect, and it is not validated by the form.
