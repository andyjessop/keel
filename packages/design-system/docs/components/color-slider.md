# ColorSlider

`<ui-color-slider>` lets a user adjust one channel of a colour: the hue, the red, the lightness or the alpha. The other channels stay as they are. It works with pointer and keyboard, and it submits its channel value with a form.

The element is light DOM. It needs its parts to be present; it does not create them. The host supplies the markup, and the controller writes only the attributes, properties and functional geometry listed in the contract.

## Markup

```html
<ui-color-slider channel="hue" color-space="hsl" default-value="hsl(120, 50%, 50%)" name="hue">
  <label data-ui-part="label" for="hue-t">Hue</label>
  <output data-ui-part="output"></output>
  <div data-ui-part="track">
    <svg width="200" height="20" aria-hidden="true"></svg>
    <input type="range" data-ui-part="thumb" id="hue-t">
  </div>
</ui-color-slider>
```

The `track` is the pointer surface and must have a size. The `thumb` is the native range input and the visible handle: style it with host CSS. The controller positions it with `left` or `top` and a `translate`. The `label` and `output` parts are optional. The output shows the formatted channel value, such as `120°` or `50%`.

The element becomes ready (`data-ui-ready="true"`) once it finds exactly one track and one thumb, with the thumb inside the track. If the markup is wrong, or the colour or channel is refused, the element stays `data-ui-ready="false"` and the error goes to the page's error channel.

## Options and attributes

| Option | Attribute | Meaning |
| --- | --- | --- |
| `channel` | `channel` | Required. A channel name: `red`, `green`, `blue`, `hue`, `saturation`, `lightness`, `brightness` or `alpha`. It must belong to the colour's space. |
| `colorSpace` | `color-space` | `rgb`, `hsl` or `hsb`. The colour is converted to it before the channel is read. |
| `value` | `value` | Colour string or `Color`. Makes the slider controlled. |
| `defaultValue` | `default-value` | Colour for reset. Required when `value` is not given. |
| `orientation` | `orientation` | `horizontal` (default) or `vertical`. |
| `disabled` | `disabled` | Blocks presses and keys. |
| `name`, `form` | `name`, `form` | Submit the channel value under this name, through this form. |
| `locale` | `locale` | Formats the value and names the channel. Defaults to the nearest `lang`. |

Options replace the whole snapshot when assigned to `.options`. At attachment, a value that cannot be parsed, or a channel outside the colour's space, leaves the element unready.

## Events

- `ui-value-request` (cancelable): a change is proposed. The detail has `value` (a `Color`), `reason` and `originalEvent`. Call `preventDefault()` to refuse it.
- `ui-value-change`: an uncontrolled change was accepted. Not sent for `update()`, and not sent for a controlled slider (the host applies the value).
- `ui-value-commit`: one adjustment has ended, by release, by a key, or as `cancel`. The detail has the accepted `value` and `reason`.

A drag produces many requests and changes and one commit. A keystroke produces one request, one change and one commit.

## Keyboard

Shift with an arrow, PageUp and PageDown move by the channel's page size. In a right-to-left context, Left and Right move the other way. Plain arrows, Home and End use the browser's own step, so they follow the native range input.

## Form submission and reset

The channel value is submitted as a string, such as `120` for a hue. A disabled slider submits nothing. A form reset returns the slider to its default colour's channel value and reports a `ui-value-change` with reason `reset`.

## Colour names and values

The accessible value text is the formatted channel value followed by the hue name (for hue) or the colour name (for the opaque channels). The alpha slider's text is the formatted alpha only. The group is named by the channel name when the host gives no label. The thumb previews its colour through the `--ui-color-slider-preview` custom property: hue is previewed fully saturated, the opaque channels are previewed with alpha 1, and alpha keeps its transparency.

The controller does not paint a gradient on the track. Give the track its own background if you want the channel's range to show.
