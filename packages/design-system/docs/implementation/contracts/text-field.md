# TextField family contract

Status: **DRAFT, revision 1, not frozen.** Drafted by the `text-field` worker (attempt `text-field-1`) from the brief, the exact source slice, the conventions and the integrated `form` family, under decision D-021. The orchestrator reviews, amends, hashes and freezes it before any implementation starts. Anything marked **Proposal (P-n)**, **Source difference (SD-n)** or **Issue (TF-n)** is not approved until the orchestrator says so; the worker cannot approve its own omissions.

## 0. Decisions needed from the orchestrator

Each row says what I will do if the orchestrator answers "go with the recommendation". Detail is in the section named.

| ID | Question | Recommendation | Section |
| --- | --- | --- | --- |
| TF-01 | **Which request event carries the edited string?** The family note says `ui-input-request`; the brief says `ui-value-request carries the semantic proposed string`. Both names are already registered, so nothing needs registering either way. | `ui-value-request`. For a TextField the string *is* the committed value (it is what the form submits and what React Aria exposes as `value`/`onChange`). Reserve `ui-input-request` for families whose text is an edit buffer that differs from a committed value (number-field, date-field, colour-field, combobox query). Switching later is a one-word rename in sections 3.3 and 9. | 3.3, 5.2 |
| TF-02 | **How long may a controlled edit stay in the control while the host decides?** | The edit exists in the control only during the synchronous request dispatch and during an IME composition. When the dispatch returns the control is made equal to the accepted value (reverted unless the host accepted). A host that accepts *later* is supported but sees the refused text redrawn (late acceptance restores the caret, 5.4). Hosts that need faithful typing accept inside the request handler. This is the React controlled-input behaviour and the only rule that makes "DOM, accepted state and submitted value converge" (brief 005) deterministic. | 5.2 |
| TF-03 | **Does a committed-change notification exist?** | Yes, `ui-value-change` `{value, reason}`, **uncontrolled mode only** (after a request was not cancelled, and after a form reset changed the value). A controlled host owns acceptance and needs no notification. Never fired for `update()`. | 3.3 |
| TF-04 | **`defaultValue` writes a host-owned field.** The option writes the control's `defaultValue` (the `value` attribute of an input, the child text of a textarea), restored on destroy if unchanged, so native reset restores to it. | Approve. The alternative (initial-only, controller re-applies after each reset) races the browser's reset and cannot be tested without flicker. | 5.1, 5.3 |
| TF-05 | **`disabled`, `readOnly`, `required` as options that write the native attribute on the input part.** | Approve. `true` writes the attribute; `false` or omitted leaves the host's attribute alone; omission after a previous `true` restores. Hosts may equally author the native attribute directly: tokens follow the native state either way. | 3.1, 5.1 |
| TF-06 | **Supported input types.** | `text`, `search`, `url`, `tel`, `email`, `password` and `<textarea>`, judged by the normalised `control.type` (so an unknown `type="bogus"` is `text`). Every other type (number, date, colour, checkbox, file and so on) belongs to another family and makes attachment fail with a clear error. | 2.3 |
| TF-07 | **Dependant-facing surface** that search-field, number-field, colour-field and date-field will want: `handle.propose(value)` (runs the same request, commit, notification and caret protocol as a user edit, reason `command`) and `handle.composing`. | Approve as Proposal P-2. If rejected, dependants must synthesise `input` events, which cannot be done faithfully. | 3.2, 6.1 |
| TF-08 | **`attachField` and the root attribute.** `attachField` takes its own `lifetime(root, 'form-field')` and writes `data-ui-root="form-field"` on the same element that carries this family's `data-ui-root="text-field"`. | Accept the controller-side rule in 5.5 (write the family value again after `attachField`, rely on conditional restore). No form change needed. An optional improvement is a `FieldOptions.lifetime` so a consumer can share its lifetime; not required. | 5.5 |
| TF-09 | **No form change is required**, but two form behaviours constrain this design: `events: 'manual'` leaves the control's `invalid` and `focusout` unhandled, so this family uses `events: 'native'` and orders its own listeners first; and `ui-form` binds a wrapper that carries `data-ui-part="field"` unless it is a `ui-*` element or carries another `data-ui-root` first. | Confirm. | 2.4, 5.5 |
| TF-10 | **Engine facts used by the design** were measured in Chromium, Firefox and WebKit (Playwright 1.65.1 in this checkout) and are listed in 5.7. Notably an assignment of `control.value`, even of an equal string, clears the native `tooShort` flag, so the controller never writes an equal value. | Confirm that the suite may assert these. | 5.7 |
| TF-11 | **Real IME evidence is partial.** Chromium: real IME protocol through CDP. Firefox: native composition through `keyboard.insertText`. WebKit: synthetic composition events only (protocol evidence, not platform IME conformance). | Accept as the evidence boundary; the case titles say which is which. | 9 (003) |

