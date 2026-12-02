# TextField

A text field is a native `<input>` or `<textarea>` with a label, an optional description and an optional error. The family adds a string value channel with a cancelable request, protection for IME composition, caret handling when a value is refused, and field validation (through the form family). The browser stays the editor: typing, selection, paste, cut, undo, autofill and implicit form submission are never replaced.

The examples are the fixtures of the family's browser tests (`tests/browser/text-field.spec.js`), so they are known to work in Chromium, Firefox and WebKit. The contract is `docs/implementation/contracts/text-field.md`; this page is the consumer's view.

## What is native and what is enhanced

| Part | What you write | What the family adds |
| --- | --- | --- |
| Input / TextArea | `<input>` or `<textarea>` marked `data-ui-part="input"` | the value protocol, composition guard, caret restoration, `aria-invalid`, `disabled` / `readonly` / `required` when you ask for them in options |
| Label | `<label for>` marked `data-ui-part="label"` | nothing for a native label |
| Description | any element marked `data-ui-part="description"` | a generated `id` if missing and a reference from the input |
| Error | any element marked `data-ui-part="error"`, normally `hidden` | `hidden` and its text while an error is displayed (see the form page) |

Without JavaScript a label and an input are already a text field. Use `ui-text-field` when you want the value protocol and validation.

## Anatomy

```html
<ui-text-field default-value="ada">
  <label for="username" data-ui-part="label">Username</label>
  <input id="username" name="username" type="text" data-ui-part="input"
         autocomplete="username" spellcheck="false" maxlength="24" placeholder="Pick one">
  <span id="username-help" data-ui-part="description">Choose a public name.</span>
  <span data-ui-part="error" hidden></span>
</ui-text-field>
```

```js
import '@keel/design-system/elements/text-field';
```

- The input part is exactly one `<input>` or `<textarea>`. Supported input types are `text`, `search`, `url`, `tel`, `email` and `password` (an unknown `type` value is `text` to the browser, so it works too). Any other type (number, date, colour, checkbox, file, ...) belongs to another family: the element reports an error and stays `data-ui-ready="false"`.
- Everything native stays yours: `type`, `name`, `form`, `placeholder`, `inputmode`, `enterkeyhint`, `autocomplete`, `autocorrect`, `spellcheck`, `minlength`, `maxlength`, `pattern`, `autofocus`, `tabindex`, `dir`, `dirname`, `rows`, `cols`, `wrap`, `aria-*`. The controller never writes them.
- A `ui-text-field` is its own instance root. Parts of a nested component are not captured. Do not wrap it in a `[data-ui-part="field"]` element: that is the form family's wrapper for plain fields, and `ui-form` would report it as unmanaged.

## Options

`ui-text-field.options` takes a complete snapshot; omitted fields revert to their defaults.

```js
field.options = {
  value: 'ada',                  // controlled when defined ('' is a controlled empty value)
  defaultValue: 'ada',           // uncontrolled initial value and reset baseline
  disabled: true,                // writes the native attribute on the input
  readOnly: true,
  required: true,                // native `required` in native behaviour, aria-required="true" in aria behaviour
  invalid: true,                 // controlled invalid; undefined is not controlled
  validate: (value) => (value.length >= 3 ? true : 'Use at least three characters.'),
  validationBehavior: 'native',  // or 'aria'
};
```

Attributes on the element: `default-value`, `disabled`, `readonly`, `required`, `validation-behavior`. There is deliberately **no `value` attribute**: `<ui-text-field value="x">` would silently become controlled and typing would be reverted until you answered.

`disabled`, `readOnly` and `required` write the native attribute only while they are `true`; omitting them or passing `false` never removes an attribute you wrote in the markup.

`required` follows the field's effective validation behaviour (the option or the `validation-behavior` attribute, then `data-ui-validation-behavior`, then the form's, then native). In native behaviour it writes native `required`, so an empty field blocks submission. In aria behaviour it writes `aria-required="true"` and never the native attribute, so nothing blocks submission. If you wrote `required` yourself it stays yours.

## The value protocol

One string channel. The native control holds the edit; the family asks before the edit becomes the committed value.

- **Uncontrolled** (no `value`). The control is the store. Each edit raises a cancelable `ui-value-request`; if nobody cancels it, the edit commits and a `ui-value-change` follows. Cancel it and the control goes back to the committed string with the caret where it was.
- **Controlled** (`value` defined). The edit raises `ui-value-request`; you accept by assigning the next `options` snapshot. When your handler returns, the control is made equal to the accepted value: reverted if you did nothing, refused or answered with something else (a transform). Nothing is committed optimistically.

```js
// Uncontrolled
field.addEventListener('ui-value-request', (event) => {
  if (event.detail.value.includes(' ')) event.preventDefault();   // refuse spaces
});
field.addEventListener('ui-value-change', (event) => save(event.detail.value));

// Controlled: accept synchronously, optionally transforming
field.options = { value: '' };
field.addEventListener('ui-value-request', (event) => {
  field.options = { ...field.options, value: event.detail.value.toUpperCase() };
});
```

| Event | Cancelable | Detail | When |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `{value, reason, inputType?, originalEvent?}` | one per user proposal: a native `input` outside composition, one resolved composition, a form reset that changes a controlled value, `propose()` |
| `ui-value-change` | no | `{value, reason}` | **uncontrolled only**, after an uncancelled request and after a reset that changed the value; never for `update()` or `refresh()` |

`reason` is `input`, `composition`, `reset` or `command`. `inputType` is the native one (`insertText`, `deleteContentBackward`, `insertFromPaste`, `historyUndo`, ...), `insertCompositionText` for a composition, and absent for `reset` and `command`.

