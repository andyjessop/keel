# ColorSwatchPicker

A colour picker that shows a set of colours and lets the user choose exactly one. It is a listbox: the arrow keys, typeahead and pointer behaviour are the listbox's, and the picker adds the colour rules. The behaviour is exercised by `tests/browser/color-swatch-picker.spec.js` in Chromium, Firefox and WebKit.

## Markup

Each item is a `data-ui-part="item"` child with its colour in `data-color`. The picker gives each item its identity and name.

```html
<ui-color-swatch-picker aria-label="Brand colour" layout="grid" value="#336699">
  <div data-ui-part="item" data-color="#336699"></div>
  <div data-ui-part="item" data-color="#cc8844"></div>
  <div data-ui-part="item" data-color="#33cc66" aria-label="Green"></div>
</ui-color-swatch-picker>
```

Items need a visible size of their own (text or a child), because the arrow keys and pointer use the rendered layout. The picker writes no styles.

To show the colour, put a `ui-color-swatch` inside the item. The picker gives it the item's colour when the swatch has no `color` attribute of its own:

```html
<div data-ui-part="item" data-color="#336699"><ui-color-swatch></ui-color-swatch></div>
```

## Attributes

| Attribute | Meaning |
| --- | --- |
| `value` | Controlled colour. Present means controlled for the life of the element. |
| `default-value` | Starting colour when uncontrolled. Default `#000000`. |
| `layout` | `grid` (default) or `stack`. |

`aria-label` or `aria-labelledby` name the picker. With neither, it is named `Color swatches`.

Each item's name is its own `aria-label` or `aria-labelledby` if it has one. Otherwise it is the colour's name from the colour model, for example from `getAccessibleColorName`.

## Options and events

Set the complete snapshot with `element.options = { ... }`. A field you leave out reverts to its default, but a `layout` or `value` attribute still applies when no field overrides it.

| Option | Meaning |
| --- | --- |
| `value` | Controlled colour (`string` or `Color`). |
| `defaultValue` | Uncontrolled starting colour. |
| `layout` | `'grid'` or `'stack'`. |
| `onValueRequest(request)` | Called before an accepted change. Return `false` to refuse. |
| `onValueChange(change)` | Called after an accepted change in uncontrolled mode. |

The element dispatches the same two events:

- `ui-value-request` (cancelable) with `detail.value` (a `Color`), `detail.reason` and `detail.originalEvent`. Call `preventDefault()` to refuse.
- `ui-value-change` with `detail.value` and `detail.reason`. Sent only after an accepted change in uncontrolled mode, never after an options update.

## Controlled use

In controlled mode a request is never applied by the picker itself. The host accepts it by setting `value`:

```js
const picker = document.querySelector('ui-color-swatch-picker');
picker.addEventListener('ui-value-request', (event) => {
  if (!canChangeBrand(event.detail.value)) {
    event.preventDefault();
    return;
  }
  // Accepted. The picker does not move yet: the host stores the colour, then sets the value it now shows.
  saveBrandColour(event.detail.value).then(() => {
    picker.options = { value: event.detail.value };
  });
});
```

A refused request changes nothing. An accepted request in controlled mode also changes nothing until the host sets `value`, so the picker keeps showing the old colour in the meantime.

## Things to know

- Two items with the same colour are rejected. `#fff` and `#ffffff` are the same colour, and so are `#336699` and `rgb(51, 102, 153)`. Colours with different alpha (`#33669980` and `#336699ff`) are different items.
- An invalid colour string, or `null` as a value, is rejected with an error. The element stays unready (`data-ui-ready="false"`) until its markup or options are fixed.
- If the accepted colour matches no item, the picker shows it as accepted but selects nothing. Removing the selected item keeps the colour.
- Pressing the selected item, or pressing Escape, does not deselect it: a single picker always has one colour.
- The picker has no `name`, `form` or `required` support. Submit the colour through your own form field if you need it.
