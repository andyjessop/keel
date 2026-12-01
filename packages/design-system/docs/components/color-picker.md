# ColorPicker

`<ui-color-picker>` holds one colour and keeps the colour editors inside it in step. Place an area, a slider, a wheel, a field, a swatch picker or a swatch inside it. Editing any one of them moves all the others to the same colour. The picker draws nothing of its own.

The element has no parts and no stylesheet. Its children are ordinary colour elements, and each keeps its own markup and its own look.

## Markup

```html
<ui-color-picker default-value="#336699">
  <ui-color-slider color-space="hsl" channel="hue" default-value="#336699">
    <label data-ui-part="label" for="hue-t">Hue</label>
    <output data-ui-part="output"></output>
    <div data-ui-part="track"><svg width="200" height="20" aria-hidden="true"></svg>
      <input type="range" data-ui-part="thumb" id="hue-t"></div>
  </ui-color-slider>
  <ui-color-field>
    <label for="hex-i" data-ui-part="label">Hex</label>
    <input id="hex-i" name="hex" data-ui-part="input">
    <span data-ui-part="status"></span><span data-ui-part="error" hidden></span>
  </ui-color-field>
</ui-color-picker>
```

Give every editor a `default-value` (or a `value`). An editor that connects before the picker has to start from something, and a slider without one fails when it attaches. Each child's own markup and attributes are documented in its own page.

## Options and attributes

| Option | Attribute | Meaning |
| --- | --- | --- |
| `value` | `value` | Colour string or `Color`. Makes the picker controlled: a child's edit is reported, and the picker changes only when you update `value`. |
| `defaultValue` | `default-value` | The starting colour when `value` is absent. Defaults to `#000000`. |

Set `value` or `default-value` once. A picker cannot switch between controlled and uncontrolled: an `update` that does so throws and leaves the picker as it was.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `ui-value-request` | `{ value, reason, originalEvent? }` | A user edit proposes a colour. Cancelable: call `preventDefault()` to refuse it. |
| `ui-value-change` | `{ value, reason }` | After an accepted change in an uncontrolled picker. The editors already show the new colour when this fires. Not sent for an update. |

Both events come from the picker, not from the child that was edited. The child's own request is stopped at the picker, so you see one request per user action.

## Using it from script

```js
const picker = document.querySelector("ui-color-picker");
picker.value;              // the accepted Color
picker.addEventListener("ui-value-request", (event) => {
  if (event.detail.value.getChannelValue("alpha") < 1) event.preventDefault(); // refuse translucent colours
});
picker.addEventListener("ui-value-change", (event) => save(event.detail.value.toString("hex")));
```

Only the accepted colour is ever shown as the picker's value. A refused proposal leaves every editor on the colour it had.

## Adding and removing editors

An editor added to a live picker receives the picker's colour, and so does one moved back in after removal. An editor added without a value and without a default starts uncontrolled. The picker then takes it out, gives it the colour and puts it back. Removing an editor that has focus loses that focus.

## Plain JavaScript without the element

The behaviour is also available directly, for a container that is not a `ui-color-picker`. The package export entry for `behaviours/color-picker` is added at integration, so until then import it from its source path in this package:

```js
import { attachColorPicker } from "./src/behaviours/color-picker/index.ts";
const handle = attachColorPicker(container, { defaultValue: "#336699" });
handle.value;     // the accepted Color
handle.destroy(); // releases the marker and the listeners
```

## Not included

The picker has no popup, trigger or dialog. A popup that contains it belongs to your page. Opening or closing one does not change the colour.
