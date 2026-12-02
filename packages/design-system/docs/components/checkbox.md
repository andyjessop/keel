# Checkbox

`ui-checkbox` enhances a native `<input type="checkbox">` with a controlled or uncontrolled boolean, a request/acceptance protocol, read-only prevention, `indeterminate` presentation, press state and field validation. The native input stays the semantic and form owner. Contract: `docs/implementation/contracts/checkbox.md` (revision 1). Every example below is taken from a fixture in `tests/browser/checkbox.spec.js`.

## Levels

1. Native: `<label><input type="checkbox" name="terms" value="accepted"> Accept terms</label>`. Toggle, `FormData`, native `required` and form reset need no module.
2. Field composition: add `data-ui-part="description"` and `data-ui-part="error"` elements.
3. Enhanced: import `@keel/design-system/elements/checkbox` and wrap the parts in `<ui-checkbox>`, or call `attachCheckbox(root, options)` from `@keel/design-system/behaviours/checkbox`.

## Markup

```html
<ui-checkbox>
  <label data-ui-part="label"><input data-ui-part="input" type="checkbox" name="terms" value="accepted"> Accept terms</label>
  <span data-ui-part="description" id="terms-help">Required for submission.</span>
  <span data-ui-part="error" hidden></span>
</ui-checkbox>
```

Parts: exactly one `input` (a native checkbox); optional `label`, `description`, `error`. `name`, `value`, `form`, `id`, `tabindex`, `autofocus` and `aria-*` belong to you. The submitted string is the input's `value` (default `"on"`); it never stands for the boolean. Do not wrap a checkbox in a `data-ui-part="field"` element inside `ui-form`.

## Value

- Uncontrolled: `default-checked` (or `options.defaultChecked`, or a `checked` attribute on the input) is the initial value and the reset baseline. `ui-value-request` is cancelable (`preventDefault()` reverts); `ui-value-change` follows an accepted change and a reset that changed the value.
- Controlled: `el.options = { checked: false }`. `ui-value-request` carries `{ value, reason: 'input' | 'reset', originalEvent }`. Accept by assigning the next snapshot, synchronously inside the handler for no flicker. A refused activation is undone before the browser's `change` event fires, so `FormData` and the DOM always show the accepted value. An update that arrives later is a late acceptance.
- `indeterminate` is presentation only. The browser clears it on click; the family restores it. Nothing cycles through a third state.
- Control mode is fixed: switching between `checked` defined and undefined throws and the last snapshot stays in force.

```js
const box = document.querySelector('ui-checkbox');
box.options = { checked: false };
box.addEventListener('ui-value-request', (e) => { box.options = { ...box.options, checked: e.detail.value }; });
box.checked;      // accepted boolean
box.control;      // the native input
box.validation(); // { isInvalid, validationErrors, validationDetails }
```

## Options and attributes

| Option | Attribute | Effect |
| --- | --- | --- |
| `checked` | none | controlled value |
| `defaultChecked` | `default-checked` | writes the input's `checked` attribute; reset baseline |
| `indeterminate` | `indeterminate` | native property and `mixed` token |
| `disabled` | `disabled` | native `disabled` on the input |
| `readOnly` | `readonly` | `aria-readonly="true"`; the click is cancelled; focusable; still submitted when checked |
| `required` | `required` | native `required` (native behaviour) or `aria-required="true"` (aria behaviour) |
| `invalid`, `validate(checked)`, `validationBehavior` | `validation-behavior` | form field validation; `validate` receives the accepted boolean |
| `grouped` | `grouped` | attach no validation field (a group owns validity) |

`update`/`.options` replace the whole snapshot; omitted fields revert and owned writes are restored only if still unchanged. Destroying never changes `input.checked`.

## Events

`ui-value-request`, `ui-value-change` (uncontrolled only), `ui-press` (`start`, `end`, `up`, `change`; a read-only checkbox still reports them, a disabled one and Enter do not). Direct attachment uses `onValueRequest` (return `false` to refuse), `onValueChange`, `onPressPhase`.

## Projections

Root `data-ui-state`: `checked`, `mixed`, `readonly`, plus the form field's `disabled`, `invalid`, `dirty`, `touched`. The interactive part (the wrapping `<label>`, or the input) carries `pressed`. `aria-invalid`, `aria-describedby` and `aria-readonly` are on the input. No `aria-checked`, `data-ui-activity` or `data-ui-result` is written.

## Validation and forms

Native mode blocks submission and shows the message in the `error` part; aria mode never blocks. Server errors from `ui-form` reach the checkbox by `name`. A `ui-form` `fields` entry does not reach it: set `validate`, `invalid` and `validationBehavior` on the checkbox. Reset clears the displayed result, `dirty`, `touched` and server errors; a controlled reset raises a request with the native default.

## What checkbox-group relies on

- `element.control` / `handle.control`: the input, the group's validity carrier.
- `grouped`: the item attaches no validation field, writes no `required` and projects `disabled` itself.
- Controlled items: the group sets `checked` per item and answers `ui-value-request`; refusal and late acceptance behave as above.
- `readOnly`, `disabled` and `indeterminate` per item as above.