For one keystroke a listener on the host sees `ui-value-request`, then `ui-value-change`, then the bubbled native `input`. The native events themselves (`beforeinput`, `input`, `change`, composition, clipboard, key and focus events) are never cancelled, re-dispatched or delayed, and the family never handles a key.

Notes you will notice in practice:

- Accept inside the handler. A host that accepts later works, but the refused text is redrawn first (the proposal's caret is restored when the late value matches).
- The control is only written when its string differs from the target, so an accepted controlled keystroke performs no write at all. That also keeps the browser's undo history and the `tooShort` validity flag, which any assignment to `value`, even of an equal string, would clear.
- Do not write `control.value` yourself in a request handler; use `options`. In uncontrolled mode a script assignment is adopted by `refresh()` silently (no request, no notification); in controlled mode it is overwritten by the next update, refresh or resolution.
- Firefox performs `fill()` and `insertText` as a native composition, so those edits arrive with reason `composition` there.

## Composition

During an IME composition nothing is written and no request is raised, so the browser's own composition UI is never disturbed. The resolved text produces exactly one request (reason `composition`), whichever order the engine delivers `compositionend` and the final `input` in. `field.composing` is true in between. A host `options.value` assigned during a composition is recorded at once (`field.value` shows it) and written when the composition ends. If the control loses focus mid-composition without a `compositionend`, the blur resolves it.

## Caret

When a refused or unanswered edit is reverted, the caret goes back to where it was before the edit (read at `beforeinput`). A transformed answer keeps the caret's distance from the end of the text. An external replacement leaves the caret to the browser. Nothing is written to selection unless the control is focused, and types without a selection API (`email`) are skipped without error.

## Reset

A native reset restores `defaultValue` (the markup's `value`, or the `defaultValue` option). Uncontrolled: the committed string follows and `ui-value-change` fires with reason `reset` (not if the host cancelled the reset or nothing changed). Controlled: a `ui-value-request` with reason `reset` proposes the default; the control then converges to your answer.

The `defaultValue` option writes the control's `defaultValue` (the `value` attribute of an input, the text of a textarea), so a native reset restores to it. It is put back to the original on destroy, or when the option is omitted, if nothing else changed it.

## Validation, description and error

Validation is the form family's (see `form.md`). A text field inside a `ui-form`, or associated with a form through the `form` attribute, receives its server errors by `name`, its validation behaviour and reset clearing, joins the form's `invalid` token, and gets first-invalid focus after a blocked submission. `validate` is called with the committed string only; a refused proposal never reaches it.

State tokens on the root (`data-ui-state`): `disabled`, `readonly`, `invalid`, `empty`, `dirty`, `touched`, in that order. `empty` is `''` of the committed string (a placeholder, a space or `0` is not empty); `dirty` compares with the default; `touched` means an edit (even a refused one) and then a blur. There is no `required` token (use `:required`), and nothing writes `data-ui-activity` or `data-ui-result`.

`FormHandle.validation(name)` does not see a text field; call `field.validation()`.

## Commands and readouts

On the element and on the handle: `value` (the committed string), `composing`, `validation()`, `focus(options?)` (focuses the input), `propose(value)` and `refresh()`.

`propose(value)` runs the same protocol as a user edit with reason `command`: a request, acceptance or refusal, the DOM write, caret rules and, uncontrolled, a notification. It is ignored when the value equals the committed string, while composing, and when the control is disabled or read-only.

## Direct attachment

```js
import { attachTextField } from '@keel/design-system/behaviours/text-field';

const handle = attachTextField(document.getElementById('username-field'), {
  defaultValue: 'ada',
  validate: (value) => (value ? true : 'Required.'),
  onValueRequest: ({ value, reason }) => value.length <= 24,   // return false to refuse (uncontrolled only)
  onValueChange: ({ value }) => console.log(value),
});
handle.update({ defaultValue: 'ada', required: true });   // complete snapshot: validate and callbacks are gone
handle.propose('grace');
handle.refresh();
handle.destroy();                                         // idempotent; removing the element does not destroy it
```

A direct attachment calls the callbacks and dispatches no DOM event. A throwing callback is reported and never counts as a refusal. Switching between controlled and uncontrolled in `update()` throws `TypeError` and changes nothing (on the element the `options` assignment throws and the last accepted snapshot stays).

A direct root that is a `[data-ui-part="field"]` wrapper inside a `ui-form` works only if the text field attached first (it sets `data-ui-root="text-field"`, which `ui-form` then skips). If `ui-form` has already bound the wrapper, attachment throws; drop the marker or use the element.

## For families built on this one

- **search-field** composes `attachTextField` on its own root and adds the clear button, Escape and submit. Use `handle.propose('')` for the one empty-value request of a clear (it respects controlled refusal, disabled and read-only, and composition), `handle.composing` to defer while composing, and `handle.value` for the committed query. Set your own `data-ui-root` value after `attachTextField` returns (it writes `text-field` last; so should you).
- **number-field, colour-field, date-field** keep a text buffer that differs from their committed value, so they use `ui-input-request` for the buffer and are not expected to reuse this value channel. They attach the form family's `attachField` on their own `input` part. Note that `attachField` with `events: 'manual'` leaves the control's `invalid` and `focusout` unhandled; this family uses `events: 'native'` and registers its own listeners first so that its request resolves before the field observes the control.

## Limits

- Real IME evidence exists for Chromium (CDP) and, for plain `insertText`, Firefox; WebKit is covered by synthetic composition events only.
- Browser form restoration (history, bfcache) writes controls without events; a controlled field is re-synchronised at the next update, refresh or resolution.
- `required` follows the validation behaviour; a field-level `aria` override inside a native form that you also marked `required` yourself still has the browser enforce your attribute.
