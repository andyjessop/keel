# Form

The form family covers the native `<form>` and the parts around a field: `Label`, `Input`, `TextArea`, `Text` (a description), `FieldError`, `Heading`, `Header` and `Keyboard`. Everything except the form itself is plain HTML. The form can be enhanced with `ui-form`, which adds validation display and server-error distribution without taking over submission.

The examples below are the fixtures used by the family's browser tests (`tests/browser/form.spec.js`), so they are known to work in Chromium, Firefox and WebKit. The contract is `docs/implementation/contracts/form.md`; this page is the consumer's view of it.

## What is native and what is enhanced

| Part | What you write | What the family adds |
| --- | --- | --- |
| `Label` | `<label for="id">` | Nothing for a native label. For a non-native label (a `span`) it adds `aria-labelledby`. |
| `Input`, `TextArea` | `<input>`, `<textarea>` marked `data-ui-part="input"` | `aria-invalid`, merged `aria-describedby`, custom validity from `validate` and server errors. It never writes the value. |
| `Text` | any element marked `data-ui-part="description"` | A generated `id` if it has none, and a reference from the control. |
| `FieldError` | any element marked `data-ui-part="error"`, normally `hidden` | `hidden`, and its text, while the field displays an error. |
| `Heading`, `Header`, `Keyboard` | `<h1>`-`<h6>`, `<header>`, `<kbd dir="ltr">` | Nothing. They have no controller, no focus stop and no shortcut handling. |
| `Form` | `<form>` inside `<ui-form>` | Validation behaviour, server errors, form-level `invalid` state. |

Static parts stay native on purpose. A heading level, a keyboard hint or a label does not need a lifecycle.

## Anatomy

```html
<ui-form validation-behavior="native">
  <form id="account-form" data-ui-part="form" action="/account" method="post">
    <div data-ui-part="field">
      <label data-ui-part="label" for="email">Email</label>
      <input id="email" name="email" type="email" required data-ui-part="input">
      <span data-ui-part="description">Use your work address.</span>
      <span data-ui-part="error" hidden></span>
    </div>
    <button type="submit" name="intent" value="save">Save</button>
    <button type="reset">Reset</button>
  </form>
</ui-form>
```

- `ui-form` wraps exactly one `<form data-ui-part="form">`. The browser's form stays responsible for submission, reset and constraint validation. `action`, `method`, `enctype`, `target`, `autocomplete` and `autocapitalize` are yours and are never written.
- A `[data-ui-part="field"]` wrapper groups one control with its optional label, description and error. Each field needs exactly one `input` part, which must be a text `<input>` or `<textarea>`. Wrappers that are themselves `ui-*` elements or `[data-ui-root]` are treated as nested components and are left alone.
- A field wrapper that cannot be managed (no input, two inputs, duplicate optional parts, a checkbox) is left native and reported once with `reportError`. The rest of the form keeps working.
- Fields whose control belongs to a different form (through the `form` attribute) are not bound by this `ui-form`.

## Options

Assign `ui-form.options` as a complete snapshot. Omitted fields go back to their defaults.

```js
form.options = {
  validationBehavior: 'native',                       // or 'aria'; also the validation-behavior attribute
  validationErrors: { email: 'Already registered' },  // server errors, keyed by submitted name
  fields: {
    email: {
      validate: (value) => (value.endsWith('@example.com') ? true : 'Use an example.com address.'),
      invalid: undefined,                             // true or false to control validity from the host
      validationBehavior: undefined,                  // per-field override
    },
  },
};
```

A field's validation behaviour comes from, in order: `fields[name].validationBehavior`, the `data-ui-validation-behavior` attribute on the field wrapper, the form's behaviour, then `native`.

## Native and aria validation

- **native** (default): the form can block submission. The family keeps custom validity on each control in step with `validate` and server errors, suppresses the browser's own error bubble, shows the error through `aria-invalid` and the error part, and moves focus to the first invalid control.
- **aria**: the form carries `novalidate` (written only while the behaviour is `aria`; a host-authored `novalidate` on a native-mode form is left alone). Errors from `validate`, `invalid` and `validationErrors` show as you type. The control's own constraints (`required`, `pattern` and so on) are not evaluated for display and never block submission.

A field that overrides the behaviour decides how its own errors are reported. It cannot change whether the browser blocks submission: a field set to `aria` inside a native form still has its native `required` and `pattern` enforced by the browser, and a field set to `native` inside an `aria` form is not blocked because the form has `novalidate`.

When errors become visible (native mode): at the control's `change` event, and when a blocked submission fires `invalid`. They stay until the next commit or a reset. Typing alone does not change the display.

## Server errors

`validationErrors` maps submitted names to a message or a list of messages. A snapshot is identified by its object identity.

- A new object is shown, even if its contents equal the previous one.
- A name clears when a field with that name commits an accepted edit (a native `change`), or when the form is reset. Typing without leaving the field does not clear it.
- A cleared name stays cleared for the life of that snapshot object, including when a field is replaced and when the `ui-form` element is moved in the DOM.
- A blocked submission does not clear an error the user has not changed.
- A reset clears the snapshot that existed when the `reset` event fired. If you supply a new snapshot after the event but before the browser has finished restoring values, the new snapshot is not cleared by that reset.
- `null`, `undefined` and `{}` are snapshots with no messages. Treat a snapshot as immutable.

