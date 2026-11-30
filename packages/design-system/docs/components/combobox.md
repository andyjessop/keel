# ComboBox

`ui-combobox` is a text input with a popup list of options. It keeps two values apart: the **query** (the text in the input) and the **selection** (the committed key or keys). The host writes the markup and owns the item data; the component owns the ARIA, the open and close behaviour, the value protocol and the form entries. DOM focus stays in the input while the arrow keys move a highlight through the options.

Every example below comes from a fixture in `tests/browser/combobox.spec.js` and runs in Chromium, Firefox and WebKit. The binding specification is `docs/implementation/contracts/combobox.md` (revision 1).

## Markup

```html
<form>
  <ui-combobox name="country" menu-trigger="input" required>
    <label id="country-label" for="country-input" data-ui-part="label">Country</label>
    <div data-ui-part="group">
      <input id="country-input" type="text" data-ui-part="input">
      <button type="button" data-ui-part="trigger">Show</button>
    </div>
    <span data-ui-part="description">Where to?</span>
    <span data-ui-part="error" hidden></span>
    <div data-ui-part="value"></div>
    <div id="country-popup" data-ui-part="popup">
      <div data-ui-part="listbox">
        <div data-ui-part="item" data-ui-key="ca">Canada</div>
        <div data-ui-part="item" data-ui-key="us" data-ui-text="United States">United States</div>
        <a data-ui-part="item" data-ui-key="docs" href="/countries">All countries</a>
        <div data-ui-part="empty" hidden>No match.</div>
      </div>
    </div>
    <div data-ui-part="status"></div>
  </ui-combobox>
</form>
```

| Part | Rules |
| --- | --- |
| `input` (required) | A text-type `<input>`. The component owns its `name`, `role`, `aria-*`, `readonly`, `required`, `disabled`, `autocomplete`. |
| `popup`, `listbox` (required) | `listbox` is a plain element inside `popup`; it holds the listbox family's parts (`item`, `section`, `header`, `empty`, `load-more`, `status`). Items need a unique `data-ui-key`. |
| `trigger` (optional) | A native button, out of the tab order. A press focuses the input and toggles the popup. |
| `group` (optional) | Wraps the input and the button; the popup is placed against it and `--ui-trigger-width` is its width. |
| `value` (optional) | Shows the selected labels (or `valuePlaceholder`). With `data-ui-content="host"` you render it yourself (see below). |
| `label`, `description`, `error` | The form family's parts. |
| `status` (optional) | Persistent, empty. The option count is announced here; without it nothing is announced. |

A link item (`<a href>`) navigates when it is chosen and closes the popup. It is never the committed value.

## Options

Attributes exist for scalars; structured values are properties on `element.options` (a complete snapshot each time).

| Option (attribute) | Default | Meaning |
| --- | --- | --- |
| `selectionMode` | `single` | `single` or `multiple`. |
| `value` / `defaultValue` (`default-value`) | none | Controlled / uncontrolled selection (a key, or an array in multiple mode). Keys are strings; `null` is a controlled empty value. |
| `inputValue` / `defaultInputValue` (`default-input-value`) | label of the default key | The query. There is no `input-value` attribute. |
| `menuTrigger` | `input` | `input` opens on typing, `focus` also on focus, `manual` only on the arrow keys, the button or `show()`. |
| `allowsCustomValue`, `formValue` | `false`, `key` | Custom text may be committed; the text is then what is submitted. |
| `allowsEmptyCollection` | `false` | Allow the popup to open with no items. |
| `filter` (`filter`), `defaultFilter` | `host` | `host`: you render only matching items. `contains`, or a function, makes the component hide non-matching items. |
| `disabled`, `readOnly`, `required`, `invalid`, `validate`, `validationBehavior`, `name`, `form` | | As the form and text-field families. |
| `loading`, `stale`, `result` | | Host-owned loader state, projected as `data-ui-activity`, the `stale` token and `data-ui-result`. |
| `popover`, `messages` | | Placement settings; overrides for the localised strings. |

## Value protocol

Two independent request channels, each controlled or uncontrolled on its own:

- `ui-input-request` `{value, reason, inputType?}` for the query (`input`, `composition`, `select`, `blur`, `commit`, `escape`, `clear`, `reset`).
- `ui-value-request` `{value, reason, label, key?}` for the selection (`pointer`, `touch`, `pen`, `keyboard`, `virtual`, `clear`, `custom`, `remove`, `reset`). `ui-value-change` follows an uncancelled uncontrolled request.
- `ui-open-change` `{open, trigger?}` reports actual visibility. There is no open request: the popup is not host-controlled.

A pick raises one value request and one query request (the label). A controlled host answers by assigning `options`:

```js
combobox.options = { value: 'ca', inputValue: 'Canada' };
combobox.addEventListener('ui-value-request', (e) => { combobox.options = { ...combobox.options, value: e.detail.value }; });
combobox.addEventListener('ui-input-request', (e) => { combobox.options = { ...combobox.options, inputValue: e.detail.value }; });
```

## Keyboard

ArrowDown and ArrowUp open (first and last item; a selected item wins) and then move the highlight; Page keys jump; ArrowLeft and ArrowRight clear the highlight; Home, End and editing shortcuts stay native. Enter picks the highlighted option (and is then consumed), otherwise it closes, reverts the text and lets the form submit; with `allowsCustomValue` it commits the custom text once. Escape closes and reverts the text but never clears the selection; with nothing to revert it is not handled, so an enclosing dialog receives it. Tab selects nothing.

## Form

Key mode submits one hidden input per key (created by the component, `data-ui-generated="combobox"`), or one empty entry when nothing is selected. Text mode (`formValue="text"` or custom values) submits the text in the input. Disabled controls submit nothing.

## Host-rendered value

```html
<div data-ui-part="value" data-ui-content="host"></div>
```

```js
combobox.addEventListener('ui-view-change', (event) => {
  const { view, revision } = event.detail;   // view.selected: [{key, label, element}]
  view.value.replaceChildren(...view.selected.map(chip));   // chip(): a button with data-ui-part="remove" and data-ui-key
  combobox.refresh({ viewRevision: revision });             // reveals the part
});
```

A `remove` control inside the value part raises a value request with reason `remove` and returns focus to the input without closing the popup. `combobox.remove(key)` and `combobox.clear()` do the same from script.

## Migration from the narrow combobox

- Items are `item` parts with `data-ui-key` inside a `listbox` inside `popup`; `options: [...]`, `data-ui-part="option"` and `data-ui-value` are gone and are reported as legacy markup.
- The hidden `data-ui-part="value"` input is gone; give the element a `name`.
- The `value`, `input-value` and `default-open` attributes are removed (they silently made the element controlled). Use `default-value` and `default-input-value`.
- Callbacks are `onValueRequest`, `onValueChange`, `onInputRequest`, `onOpenChange(open, trigger)`; `getState()` is replaced by readouts (`value`, `inputValue`, `isOpen`, `isEmpty`, `selectedText`).
- `side` and `align` are `popover.placement`. Highlighted items carry `data-ui-state~="highlighted"` instead of `data-highlighted`.
- Escape also reverts the text. The popup no longer light-dismisses on a press in the input.

## Limits

Mounted-subset (virtualised) popups, scrolling and paging geometry, physical touch devices, real IME in WebKit, appearance, and assistive technology are not covered by the automated suite. The group announcement of the source (Apple platforms) is not implemented.
