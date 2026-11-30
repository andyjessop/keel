# Switch

A switch is an on/off control. In Keel it is a native `<input type="checkbox">` that also carries `role="switch"`, placed inside a `<label>` so the whole label is the button. The browser still owns checking, submission and reset. `ui-switch` adds three things: a controlled or uncontrolled value with a cancelable request, read-only prevention, and validation through the form family's field.

The examples below are the fixtures used by the family's browser tests (`tests/browser/switch.spec.js`), so they are known to work in Chromium, Firefox and WebKit. The frozen contract is `docs/implementation/contracts/switch.md`; this page is the consumer's view of it.

## What is native and what is enhanced

| Part | What you write | What the family adds |
| --- | --- | --- |
| The switch | `<input type="checkbox" data-ui-part="input">` | `role="switch"` (written by the controller and restored on destroy), `aria-readonly`, `aria-required`, the `checked` default, and the accepted value. |
| The button | the wrapping `<label data-ui-part="label">` | Press phases and the `pressed` state. |
| Description | `<span data-ui-part="description">` | A generated `id` if it has none, and a reference from the input. |
| Error | `<span data-ui-part="error" hidden>` | `hidden`, and its text, while the switch displays an error. |

Name, value and form stay yours. The submitted entry is `name=value` when the switch is checked, `on` when there is no `value` attribute, and nothing when it is unchecked or disabled.

## Anatomy

```html
<ui-switch>
  <label data-ui-part="label">
    <input data-ui-part="input" type="checkbox" role="switch" name="alerts" value="enabled"> Alerts
  </label>
  <span data-ui-part="description" id="alerts-help">Receive notifications.</span>
  <span data-ui-part="error" hidden></span>
</ui-switch>
```

- The root is the field wrapper. You do not need a `data-ui-part="field"` marker.
- The input part must be an `<input type="checkbox">`. Any other type is reported and the switch stays unready (`data-ui-ready="false"`).
- Parts inside a nested component are not this switch's parts.

Import the element once to register `ui-switch`. The package export entries for `elements/switch` and `behaviours/switch` are added when the orchestrator integrates the family, as for every other family:

```html
<script type="module">
  import '@keel/design-system/elements/switch';
</script>
```

For a root you control without the element, attach the behaviour directly:

```js
import { attachSwitch } from '@keel/design-system/behaviours/switch';

const handle = attachSwitch(root, { defaultChecked: true, onValueRequest: () => true });
handle.update({ checked: false });   // a complete snapshot; an omitted option reverts to its default
handle.destroy();
```

## Options

Options are a complete snapshot. Scalar options also have attributes, and an explicit option wins over an attribute.

| Option | Attribute | Meaning |
| --- | --- | --- |
| `checked` | none | Controlled when defined. Options only, because an attribute cannot tell "controlled off" from "not controlled". |
| `defaultChecked` | `default-checked` | Uncontrolled starting value, and the reset baseline. |
| `disabled` | `disabled` | Disables the input. Nothing can change it, and it is left out of the form. |
| `readOnly` | `readonly` | Prevents a change. The switch keeps focus and still submits its value. |
| `required` | `required` | Native `required` or `aria-required`, depending on the validation behaviour. |
| `invalid` | none | Your validity decision. The switch never sets it itself. |
| `validate` | none | Called with the accepted value only. Returns a message or `true`. |
| `validationBehavior` | `validation-behavior` | `native` or `aria`. Without it the form's behaviour applies, and the form's default is `native`. |

## Controlled and uncontrolled values

Without `checked`, the switch owns its value. A user change becomes a `ui-value-request` first. Call `preventDefault()` on the request to refuse it; the switch then stays as it was. An accepted change then fires `ui-value-change`.

With `checked`, the host owns the value. A user change is only a request. The switch changes when you call `update({checked})`, which can happen inside the request or later. A refused request leaves the control unchanged, so the screen never shows a value the host did not accept. An `update` never fires a request.

Switching between controlled and uncontrolled after attachment throws a `TypeError`.

## Events

| Event | Cancelable | Detail | When |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `{value, reason, originalEvent?}` | Each user activation that would change the value, and each form reset in controlled mode that would change it. `reason` is `input` or `reset`. |
| `ui-value-change` | no | `{value, reason}` | Uncontrolled mode only, after an accepted change. |
| `ui-press` | no | the press detail (`phase`, `pointerType`, `pressed?`) | Press phases on the label (pointer) and the input (Space). Not for Enter, and not while disabled or read-only. |

All three bubble and are composed.

## Keyboard and pointer

Space toggles the switch when the key is released. Enter does not toggle it, which matches a native checkbox. A click on the label toggles once, and a click on the description does not, because the description is outside the label.

A disabled or read-only switch reports no press phases and never shows the `pressed` state, for pointer or Space, which matches the checkbox family. A pointer press on the label focuses the input in Chromium and Firefox; WebKit does not focus on a mouse press, so Keel leaves focus to the browser.

## Validation

`required` blocks form submission in native behaviour until the switch is checked. In aria behaviour it only sets `aria-required` and does not block submission. `invalid` and `validate` follow your decisions. A failed host network operation does not make the switch invalid: set `invalid` yourself if you want that.

The switch's error text is either written by the controller (from `validate`) or rendered by you. To render it yourself, set `data-ui-content="host"` on the error part and wrap the switch in a `ui-form`. The switch is then given a view to render: listen for `ui-view-change` on the `ui-form`, render `view.error` from `view.validationErrors`, and call `refresh({viewRevision})` with the revision you received. The error is referenced from the input only after that acknowledgement. A switch outside a `ui-form` has no view, so its host-rendered error never appears.

## Migration from React Aria

| React Aria | Keel |
| --- | --- |
| `<Switch isSelected onChange>` | `<ui-switch>` with `checked` (controlled) or `defaultChecked`, and `ui-value-request` or `ui-value-change` |
| `<SwitchField isRequired isInvalid validate validationBehavior>` | The same options, on `ui-switch` |
| The compact `Switch` export (deprecated) | `ui-switch` markup. The compact export does not accept validation props, so a `ui-switch` with none of them behaves the same. |
| `value`, `name`, `form` | The native attributes on the input |
| `isDisabled`, `isReadOnly` | `disabled` and `readonly` |
| `inputRef` | The `control` getter on the element or the handle |
| `onPress*`, `isPressed` | `ui-press` and the `pressed` token |
| `isPending` | Not provided. Disable the switch while your operation runs. |
| `ToggleState.toggle`, `setSelected` | Not provided. Use `update({checked})` (controlled) or `input.click()` (uncontrolled). |
| `onHoverStart`, `isHovered` | Not provided. Use the `:hover` pseudo-class. |
| `onFocus`, `onKeyDown` and other native callbacks | The native events on the input. |

Two differences matter for migration. The field composition defaults to native validation, as the source does: `SwitchField` uses its own validation behaviour, then the form's, then `native` (`Switch.tsx` line 280). The aria default in the source applies only to the compact `Switch`, which takes no validation props. And React Aria focuses the input on a label press in every engine, whereas Keel leaves that to the browser: Chromium and Firefox focus the input, and WebKit does not.