```js
form.options = { validationErrors: serverErrors };   // shown
form.options = { validationErrors: serverErrors };   // same object: nothing re-shown
form.options = { validationErrors: { ...serverErrors } }; // new object: shown again
```

## Reading validation

`form.validation('email')` returns `{isInvalid, validationErrors, validationDetails}` for the displayed result of the first managed field with that name, or `null`. `validationDetails` is a plain object with the eleven `ValidityState` flags. `form.remainingServerErrors()` is the snapshot minus the cleared names.

## Field state on the wrapper

The field wrapper carries `data-ui-state` with any of `disabled readonly invalid empty dirty touched`, in that order. The form carries `invalid` while any field displays an error. Nothing sets `data-ui-activity` or `data-ui-result`: the form never infers loading or success from `submit`.

| Token | Meaning |
| --- | --- |
| `invalid` | the field displays an error (not merely realtime custom validity) |
| `empty` | the value is `''`. A placeholder, whitespace or `0` is not empty |
| `dirty` | the value differs from its baseline (`defaultValue`) |
| `touched` | the user edited it, then left it. Reset clears it |

The value is sampled on `input`, `change`, `reset` and `refresh()`. If you assign `control.value` from script, call `refresh()` afterwards.

## FieldError content

By default the controller writes the error part's text (messages joined by one space) and sets `hidden`. For markup the controller cannot write, such as a list, mark the part as host-rendered:

```html
<div data-ui-part="error" data-ui-content="host" hidden></div>
```

```js
formHost.addEventListener('ui-view-change', (event) => {
  const { view, revision } = event.detail;              // view: {error, names, isInvalid, validationErrors, validationDetails}
  view.error.replaceChildren(...renderList(view.validationErrors));
  formHost.refresh({ viewRevision: revision });         // reveals the part
});
```

The part stays hidden until `refresh({viewRevision})` acknowledges the revision and it has content. A plain `refresh()` does not acknowledge. A valid result hides it at once and still sends a descriptor so you can clear your content. Host mode needs a `ui-form` (or `attachForm`) to issue revisions.

## Direct attachment

```js
import { attachForm, attachField } from '@keel/design-system/behaviours/form';

const handle = attachForm(document.getElementById('account-form'), { validationErrors });
handle.update({ validationErrors: next });
handle.destroy();
```

`attachForm` takes the `<form>` or a wrapper that owns one `form` part. A destroyed handle cannot change a later attachment. Destroy direct handles yourself: removing the element does not disconnect them.

## For families built on this one

`attachField(root, options)` is the same field behaviour `ui-form` uses, for a root that holds one `input` part and optional `label`, `description` and `error` parts. It finds its form from the control, so it works whichever of the field and the form attaches first.

```js
const field = attachField(root, {
  validate,                                   // (value) => string | string[] | true | null | undefined
  invalid, validationBehavior, names,         // names: look up server errors under several names
  events: 'manual',                           // 'native' (default) listens to input/change; 'manual' leaves those two to you
  source: { value: () => accepted, baseline: () => initial },
});
field.edited();   // a live edit happened
field.commit();   // an accepted value was committed; clears this field's server errors
field.validation();
```

A consumer with a controlled value uses `events: 'manual'` and calls `commit()` only after it accepts the request, so a refused edit never clears a server error. Leaving the field and a blocked submission are still observed in `manual` mode (focus leaving the control or group marks it touched after an edit; an `invalid` event shows the error and moves focus), because neither depends on accepting a value. The family itself dispatches no value or input request.

### Group mode

One field can cover several native controls, for example the checkboxes of a group. Pass `group` and no `input` part is needed:

```js
const field = attachField(root, {
  group: { surface: fieldsetOrRoot, items: () => checkboxes },   // items is re-read on every observation
  source: { value: () => selectedValues, baseline: () => defaultValues },
});
```

- Events: `input`, `change` and `focusout` are taken by delegation on the root, and `invalid` in the capture phase, only for targets in `items()`. Moving focus between items does not count as leaving (`touched`); only focus leaving `surface` does.
- Validity: the carrier is the first item that is not `:disabled`, found again at every observation. Custom validity sits on it and moves when the carrier changes. With no enabled item the field is barred like a disabled control (empty groups are not).
- ARIA: `aria-invalid` and the owned `aria-labelledby`/`aria-describedby` tokens go on `surface`, never on the items.
- Names default to the unique non-empty `name`s of the items; the form is the one the first item belongs to; a blocked native submit focuses the carrier.
- `group` is fixed for an attachment. Without it nothing changes.

## Limits

- `validate` is synchronous. A function that throws, or returns a promise, is reported with `reportError` and counts as valid. Asynchronous results arrive through `fields[name].invalid` and `validationErrors`.
- `validate` is not called again while neither the function nor the value has changed.
- Custom validity on a managed control is owned by the family. Do not call `setCustomValidity` on it.
- Host changes to `aria-describedby` and `aria-labelledby` are respected immediately and merged with the family's tokens at the next update or `refresh()`.
- Moving a `ui-form` in the DOM re-attaches it. Dirty and touched are recomputed; cleared server errors stay cleared.
