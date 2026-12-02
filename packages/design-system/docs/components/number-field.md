# Number field

`ui-number-field` is a text input for a number, with optional stepper buttons. The text is what the user types, such as `1,234.5` in `en-US` or `1.234,5` in `de-DE`. The committed value is a JavaScript number, and an empty field is `NaN`, never zero. The contract is `docs/implementation/contracts/number-field.md` (draft, revision 1, not yet frozen by the orchestrator).

The number field does not parse with `parseFloat`. Parsing and formatting use `@internationalized/number`, the same library React Aria uses, so the locale's decimal and grouping symbols, percent and currency styles, and non-Latin digits behave as they do in React Aria.

## Anatomy

```html
<ui-number-field default-value="2" min-value="1" max-value="10" step="1">
  <label for="quantity" data-ui-part="label">Quantity</label>
  <div data-ui-part="group">
    <button type="button" data-ui-part="decrement">−</button>
    <input id="quantity" name="quantity" data-ui-part="input">
    <button type="button" data-ui-part="increment">+</button>
  </div>
  <span data-ui-part="status"></span>
  <span data-ui-part="error" hidden></span>
</ui-number-field>
```

The input is a native `<input type="text">`. The controller writes `type` (only when it is missing), `inputmode`, `autocomplete="off"` and `aria-roledescription`, and removes them on destroy. The steppers are native buttons; the controller excludes them from the tab order and sets their native `disabled` state when a step is impossible. The stepper names come from the label, so a field labelled "Quantity" gives "Increase Quantity" and "Decrease Quantity", in the field's language. The `status` part is optional. Give it to the field and the controller announces the new value into it, assertively, after a step or a commit. It should be an empty, persistent element, and the styling layer should hide it visually. Without the part, nothing is announced and the controller creates nothing.

The locale comes from the nearest `lang` attribute, then the document's, then the browser's. The locale is not an option.

## Using it

```js
import '@keel/design-system/elements/number-field';

const field = document.querySelector('ui-number-field');
field.options = { formatOptions: { style: 'currency', currency: 'GBP' }, minValue: 0 };

field.addEventListener('ui-value-request', (event) => {
  const { value, reason } = event.detail;   // reason: commit, increment, decrement, increment-to-max, decrement-to-min, reset
  if (Number.isNaN(value) && reason === 'commit') event.preventDefault();   // keep the last accepted number
});
field.addEventListener('ui-value-change', (event) => save(event.detail.value));
```

Setting `value` in `options` makes the field controlled. From then on the field never changes its own number: a request is sent, and the host sets `options.value` to accept it. Leaving `value` out keeps the field uncontrolled, so an accepted change updates the number and `ui-value-change` fires after it. The mode is fixed when the field is attached, so a field cannot switch between the two.

`ui-input-request` fires for each edit to the text, before the number changes. Cancelling it refuses the edit and the text goes back to what it was. An edit is refused when the text could not become a valid number, for example a letter, or a second decimal separator. Partial text such as `-` or `1,` is accepted.

Direct attachment works the same way, with callbacks in place of events:

```js
import { attachNumberField } from '@keel/design-system/behaviours/number-field';

const handle = attachNumberField(root, {
  defaultValue: 2,
  minValue: 1,
  onValueRequest: ({ value, reason }) => true,   // return false to refuse
  onValueChange: ({ value, reason }) => {},
  onInputRequest: ({ value, reason }) => true,
});
handle.update({ minValue: 1 });   // complete snapshot
handle.destroy();
```

## Behaviour

On blur and on Enter the edit text is parsed, snapped (the default) or validated, and formatted again. Empty text commits `NaN`. Text that cannot be parsed goes back to the last accepted number. A whole-field paste is committed straight away. Enter does not stop the form from submitting.

With `commitBehavior: 'validate'`, an out-of-range or off-step value is kept and reported as invalid, and nothing is corrected. The same native min, max and step rules are used, so the browser's own message appears.

The keys are ArrowUp, ArrowDown, PageUp, PageDown, Home (to `minValue`) and End (to `maxValue`). They use the same numeric scale as the steppers, so every route produces the same numbers. A key with Alt, Control, Meta or Shift does not step. The wheel steps only while the field has focus, and it is ignored when the field is disabled, read-only or has `wheelDisabled`. A horizontal-dominant wheel does not step but is still prevented, as in React Aria.

A held stepper repeats: after 400 ms for a mouse, 600 ms for a touch, then every 60 ms until the value reaches a limit or the press ends. Disabling the field, disconnecting it and a cancelled pointer all stop the repeat.

## Form

The host's `name` and `form` move to a hidden input that the controller creates. That input carries the number, as React Aria's hidden input does, so the form receives `1234.5`, not `1,234.5`. An empty field submits an empty string, never `0`. The visible input has no `name` while the field is attached, and it gets its name back on destroy. `required` uses the browser's own "value is missing" check. A form reset puts back the default value and the hidden input follows it.

## Events

| Event | Detail | Cancelable | When |
| --- | --- | --- | --- |
| `ui-input-request` | `{value, reason: 'input' \| 'composition', originalEvent}` | yes | Before an edit to the text is accepted |
| `ui-value-request` | `{value: number, reason, originalEvent?}` | yes | Before a committed change is accepted. Not sent when the value would not change |
| `ui-value-change` | `{value: number, reason}` | no | After an accepted change in an uncontrolled field |

The stepper and commit reasons are listed in `ui-value-request` above. The field does not send `ui-value-commit`, since React Aria's number field has no end-of-adjustment callback (contract N-03).

## Accessibility

The input is a `textbox`. It has no `spinbutton` role and no `aria-valuenow`, because the text is what a screen reader should read. The steppers are named "Increase {label}" and "Decrease {label}". Without a visible label the steppers are named "Increase" and "Decrease". The localised names come from React Aria's `numberfield` and `spinbutton` messages (34 locales), and an unknown locale falls back to its language, then to `en-US`.

## Known differences from React Aria

The contract lists them in full. In short: an invalid edit is reverted after the input event, not blocked before it, so the caret can move (N-05); the group is a plain wrapper, not a group component (N-07); and the host's `validate` callback is not exposed (D-08).
