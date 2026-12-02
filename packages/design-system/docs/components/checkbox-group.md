# CheckboxGroup

`ui-checkbox-group` enhances a set of native `<input type="checkbox">` items with one value, the array of the selected items' `value` strings. It adds a controlled or uncontrolled value with a request/acceptance protocol, group-level disabled, read-only and required, one group validation (native or ARIA), server errors from `ui-form`, reset, dynamic items, press state and a `mixed` projection per item. Everything an item does on its own stays native.

## Levels

1. Native: `<fieldset><legend>Channels</legend><label><input type="checkbox" name="channels" value="email"> Email</label> …</fieldset>`. Toggle, repeated-name `FormData` and reset need no module.
2. Group composition: add `data-ui-part="description"` and `data-ui-part="error"` elements.
3. Enhanced: import `@keel/design-system/elements/checkbox-group` and wrap the parts in `<ui-checkbox-group>`, or call `attachCheckboxGroup(root, options)` from `@keel/design-system/behaviours/checkbox-group`.

## Markup

```html
<ui-checkbox-group>
  <fieldset>
    <legend data-ui-part="label">Channels</legend>
    <label><input data-ui-part="item" type="checkbox" name="channels" value="email"> Email</label>
    <label><input data-ui-part="item" type="checkbox" name="channels" value="sms"> SMS</label>
  </fieldset>
  <span data-ui-part="description" id="channels-help">Pick the ways we may contact you.</span>
  <span data-ui-part="error" hidden></span>
</ui-checkbox-group>
```

- Items: owned `<input type="checkbox" data-ui-part="item">` with a non-empty, unique `value` attribute (the item's identity and its member of the array). `name`, `form`, `id`, `tabindex`, `autofocus`, per-item `aria-*` and labels are yours. An item inside a nested `ui-*` element (another group, a `ui-checkbox`) is not an item. Zero items is valid.
- The group surface (the element that is the `group`): `[data-ui-part="group"]`, else the single `<fieldset>`, else the root, which then gets `role="group"` unless you set one. Two fieldsets and no marker is invalid input.
- Optional `label`, `description`, `error`: the same parts as the form family. Do not wrap a group in `[data-ui-part="field"]` inside `ui-form`.
- Invalid structure (a missing, empty or duplicate `value`, an item that is not a checkbox, an ambiguous surface, duplicate optional parts): the element reports it, stays `data-ui-ready="false"` and attaches when you fix it. Direct attachment throws.

## Value

- Uncontrolled: the initial value is `options.defaultValue`, else the items' `checked` attributes, which are also the reset baseline. `ui-value-request` is cancelable (`preventDefault()` reverts); `ui-value-change` follows an accepted change.
- Controlled: `group.options = { value: [] }` (an empty array is controlled). `ui-value-request` carries `{ value, reason: 'input' | 'reset', item?, checked?, originalEvent }`; accept by assigning the next snapshot, synchronously inside the handler for no flicker. Nothing is committed until you do, and no `ui-value-change` fires.
- The value is a duplicate-free array in acceptance order; comparisons are set-based. A value with no matching item is kept and submits nothing (there is no hidden input). `value` and `items` always return copies.
- Uncontrolled `refresh()` adopts checkedness you assigned from script: a checked property that differs on an existing item changes the value, and a newly inserted item that is checked and not yet selected is added. Silent: no request, no change event. A controlled group overwrites such assignments.
- Control mode is fixed: switching between `value` defined and undefined throws and the last snapshot stays in force.

```js
const group = document.querySelector('ui-checkbox-group');
group.options = { value: ['email'], required: true };
group.addEventListener('ui-value-request', (e) => { group.options = { ...group.options, value: e.detail.value }; });
group.value;        // accepted string[]
group.items;        // the item inputs
group.validation(); // { isInvalid, validationErrors, validationDetails }
group.focus();      // first enabled item
```

## Options and attributes

| Option | Attribute | Meaning |
| --- | --- | --- |
| `value`, `defaultValue` | none (arrays are options only) | controlled / uncontrolled `string[]` |
| `disabled` | `disabled` | native `disabled` on every item and `aria-disabled` on the group; an item's own `disabled` is untouched and survives |
| `readOnly` | `readonly` | `aria-readonly` on every item; toggling is prevented; items stay focusable and checked ones stay submitted |
| `required` | `required` | at least one value (never every item) |
| `invalid`, `validate(string[])` | none | form field semantics; `validate` sees a copy of the accepted array only |
| `validationBehavior` | `validation-behavior` | `native` or `aria` (default: the form's, else `native`) |
| `restoredValue` | none | element-internal: carries an uncontrolled value across reconnect |
| `onValueRequest`, `onValueChange`, `onPressPhase` | events | direct attachment only; the element dispatches `ui-value-request`, `ui-value-change` and `ui-press` (on the item) |

`update(options)` replaces the complete snapshot. It emits no request.

## Required and validation

While `required` is true and the value is empty, the first enabled item gets the native `required` attribute (native behaviour, so the browser blocks submission, shows its own message and focuses that item) and every item gets `aria-required="true"`. Once one value is accepted both go away. In `aria` behaviour nothing native is written and nothing blocks. Group `validate` results and server errors for any of the items' names appear on the group: `aria-invalid`, `aria-describedby` and `aria-labelledby` are written on the group surface, not on the items. Item `aria-describedby` stays yours.

## State

Root `data-ui-state` tokens: `disabled`, `readonly`, `invalid`, `empty` (no accepted value), `dirty` (set difference from the baseline), `touched` (an edit, then focus leaving the group). Per item: `pressed` on its wrapping label (or the input itself) while a pointer or Space press is in progress (not for Enter), and `mixed` on the input while a host-set `indeterminate` is true. The group never writes or clears `indeterminate`; the platform clears it on click. Setting `indeterminate` from script raises no event, so call `refresh()` afterwards to update the `mixed` token.

## Direct attachment

```js
import { attachCheckboxGroup } from '@keel/design-system/behaviours/checkbox-group';
const handle = attachCheckboxGroup(root, { defaultValue: ['email'], onValueRequest: ({ value }) => value.length <= 2 });
handle.update({ defaultValue: ['email'], disabled: true });
handle.refresh();
handle.destroy();
```

Destroy direct handles yourself: removing the element does not disconnect them. Destroy never changes an item's checkedness and restores only attributes that still hold the group's last write.

## Limits

- Per-item validation, per-item required/read-only overrides and `setValue`/`toggleValue` helpers have no counterpart.
- The group's description and error are referenced from the group only, not repeated in each item's `aria-describedby`.
- Pointer focus on a mouse press follows the engine: Chromium and Firefox focus the item, WebKit does not.