Inputs checked: worktree `HEAD` is `b55c5776caece36f0464781425677bbd2a5e5b60`, branch `comp/text-field`. The SHA-256 values in the assignment match the files I read (section 1).

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `text-field`, TextField |
| Owned parts | `TextField` (the root, its `input` part which is a native `<input>` or `<textarea>`, and the optional `label`, `description` and `error` parts, which are the `form` family's parts) |
| Element tag | `ui-text-field` |
| Contract revision / hash | revision 1 / not hashed (`assignments-text-field.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/text-field.md`, sha256 `880c3b369cdac0fd60103c0a92cabb80be58bebe62244d38dd7e91868111dcb3` |
| Repository base commit | `b55c5776caece36f0464781425677bbd2a5e5b60` (branch `comp/text-field`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/text-field.json` (25 records, 404 field rows) |
| Dependencies | `form`: frozen contract revision 1 (`contracts/form.md`), consumer document `docs/components/form.md`, code `src/behaviours/form/` (`attachField`, the per-form context) and `src/elements/form.ts`. Implemented in commit `459fe30`, integrated and verified through `d55bf02`, all contained in the base commit. |
| Capabilities | K01 native input semantics, K07 controlled and uncontrolled value channel, K11 text buffer and commit policy (defined for string fields in 5.2), K12 naming, descriptions, validation (through `form`), K13 submission, reset, restoration, K29 state projection |
| Shared services used | `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`, `isInstanceRoot`), `machine.ts`, `scope.ts`, `events.ts` (`emit`), `field.ts` (`formOf`, `observeFormReset`, `disabledByForm`), `resources.ts` through the scopes, `elements/base.ts`; `behaviours/form` `attachField` |
| Implementation level | Level 1 native `<input>`/`<textarea>` with a label (no JavaScript); level 2 field composition (label, description, error, which is the `form` family's declarative composition); level 3 native enhancement for the value channel, request protocol, composition guard and field validation (`ui-text-field`, `attachTextField`). No level 4 or 5 variant. |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files, not inferred from declarations:

- [TextField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextField.tsx): the root is a `div` that provides label, input, description, `FieldError` and group contexts; the validation behaviour is `props.validationBehavior ?? FormContext.validationBehavior ?? 'native'`; root `data-disabled`, `data-invalid`, `data-readonly`, `data-required`; `placeholder` is not a root prop (it belongs to `Input`/`TextArea`).
- [useTextField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/textfield/useTextField.ts): `useControlledState(value, defaultValue || '', onChange)`; `onChange` is the DOM `input` event reading `target.value`; `required` is written natively only when the behaviour is `native` (otherwise `aria-required`); `aria-invalid` from the display validation; `type` and `pattern` only for `input`; reset through `useFormReset(ref, defaultValue ?? initialValue, setValue)`.
- [useFormReset.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/useFormReset.ts): the form `reset` event calls `onReset(initialValue)` unless the event was default-prevented; for a controlled field that is an `onChange` request.
- [Input.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Input.tsx) and [TextArea.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextArea.tsx): the native element plus hover and focus-ring render state.
- The validation model is the `form` family's (`useFormValidationState`, `useFormValidation`, `FieldError`), already mapped in `contracts/form.md` section 4.2.
- Audit sections: "TextField and its native parts", "Forms and validation", "Shared contracts" (value ownership, availability and validation, forms, composition) and "Parts outside the family navigation". Claim C13.

I read these files as text. I did not execute any downloaded code.

## 2. Public anatomy

### 2.1 What exists

| Public part | Representation | Selector or tag | Count |
| --- | --- | --- | --- |
| TextField (enhanced) | element `ui-text-field`, an instance root | `ui-text-field` | root |
| TextField (direct attachment) | any connected element that owns the parts below | `attachTextField(root)` | root |
| Input / TextArea | native `<input>` or `<textarea>` | `[data-ui-part="input"]` | exactly one |
| Label | native `<label for>` (or any element when not native) | `[data-ui-part="label"]` | zero or one |
| Description (`Text slot="description"`) | any text element | `[data-ui-part="description"]` | zero or one |
| FieldError | any text container | `[data-ui-part="error"]` | zero or one |

The label, description and error parts are exactly the `form` family's parts with the same markers and rules (`contracts/form.md` sections 2.2 to 4.4); this family neither redefines nor extends them. The element or direct root *is* the field wrapper that `form` would otherwise get from `[data-ui-part="field"]`, so a `ui-text-field` needs no `data-ui-part="field"` marker.

`placeholder` is a native attribute of the `input` part, never a root option. A static `Text` that is not a description or an error has no marker and no behaviour.

### 2.2 Enhanced markup and plain-JavaScript initialisation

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
import '@keel/design-system/elements/text-field';   // registers ui-text-field once

const field = document.querySelector('ui-text-field');

// Uncontrolled (the default). The element owns the committed string; a cancelled request reverts the edit.
field.addEventListener('ui-value-request', (event) => {
  if (event.detail.value.includes(' ')) event.preventDefault();   // refuse spaces
});
field.addEventListener('ui-value-change', (event) => console.log(event.detail.value));

// Controlled: any non-undefined `value` in the complete options snapshot. The host accepts by assigning the next snapshot.
field.options = { value: 'ada' };
field.addEventListener('ui-value-request', (event) => {
  field.options = { ...field.options, value: event.detail.value.toUpperCase() };   // accept (transformed); a synchronous update is the acceptance
});

field.options = { ...field.options, validate: (value) => (value.length >= 3 ? true : 'Use at least three characters.') };
field.value;          // the committed string (read-only)
field.validation();   // {isInvalid, validationErrors, validationDetails}
field.focus();        // focuses the input part
```

Direct attachment (no custom element):

```js
import { attachTextField } from '@keel/design-system/behaviours/text-field';

const handle = attachTextField(document.getElementById('username-field'), {
  defaultValue: 'ada',
  validate: (value) => (value ? true : 'Required.'),
  onValueRequest: ({ value, reason }) => value.length <= 24,   // return false to refuse (uncontrolled only)
  onValueChange: ({ value }) => console.log(value),
});
handle.update({ defaultValue: 'ada', required: true });   // complete snapshot: validate and callbacks above are gone
handle.propose('grace');                                  // a programmatic request, same protocol as an edit
handle.refresh();                                         // re-read parts and native state
handle.destroy();                                         // idempotent
```

Multiline is the same family: the `input` part is a `<textarea rows="4" data-ui-part="input">`.

Native-only use needs no module: a `<label>` plus `<input>` (level 1), with the description and error parts when wanted (level 2). Enhancement is opt-in per field.

Package `exports` entries (`./behaviours/text-field`, `./elements/text-field`) are added by the orchestrator at integration (conventions section 2). The behaviour module is importable without a DOM; the element module registers `ui-text-field`.

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| `attachTextField` on a disconnected root, or on a root that already has a `text-field` attachment | throws `Error` (shared lifetime rule) |
| zero or more than one owned `input` part | `attachTextField` throws; `ui-text-field` reports it with `reportError`, stays `data-ui-ready="false"`, and retries on any subtree mutation, `.options` assignment or attribute change (decision D-025) |
| the `input` part is not an `<input>` or `<textarea>` (for example a `<select>` or a `<div>`) | same handling |
| the `input` part is an `<input>` whose normalised `control.type` is not one of `text`, `search`, `url`, `tel`, `email`, `password` | same handling; the message names the type and says the other family owns it. An unknown `type="bogus"` normalises to `text` and is supported |
| more than one `label`, `description` or `error` part | `attachField` throws; same handling (here the field *is* the component, so it cannot stay "unmanaged" as it can inside `ui-form`) |
| parts inside a nested instance root (`[data-ui-root]` or any `ui-*`) | excluded from this instance's queries (shared boundary rule); an input only inside a nested root counts as missing |
| a control associated with a different form through `form="…"` | managed normally; its form context is the associated form's (`formOf`) |
| the `type` of the input changes between supported types after attach (for example `password` to `text`) | no reattach. `refresh()` runs (the `type` attribute is observed); state, touched and dirty survive |
| the `type` changes to an unsupported type after attach | structure identity changes: the controller is destroyed and attachment fails (reported once); switching back reattaches |
| replacing the `input` part element | structure identity changes: destroy (owned attributes restored on the old control) then attach on the new one. Controlled hosts get their accepted value written to the new control; uncontrolled takes the new control's value |
| replacing or removing the label, description or error part | `refresh()`: `attachField` rediscovers its parts, tokens and generated IDs of the old ones are removed |

The element's structure identity is `[inputPart, supportedType]`. `partsComplete()` is true when at least one owned `input` part exists, so a missing input waits (unready, no error) while a malformed one is reported by the failed attachment.

### 2.4 Composition with `ui-form`, and consumption by dependants

- A `ui-text-field` inside a `ui-form` is a nested instance root. `ui-form` does not bind it (form contract 2.1), and its field joins the form's per-form context itself (`formOf(control)`): server errors by the control's `name`, validation behaviour, reset clearing, the form-level `invalid` token and first-invalid focus all reach it, in either attachment order.
- **Do not wrap a `ui-text-field` in a `[data-ui-part="field"]` element**: that wrapper then has zero owned `input` parts and `ui-form` reports it as an unmanaged field.
- A direct attachment on a plain `[data-ui-part="field"]` wrapper inside a `ui-form` is supported only if the text field attaches first (it rewrites `data-ui-root` to `text-field`, which `ui-form` then skips). If `ui-form` has already bound the wrapper, `attachTextField` throws because `form-field` is attached. Remove the marker (or use the element). This is a documented limit (TF-09), not a defect.
- `FormHandle.validation(name)` looks only at fields `ui-form` bound itself, so it returns `null` for a text field. Use the text field's own `validation()`.
- Dependants: `search-field` builds on `attachTextField` (it adds the clear button, Escape and submit, and uses `propose` for an empty-value request, TF-07); `number-field`, `colour-field` and `date-field` own a text buffer that differs from their committed value, so they call `attachField` from the form family on their own `input` part and are not expected to reuse the value channel defined here.

## 3. API

### 3.1 Options

Options are camelCase. `update(options)` replaces the complete snapshot: omitted fields revert to their defaults. The control mode (controlled when `value !== undefined`) is fixed for an attachment.

```ts
import type { Controller } from '../../internal/controller';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type TextFieldReason = 'input' | 'composition' | 'reset' | 'command';

export interface TextFieldValueRequest {
  readonly value: string;                 // the proposed string
  readonly reason: TextFieldReason;
  readonly inputType?: string;            // from the native input event ('insertText', 'deleteByCut', 'historyUndo', …); 'insertCompositionText' for reason 'composition'; absent for 'reset' and 'command'
  readonly originalEvent?: Event;         // the native input, compositionend or form reset event; absent for 'command'
}
export interface TextFieldValueChange {
  readonly value: string;                 // the committed string
  readonly reason: TextFieldReason;
}

export interface TextFieldOptions {
  value?: string;                         // controlled when defined (the empty string is a controlled empty value)
  defaultValue?: string;                  // uncontrolled initial value and reset baseline
  disabled?: boolean;                     // true writes the native `disabled` attribute on the input part
  readOnly?: boolean;                     // true writes `readonly`
  required?: boolean;                     // true writes `required`
  invalid?: boolean;                      // controlled isInvalid (form FieldSettings.invalid); undefined is not controlled
  validate?: (value: string) => ValidateResult;     // synchronous; form field semantics
  validationBehavior?: ValidationBehavior;          // field override of the form's behaviour
  onValueRequest?: (request: TextFieldValueRequest) => boolean | void;   // direct attachment; the element replaces it with ui-value-request
  onValueChange?: (change: TextFieldValueChange) => void;                // direct attachment; the element replaces it with ui-value-change
}

export interface TextFieldHandle extends Controller<TextFieldOptions> {
  refresh: () => void;
  /** Propose a value exactly as if the user had produced it (reason 'command'). Ignored while composing, when disabled or read-only, or when equal to the committed string. */
  propose: (value: string) => void;
  /** Focus the input part. */
  focus: (options?: FocusOptions) => void;
  /** The committed string. */
  readonly value: string;
  /** True between compositionstart and its resolution. */
  readonly composing: boolean;
  /** The displayed validation (the form family's `FieldHandle.validation()`). */
  validation: () => ValidationResult;
}
export function attachTextField(root: HTMLElement, options?: TextFieldOptions): TextFieldHandle;
```

Types for `ValidateResult`, `ValidationBehavior` and `ValidationResult` are re-exported from `behaviours/text-field` so consumers need not import the form module. Invalid option types throw `TypeError` before anything changes (section 9, 109). Unknown keys are ignored.

The element exposes `options` (complete snapshot excluding `onValueRequest` and `onValueChange`), `value` (read-only), `composing` (read-only), `validation()`, `focus(options?)`, `propose(value)`, `refresh()` and these scalar attributes:

| Attribute | Option field | Type |
| --- | --- | --- |
| `default-value` | `defaultValue` | string |
| `disabled` | `disabled` | boolean (presence) |
| `readonly` | `readOnly` | boolean (presence) |
| `required` | `required` | boolean (presence) |
| `validation-behavior` | `validationBehavior` | enum `native` \| `aria` (absent or invalid means not set) |

There is **no `value` attribute** (SD-9 explains why): controlled `value`, `invalid`, `validate` and callbacks are property-only. `focus()` on the host overrides `HTMLElement.focus` and forwards to the input part.

### 3.2 Handle semantics

- `update(options)`: validates the complete snapshot (types, control-mode switch) synchronously and throws `TypeError` without changing state; otherwise it queues `OPTIONS`. Returns nothing. It emits no request and no notification.
- `refresh()`: re-reads parts and native state (section 6.3). Uncontrolled: a value assigned to the control from script is adopted silently as the committed string. Controlled: a script assignment is overwritten with the accepted value.
- `propose(value)` (P-2): sends `PROPOSE`; the machine runs the same request, acceptance, DOM write, caret and notification steps as an edit, with reason `command`.
- `destroy()`: idempotent. A destroyed handle cannot affect a later attachment on the same root.
- `value`: the accepted string (controlled: the last snapshot; uncontrolled: the last committed string). `composing`: the machine state.

### 3.3 Events

| Event | Dispatched on | Cancelable | Detail | When |
| --- | --- | --- | --- | --- |
| `ui-value-request` | the `ui-text-field` host (bubbles, composed) | yes | `TextFieldValueRequest` | once for each eligible user proposal whose string differs from the committed string: a native `input` event outside composition, one resolved composition, a form reset that changes a controlled value, or `propose()` |
| `ui-value-change` | the host (bubbles, composed) | no | `TextFieldValueChange` | uncontrolled mode only: after a request was not cancelled and the DOM write is done, or after a form reset changed the committed string. Never for `update()`, `refresh()` or option changes. Never in controlled mode |

Both names exist in `UI_EVENTS`. No new event name, state extension attribute or state token is needed.

Rules:

1. **One request per proposal.** The request is raised inside the control's own `input` listener, so the order for one keystroke is: `beforeinput` (native), the DOM edit, native `input` listeners registered on the control before the field attached, `ui-value-request`, (uncontrolled and not cancelled) `ui-value-change`, the field's own `input` listener (form validation), later `input` listeners on the control, then the native `input` event bubbles to the host and ancestors. A listener on the host or an ancestor therefore sees `ui-value-request`, then `ui-value-change`, then the bubbled native `input`.
2. **Cancellation.** In uncontrolled mode `preventDefault()` (element) or a callback returning `false` (direct) refuses: the control reverts to the committed string and nothing is notified. In controlled mode `preventDefault()` has no special effect: the control always ends equal to the accepted string, and the host accepts by assigning the next snapshot (section 5.2). A throwing callback is reported with `reportError` and never counts as a refusal.
3. **Native events are untouched.** `beforeinput`, `input`, `change`, `invalid`, `select`, `focus`, `blur`, composition, clipboard and key events keep their native names, order and counts. The family never re-dispatches them and never calls `preventDefault()` on any key, input or clipboard event (the `invalid` event is the form family's, 5.5). It never installs a `keydown` listener.
4. **Direct attachments dispatch no DOM `ui-*` event**; they call the callbacks.
5. `update()` never emits a request or a notification, including when it changes the accepted value.

### 3.4 Part attributes (host-authored, read by the form field)

Inherited from the form family unchanged: `data-ui-validation-behavior` on the root (`native` or `aria`) and `data-ui-content="host"` on the error part. Precedence for the effective behaviour: `options.validationBehavior` (attribute `validation-behavior`), then `data-ui-validation-behavior`, then the form's behaviour, then `native`.

## 4. API mapping

Source rows come from the slice. Disposition uses the contract-compilation vocabulary. Members that exist only to be spread onto a DOM element are grouped into enumerated native groups; every behavioural member has its own row.

### 4.1 `TextField`, `TextFieldProps`, `TextFieldContext`

| Source member | Source behaviour and default | Class | Keel surface | Type, default, update semantics, owner | Req | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `TextField` | root `div` coordinating label, input, description, error | behaviour | `ui-text-field` or `attachTextField` | host owns markup; controller owns what 5.1 lists | 009 | implement |
| `TextFieldContext` | slotted context for ancestors | framework-integration | none; composition is by DOM nesting and the per-form context | n/a | n/a | framework-only |
| `value` | controlled string | behaviour | `options.value` | `string \| undefined`, default `undefined` (uncontrolled). Property only. Mode fixed per attachment. Applied by writing the control only when it differs | 005, 011 | implement (SD-9: no attribute) |
| `defaultValue` | uncontrolled initial; `useFormReset` target | behaviour | `options.defaultValue`, attribute `default-value` | `string \| undefined`. Written to `control.defaultValue` (TF-04); omitted means the host's own `value` attribute or text | 104 | implement |
| `onChange` | `(value: string) => void` after each DOM `input` | behaviour | `ui-value-request` (cancelable) / `onValueRequest`; `ui-value-change` / `onValueChange` for accepted uncontrolled changes | detail 3.1 | 002, 005, 011, 105 | implement (SD-1: request/acceptance protocol, not a plain callback) |
| `isDisabled` | `disabled` on the input | behaviour | `options.disabled`, attribute `disabled`; or native `disabled` on the input | `boolean \| undefined`; `true` writes `disabled` (TF-05) | 001, 103 | implement |
| `isReadOnly` | `readOnly` on the input | behaviour | `options.readOnly`, attribute `readonly`; or native `readonly` | same | 001, 103 | implement |
| `isRequired` | `required` natively only in native behaviour, else `aria-required` | behaviour | `options.required`, attribute `required`; or native `required` | `true` writes native `required` in both behaviours | 001, 004, 103 | implement (SD-5) |
| `isInvalid` | controlled invalid | behaviour | `options.invalid` | passed to the form field as `FieldSettings.invalid` (form 4.2) | 004, 007 | implement |
| `validate` | `(value) => ValidationError \| true \| null \| undefined` | behaviour | `options.validate` | passed to the form field; synchronous; result forms per form 4.2 | 004 | implement (async: form D-6) |
| `validationBehavior` | `native` \| `aria`, default from `Form` else `native` | behaviour | `options.validationBehavior`, attribute `validation-behavior` | passed to the field as the field override | 004 | implement |
| `type` | `search`, `text`, `tel`, `url`, `email`, `password` or any string (input only) | native-platform | native `type` on the input part | host-owned, never written. Supported set in 2.3 | 101, 102 | native equivalent (SD-6 restricts the set) |
| `inputMode`, `enterKeyHint`, `autoComplete`, `autoCorrect`, `spellCheck` | native attributes | native-platform | the same-named native attributes on the input part | host-owned, never written | 102 | native attribute group |
| `minLength`, `maxLength`, `pattern` | constraints | native-platform | native `minlength`, `maxlength`, `pattern` on the input part | host-owned; they drive native validity read by the form field. `pattern` only on `input` | 004, 102 | native attribute group |
| `name`, `form` | submission | native-platform | native `name`, `form` on the input part | host-owned; `name` keys server errors | 008 | native equivalent |
| `autoFocus` | focus on mount | native-platform | native `autofocus` on the input part | host-owned | 102 | native equivalent |
| `excludeFromTabOrder` | skip in sequential focus | native-platform | native `tabindex="-1"` on the input part | host-owned | 102 | native equivalent |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-errormessage`, `aria-controls`, `aria-autocomplete`, `aria-activedescendant`, `aria-haspopup` | ARIA | native-platform | the same attributes on the input part | host-owned. The controller merges and removes only its own tokens in `aria-labelledby` and `aria-describedby` (form 5.1). It never writes `aria-errormessage` (SD-7) | 004, 102 | native attribute group |
| `id`, `dir`, `lang`, `hidden`, `inert`, `translate` | global attributes | native-platform | the same attributes on the root (or the input where they matter) | host-owned, never written | 102 | native attribute group |
| `onFocus`, `onBlur`, `onFocusChange` | focus callbacks | native-platform | native `focus`/`blur`/`focusin`/`focusout` on the input; `:focus` and `:focus-visible` | untouched; no event added. `onFocusChange(boolean)` has no counterpart (SD-3) | 115 | native equivalent |
| `onKeyDown`, `onKeyUp` | key callbacks with `continuePropagation` | native-platform | native `keydown`/`keyup` | untouched. `continuePropagation` has no counterpart (SD-3). The family handles no key | 115 | native equivalent |
| `onCopy`, `onCut`, `onPaste`, `onBeforeInput`, `onInput`, `onSelect`, `onCompositionStart`, `onCompositionUpdate`, `onCompositionEnd` | forwarded DOM handlers | native-platform | the native events on the input part | untouched; the family adds its own listeners beside them and never cancels or re-dispatches them | 002, 003 | native equivalent |
| `slot`, `className`, `style`, `render`, `children`, `suppressHydrationWarning` | React composition and styling | framework-integration / appearance | none | none | n/a | framework-only / appearance deferred |
| 64 handler props typed on `HTMLDivElement` (`onClick` … `onTransitionStartCapture`) | React DOM handlers | framework-integration | native listeners on the root | none | n/a | framework-only |

### 4.2 `AriaTextFieldProps`, `TextFieldProps` (react-aria), `FocusableOptions`, `FocusableProps`

Members not already in 4.1:

| Source member | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- |
| `label` | host-rendering | the `label` part (native `<label for>`) | 009 | native equivalent (form 4.4) |
| `description` | host-rendering | the `description` part | 004 | native equivalent (form 4.4) |
| `errorMessage` (node or function of `ValidationResult`) | host-rendering | the `error` part: auto text, or `data-ui-content="host"` rendered through the form's `ui-view-change` | 004, 111 | implemented by the form family |
| `placeholder` | native-platform | native `placeholder` on the input part | 006 | native equivalent |
| `validationState` / `ValidationState` | compatibility | none | n/a | not adopted (deprecated alias of `isInvalid`; form D-1) |
| `isDisabled` (`FocusableOptions`), `FocusableOptions`, `FocusableProps`, `FocusableElement`, `KeyboardEvent`, `Key`, `Node` | framework-integration | hook-level and platform types, no counterpart | n/a | framework-only / not applicable (collection types) |
| `inputElementType`, `autoCapitalize` (`AriaTextFieldOptions`, hook only) | native-platform | the input part's element type; native `autocapitalize` | 102 | native equivalent |

### 4.3 `TextFieldRenderProps`, `ValidationResult`

| Source member | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- |
| `isDisabled` (`data-disabled`) | behaviour | token `disabled` on the root, from the control's `:disabled` (own attribute, fieldset, first legend) | 001, 103 | implement through the field |
| `isInvalid` (`data-invalid`) | behaviour | token `invalid` on the root and `aria-invalid="true"` on the input, from the **displayed** validation | 004, 007 | implement through the field |
| `isReadOnly` (`data-readonly`) | behaviour | token `readonly`, from `control.readOnly` | 001 | implement through the field |
| `isRequired` (`data-required`) | native-platform | native `:required` on the input; **no token** (the shared vocabulary has none, form 4.5) | 001 | native equivalent (SD-8) |
| `ValidationResult` `{isInvalid, validationErrors, validationDetails}` | behaviour | the form family's `ValidationResult`, from `validation()` | 004 | implement through the field |
| Keel additions: tokens `empty`, `dirty`, `touched` | behaviour | the form family's definitions (form A-5), unchanged | 006, 007 | implement through the field |

### 4.4 Keel additions with no source member

| Keel surface | Purpose |
| --- | --- |
| `propose(value)`, `composing` | dependants (TF-07, P-2) |
| `ui-value-change` | accepted-change notification for uncontrolled hosts (TF-03) |
| `focus()`, `value`, `validation()` | readouts and the one focus command (React `ref` capability) |
| reason `command`, reason `composition`, `inputType` | request detail fields |

### 4.5 Value channels and form contract

One value channel: the string.

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| String value of the `input` part | `options.value` (not `undefined`; `''` is a controlled empty value; `null` and non-strings throw `TypeError`) | `options.defaultValue`, else the host's `value` attribute or text, else `''`. The initial committed string of an uncontrolled field is whatever the control shows at attach | `ui-value-request` / `onValueRequest`, reasons `input`, `composition`, `reset`, `command`; one per proposal | controlled: the host assigns the next snapshot; uncontrolled: the request was not cancelled. Committed-change notice `ui-value-change` (uncontrolled only) | native reset restores `control.defaultValue`; then 6.1 `RESET`: uncontrolled adopts it and notifies (reason `reset`); controlled raises a request (reason `reset`, value `defaultValue`) and converges to the host's answer | the control's own `name`/`value` through `FormData(form, submitter)`. This family writes nothing to `FormData` and adds no hidden input or `ElementInternals` value |

Exact `FormData` for the fixtures in section 9: an empty input contributes `[name, ""]`; a disabled control is absent; a read-only control is present; a control with no `name` is absent; a `<textarea>` contributes its API value with LF newlines (all three engines, 5.7; the submission encoding applies its own newline normalisation, which these cases do not assert); `dirname="q.dir"` adds `[q.dir, "ltr"|"rtl"]` natively; a control associated by the `form` attribute from outside the form is present in association order; the submitter's `name`/`value` come last. In controlled mode the submitted string equals the accepted string except while a composition is in progress (the control then shows the composition text).

## 5. DOM ownership and semantics

### 5.1 Ownership table

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| `ui-text-field` host / direct root | children, `id`, `class`, `dir`, `lang`, `hidden`, `inert`, `default-value`/`disabled`/`readonly`/`required`/`validation-behavior` attributes, `data-ui-validation-behavior` | `data-ui-ready` (element, shared base), `data-ui-root="text-field"` (see 5.5), `data-ui-state` tokens (written by the field) | n/a | `data-ui-root` and `data-ui-state` restored to original presence or value only if they still equal the last write |
| Input / TextArea | `name`, `type`, `value` attribute and text, `placeholder`, `form`, `id`, `tabindex`, `autofocus`, `autocomplete`, `autocorrect`, `spellcheck`, `inputmode`, `enterkeyhint`, `minlength`, `maxlength`, `pattern`, `rows`, `cols`, `wrap`, `dirname`, every `aria-*` other than the two below, listeners | the **string value** (property, only when it differs from the accepted string), **`defaultValue`** only when `options.defaultValue` is defined, **`disabled`**, **`readonly`**, **`required`** only while the matching option is `true`, `aria-invalid`, owned tokens of `aria-describedby` and `aria-labelledby`, custom validity (the field), the selection (only to restore it, 5.4) | value, editing, caret, selection, undo history, IME, events, validity flags, focus, form association, submission | value property: never restored (the control keeps the last accepted string). `defaultValue`: restored to the host's original if it still equals the last write. Attributes: restored to original presence and value if unchanged since the last write; a later host write survives. Custom validity cleared if this family's field last wrote a non-empty message |
| Label, description, error | as in form 5 | as in form 5: generated `id` (prefix `ui-form-`, the field's), `hidden`, auto-mode text of the error part | label activation focuses the control | as in form 5 |
| Heading, Header, Keyboard and other `Text` | everything | nothing | n/a | n/a |

State roles, names and focus: the input keeps native focus, tab order, editing, selection and undo. This family adds no `tabindex`, no focus trap, no roving focus, no pointer handling and no key handling. Focus moves only for the form field's first-invalid focus after a blocked native submission and for `focus()`. The accessible name is the native label (or `aria-labelledby` for a non-native label, form 5.1); the accessible description is the description part plus the error part while an error is displayed.

Owned functional style properties: **none** (section 8).

### 5.2 Value ownership, the edit buffer and K11

K11 for string fields, as defined here:

- **The edit buffer is the native control.** There is no JavaScript copy of the text being edited and no per-key string implementation. The control holds an *unaccepted* string only (a) while a request is being dispatched (a synchronous window inside the native `input` event) and (b) during an IME composition. At every other time the control's value equals the accepted string. That invariant is what makes duplicates impossible: a proposal exists only when `control.value !== accepted`.
- **The commit point is every accepted request**, not blur or Enter. The native `change` event is the DOM's own commit and is consumed only by the form field (display commit and server-error clearing). It produces no request.
- **Accepted** means: controlled, the committed string is the latest `options.value`; uncontrolled, it is the string of the last request that was not cancelled (or the adopted post-reset or post-`refresh` string).
- **Controlled flow (TF-02).** A user edit arrives, the control already holds the proposed string, the machine raises `ui-value-request`, and the dispatch returns. A host that assigned `options` with a new `value` inside the handler has queued an `OPTIONS` event, which the machine processes *before* resolving the request. Resolution then makes the control equal to the accepted string: no write when the host accepted exactly the proposal, a write when it refused or transformed it. A host that does nothing, calls `preventDefault()`, or assigns the old value all end in a revert. Nothing optimistic is committed and no timeout transfers ownership.
- **Late acceptance.** If the host assigns the proposed string after the dispatch returned, the control was already reverted; the later write restores the string and the caret recorded for that proposal (5.4). A later user edit invalidates the recorded proposal.
- **Uncontrolled flow.** The control is the store. A cancelled request reverts it to the committed string; an uncancelled one commits and notifies once.
- **Writes only on difference.** The controller assigns `control.value` only when it differs from the target, because any assignment, even of an equal string, clears the native `tooShort` flag and moves nothing else (5.7). So an accepted controlled keystroke performs no write at all, which also keeps native undo history for that edit.
- **Partial native edits are never reformatted.** While composing, nothing is written to the control and no request is raised. A host update arriving then is recorded as accepted and written when the composition resolves.
- **Request on resolution, not on partial text.** The final composition text produces exactly one request (reason `composition`).
- **Programmatic assignments by the host** (`control.value = …` from script) are not user edits. Uncontrolled: `refresh()` adopts the string silently. Controlled: the next sync (any `update`, `refresh` or resolution) overwrites it with the accepted string. Do not write the control inside a request handler; use `update`.

### 5.3 Owned native writes

`disabled`, `readOnly` and `required` write the native attribute on the input part through `life.attr` while the option is `true`, and restore it (conditionally, only if it still equals the last write) when the option becomes `false` or omitted or on destroy. A host-authored attribute is therefore never removed by an omitted or `false` option. `defaultValue` writes `control.defaultValue` (the `value` attribute for an input, the child text for a textarea) when the option is defined, remembers the host's original, and restores it when the option is omitted or on destroy if it still equals the last write. While composing, the `defaultValue` write waits for the composition to resolve.

### 5.4 Caret and selection

Selection is read and written only for the controls that support it (`text`, `search`, `url`, `tel`, `password`, `<textarea>`). `email` has no selection API: `selectionStart` is `null` and `setSelectionRange` throws `InvalidStateError` in all three engines (5.7), so selection handling is skipped there without error. Selection is written only when the control is the document's active element.

| Situation | Caret after the control is reconciled |
| --- | --- |
| a refused or unaccepted edit reverted to the accepted string | the selection captured at `beforeinput` (pre-edit start, end, direction); if no `beforeinput` was seen (autofill, `fill()` in some engines) the native default (end of text) |
| the host accepted a *different* string (a transform) | the same distance from the end of text as the proposal's caret, clamped to the new length |
| the host accepted the proposal later (late acceptance) | the selection recorded at request time, if no later user input happened |
| the host replaced the value externally with no pending proposal | native behaviour (end of text); no selection write |
| the control is not focused | no selection write, and focus never moves |

### 5.5 The field, form context and the root attribute

The family attaches the form family's `attachField` to its own root with `events: 'native'` and a source:

```ts
source: { value: () => accepted, baseline: () => control.defaultValue }
```

so `empty`, `dirty`, `touched`, `validate` input and the displayed validation follow the **accepted** string, never an unaccepted proposal (`validate` is never called with a refused string). Ordering rules that make this correct (and that the implementation must keep):

1. The family registers its own `beforeinput`, `input`, `compositionstart`, `compositionend` and `focusout` listeners on the control, and its own `reset` observation on the form, **before** calling `attachField`. Its `input` listener therefore resolves the request before the field's `input` listener observes the control, and its post-reset task runs before the field's.
2. For the cases where no native `input` event follows an accepted change (a composition that ends without a trailing input event, `propose()`), the machine emits a `fieldEdited` effect that calls `field.edited()`; host-driven changes call `field.refresh()`. After a reset the machine always also calls `field.refresh()`, so correctness does not depend on task order.
3. `events: 'manual'` is not used: it leaves the control's `invalid` and `focusout` unhandled and cannot be combined with native-mode first-invalid focus.
4. `lifetime(root, 'text-field')` and `attachField`'s `lifetime(root, 'form-field')` both write `data-ui-root` on the root. After `attachField` returns, the family writes `data-ui-root="text-field"` again through `life.attr`. Conditional restoration then works in either destroy order, and `ui-form` (which only keeps wrappers whose `data-ui-root` is `form-field`) skips the root.
5. The field's generated IDs use the prefix `ui-form-` (form A-4), not `ui-text-field-`; they are removed on destroy.

### 5.6 Everything the controller never does

It never installs a `keydown`, `keyup`, `paste`, `cut`, `copy` or `beforeinput` canceller; never calls `preventDefault()` on a native event except the form field's `invalid` handling in native mode (form 4.2); never replaces, clones, wraps or reorders host nodes; never writes `title`, `aria-errormessage`, `tabindex` or `autofocus`; never writes a style; never submits or resets the form.

### 5.7 Engine facts measured for this draft

Measured with Playwright 1.65.1 engines in this checkout using throwaway probes (not in the repository). They justify the rules above and are re-asserted in the matrix (each case asserts every engine and records differences in a comment).

| ID | Fact | Chromium | Firefox | WebKit |
| --- | --- | --- | --- | --- |
| F-1 | After a user edit is reverted by assigning the previous string inside the `input` handler, blur fires **no** `change` event; an unreverted edit fires it | yes | yes | yes |
| F-2 | `<input type="email">`: `selectionStart` is `null` and `setSelectionRange` throws `InvalidStateError` | yes | yes | yes |
| F-3 | A typed Enter in a `<textarea>` gives `\n` in `.value` and in `new FormData(form).get(name)` | yes | yes | yes |
| F-4 | Assigning an equal string leaves the caret; assigning a different string moves it to the end | yes | yes | yes |
| F-5 | Assigning `.value`, even an equal string, clears `validity.tooShort` after a user edit; `setCustomValidity('')` does not | yes | yes | yes |
| F-6 | `required` plus `readonly` is barred from constraint validation (`willValidate` false, no `valueMissing`); a programmatic value above `maxlength` is not `tooLong` | yes | yes | yes |
| F-7 | Composition event order with real composition: Chromium (CDP `Input.imeSetComposition` then `insertText`): `compositionstart`, then for each update `compositionupdate`, `beforeinput` and `input` with `isComposing: true`, `inputType: insertCompositionText`, and finally `compositionend` after the last `input`, with the control already holding the final text. Firefox (`keyboard.insertText`, which composes natively): `compositionstart`, `compositionupdate`, `beforeinput` (`isComposing: true`), **`compositionend`, then `input`** (`isComposing: false`, `insertCompositionText`), the control holding the final text already at `compositionend`. WebKit (`keyboard.insertText`): plain `beforeinput`/`input` `insertText`, no composition events | order A | order B | no real composition available |
| F-8 | `beforeinput` fires before the DOM edit with the pre-edit value and selection for typing in all three engines | yes | yes | yes |

The two composition orders (A: `compositionend` last; B: `compositionend` then a trailing non-composing `input`) are exactly why a proposal exists only when the control's string differs from the accepted string: whichever order the engine uses, the second observation sees an equal string and is ignored.

## 6. State machines

Two independent flat owners exist per attachment, plus the element lifecycle. They never share state.

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per `ui-text-field` | until garbage collected; not counted |
| text field (this family) | `text-field` | one per `attachTextField` | attach to destroy |
| field validation | `field` (form family, unchanged) | one per attachment (through `attachField`) | attach to destroy or the end of the form's context |

The text-field owner drives the field owner only through the field's public handle (`refresh()`, `edited()`, `update()`), and the field reads this owner only through `source.value()`.

### 6.1 Owner `text-field`

States: `resting`, `composing`, `proposing`, `detached`.

- `resting`: the control equals the accepted string; no composition; no request in flight.
- `composing`: an IME composition is in progress (an observed editing condition). Nothing is written to the control or the field's source.
- `proposing`: a request is being dispatched. This state exists only inside one synchronous step; every reentrant host call queues behind it.
- `detached`: terminal.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated complete snapshot |
| `controlled` | fixed at `START`; `options.value !== undefined` |
| `accepted` | the committed string |
| `hostDefault` | the control's `defaultValue` before this family's first owned write (captured at attach); with `options.defaultValue` it determines `baseline = options.defaultValue ?? hostDefault` |
| `pre` | `{value, selection}` captured at the latest `beforeinput` while `resting` (only valid when `value === accepted`) |
| `proposal` | `{id, value, reason, inputType, event, selection, pre}` while `proposing` |
| `late` | the most recent unaccepted proposal `{value, selection}` (controlled only), cleared by the next input, command or any host snapshot that is not a late acceptance |
| `nextId` | request generation; an effect result is honoured only if its `id` equals `proposal.id` |
| `deferred` | a host value change arrived while composing; sync after resolution |

Effects: `request {proposal}` (dispatch the cancelable request; report `REQUESTED {id, cancelled}`), `sync {plan}` (write the control to `accepted` only if it differs; apply the selection plan when focused and supported), `notifyChange {value, reason}`, `fieldEdited`, `fieldRefresh`, `fieldUpdate` (complete field settings), `rebindForm` (re-resolve `formOf(control)` for the reset observation), `release`.

Projection (the `commit` hook, once per accepted step, before that step's effects): writes the owned attributes and `defaultValue` from `options` (5.3; the value-bearing write skipped while `composing`). It reads no DOM beyond current attribute values.

Pure guards use only the event payload and context: listeners read the control's value, selection, `isComposing` and `inputType` and report them in the event.

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| resting (initial, before `START`) | `START {options, dom, hostDefault}` | options valid | resting | `controlled := options.value !== undefined`; `accepted := controlled ? options.value : dom`; `hostDefault` | `sync` when controlled and `dom !== accepted` (no plan) | accepted |
| resting | `OPTIONS {options}` | control mode differs | resting | none | none | rejected (control mode cannot change); `update()` has already thrown `TypeError` before sending |
| resting | `OPTIONS` | identical object | resting | none | none | ignored (no change) |
| resting | `OPTIONS` | controlled | resting | `options`; `accepted := options.value`; `late` cleared unless `options.value === late.value` | `sync {plan: late acceptance or none}`, `fieldUpdate`, `fieldRefresh` | accepted |
| resting | `OPTIONS` | uncontrolled and baseline changed and `accepted` equalled the previous baseline | resting | `options`; `accepted := baseline` | `sync`, `fieldUpdate`, `fieldRefresh` | accepted (an untouched field follows its new default) |
| resting | `OPTIONS` | uncontrolled otherwise | resting | `options` | `fieldUpdate`, `fieldRefresh` | accepted |
| composing | `OPTIONS` | valid | composing | `options`; controlled: `accepted := options.value`, `deferred := true` | `fieldUpdate`, `fieldRefresh` (no value write) | accepted |
| proposing | `OPTIONS` | valid (a host update made inside the request handler) | proposing | `options`; controlled: `accepted := options.value` | `fieldUpdate` | accepted (resolved by `REQUESTED`) |
| resting | `BEFORE_INPUT {value, selection}` | `value === accepted` | resting | `pre := {value, selection}` | none | accepted |
| resting | `BEFORE_INPUT` | `value !== accepted` | resting | `pre := null` | none | ignored (not in sync) |
| composing, proposing | `BEFORE_INPUT` | none | same | none | none | ignored |
| resting | `INPUT {value, selection, composing, inputType, event}` | `composing` is true | composing | `pre := null` | none | accepted (a composition whose start was missed) |
| resting | `INPUT` | `value === accepted` | resting | none | none | ignored (no change: a trailing input after a resolved composition, or an engine duplicate) |
| resting | `INPUT` | `value !== accepted` | proposing | `proposal := {id: nextId + 1, reason: 'input', …}`, `nextId + 1`, `late := null` | `request` | accepted |
| composing | `INPUT` | none | composing | none | none | ignored (composing) |
| proposing | `INPUT` | none | proposing | none | none | ignored (request in flight) |
| resting | `COMPOSITION_START` | none | composing | `pre := null` | none | accepted |
| composing, proposing | `COMPOSITION_START` | none | same | none | none | ignored |
| composing | `COMPOSITION_END {value, selection, event, forced}` | `value === accepted` | resting | `deferred := false` | `sync` when `deferred` | accepted |
| composing | `COMPOSITION_END` | `value !== accepted` | proposing | `proposal := {reason: 'composition', inputType: 'insertCompositionText', …}`, `nextId + 1`, `late := null`, `deferred := false` | `request` | accepted (`forced` marks a composition resolved by blur when the engine sent no `compositionend`) |
| resting | `COMPOSITION_END` | `value === accepted` | resting | none | none | ignored (already resolved: a late or duplicate end) |
| resting | `COMPOSITION_END` | `value !== accepted` | proposing | as above | `request` | accepted (Firefox order B resolved by `input` first is covered by the previous row) |
| proposing | `REQUESTED {id, cancelled}` | `id !== proposal.id` | proposing | none | none | ignored (stale) |
| proposing | `REQUESTED` | controlled | resting | `late := accepted !== proposal.value ? {value: proposal.value, selection: proposal.selection} : null`; `proposal := null` | `sync {plan: reverted → pre selection; transformed → suffix distance; accepted → none}`, `fieldEdited` when the reason is `composition` or `command` | accepted |
| proposing | `REQUESTED` | uncontrolled and `cancelled` | resting | `proposal := null` | `sync {plan: pre selection}` | accepted (refused; control reverted, nothing notified) |
| proposing | `REQUESTED` | uncontrolled and not `cancelled` | resting | `accepted := proposal.value`; `proposal := null` | `sync` (a no-op for typing, a write for `command`), `notifyChange`, `fieldEdited` when the reason is `composition` or `command` | accepted |
| resting | `REFRESH {dom}` | controlled | resting | none | `sync`, `rebindForm`, `fieldRefresh` | accepted (a script assignment is overwritten) |
| resting | `REFRESH {dom}` | uncontrolled | resting | `accepted := dom` | `rebindForm`, `fieldRefresh` | accepted (a script assignment is adopted silently; no request, no notification) |
| composing, proposing | `REFRESH` | none | same | none | `fieldRefresh` | accepted (no value handling until resolved) |
| resting | `RESET {value, cancelled, event}` | `cancelled` | resting | none | none | ignored (the host cancelled the reset; nothing was restored) |
| resting | `RESET` | `value === accepted` | resting | none | `fieldRefresh` | ignored (nothing changed) |
| resting | `RESET` | uncontrolled and `value !== accepted` | resting | `accepted := value` | `notifyChange {reason: 'reset'}`, `fieldRefresh` | accepted |
| resting | `RESET` | controlled and `value !== accepted` | proposing | `proposal := {reason: 'reset', value, event, pre: null}`, `late := null` | `request` | accepted (resolved by `REQUESTED`: the control returns to the host's answer) |
| composing, proposing | `RESET` | none | same | none | none | ignored |
| resting | `PROPOSE {value, editable}` | `!editable` or `value === accepted` | resting | none | none | ignored (not editable, or no change) |
| resting | `PROPOSE` | otherwise | proposing | `proposal := {reason: 'command', value, pre: null}`, `late := null` | `request` | accepted |
| composing, proposing | `PROPOSE` | none | same | none | none | ignored |
| resting, composing, proposing | `DESTROY` | none | detached | none | `release` (restore owned writes, destroy the field, stop the owner, destroy the lifetime) | accepted |
| detached | any | none | detached | none | none | ignored (destroyed; the runtime counts late callbacks) |

Effect ordering and reentrancy:

1. A native `input` event runs the family's listener, which reads value, selection, `isComposing` and `inputType`, and sends `INPUT`. The transition accepts it and returns `request`. The effect dispatches the request synchronously, calls the host, then sends `REQUESTED {id, cancelled}`.
2. Host calls made inside the handler (`update`, `refresh`, `propose`, `destroy`) enqueue behind the current step, so they are processed **before** `REQUESTED`. That is how "a synchronous host update invalidates an obsolete pending commit" is implemented: `OPTIONS` updates `accepted` first and the resolution then compares the proposal with the final accepted string.
3. `sync` always runs before `notifyChange`, so a `ui-value-change` listener reads the committed string from the control. `fieldEdited` and `fieldRefresh` run last.
4. An asynchronous completion (the reset task) carries nothing but the observation and is dropped when the owner has stopped. Nothing else is asynchronous: no timer, frame or observer is owned by this machine.
5. A host `update()` whose snapshot is refused (control-mode switch, wrong type) throws synchronously from `update`, before any send; the element base then restores the last accepted snapshot (decision D-038).

### 6.2 Field owner (reused unchanged)

`field` is the form family's machine (`contracts/form.md` 6.2). This family supplies `source`, `events: 'native'` and the settings `validate`, `invalid`, `validationBehavior`. The form family's rows for `EDITED`, `COMMITTED`, `INVALID`, `BLURRED`, `RESET`, `FORM_CONFIG`, `REFRESH`, `OPTIONS`, `ACK` and `DESTROY` apply as written.

### 6.3 Lifecycle table

| Situation | Behaviour |
| --- | --- |
| initial attach | (1) validate options; (2) `lifetime(root, 'text-field')`; (3) discover and validate the `input` part (2.3); (4) read `hostDefault` and apply owned writes (5.3); (5) register the family's control listeners and the form `reset` observation (5.5 rule 1); (6) read the control's value and send `START`; (7) `attachField(root, …)` (a failure destroys the lifetime and rethrows); (8) rewrite `data-ui-root`. Controlled: the accepted string is written to the control before the field's first observation. No request is raised at attach |
| complete options replacement | `update()` validates synchronously, then `OPTIONS` (6.1). Omitted fields revert to defaults; owned attributes and `defaultValue` restore; `validate`, `invalid`, `validationBehavior` and callbacks disappear; the field is updated and re-observes |
| `refresh()` | `REFRESH` (6.1); the field rediscovers label, description and error parts; a replaced `input` part is not a refresh: the element's structure identity changes and the controller reattaches |
| mutation of a watched attribute or subtree | the base schedules `refresh` (watched extras: `required`, `pattern`, `minlength`, `maxlength`, `type`, `readonly`, `form`, `data-ui-validation-behavior`, `data-ui-content`; the base adds `id`, `disabled`, `data-ui-part`, `for`, `name`, …). `aria-*`, `hidden` and the controller's own writes are not observed |
| disconnect | the element lifecycle destroys the handle: owned writes restore, listeners and the pending reset task release, the field is destroyed. A pending late acceptance or composition is dropped. The control keeps whatever string it holds (the retained control element keeps its own dirty value, so an uncontrolled field is unchanged on reconnect) |
| reconnect | a new attachment: new owners and generation; `hostDefault` is read again; uncontrolled starts from the control's string; controlled writes the options' value. Nothing from the previous attachment (`late`, `pre`, composition) survives. `preserve()` is not overridden |
| adoption into another document | `disconnectedCallback`, then `connectedCallback` in the new document; old-document resources are released before new ones are acquired |
| idempotent `destroy()` | a second call has no effect; an old handle cannot mutate a later attachment on the same root |
| `update` with a control-mode switch | rejected (6.1); `TypeError` for a direct handle; the element restores its last accepted snapshot and the assignment throws |

### 6.4 Native observations (what is read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| `control.value` | the family's listeners and `sync` | the proposal, the equality that decides whether any write happens |
| `selectionStart/End/Direction`, `document.activeElement` | `beforeinput`, `input`, `compositionend`, `sync` | caret rules (5.4) |
| `event.isComposing`, `event.inputType`, `compositionstart`/`compositionend` | listeners | the composition condition, the request detail |
| `control.defaultValue`, `form.reset` event and its `defaultPrevented` | the reset observation (next task) | reset policy |
| `control.disabled`/`readOnly`/`validity`, `:disabled`, `label.control` | the form field | tokens, validation, relationships |

### 6.5 Resources

One attachment (`text-field`) plus the field's (`form-field`); five listeners on the control (`beforeinput`, `input`, `compositionstart`, `compositionend`, `focusout`) and one `reset` listener on the form, all through the lifetime or a child scope; one task while a reset sample is pending (the shared `scope.task`); one machine owner. No timer, frame, observer, capture or operation is owned. All are released on destroy; the suite's `expectReleased` is the check.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic/native counterpart |
| --- | --- | --- | --- | --- |
| `ui-text-field` | `data-ui-ready="true\|false"` | attached and reconciled, or waiting/failed | element lifecycle machine | none |
| root (host or direct root) | `data-ui-root="text-field"` | instance boundary | the lifetime | none |
| root | `data-ui-state`, tokens in canonical order from `disabled readonly invalid empty dirty touched` | the form family's definitions, unchanged: `disabled` (control `:disabled`), `readonly` (`control.readOnly`), `invalid` (the **displayed** validation), `empty` (the **accepted** string is `''`; a placeholder, whitespace or `"0"` is not empty), `dirty` (accepted string differs from `control.defaultValue`), `touched` (a live edit, even a refused one, then `focusout`; reset clears) | the field and the accepted string | `:disabled`, `:read-only`, `[aria-invalid]` |
| input | `aria-invalid="true"` | the displayed validation is invalid | the field | the ARIA attribute |
| input | `aria-describedby`, `aria-labelledby` | owned relationship tokens merged after host tokens | the field | ARIA |
| error part | `hidden` | not displaying an error (host mode: or awaiting acknowledgement) | the field | native `hidden` |
| input | `disabled`, `readonly`, `required` | the matching option is `true` | options | native |

Not projected: `data-ui-activity` and `data-ui-result` (the family performs no operation; an invalid value is not an operation error, and nothing may set a result from a request or a submit), `required` token, `open`, `selected`, `checked`, `mixed`, `pressed`, `current`, `stale`, a `composing` token. No new extension attribute is proposed. Existing CSS aliases: `aria-invalid` on the input.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform; `hidden` and the other attributes above are semantic. `styleOwnership: []` in the spec.

## 9. Acceptance matrix

Projects: **3** means Chromium, Firefox and WebKit with the same assertions; an engine-specific row names its engine and the reason. Every case is a named test in `packages/design-system/tests/browser/text-field.spec.js` whose title starts with its requirement ID. The spec uses `componentFile` with `entry: '/build/elements/text-field.js'`, `tags: ['ui-text-field']`, `verifyReleased: expectReleased`, `styleOwnership: []` and `controlledClock: false` (no timer is owned; the reset sample is a message-channel task, so reset cases wait with web-first assertions and need no `suite.advance`). Direct-attachment cases import `/build/behaviours/text-field.js`, and form cases import `/build/elements/form.js` in the page. Real keyboard input (`pressSequentially`, `press`, `fill`) is used wherever a requirement is not about a specific event; engine differences are recorded in a comment and every case keeps an assertion for every engine.

Fixtures. **F-EL**: `ui-text-field` with a native label, an input named `q`, a description and an error part, uncontrolled. **F-CTL**: F-EL with `.options = {value}` and a host listener on `ui-value-request` driven by a named policy recorded in `window.__log` (`accept`, `refuse`, `ignore`, `transform`, `late`). **F-TA**: the same with a `<textarea>`. **F-DIR**: a plain `div` root with the same parts and `attachTextField`. **F-FORM**: F-EL or F-CTL inside `ui-form` with submit and reset buttons. `__log` entries are `beforeinput`, `input`, `request:<reason>:<value>`, `change:<reason>:<value>`, `nativeChange`. A document listener records every `ui-*` event name.

### TEXT-FIELD-001 variants, states and values

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 001 ×8 | brief 001, 4.5 | input or textarea × empty or nonempty × optional or required | the fixture with that markup (`value` attribute or text, `required`) | `data-ui-ready="true"`; `empty` token iff empty; no `dirty`, no `invalid`; `FormData` entry `[q, value]`; native `:required` matches iff required; no request, no notification and no `aria-invalid` at attach; `field.value` equals the control's string | 3 | `TEXT-FIELD-001 <input\|textarea> <empty\|nonempty> <optional\|required> initial state` (generated, 8 cases) |
| 001 ×6 | brief 001, 5.1 | enabled, disabled and read-only × input or textarea | one field per case; fill, `pressSequentially`, Tab and select-all | enabled: edits produce requests. Disabled: `toBeDisabled`, not in the Tab sequence, absent from `FormData`, `disabled` token, no events. Read-only: focusable, caret and select-all work, typing yields no native `input` and no request, present in `FormData`, `readonly` token | 3 | `TEXT-FIELD-001 <input\|textarea> <enabled\|disabled\|read-only> editing, focus and submission` (generated, 6 cases) |
| 001 | brief 001 | required versus optional blocking | native-mode form with an empty required and an empty optional text field; click submit | no `submit` event; `invalid` fired on the required control only; the optional one does not block | 3 | `TEXT-FIELD-001 an empty required field blocks native submission and an empty optional one does not` |
| 001 | brief 006 | emptiness follows typing | type then delete all text | `empty` token off after the first character and on again after the last delete, in both modes | 3 | `TEXT-FIELD-001 empty follows typing and deleting` |
| 001 | brief 001 | disabled and read-only at runtime | toggle the native attributes, then the options, while connected | tokens follow after the observer-driven refresh; the value, committed string and `FormData` are unaffected by the toggle | 3 | `TEXT-FIELD-001 disabled and read-only follow host changes at runtime` |

### TEXT-FIELD-002 editing operations

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 002 | brief 002 | typing, uncontrolled | type `abc` with a host listener on the host and on the control | per keystroke exactly one native `input`, one `ui-value-request` (values `a`, `ab`, `abc`; reason `input`; `inputType` `insertText`) and one `ui-value-change`; order per 3.3 rule 1; caret at the end | 3 | `TEXT-FIELD-002 typing makes one native input, one request and one change per keystroke` |
| 002 | brief 002, 5.2 | typing, controlled and accepted | F-CTL with policy `accept`; count `control.value` assignments through the prototype setter | the same requests; **zero** value assignments; submitted value equals the accepted string after each key | 3 | `TEXT-FIELD-002 an accepted controlled keystroke never rewrites the control` |
| 002 | brief 002 | select and replace | type `hello`, select-all, type `x` | requests `hello` ... then `x`; value `x`; no extra request for the selection itself | 3 | `TEXT-FIELD-002 select all and replace is one request` |
| 002 | brief 002 | caret in the middle | type `abcd`, move left twice, type `X` | value `abXcd`; caret after `X` (3 of 5 positions from the start); one request | 3 | `TEXT-FIELD-002 typing mid-string keeps the caret where the browser put it` |
| 002 | brief 002 | delete keys | Backspace and Delete in the middle | one request each, `inputType` `deleteContentBackward` and `deleteContentForward` | 3 | `TEXT-FIELD-002 backspace and delete each make one request with their input type` |
| 002 | brief 002 | paste | Chromium: grant clipboard permissions, write text, `ControlOrMeta+v`. Firefox and WebKit: `keyboard.insertText` stands in for the pasted payload (labelled platform difference) | value includes the text; one request; Chromium `inputType` `insertFromPaste` | 3 | `TEXT-FIELD-002 paste makes one request` |
| 002 | brief 002 | cut | select a range, `ControlOrMeta+x` | the range is removed; one request with `inputType` `deleteByCut` | 3 | `TEXT-FIELD-002 cut makes one request` |
| 002 | brief 002 | undo and redo | type, `ControlOrMeta+z`, `ControlOrMeta+Shift+z`; in controlled-accept mode too | each is one request (`inputType` `historyUndo`, `historyRedo`); in controlled-accept mode undo still works because no write ever happened | 3 | `TEXT-FIELD-002 undo and redo are ordinary requests and keep native history` |
| 002 | brief 002 | `fill` | `locator.fill('hello')` | one request with `hello`; value and tokens updated | 3 | `TEXT-FIELD-002 fill makes one request for the whole replacement` |
| 002 | brief 002 | textarea Enter | F-TA, type, Enter, type | the value contains `\n`; a request per input; no form submission | 3 | `TEXT-FIELD-002 textarea Enter inserts a newline and requests the value` |

### TEXT-FIELD-003 composition

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 003 | brief 003, F-7 | real IME, order A (**real protocol evidence**) | Chromium CDP: `Input.imeSetComposition` twice, then `Input.insertText` | while composing: `composing` true, zero requests, the control shows the composition text even under policy `refuse`; at `compositionend`: exactly one request (reason `composition`, `inputType` `insertCompositionText`, final text) | chromium | `TEXT-FIELD-003 a real Chromium IME session makes one request at composition end` |
| 003 | brief 003, F-7 | native composition, order B (**real composition in Firefox**) | Firefox `keyboard.insertText` (`compositionend`, then a trailing non-composing `input`) | exactly one request (the trailing input sees an equal string and is ignored); `composing` false afterwards | firefox | `TEXT-FIELD-003 Firefox composition ends before its trailing input and makes one request` |
| 003 | brief 003, F-7 | synthetic order A (**simulation: protocol evidence only**) | dispatch `compositionstart`, assign the value, `input` with `isComposing`, `compositionend` | one request, no request during composition, no DOM write by the controller | 3 | `TEXT-FIELD-003 synthetic composition ending last makes one request` |
| 003 | brief 003, F-7 | synthetic order B (**simulation**) | `compositionstart`, composing `input`, `compositionend`, then a non-composing `input` with the same string | one request; the trailing input is ignored | 3 | `TEXT-FIELD-003 synthetic composition with a trailing input makes one request` |
| 003 | brief 003, 5.2 | controlled refusal after composition | policy `refuse`; synthetic composition | during: the control keeps the composition text; after: the control equals the accepted string; one request; submitted value is the accepted string | 3 | `TEXT-FIELD-003 a refused controlled composition reverts only when it ends` |
| 003 | 5.2 | uncontrolled refusal after composition | `preventDefault()` on the request | reverts at the end; no `ui-value-change` | 3 | `TEXT-FIELD-003 a cancelled uncontrolled composition reverts at the end` |
| 003 | brief 003, 5.2 | host update during composition | assign `options.value = 'host'` mid-composition (controlled) | `value` readout is `host` at once; the control keeps the composition text until it ends; then one request for the composed text is raised and the control converges to the accepted `host` | 3 | `TEXT-FIELD-003 a host update during composition waits for the composition to end` |
| 003 | 6.1 | blur without `compositionend` (**simulation**) | `compositionstart`, input, blur, no end; then a stray `compositionend` | the blur resolves the composition (one request, `composing` false); the stray end is ignored | 3 | `TEXT-FIELD-003 blur resolves a composition that never ends and a late end is ignored` |

### TEXT-FIELD-004 validation

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 004 | brief 004 | `required` native | F-FORM native mode; submit empty; then type and blur | submission blocked, the input `aria-invalid="true"`, focused, error text shown, `invalid` token, the control's browser bubble suppressed; valid after typing and blur | 3 | `TEXT-FIELD-004 required reports at submit and clears after a valid commit in native mode` |
| 004 | brief 004 | `pattern` | pattern `[a-z]+`, type `A1`, blur | `validation().validationDetails.patternMismatch` true; error shown after the commit, not while typing | 3 | `TEXT-FIELD-004 pattern mismatch is reported at commit in native mode` |
| 004 | brief 004, F-5 | `minlength` after a real edit, both value modes | `minlength="4"`, type two characters, blur; once uncontrolled, once controlled with policy `accept` | `tooShort` true and displayed in both modes (the accepted controlled edit performs no write); assigning an equal string through `options` does not clear it (no write happens), whereas a script assignment `control.value = control.value` does (engine fact F-5, recorded) | 3 | `TEXT-FIELD-004 minlength is reported after a user edit in both value modes` |
| 004 | brief 004 | `maxlength` | `maxlength="3"`, type five characters | the control stops at three; exactly three requests; the field stays valid; a controlled host value of five characters is accepted and not flagged (F-6) | 3 | `TEXT-FIELD-004 maxlength is enforced natively and a programmatic longer value is not flagged` |
| 004 | brief 004 | `type=email` mismatch | `email`, type `nope`, blur | `typeMismatch` true, displayed at commit | 3 | `TEXT-FIELD-004 email type mismatch is reported at commit` |
| 004 | brief 004 | synchronous `validate`, native | `validate` returns a string, then an array of two strings | one then two messages joined by one space; `customError` true; submission blocked; shown at commit | 3 | `TEXT-FIELD-004 a synchronous validate result becomes the displayed messages in native mode` |
| 004 | brief 004, form A-8 | aria mode | `validation-behavior="aria"`; `validate` fails; `required` empty; `pattern` mismatching | the `validate` message shows while typing; the native `required` and `pattern` failures neither show nor block submission; `novalidate` is the form's | 3 | `TEXT-FIELD-004 aria mode shows validate messages live and ignores native constraints` |
| 004 | brief 004 | precedence | option, `data-ui-validation-behavior`, form behaviour all different | option over wrapper attribute over form over native, falling through as each is removed | 3 | `TEXT-FIELD-004 validation behaviour precedence is option, attribute, form, native` |
| 004 | brief 004, 007 | controlled `invalid` | `invalid: true` with no message; then `false` while a server error exists | `aria-invalid`, token, error part hidden (no content); then everything hidden | 3 | `TEXT-FIELD-004 a controlled invalid shows invalid without a message and false hides other errors` |
| 004 | brief 004 | description and error separate | description and error parts, host `aria-describedby` token | `aria-describedby` is the host token, the description ID, then the error ID only while an error is displayed; the description stays referenced when the error hides | 3 | `TEXT-FIELD-004 description and error stay independently associated` |
| 004 | 5.5 | validate sees only accepted strings | policy `refuse` | a counting `validate` is never called with the refused proposal; it is called with the accepted string | 3 | `TEXT-FIELD-004 validate never sees a refused proposal` |
| 004 | F-6 | read-only is barred | read-only, `required`, empty, native-mode form submit | not blocked, not invalid | 3 | `TEXT-FIELD-004 a read-only required field is not blocked or invalid` |

### TEXT-FIELD-005 controlled change during editing

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 005 | brief 005, F-1 | refuse with `preventDefault()` | F-CTL; type `x` mid-string under policy `refuse` | one request; the control reverts to the accepted string; the caret returns to its pre-edit position (5.4); no `ui-value-change`; `FormData` has the accepted string; after blur no native `change` event fires (F-1) | 3 | `TEXT-FIELD-005 a refused controlled keystroke reverts the control and keeps the caret` |
| 005 | brief 005 | refuse by ignoring | policy `ignore` (no update, no cancel) | identical outcome | 3 | `TEXT-FIELD-005 an ignored controlled request reverts the control` |
| 005 | brief 005, 5.2 | accept synchronously | policy `accept` | the control is not rewritten; `value` readout, DOM and `FormData` equal the proposal; one request | 3 | `TEXT-FIELD-005 a synchronously accepted request converges without a write` |
| 005 | brief 005, 5.4 | accept a transformed value | policy `transform` (upper-case), type mid-string | the control shows the transformed string; the caret keeps its distance from the end | 3 | `TEXT-FIELD-005 a transformed acceptance keeps the caret distance from the end` |
| 005 | brief 005, 6.1 | obsolete proposal | the host handler assigns a different value than proposed | the host's value wins; exactly one request; no second pass | 3 | `TEXT-FIELD-005 a synchronous host update during the request supersedes the proposal` |
| 005 | brief 005, 5.2 | late acceptance | policy `late`: accept in a later task | the control reverts, then takes the proposal with its recorded caret; a keystroke typed between the two invalidates the restore (the later string wins in order) | 3 | `TEXT-FIELD-005 a late acceptance restores the proposal and a newer keystroke invalidates it` |
| 005 | brief 005 | repeated refusals | refuse three keystrokes in a row | three requests; no accumulation; focus kept; the control equals the accepted string each time | 3 | `TEXT-FIELD-005 repeated refusals leave one request each and no drift` |
| 005 | brief 005 | no duplicate commits | policy `accept`; type, then blur and refocus | requests equal native `input` events; the native `change` produces no request and no `ui-value-change`; controlled mode never emits `ui-value-change` | 3 | `TEXT-FIELD-005 native change adds no request and controlled mode emits no change event` |
| 005 | brief 005 | equal host value | assign the same string | no control write, no event | 3 | `TEXT-FIELD-005 assigning the committed string again writes nothing` |

### TEXT-FIELD-006 placeholder, emptiness and zero-like text

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 006 ×2 | brief 006 | placeholder with an empty value, input and textarea | placeholder attribute, empty value | `empty` token; `:placeholder-shown` matches; the placeholder attribute is untouched and never in `FormData` or `value`; after typing `:placeholder-shown` stops matching and `empty` goes | 3 | `TEXT-FIELD-006 <input\|textarea> placeholder is not a value and does not change emptiness` (generated, 2 cases) |
| 006 | brief 006 | value equal to the placeholder text | `placeholder="Search"`, value `Search` | not `empty` | 3 | `TEXT-FIELD-006 a value equal to the placeholder is not empty` |
| 006 ×2 | brief 006 | zero-like text | value `0`; value of one space | not `empty` in both | 3 | `TEXT-FIELD-006 <0\|a space> is not empty` (generated, 2 cases) |
| 006 | brief 006 | clearing | type then delete everything, both modes | `empty` returns exactly at `''` | 3 | `TEXT-FIELD-006 clearing the value returns to empty` |
| 006 | brief 006 | placeholder change at runtime | set the attribute | no token, value or event change | 3 | `TEXT-FIELD-006 changing the placeholder changes nothing but the placeholder` |

### TEXT-FIELD-007 dirty, touched and the invalid/result distinction

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 007 | brief 007 | dirty follows the baseline | default `a`; type `b`; then type back to `a` | `dirty` on, then off | 3 | `TEXT-FIELD-007 dirty follows the baseline and clears on reverting` |
| 007 | brief 007 | touched | focus and blur with no edit; then edit and blur | no `touched` after the first; `touched` after the second | 3 | `TEXT-FIELD-007 touched needs an edit and then a blur` |
| 007 | brief 007, 7 | refused edit still touches | policy `refuse`, type, blur | `touched` set while `dirty` stays off (a refused edit is an edit attempt; D-2) | 3 | `TEXT-FIELD-007 a refused edit then blur marks touched but not dirty` |
| 007 | brief 007 | host replacement | controlled `options.value` replaced; uncontrolled script assignment then `refresh()` | `dirty` and `empty` recomputed; `touched` unchanged | 3 | `TEXT-FIELD-007 host replacements recompute dirty and keep touched` |
| 007 | brief 007, 106 | form reset | edit, blur, press reset | value restored natively, `dirty` and `touched` cleared, displayed error cleared | 3 | `TEXT-FIELD-007 form reset clears dirty, touched and the display` |
| 007 | brief 007 | invalid is not an operation result | a failing `validate` and a server error | `invalid` token present while `data-ui-activity` and `data-ui-result` are never written on the root, the input or the form | 3 | `TEXT-FIELD-007 invalid never implies activity or result` |

### TEXT-FIELD-008 form association, submission and autofill

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 008 | brief 008, 4.5 | exact `FormData` | named, empty, disabled, read-only, unnamed fields and a textarea with a newline | entries exactly as 4.5 (disabled and unnamed absent, empty `[q, ""]`, textarea LF), same with and without enhancement | 3 | `TEXT-FIELD-008 FormData contains the committed strings and respects disabled, read-only and unnamed` |
| 008 | brief 008 | external association | `<input form="f">` outside the form with a `ui-text-field` | present in `FormData`; reset by the external form is observed; server errors come from that form's context | 3 | `TEXT-FIELD-008 a control associated by the form attribute joins that form` |
| 008 | brief 008 | implicit submission | focus the input, press Enter in a form with a default button | exactly one `submit`, submitter is the default button, the controlled accepted string is submitted | 3 | `TEXT-FIELD-008 pressing Enter in the field submits once with the default button` |
| 008 | brief 008 | textarea Enter | F-TA, Enter | newline inserted, no submit | 3 | `TEXT-FIELD-008 Enter in a textarea does not submit` |
| 008 | brief 008 | autofill observation (**simulation: an untrusted `input` and `change` pair with no `beforeinput`**) | assign a value and dispatch both | one request (`inputType` absent); the policy applies; the field's display and tokens follow; the editor is not replaced | 3 | `TEXT-FIELD-008 an autofill-style value is treated as one ordinary edit` |
| 008 | 5.3 | `form` attribute changes at runtime | point the input at another form, `refresh()` | the old form's reset is no longer observed; the new form's reset is | 3 | `TEXT-FIELD-008 re-associating the control re-binds the reset observation` |

### TEXT-FIELD-009 initialisation, readiness and upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 009 | brief 009 | complete markup by `innerHTML` | the markup of 2.2 | `data-ui-ready="true"`; `getByLabel('Username')` finds the input; description and error relations resolve; owned attributes only (`data-ui-root`, generated IDs, relationship tokens, `data-ui-state`); no `style`; no initial `aria-invalid`; no request at attach | 3 | `TEXT-FIELD-009 complete markup initialises with names, relationships and readiness` |
| 009 | brief 009 | properties before upgrade | reserved tag subclassing the production class; `options` with `value`, `validate` set before it is defined | first attach is controlled with that value and validator; no request | 3 | `TEXT-FIELD-009 options assigned before upgrade are recovered` |
| 009 | base | attribute and option precedence | `default-value="a"` with `options.defaultValue = 'b'`; then change the attribute | explicit option wins at first attach; a later attribute change updates through the same owner | 3 | `TEXT-FIELD-009 an explicit option beats the attribute and a later attribute change applies` |
| 009 | base | readiness waits for the input part | `ui-text-field` without the input, then add it | `data-ui-ready="false"` and no error, then `true` | 3 | `TEXT-FIELD-009 readiness waits for the input part` |
| 009 | shared 6 | registration | import twice; `customElements.define('ui-text-field', other)` | same class identity; the conflicting definition throws | 3 | `TEXT-FIELD-009 registration is idempotent and a conflicting definition fails` |
| 009 | shared 1 | no stylesheet | assert the fixture and document | no stylesheet or `style` attribute is needed or written | 3 | `TEXT-FIELD-009 nothing relies on a stylesheet` |
| 009 | brief 009 | controlled value at first attach | `options.value = 'seed'` before connection | the control shows `seed`; `empty` false; no request; `dirty` follows the default | 3 | `TEXT-FIELD-009 a controlled value is applied at first attach without a request` |

### TEXT-FIELD-010 options replacement and part replacement

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 010 | brief 010 | complete snapshot | set `disabled`, `required`, `readOnly`, `validate`, `invalid`, `defaultValue`, `validationBehavior`, then assign `{}` | owned attributes restored to the host's originals, `defaultValue` restored, validator and controlled invalid gone, behaviour back to the form's; stale options disappear | 3 | `TEXT-FIELD-010 replacing the options snapshot removes everything the old one set` |
| 010 | brief 010 | direct handle replacement | `update()` replaces callbacks | only the new `onValueRequest` runs; one call per proposal | 3 | `TEXT-FIELD-010 replaced callbacks no longer run` |
| 010 | brief 010 | child part replacement | replace label, description and error elements; `refresh()` | relationships re-point to the new elements; old tokens and generated IDs gone | 3 | `TEXT-FIELD-010 replaced child parts are re-projected on refresh` |
| 010 | 2.3 | replace the input part | swap the input for a new one | the old control's owned attributes and custom validity are restored and it receives nothing; the new control is bound; controlled value written to it; uncontrolled takes its own string; a late event on the old control does nothing | 3 | `TEXT-FIELD-010 replacing the input part reattaches onto the new control` |
| 010 | brief 010 | nested boundary | a nested `ui-text-field` inside the outer root | the outer neither binds nor writes the inner parts; each keeps its own values and IDs | 3 | `TEXT-FIELD-010 a nested text field's parts are excluded` |
| 010 | brief 010 | one action, one notification | after each replacement, type one character | one request and at most one change | 3 | `TEXT-FIELD-010 one user action makes one request after replacements` |

### TEXT-FIELD-011 controlled and uncontrolled channel convergence

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 011 ×2 | brief 011 | controlled, input and textarea | refuse one request, accept the next synchronously, then assign an external replacement | after each step the control string, `value` readout, `empty`/`dirty` tokens and `FormData` agree; the options assignment emits no request and no notification | 3 | `TEXT-FIELD-011 a controlled <input\|textarea> follows refusal, acceptance and external replacement` (generated, 2 cases) |
| 011 | brief 011 | uncontrolled | refuse (`preventDefault`), accept, then script assignment and `refresh()` | control string, `value` readout and `FormData` agree; `ui-value-change` once for the accepted edit only; `refresh()` and `update()` emit nothing | 3 | `TEXT-FIELD-011 an uncontrolled field follows refusal, acceptance and a refreshed script assignment` |

### TEXT-FIELD-012 lifecycle and races

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 012 | brief 012 | disconnect during composition | synthetic composition in progress, remove and re-append the element, then a stray `compositionend` | the new attachment is `resting`; no request; the ledger returns to baseline when removed | 3 | `TEXT-FIELD-012 a composition in progress at disconnect does not leak into the reconnected instance` |
| 012 | brief 012 | disconnect with a late acceptance pending | policy `late`; type; remove the element; the host assigns the late value on the detached element | no throw, no write, no request; after reconnect the options' value is applied | 3 | `TEXT-FIELD-012 a late acceptance after disconnect is dropped` |
| 012 | brief 012 | disconnect with a pending reset sample | click reset and remove the fixture in the same task | no error; `lateCallbacks` unchanged; ledger at baseline | 3 | `TEXT-FIELD-012 a pending reset sample is cancelled on disconnect` |
| 012 | brief 012 | reconnect the same element | edit, move the element out and back | uncontrolled keeps its string; controlled re-applies the options' value; one set of listeners (resource counts); tokens recomputed | 3 | `TEXT-FIELD-012 reconnecting rebinds once and keeps the semantic value` |
| 012 | brief 012 | replace the fixture | mount a replacement with the same IDs and names; exercise events and calls on the previous nodes and handle | nothing reaches the new instance | 3 | `TEXT-FIELD-012 a replacement instance is unaffected by the previous one` |
| 012 | shared 5 | adoption | move the element into an iframe document | old-document resources released, new attachment made | 3 | `TEXT-FIELD-012 adopting the element releases the old document's resources` |
| 012 | brief 012 | options while detached | assign `options` after removal, then reconnect | the assignment applies at the next attach | 3 | `TEXT-FIELD-012 options assigned while detached apply on reconnect` |

### TEXT-FIELD-013 independence and ownership

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 013 | brief 013 | two instances | two fields with the same `name` and no IDs | values, generated IDs (unique), events, focus and tokens are independent | 3 | `TEXT-FIELD-013 two text fields stay independent` |
| 013 | brief 013 | composition with `ui-form` and a nested root | a `ui-text-field` inside a `ui-form` next to a native form field and a nested `[data-ui-root]` | each owner binds only its own parts; the form's tokens and server errors include only what the form owns plus this field's context membership | 3 | `TEXT-FIELD-013 a text field inside a form and a nested root do not capture each other's parts` |
| 013 | brief 013 | restore matrix, unchanged | for `data-ui-root`, `data-ui-state`, `aria-invalid`, `aria-describedby`, `aria-labelledby`, `hidden`, generated IDs, `disabled`, `readonly`, `required`, `defaultValue` and custom validity: destroy a direct attachment | each is back at its original presence and value; the control's string is untouched | 3 | `TEXT-FIELD-013 destroy restores every owned write that is unchanged` |
| 013 | brief 013 | restore matrix, changed by the host | the host rewrites each of the above after attach, then destroy | the host's later write survives | 3 | `TEXT-FIELD-013 destroy leaves later host writes alone` |
| 013 | 5.5 | root attribute | observe `data-ui-root` during life and after destroy in both destroy orders | `text-field` while attached, absent afterwards; `ui-form` does not bind a direct-attachment wrapper that carries the marker | 3 | `TEXT-FIELD-013 data-ui-root reads text-field while attached and is restored on destroy` |
| 013 | 5.1 | value is never restored | controlled attach then destroy | the control keeps the last accepted string | 3 | `TEXT-FIELD-013 destroying a controlled field leaves the last accepted string` |

### TEXT-FIELD-014 repeatability

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 014 | brief 014 | forward, first pass | a table of scenario functions (typing, refusal, composition, reset, replacement, reconnect, server errors, mode of validation), each followed by `innerHTML = ''` and `expectReleased` | baseline restored after each; a failing assertion names the scenario's requirement ID | 3 | `TEXT-FIELD-014 the scenario sequence leaves the detached baseline on the first pass` |
| 014 | brief 014 | forward, second pass | the same table again | same | 3 | `TEXT-FIELD-014 the scenario sequence leaves the detached baseline on the second pass` |
| 014 | brief 014 | reversed | the same table in reverse order | same | 3 | `TEXT-FIELD-014 the scenario sequence in reverse order leaves the detached baseline` |

### New requirements (101 onward)

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 101 | 2.3 | no input part | element without the part, then add it | unready without error, then ready | 3 | `TEXT-FIELD-101 a missing input part waits and then attaches` |
| 101 | 2.3 | two input parts | two owned `input` parts | attachment fails and is reported (consumed with `suite.consumeBrowserErrors`); unready; fixing it attaches | 3 | `TEXT-FIELD-101 two input parts are reported and recoverable` |
| 101 ×2 | 2.3 | input part is not an input or textarea | `<div>`, `<select>` | reported, unready | 3 | `TEXT-FIELD-101 a <div\|select> input part is reported` (generated, 2 cases) |
| 101 ×7 | TF-06 | unsupported types | `number`, `date`, `color`, `checkbox`, `file`, `hidden`, `submit` (one per category: other families' text types and non-text controls; all others share the closed supported-set rule) | attachment fails and is reported with the type named; unready | 3 | `TEXT-FIELD-101 type <type> is reported and left native` (generated, 7 cases) |
| 101 ×3 | 2.3 | duplicate optional parts | two `label`, two `description`, two `error` parts | reported, unready, recoverable | 3 | `TEXT-FIELD-101 duplicate <label\|description\|error> parts are reported` (generated, 3 cases) |
| 101 | 2.3 | supported type switch | `password` to `text` with a touched, dirty field | no reattach (same attachment, resource counts equal); `touched` and `dirty` survive | 3 | `TEXT-FIELD-101 switching between supported types keeps state` |
| 101 | 2.3 | unsupported type switch | `text` to `checkbox`, then back | fails and is reported; back reattaches | 3 | `TEXT-FIELD-101 switching to an unsupported type fails and recovers` |
| 101 | 2.3 | nested-only input | the only input part is inside a nested instance root | counted as missing | 3 | `TEXT-FIELD-101 an input inside a nested root does not count` |
| 101 | shared 5 | direct attachment misuse | disconnected root, second attachment, destroy twice | the first two throw; destroy is safe twice | 3 | `TEXT-FIELD-101 direct attachment rejects misuse and destroys idempotently` |
| 101 | 2.4 | wrapped in a field wrapper | `[data-ui-part="field"]` around a `ui-text-field` inside `ui-form` | the form reports the wrapper as unmanaged; the text field keeps working | 3 | `TEXT-FIELD-101 a field wrapper around a text field is an unmanaged form field` |
| 102 ×6 | brief, 4.1 | supported types | `text`, `search`, `url`, `tel`, `email`, `password` | `control.type` as written, typing yields requests, `FormData` carries the string, no controller write to `type` | 3 | `TEXT-FIELD-102 type <type> edits and submits natively` (generated, 6 cases) |
| 102 | 2.3 | unknown type | `type="bogus"` | supported as `text` | 3 | `TEXT-FIELD-102 an unknown type behaves as text` |
| 102 ×2 | 4.1 | native attribute group untouched | for input and textarea set `inputmode`, `enterkeyhint`, `autocomplete`, `autocorrect`, `spellcheck`, `minlength`, `maxlength`, `pattern`, `name`, `form`, `placeholder`, `autofocus`, `tabindex`, `dir`, `lang`, `rows`, `cols`, `wrap` and `aria-*` | byte-identical after attach, `update()`, `refresh()` and destroy | 3 | `TEXT-FIELD-102 the native attribute group on the <input\|textarea> is never written` (generated, 2 cases) |
| 102 | 4.1 | `dir` and `dirname` | `dir="rtl"`, `dirname="q.dir"`, type and submit | `FormData` carries `[q.dir, "rtl"]` natively; editing and requests unaffected | 3 | `TEXT-FIELD-102 dir and dirname are native` |
| 102 | 4.1 | `tabindex="-1"` | the input excluded from tab order | Tab skips it; `focus()` and click still focus it | 3 | `TEXT-FIELD-102 excluding the input from the tab order is native` |
| 103 ×3 | TF-05 | each owned attribute | option `disabled`, `readOnly`, `required` set to `true`, then `update({})` | the native attribute appears, then is restored to its original absence | 3 | `TEXT-FIELD-103 the <disabled\|readOnly\|required> option writes and restores the native attribute` (generated, 3 cases) |
| 103 | TF-05 | host-authored attribute kept | host `disabled`; option `false` and then omitted | the attribute stays | 3 | `TEXT-FIELD-103 an omitted or false option never removes a host-authored attribute` |
| 103 | TF-05 | element attributes | `disabled`, `readonly`, `required` on the host | map to the options and the input attributes; removing them restores | 3 | `TEXT-FIELD-103 host attributes map to the owned native attributes` |
| 103 | 5.3 | host change wins | host removes the attribute the option wrote, then destroy | not rewritten at destroy | 3 | `TEXT-FIELD-103 a later host write to an owned attribute survives destroy` |
| 103 | TF-05 | toggled while focused | disable the focused field; set read-only on a focused field | disabled blurs natively; read-only keeps focus | 3 | `TEXT-FIELD-103 disabling blurs the control and read-only keeps focus` |
| 104 | 5.3 | markup default | `<input value="x">` | uncontrolled; `dirty` off; reset returns to `x` | 3 | `TEXT-FIELD-104 the markup default is the baseline` |
| 104 | TF-04 | `defaultValue` option, input | option `defaultValue: 'y'` over markup `x` | displayed `y`; baseline `y`; reset restores `y`; `dirty` follows | 3 | `TEXT-FIELD-104 the defaultValue option sets the displayed value and the reset baseline` |
| 104 | TF-04 | `defaultValue` option, textarea | the same for a textarea | the child text is the default; reset restores it | 3 | `TEXT-FIELD-104 the defaultValue option works for a textarea` |
| 104 | TF-04 | omitted later | `update({})` after a default | host default restored; an untouched field follows it; a typed-in field only moves its baseline | 3 | `TEXT-FIELD-104 removing the defaultValue option restores the host default` |
| 104 | TF-04 | destroy | direct attach with a default, destroy | the host's original restored if unchanged; a later host write survives | 3 | `TEXT-FIELD-104 destroy restores the host default only if unchanged` |
| 104 | 4.5 | controlled with a default | controlled value and `defaultValue` | `dirty` compares with the default; reset raises a request for the default | 3 | `TEXT-FIELD-104 a controlled field keeps defaultValue as its baseline` |
| 104 | 3.1 | element attribute | `default-value` | equals the option; precedence per 009 | 3 | `TEXT-FIELD-104 the default-value attribute is the defaultValue option` |
| 105 | 3.3 | refusal by event | two listeners, one calls `preventDefault()` | the control reverts, no `ui-value-change`, caret restored | 3 | `TEXT-FIELD-105 any listener cancelling the request refuses an uncontrolled edit` |
| 105 | 3.3 | refusal by callback | direct callback returns `false`, then `undefined`, then `true` | `false` refuses; the others commit | 3 | `TEXT-FIELD-105 the direct callback returns false to refuse` |
| 105 | 3.3 | order and counts | log with host and ancestor listeners for one keystroke | order and counts exactly as 3.3 rule 1 | 3 | `TEXT-FIELD-105 request, change and the bubbled input come in the specified order` |
| 105 | 3.3 | event shape | read the events | request is cancelable, change is not; both bubble and are composed; details as 3.1 | 3 | `TEXT-FIELD-105 events bubble, are composed and have the specified cancelation and detail` |
| 105 | 3.3 | never for the host's own changes | `update()`, `refresh()`, option changes, script assignment then `refresh()` | no request, no change | 3 | `TEXT-FIELD-105 only user proposals raise requests and only accepted uncontrolled ones raise a change` |
| 105 | shared 11 | bounded model-generated sequence | a seeded random walk of 60 steps over type, delete, undo, redo, paste-style `insertText`, select-all and refusal, seed recorded in the title | the control equals the committed string outside a dispatch; the number of requests equals the number of native `input` events that changed the string; `FormData` agrees at the end | 3 | `TEXT-FIELD-105 a seeded random edit sequence keeps the control equal to the committed string` |
| 106 | 4.5 | uncontrolled reset, trusted click | edit then click the reset button | native restoration; one `ui-value-change` with reason `reset` after the restoration; tokens correct | 3 | `TEXT-FIELD-106 a reset restores the default and notifies once` |
| 106 | 4.5 | reset with nothing to restore | reset an unedited field | no notification | 3 | `TEXT-FIELD-106 a reset of an unchanged field notifies nothing` |
| 106 | 4.5 | programmatic reset | `form.reset()` | identical result | 3 | `TEXT-FIELD-106 form.reset behaves like the reset button` |
| 106 | 4.5 | cancelled reset | a host `reset` listener calls `preventDefault()` | the value stays; no notification, no request | 3 | `TEXT-FIELD-106 a cancelled reset changes and notifies nothing` |
| 106 | 4.5 | controlled reset accepted | policy `accept` | one request, reason `reset`, value the default, `originalEvent` the reset event; the control shows the default | 3 | `TEXT-FIELD-106 a controlled reset raises a request that the host can accept` |
| 106 | 4.5 | controlled reset refused or ignored | policy `refuse`, then `ignore` | the control returns to the accepted string; submitted value is the accepted string | 3 | `TEXT-FIELD-106 a controlled reset the host refuses is reverted` |
| 106 | 5.5 | order independence | assert tokens after reset with the field's task registered first and last (listener order is swapped by attaching the field first in a direct case) | `empty`, `dirty` correct either way | 3 | `TEXT-FIELD-106 tokens after a reset do not depend on task order` |
| 107 ×2 | 5.4 | refused mid-string insert, both modes | refuse a keystroke in the middle (controlled and uncontrolled) | caret at the pre-edit position | 3 | `TEXT-FIELD-107 a refused edit restores the pre-edit caret in <controlled\|uncontrolled> mode` (generated, 2 cases) |
| 107 | 5.4, F-2 | no selection API | `type=email`, refused edit | value reverts; no exception; caret handling skipped | 3 | `TEXT-FIELD-107 an email control has no selection API and does not throw` |
| 107 | 5.4 | unfocused | update the value while another element has focus | focus does not move; no selection write | 3 | `TEXT-FIELD-107 syncing an unfocused control never moves focus or selection` |
| 107 | 5.4 | external replacement | host assigns a different value while focused | native end-of-text caret; no selection write | 3 | `TEXT-FIELD-107 an external replacement leaves the caret to the browser` |
| 107 | 5.4 | textarea | multi-line refuse and transform | caret rules hold across lines | 3 | `TEXT-FIELD-107 caret rules hold in a textarea` |
| 108 | P-2 | uncontrolled command | `propose('x')` | control becomes `x`; one request with reason `command`; one change; tokens updated | 3 | `TEXT-FIELD-108 propose commits an uncontrolled value through the request protocol` |
| 108 | P-2 | refused uncontrolled | `preventDefault()` | no change | 3 | `TEXT-FIELD-108 a refused proposal changes nothing` |
| 108 | P-2 | controlled | host accepts then refuses | control follows the host's answer; no write on refusal | 3 | `TEXT-FIELD-108 propose in controlled mode follows the host` |
| 108 | P-2 | ignored | equal string; disabled; read-only; while composing | no request | 3 | `TEXT-FIELD-108 propose is ignored when equal, not editable or composing` |
| 108 | P-2 | readout | `composing` before, during and after a synthetic composition | false, true, false | 3 | `TEXT-FIELD-108 the composing readout follows the composition` |
| 109 ×4 | 3.1 | option types | `value: 1`, `value: null`, `defaultValue: null`; `disabled: 'yes'`, `readOnly: 1`, `required: 'x'`, `invalid: 'x'`; `validate: 'x'`, `onValueRequest: 'x'`, `onValueChange: 1`; `validationBehavior: 'x'` (one case per type class) | `TypeError` from the direct handle and from attach; nothing written; ledger at baseline | 3 | `TEXT-FIELD-109 invalid <string\|boolean\|function\|enum> option values are rejected` (generated, 4 cases) |
| 109 | 6.1 | mode switch, direct | controlled to uncontrolled and the reverse by `update()` | `TypeError`; state and control unchanged | 3 | `TEXT-FIELD-109 switching between controlled and uncontrolled is rejected` |
| 109 | decision D-038 | element path | assign a switching `options`; then a valid one | the assignment throws; the attached state is the last accepted; a valid snapshot recovers | 3 | `TEXT-FIELD-109 an invalid options assignment on the element is loud and recoverable` |
| 110 | 6.1 | `update` inside a request | the host calls `handle.update` (direct) or assigns `options` (element) in its handler | queued; final state is the update's; one request | 3 | `TEXT-FIELD-110 an update made inside the request handler is queued and wins` |
| 110 | 6.1 | `destroy` inside a request | direct handler calls `destroy()` | no throw; resources released; no later callback; the control keeps the edit text | 3 | `TEXT-FIELD-110 destroying inside the request handler is safe` |
| 110 | 6.1 | `refresh` and `propose` inside a request | called in the handler | queued or ignored; no recursion; one request | 3 | `TEXT-FIELD-110 refresh and propose inside the handler do not recurse` |
| 110 | 3.3 | throwing handler | a callback throws; with an event listener that throws | reported once; the edit is not refused; the next edit works | 3 | `TEXT-FIELD-110 a throwing handler is reported and does not refuse or corrupt state` |
| 110 | 5.2 | host writes the control in the handler | `control.value = 'x'` in the handler | overwritten by the resolution; one request | 3 | `TEXT-FIELD-110 a host write to the control inside the request is overwritten` |
| 110 | 6.1 | validate throws or returns a promise | field behaviour | reported; treated as valid; editing continues | 3 | `TEXT-FIELD-110 a failing validate does not stop editing` |
| 111 | 2.4 | server errors | `ui-form` with `validationErrors` for the field's name | message in the error part, `aria-invalid`, description reference, `invalid` token; `FormHandle.validation(name)` is `null`, `field.validation()` is invalid | 3 | `TEXT-FIELD-111 server errors from ui-form reach the text field` |
| 111 | 2.4 | clearing by accepted edit | edit and blur, accepted; and a refused edit then blur | the accepted edit clears the name; the refused edit leaves it | 3 | `TEXT-FIELD-111 an accepted edit clears a server error and a refused one does not` |
| 111 | 2.4 | native blocked submit | invalid text field and a valid native field in `ui-form` | submission blocked; the first invalid control is the text field's input and receives focus; the display updates | 3 | `TEXT-FIELD-111 a blocked submission focuses the first invalid text field` |
| 111 | 2.4 | aria mode form | `ui-form validation-behavior="aria"` | `validate` shows live, never blocks | 3 | `TEXT-FIELD-111 aria mode from the form applies to the text field` |
| 111 | 2.4 | reset clears | form reset with a server error and touched field | error, dirty, touched cleared | 3 | `TEXT-FIELD-111 form reset clears errors, dirty and touched` |
| 111 | 2.4 | host error content | `data-ui-content="host"` error part; `ui-view-change` handled; `ui-form.refresh({viewRevision})` | revealed only after acknowledgement | 3 | `TEXT-FIELD-111 host-rendered error content works through the form's view protocol` |
| 111 | 2.4 | form token and attach order | the field attaches before and after the form; one invalid field | `invalid` on the form while displayed; same end state either order | 3 | `TEXT-FIELD-111 the form token and attachment order work for text fields` |
| 112 | 3.3 | callback parity | the same interaction through `onValueRequest`/`onValueChange` and through events | equal details; a direct attachment dispatches no DOM `ui-*` event | 3 | `TEXT-FIELD-112 direct callbacks match the element events` |
| 112 | 3.2 | readouts and commands | `value`, `composing`, `validation()`, `focus()`, `refresh()` on a handle | as specified; `focus()` moves focus to the input | 3 | `TEXT-FIELD-112 the handle readouts and commands behave as specified` |
| 112 | shared 5 | old handle | destroy, attach again, call the old handle | no effect on the new attachment | 3 | `TEXT-FIELD-112 an old handle cannot mutate a later attachment` |
| 113 | 3.1 | element surface | `value`, `composing`, `validation()`, `propose()`, `focus()` on `ui-text-field`; before ready | readouts match; `focus()` forwards to the input and is a no-op while unready | 3 | `TEXT-FIELD-113 the element readouts and focus command forward to the controller` |
| 113 | 3.1 | the host is not a focus stop | Tab through the page | `ui-text-field` itself has no `tabindex` and never receives focus | 3 | `TEXT-FIELD-113 the host element is not focusable` |
| 114 | worker prompt | listener balance | count `addEventListener` and `removeEventListener` through a page-level wrapper (removed with `suite.trackHostCleanup`) across attach, edits, a composition, reset, replacement and removal | adds equal removes for the control, the form and the parts | 3 | `TEXT-FIELD-114 listeners added on the control and form are removed on disconnect` |
| 114 | worker prompt | no stray resources | after removal | ledger at baseline; no timer, frame, observer or capture remains | 3 | `TEXT-FIELD-114 no timer, observer or capture is held after removal` |
| 114 | shared 6 | late events | dispatch `input`, `compositionend`, `reset`, `focusout` on removed nodes | nothing changes; `lateCallbacks` unchanged | 3 | `TEXT-FIELD-114 late events on removed nodes change nothing` |
| 115 | 5.6 | no key handling | a host capture listener on the document records `defaultPrevented` for every `keydown`; press `Control+a`, Home, End, arrows, Shift+arrows, Tab, Escape, Backspace | none is default-prevented by this family; editing shortcuts behave natively; no request for non-editing keys | 3 | `TEXT-FIELD-115 editing shortcuts and navigation keys are never intercepted` |
| 115 | 3.3 | focus events untouched | focus and blur with listeners | native `focus`, `blur`, `focusin`, `focusout` counts unchanged by enhancement | 3 | `TEXT-FIELD-115 enhancement leaves the native focus events unchanged` |
| 115 | 3.3 | no native event is re-dispatched | log every event name on the page during a session of typing, reset and submission | only `ui-value-request`, `ui-value-change` (and the form's `ui-view-change` in host mode) are additional | 3 | `TEXT-FIELD-115 only the registered ui events are added` |

### Counts

The matrix has **205 named cases**, each with a unique title that starts with its requirement ID: TEXT-FIELD-001 (17), 002 (10), 003 (8), 004 (12), 005 (9), 006 (7), 007 (6), 008 (6), 009 (7), 010 (6), 011 (3), 012 (7), 013 (6), 014 (3), 101 (19), 102 (11), 103 (7), 104 (7), 105 (6), 106 (7), 107 (6), 108 (5), 109 (6), 110 (6), 111 (7), 112 (3), 113 (2), 114 (3), 115 (3). Generated families are counted per generated case. Cases that read `validationMessage` or the textual content of a native constraint message assert it is non-empty and tied to the right field, not its wording. Two rows run in one engine only (the real Chromium IME session and the Firefox native composition); the other engines run the labelled synthetic composition rows beside them, which is protocol evidence only, and these two rows are the only ones with a single project.

New requirement IDs and their rationale: 101 structure and invalid inputs; 102 input types and the untouched native attribute group; 103 owned `disabled`/`readOnly`/`required`; 104 `defaultValue` and baselines; 105 the uncontrolled protocol, event order and a generated sequence; 106 reset policy; 107 caret and selection; 108 `propose` and the `composing` readout; 109 option types and control-mode switching; 110 reentrancy and failing callbacks; 111 integration with `ui-form`; 112 direct attachment parity and handle commands; 113 the element surface; 114 resources and late events; 115 no key handling and native-event neutrality.

## 10. Assignment boundary

- Allowed paths (assignment): `packages/design-system/src/behaviours/text-field/`, `packages/design-system/src/elements/text-field.ts`, `packages/design-system/tests/browser/text-field.spec.js`, `packages/design-system/docs/components/text-field.md`, this contract, `packages/design-system/docs/implementation/reports/text-field.json`.
- Files planned: `src/behaviours/text-field/index.ts` (public exports and `attachTextField`), `machine.ts` (the pure `text-field` machine, 6.1), `native.ts` (option assertions, selection helpers, the reconcile and caret plan calculation), `types.ts`; `src/elements/text-field.ts` (the `ui-text-field` adapter: `family`, `partsComplete()`, `structure()`, `attachController()`, `eventOptions()`, `focus()`, `propose()`, `validation()`, `value`, `composing`, `static attributeOptions`, `static observedSubtreeAttributes`).
- Element adapter details: `static attributeOptions = {'default-value': defaultValue string, disabled: boolean, readonly: readOnly boolean, required: boolean, 'validation-behavior': enum}`; `observedSubtreeAttributes = ['required','pattern','minlength','maxlength','type','readonly','form','data-ui-validation-behavior','data-ui-content']`; `eventOptions()` returns `onValueRequest: (request) => emit(this, 'ui-value-request', request)` (returns its boolean, so `preventDefault()` refuses) and `onValueChange: (change) => void emit(this, 'ui-value-change', change)`; `preserve()` is not overridden.
- Test file: `packages/design-system/tests/browser/text-field.spec.js`. Port **43245**. Entry `/build/elements/text-field.js`; tags `['ui-text-field']`; `styleOwnership: []`; `controlledClock: false`.
- Commands (from `packages/design-system`, per conventions section 10): `npm run build:browser`; `KEEL_TEST_PORT=43245 KEEL_TEST_OUTPUT=test-results/text-field npx playwright test -c playwright.config.js tests/browser/text-field.spec.js --workers=1 --project=chromium`; the same without `--project` (all three engines, one worker); `npx tsc -p tsconfig.json --noEmit`; `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/text-field src/elements/text-field.ts tests/browser/text-field.spec.js`.
- Browser projects: chromium, firefox, webkit. Cases whose evidence is engine-specific say so in the matrix.
- Documentation output: `docs/components/text-field.md` (anatomy, options, value protocol, caret rules, composition, reset policy, integration with `ui-form`, limits).
- Shared files reused unchanged: `machine.ts`, `scope.ts`, `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`), `events.ts` (`emit`), `field.ts` (`formOf`, `observeFormReset`, `disabledByForm`), `behaviours/form` (`attachField`), `elements/base.ts`. No shared file edit and no `package.json` edit is requested.
- Blocked dependencies: none that stop implementation. Defaults if the orchestrator does not answer: TF-01 `ui-value-request`; TF-02 synchronous revert; TF-03 uncontrolled-only `ui-value-change`; TF-04, TF-05, TF-06, TF-07 as recommended.

## 11. Differences, proposals and issues

### 11.1 Source differences

| ID | Difference | Reason | Affected |
| --- | --- | --- | --- |
| SD-1 | `onChange(string)` becomes the cancelable request protocol (`ui-value-request`) plus an accepted-change notice for uncontrolled fields. A controlled host accepts by assigning the next snapshot; the control reverts when it does not | shared rules section 7; React's controlled reversion is replaced by an explicit, testable resolution | 002, 005, 011, 105 |
| SD-2 | Reset in a controlled field proposes the control's **native default** (`defaultValue` option, else the host's `value` attribute or text), not React's `defaultValue ?? initialValue` (the first controlled value) | native reset restores the DOM default; this keeps the reset a native algorithm and keeps `dirty` consistent | 106, 104 |
| SD-3 | `onFocusChange`, `onKeyDown`/`onKeyUp` `continuePropagation`, `isHovered`, `isFocused`, `isFocusVisible` have no counterpart | native events and pseudo-classes cover them; `continuePropagation` is a React-event mechanism | 115 |
| SD-4 | `validationState`/`ValidationState` not adopted | deprecated alias of `isInvalid` (form D-1) | none |
| SD-5 | `isRequired` always writes the native `required` attribute. The source writes `aria-required` instead when the behaviour is `aria` | `native` `required` already carries the textbox's required semantics, the form's `novalidate` stops blocking in `aria` mode, and the controller does not know a form's behaviour at write time. A field-level `aria` override inside a native form therefore still has the browser enforce `required` (documented in the form family) | 004, 103 |
| SD-6 | The supported input types are the six text types plus `<textarea>`; the source accepts any `type` string | the other types have their own families (number, date, colour) with their own buffers | 101, 102 |
| SD-7 | `aria-errormessage` is never written; the error part is referenced through `aria-describedby` | the form family's relationship projection (form 5.1) | 004 |
| SD-8 | `isRequired` has no token (`data-required`); use native `:required` | the shared token vocabulary has no `required` | 001 |
| SD-9 | `value` has no attribute and `default-value` does | a `value` attribute would make `<ui-text-field value="x">` silently controlled, and typing would then be reverted until the host answers | 3.1 |
| SD-10 | `placeholder`, `label`, `description` and `errorMessage` are host parts or native attributes, not root props | the source's own composition already moves `placeholder` to `Input`; the rest are the form family's parts | 004, 006 |
| SD-11 | A request for an edit made while composing is raised once at composition end (reason `composition`); the source's React `onChange` fires on every composing input | the brief: no destructive formatting during partial native edits; one request per proposal | 003 |

### 11.2 Proposals (not approved until the orchestrator decides)

| ID | Proposal | Why | Cases |
| --- | --- | --- | --- |
| P-1 | The request event is `ui-value-request` and the committed-change notice is `ui-value-change` (uncontrolled only), not `ui-input-request` (TF-01, TF-03) | see section 0 | 002, 005, 105 |
| P-2 | `propose(value)` and `composing` as dependant-facing surface (TF-07) | search-field needs one empty-value request; synthesising `input` events cannot be done faithfully | 108 |
| P-3 | Synchronous revert of an unaccepted controlled edit, with late-acceptance caret restoration (TF-02) | deterministic convergence | 005, 107 |
| P-4 | `defaultValue` writes `control.defaultValue` with conditional restore (TF-04) | native reset restores to it | 104 |
| P-5 | `disabled`, `readOnly`, `required` options write the native attribute (TF-05) | the source exposes them as root props; the native attribute stays the authority | 103 |
| P-6 | Supported type set and failure for the rest (TF-06) | other families own them | 101 |
| P-7 | Touch edit attempts that the host refuses still mark `touched` after blur (D-2 below) | `touched` is "an edit was made, then the control lost focus"; the user did edit | 007 |
| P-8 | `focus()` on the element forwards to the input part (overrides `HTMLElement.focus`) | the source's `ref` capability to direct focus | 113 |

### 11.3 Recorded smaller points

- D-1: `ui-form`'s `FormHandle.validation(name)` does not see text fields; use `validation()` on the text field.
- D-2: `touched` follows the form family's definition; a refused edit counts as an edit attempt.
- D-3: A disconnect destroys the attachment; the retained control element keeps its own string, so reconnecting an uncontrolled field keeps the user's text. No `preserve()` is needed.
- D-4: `bfcache` and session-history form restoration is browser behaviour that writes the control without `input` events; in controlled mode the next sync point (any `update`, `refresh` or resolution) overwrites it with the accepted string. Not tested (an evidence gap: Playwright cannot restore a form from session history in the harness page).
- D-5: Real IME is available only through Chromium's CDP and Firefox's native `insertText`; WebKit and the synthetic rows are protocol evidence only, and no manual-assistive-technology or device-keyboard evidence is claimed (TF-11).

### 11.4 Contract issues for the orchestrator

TF-01 to TF-11 are in section 0 with recommendations. Two further items that need no decision but should be visible:

1. **`events: 'manual'` leaves `invalid` and `focusout` unhandled** (form contract 3.2 says the manual field listens to none of the control's events; the code agrees). This family therefore uses `events: 'native'` and orders its listeners first (5.5). Any other consumer with a controlled value will hit the same constraint (number-field, date-field). A form-family change that wires `invalid` and `focusout` natively in manual mode would simplify them. It is not required here.
2. **`attachField` and `lifetime` double ownership of the root attribute.** TF-08. Dependants that build on `attachTextField` (search-field) will have a third `data-ui-root` writer on the same element and need the same "write your own value last" rule.

### 11.5 Approval

Set `contract-ready` only after the orchestrator has resolved TF-01 to TF-11, decided the proposals and hashed the final text. Until then no implementation or test code exists for this family.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 35be224. These amendments override anything above that conflicts with them.

- **A-1 (TF-01).** The request event is `ui-value-request`: for a text field the string is the committed value. `ui-input-request` stays reserved for families whose edit buffer is separate from the committed value (number, date, time, colour, combobox query). This is the shared rule for later field families.
- **A-2.** TF-02, TF-03, TF-04, TF-06, TF-07 (`propose(value)` and `composing` are approved as the dependant-facing surface), TF-08 (rewrite `data-ui-root="text-field"` after `attachField`), TF-10 and TF-11 are accepted as written.
- **A-3 (TF-05 amended, SD on `isRequired` rejected).** Source parity: the `required` option writes native `required` only when the effective validation behaviour is `native`; in `aria` mode it writes `aria-required="true"` instead and never the native attribute, so a field outside `ui-form` does not block native submission. A host-authored `required` attribute stays host-owned. Add cases for both modes, inside and outside `ui-form`.
- **A-4 (TF-09).** No form change in this revision; use `events: 'native'` as proposed. The manual-mode gap is recorded for the number-field and date-field contracts.
- **A-5.** The remaining SD-1 to SD-11 and D-1 to D-5 are recorded as orchestrator-classified compatibility differences, not user-approved deviations. Keep the 205-case matrix; do not trim generated finite variants.
- **A-6.** Under heavy machine load WebKit pointer input can be lost (decisions D-039, D-043); prefer keyboard and `fill` input except where a requirement is about the pointer.
- **A-7.** Before implementing: delete your untracked draft of this contract, then `git merge --ff-only components/implementation`.

## Orchestrator extension (revision 2)

- **A-R2-1 (D-067).** Additive: `TextFieldReason` gains `'clear'`, and the handle's `propose(value, reason?)` takes an optional reason (default `'command'`, the existing reason TEXT-FIELD-108 asserts; corrected at integration). It exists for search-field's clear button and Escape. Nothing else changes: every existing TEXT-FIELD case passes unmodified, and one new TEXT-FIELD case proves the reason reaches `ui-value-request` and `ui-value-change`.

## Orchestrator correction (follow-up A-R2-2)

Applied on branch `comp/followups`, after the revision 2 extension above.

- **A-R2-2 (fixed).** An uncontrolled field's `PROPOSE` now adopts the control's current value when it differs from the accepted value, before it compares or asks the host. A proposal made in the task after a native form reset therefore judges against the value the user sees. If that value already matches the proposal, the field asks nothing. The adoption refreshes validation and does not notify the host, as `REFRESH` does. The `propose` call passes the control's value in; the public handle is unchanged.
- Search-field's refresh before its clear is removed, because `PROPOSE` now covers it. Its other clear behaviour is unchanged.
- Case: `TEXT-FIELD-012 a clear proposed in the task after a native form reset adopts the DOM value and asks the host for nothing`. It failed before the fix (a spurious `request:clear:` was sent) and passes after it.
- Residual, for the orchestrator to decide: a reset observed through a proposal in that one task does not send its own `ui-value-change` with reason `reset`. The search-field workaround had the same silent adoption, so this is not a regression. A complete fix would observe the reset as it happens, not a task later, which changes the observation timing and is outside this follow-up.
