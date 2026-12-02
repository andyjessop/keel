# RadioGroup

`ui-radio-group` is a group of native radio buttons that share one name and one string-or-null value. It adds a value channel with a request step, group-level disabled, read-only, required and invalid states, group validation and server errors, reset, and dynamic items. The native radios keep the browser's own behaviour: the tab stop, arrow movement, checkedness, Space, form submission and form reset. The controller takes arrow keys over only where the browsers disagree with the reference behaviour (listed below).

The contract is `docs/implementation/contracts/radio-group.md` (revision 1, frozen). The browser evidence is `tests/browser/radio-group.spec.js`. This page describes the public surface only.

## Markup

Use a fieldset with a legend for the common case. The legend names the group, and each radio is named by its wrapping label.

```html
<ui-radio-group>
  <fieldset>
    <legend data-ui-part="label">Delivery</legend>
    <label><input data-ui-part="radio" type="radio" name="delivery" value="standard"> Standard</label>
    <label><input data-ui-part="radio" type="radio" name="delivery" value="express"> Express</label>
    <label><input data-ui-part="radio" type="radio" name="delivery" value="pickup"> Pickup</label>
  </fieldset>
  <span data-ui-part="description" id="delivery-help">Choose one.</span>
  <span data-ui-part="error" id="delivery-error" hidden></span>
</ui-radio-group>
```

Without a fieldset, the root becomes a `radiogroup`, named by its label part. A `data-ui-part="group"` element can be the surface instead of a fieldset. Exactly one surface is used: more than one fieldset needs a group marker, and two markers are invalid.

Every radio needs a non-empty `value`, unique within the group, and a non-empty `name`. All radios of one group share the same name. The browser only groups radios by a shared name, so a group whose names are missing or differ is reported as invalid input and stays unready. Two radio groups with the same name on one page or in one form are one native group, so give each group its own name.

## Value

The value is a string, or `null` for nothing selected. A value that names no radio is kept, and nothing is checked for it. `null` is a controlled empty value, and `undefined` makes the group uncontrolled.

```js
import '@keel/design-system/elements/radio-group';

const group = document.querySelector('ui-radio-group');

// Uncontrolled (the default). A cancelled request reverts the selection.
group.options = { defaultValue: 'standard', required: true };
group.addEventListener('ui-value-request', (event) => {
  if (event.detail.value === 'pickup' && !pickupAvailable) event.preventDefault();
});
group.addEventListener('ui-value-change', (event) => save(event.detail.value));

// Controlled. The host accepts by assigning the next complete snapshot.
group.options = { value: 'standard' };
group.addEventListener('ui-value-request', (event) => {
  group.options = { ...group.options, value: event.detail.value };
});

group.value;         // the accepted value, or null
group.items;         // the owned radio inputs in tree order
group.validation();  // {isInvalid, validationErrors, validationDetails}
group.focus();       // the checked enabled item, else the first enabled item
```

`options` replaces the whole snapshot, so anything you leave out reverts to its default. Direct attachment without the element is available from `@keel/design-system/behaviours/radio-group` as `attachRadioGroup(root, options)`, with `update`, `refresh` and an idempotent `destroy`.

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `value` | not set | Controlled when not `undefined`. Property only. |
| `defaultValue` | the `checked` radio, else `null` | Uncontrolled start value and the reset baseline. Property only. |
| `orientation` | `vertical` | `vertical` or `horizontal`. Attribute `orientation`. Affects only the read-only arrow mapping and `aria-orientation`. |
| `disabled` | `false` | Disables every radio. Attribute `disabled`. The value is kept. |
| `readOnly` | `false` | Refuses selection. Focus and arrow movement remain. Attribute `readonly`. |
| `required` | `false` | While the value is `null`, the enabled radios are natively required. Attribute `required`. |
| `invalid` | not set | Controlled invalid state. |
| `validate` | none | `(value) => …` with the accepted value (`null` when empty). |
| `validationBehavior` | `native` | `native` or `aria`. Attribute `validation-behavior`. |

## Events

| Event | Cancelable | Detail | When |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `{value, reason, originalEvent?}` | Once per selection that would change the value (`reason: 'input'`), and once per reset that would change a controlled value (`reason: 'reset'`). |
| `ui-value-change` | no | `{value, reason}` | Uncontrolled only, after an accepted selection or a reset. Never for an option update. |
| `ui-press` | no | press phase details | Dispatched on the radio for press phases. Not for disabled radios. |

Boundary focus is not a separate event. Use the native `focusin` and `focusout` on the group, with `relatedTarget` telling a move between radios from leaving the group. `:focus-within` on the host matches the same boundary (contract amendment A-2).

## Keyboard

While the group is enabled and not read-only, the browser handles arrow keys, and the selection goes through the ordinary request path. The controller takes the key over in two cases, and it then focuses the target and clicks it, so the native `input` and `change` events still fire:

- **Every engine, at the ends.** The move would stop at the first or last radio. Chromium and Firefox wrap natively, but WebKit does not, so the controller wraps in all engines.
- **Every engine, Left and Right in a right-to-left group.** Chromium and Firefox flip these keys in every orientation, WebKit never flips them, and the source flips them only in a horizontal group. No engine matches the source in both orientations.

Read-only groups take every arrow key over. They move focus only, with the source's mapping, and never check a radio.

Tab and Shift+Tab are native. Forward entry into a group with nothing checked goes to the first radio in every engine. Backward entry into such a group is not the same in every engine (see the differences below).

## Differences from the reference behaviour

The reference is React Aria's `RadioGroup` at the pinned commit. These are recorded, not approved deviations (contract section 11):

- The surface is a fieldset (native group role), or a `radiogroup` on any other surface (SD-1).
- Each radio keeps its own `name` and `form`, which the host writes. The group has no `name` option (SD-3).
- Backward Tab entry into a group with nothing checked differs by engine: Chromium remembers the last-focused radio, Firefox enters at the first radio, WebKit enters at the last. The reference always enters at the last. This is not covered by the arrow takeover (contract issue CI-1).
- A checked radio that is disabled still satisfies `required`, as in the reference. The disabled radio is not submitted, so FormData is empty (A-5).
- The reset baseline is the `defaultValue` if given, else the markup's `checked` radio, else `null`. A controlled reset requests that baseline, not the value at mount (SD-8).
- The read-only and disabled reset change nothing, as the reference's state setter does (SD-10, implemented).
- Item description and error references are on the surface only (SD-4).
- Right-to-left is read from the group's computed direction, not from the application's locale.
