# Form family contract

Status: **DRAFT, revision 1, not frozen.** Drafted by the `form` worker (attempt `form-1`) from the brief, the exact source slice and the conventions. The orchestrator reviews, amends, hashes and freezes it before any implementation. Anything marked **Proposal** or **Issue** is not approved until the orchestrator says so; the worker cannot approve its own omissions.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `form`, Form |
| Owned parts | `Form`, `Label`, `Input`, `TextArea`, `Text`, `FieldError`, `Heading`, `Header`, `Keyboard` |
| Element tag | `ui-form` (the only custom element in this family) |
| Contract revision / hash | revision 1 / not hashed (`assignments-form.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/form.md`, sha256 `47333272f35dcfb5575cfdab23b37719fb7b8389bdbf7d538631da93bc7cb8e4` |
| Repository base commit | `e4d13af1991615ae6609ac578dd7b6b62fceccff` (branch `comp/form`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/form.json` (60 records, 1349 member rows) |
| Dependencies | none (shared foundation only). Integrated dependency commit: not applicable |
| Capabilities | K01 native form semantics, K07 value channels (see section 4: no value channel in this family), K12 naming, descriptions, validation, K13 submission, reset, restoration, K28 attachment lifecycle, K29 state projection |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files, not inferred from declarations:

- [Form.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Form.tsx): renders `<form noValidate={validationBehavior !== 'native'}>`, default `validationBehavior` is `native`, provides `FormValidationContext` (the `validationErrors` object, `?? {}`), and a nested `Form` ignores its parent's props.
- [FieldError.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/FieldError.tsx): renders nothing unless the context result is invalid; default content is `validationErrors.join(' ')`; renders nothing if the content is nullish; `elementType` default `span`; it is a `Text slot="errorMessage"`.
- [Label.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Label.tsx) (`elementType` default `label`), [Text.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Text.tsx) (`elementType` default `span`), [Heading.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Heading.tsx) (`h{level}`, level default 3), [Header.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Header.tsx) (`header`), [Keyboard.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Keyboard.tsx) (`<kbd dir="ltr">`).
- [Input.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Input.tsx) and [TextArea.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextArea.tsx): native element plus hover and focus-ring render state; `data-invalid` derives from `aria-invalid`.
- [useFormValidationState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/form/useFormValidationState.ts) and [useFormValidation.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/form/useFormValidation.ts): the realtime/display/commit model, server-error clearing and native `invalid`/`change`/`reset` listeners that this contract maps.
- Audit sections: "Form and structural field parts", "Common contract for this family", "TextField and its native parts", "Forms and validation", "Shared contracts" (value ownership, availability and validation, forms, composition) and "Parts outside the family navigation".

### Implementation level

| Part or variant | Level (shared-rules section 2) |
| --- | --- |
| `Input`, `TextArea`, `Label`, `Text`, `Heading`, `Header`, `Keyboard` | 1 native primitive. No element, no controller, no machine. |
| `FieldError` (an error container) and the `description` text | 2 declarative composition when unenhanced; the container's `hidden` state, text and ID relationships are written by the field controller when enhanced |
| `Form` (the native form plus the `ui-form` wrapper), field validation display | 3 native enhancement: flat machines over the native form, the native validity API and the field helpers in `src/internal/field.ts` |

The native form remains the submission, reset and constraint-validation boundary. Nothing in this family issues a network request, owns a submission queue, or infers loading or success from a `submit` event.

## 2. Public anatomy

### 2.1 What exists

| Public part | Representation | Selector or tag | Count |
| --- | --- | --- | --- |
| Form (enhanced) | element `ui-form` wrapping one native `<form>` | `ui-form`, `[data-ui-part="form"]` | exactly one `form` part per `ui-form` |
| Form (direct attachment) | the native `<form>` itself, or any wrapper element that owns one `form` part | `attachForm(root)` | one |
| Field (grouping) | any plain element that groups one control with its label, description and error | `[data-ui-part="field"]` | zero or more per form |
| Input / TextArea | native `<input>` / `<textarea>` marked as the field's control | `[data-ui-part="input"]` | exactly one per field |
| Label | native `<label>` (or any element when the label is not for a native control) | `[data-ui-part="label"]` | zero or one per field |
| Text (description) | any text element (default `<span>`) | `[data-ui-part="description"]` | zero or one per field |
| FieldError | any text container (default `<span>`, `<div>` for block content) | `[data-ui-part="error"]` | zero or one per field |
| Heading | native `<h1>` to `<h6>` | none | n/a |
| Header | native `<header>` | none | n/a |
| Keyboard | native `<kbd dir="ltr">` | none | n/a |

`Heading`, `Header`, `Keyboard` and a `Text` that is neither a description nor an error have no `data-ui-part` marker, no element and no controller. A host that marks them anyway has them ignored.

The brief's illustrative markup has the label, input, description and error as direct children of the `<form>`. That works natively and without enhancement, but it gives the controller no way to know which description belongs to which input once a form has a second field, so **this contract requires a `field` wrapper (Issue 1)**. A `field` wrapper that is itself an instance root (a `ui-*` element or `[data-ui-root]`) is a nested component, not a Form field: it binds its own field behaviour through `attachField` (section 3.4) and `ui-form` never binds it.

### 2.2 Enhanced markup

```html
<ui-form validation-behavior="native">
  <form id="account-form" data-ui-part="form" action="/account" method="post">
    <div data-ui-part="field">
      <label data-ui-part="label" for="email">Email</label>
      <input id="email" name="email" type="email" required data-ui-part="input">
      <span data-ui-part="description">Use your work address.</span>
      <span data-ui-part="error" hidden></span>
    </div>
    <div data-ui-part="field">
      <label data-ui-part="label" for="bio">About you</label>
      <textarea id="bio" name="bio" rows="3" minlength="10" data-ui-part="input"></textarea>
      <div data-ui-part="error" hidden></div>
    </div>
    <button type="submit" name="intent" value="save">Save</button>
    <button type="reset">Reset</button>
  </form>
</ui-form>
<button type="submit" form="account-form" name="intent" value="draft">Save draft</button>
```

```js
import '@keel/design-system/elements/form';

const form = document.querySelector('ui-form');
form.options = {
  validationBehavior: 'native',
  validationErrors: { email: 'That address is already registered.' },
  fields: {
    email: { validate: (value) => (value.endsWith('@example.com') ? true : 'Use an example.com address.') },
    bio: { validate: (value) => (value.length >= 10 ? true : ['Write at least ten characters.']) },
  },
};
```

Direct attachment (no custom element):

```js
import { attachForm, attachField } from '@keel/design-system/behaviours/form';

const handle = attachForm(document.getElementById('account-form'), {
  validationErrors: serverErrors,
  fields: { email: { validate } },
});
handle.update({ validationErrors: nextServerErrors }); // a new object is a new server snapshot
handle.destroy();                                      // idempotent
```

`attachForm(root)` accepts the `<form>` itself or a wrapper that owns exactly one `[data-ui-part="form"]` `<form>`.

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| `attachForm` on a disconnected root, or on a root that already has a `form` attachment | throws `Error` (shared lifetime rule) |
| wrapper root with zero or more than one owned `form` part, or a `form` part that is not an `HTMLFormElement` | `attachForm` throws; `ui-form` reports it with `reportError` and stays `data-ui-ready="false"` until fixed |
| a `field` wrapper with zero or more than one owned `input` part | that field is unmanaged (stays fully native); the problem is reported once per wrapper and reason with `reportError`; the form stays ready |
| a `field` wrapper with more than one `label`, `description` or `error` part | the field is unmanaged and reported, as above |
| an `input` part that is not an `<input>`/`<textarea>`, or is an `<input>` of type `checkbox`, `radio`, `file`, `hidden`, `image`, `button`, `submit` or `reset` | the field is unmanaged and reported. Those controls belong to the checkbox, radio-group, file-trigger and button families, which call `attachField` with their own sources. |
| a field whose control is associated with a different form (`control.form !== the form part`), including an external control through the `form` attribute | the field is not bound by this `ui-form`. It remains fully native. |
| a `field` wrapper that is an instance root (`ui-*`, `[data-ui-root]`), or any part inside one | excluded from this form's queries (shared boundary rule); the nested component owns it |
| two fields with the same `name` | both are managed; server errors are keyed by name, so both show them, and clearing is by name |
| a field whose control has no `name` | managed; server errors cannot reach it (there is no name to key on); `fields` options cannot configure it |
| removing or replacing any part, wrapper or control while attached | follows the refresh lifecycle (section 6.3); stale bindings are destroyed before replacements are bound |

The `ui-form` element's required structural part is the `form` part. A field is dynamic content, so adding or removing field wrappers reconciles in place and never reattaches the form.

## 3. API

### 3.1 Options

Options are camelCase and `update(options)` replaces the complete snapshot (omitted fields revert to their defaults).

```ts
export type ValidationBehavior = 'native' | 'aria';
export type ValidationErrors = Readonly<Record<string, string | readonly string[]>>;
export type ValidateResult = string | readonly string[] | boolean | null | undefined;

/** A plain snapshot of ValidityState (not the live object). */
export interface ValidityDetails {
  badInput: boolean; customError: boolean; patternMismatch: boolean; rangeOverflow: boolean;
  rangeUnderflow: boolean; stepMismatch: boolean; tooLong: boolean; tooShort: boolean;
  typeMismatch: boolean; valueMissing: boolean; valid: boolean;
}
export interface ValidationResult {
  isInvalid: boolean;
  validationErrors: readonly string[];
  validationDetails: ValidityDetails;
}

export interface FieldSettings<V = string> { // per submitted name; V is string for native text controls
  validate?: (value: V) => ValidateResult;
  invalid?: boolean;                        // controlled isInvalid; undefined means not controlled
  validationBehavior?: ValidationBehavior;  // field override
}
export interface FormOptions {
  validationBehavior?: ValidationBehavior;  // default 'native'
  validationErrors?: ValidationErrors | null;
  fields?: Readonly<Record<string, FieldSettings>>;
  onViewChange?: (change: ViewChange) => void;   // direct attachment; the element replaces it with ui-view-change
}
export interface FormViewDescriptor {
  error: HTMLElement;                       // the host-content error part to render into
  names: readonly string[];
  isInvalid: boolean;
  validationErrors: readonly string[];
  validationDetails: ValidityDetails;
}
export interface ViewChange {
  view: FormViewDescriptor;
  revision: number;                         // monotonic within one live form owner, starts at 1
  reason: 'attach' | 'edit' | 'commit' | 'invalid' | 'submit' | 'server-errors' | 'reset' | 'options' | 'refresh';
}
export interface FormHandle extends Controller<FormOptions> {
  refresh(argument?: { viewRevision?: number }): void;
  /** Displayed validation of the first managed field with this name, or null. */
  validation(name: string): ValidationResult | null;
  /** The server snapshot minus the names whose display has been cleared (see 4.2). */
  remainingServerErrors(): ValidationErrors;
}
export function attachForm(root: HTMLElement, options?: FormOptions): FormHandle;
```

The element exposes `options` (complete snapshot, excluding `onViewChange`), `refresh(argument?)`, `validation(name)` and one scalar attribute `validation-behavior` (`native` | `aria`; an absent or invalid value is "not set"). Everything else is structured and property-only.

### 3.2 Field attachment (shared by the family and its consumers)

`ui-form` binds its own field wrappers through the same public function that other families (text-field, number-field, checkbox, radio-group, select, combobox and the date families) call from their controllers, so there is one validation implementation.

```ts
export interface FieldSource<V> {
  /** The accepted value used by validate(), empty and dirty. */
  value(): V;
  /** The reset baseline used by dirty. */
  baseline(): V;
  /** Default `Object.is`, with shallow comparison for arrays. */
  equals?(a: V, b: V): boolean;
  /** Default: value is '' (string) or an empty array. A placeholder never matters. */
  isEmpty?(value: V): boolean;
}
export interface FieldOptions<V = string> extends FieldSettings<V> {
  names?: readonly string[];                // default [control.name] when non-empty; server errors are looked up by every name
  source?: FieldSource<V>;                  // default: native control value/defaultValue
  events?: 'native' | 'manual';             // default 'native'
}
export interface FieldHandle<V = string> extends Controller<FieldOptions<V>> {
  /** manual driver: a live edit happened (equivalent to a native `input` event). */
  edited(): void;
  /** manual driver or an extra signal: an accepted value was committed (equivalent to a native `change` event). */
  commit(): void;
  /** Displayed validation. */
  validation(): ValidationResult;
  readonly names: readonly string[];
}
export function attachField<V = string>(root: HTMLElement, options?: FieldOptions<V>): FieldHandle<V>;
```

`attachField(root)` discovers `input` (required, one), `label`, `description` and `error` with the shared part helpers; the root is the field wrapper. With `events: 'native'` the field listens for the control's `input`, `change`, `invalid` and `focusout` events. With `events: 'manual'` it listens to none of them: a consumer that owns a controlled value calls `edited()` and `commit()` itself, after its own accept/reject step, so a refused request never clears a server error. Under both settings the field listens to its form's `submit` (capture) and `reset`.

A field finds its form with `formOf(control)` and gets its validation behaviour default and server snapshot from the per-form context (section 6.5). The context works in either attachment order; with no `ui-form` attached it supplies the defaults (`native`, no errors).

`FieldOptions.control` (a validity carrier other than the `input` part, needed by checkbox and radio groups) is **not** included (Issue 6).

### 3.3 Events

Only one registered event is used: **`ui-view-change`** (non-cancelable, bubbles, composed, dispatched on the `ui-form` host) with detail `ViewChange`, and only for an error part marked `data-ui-content="host"`. This is the shared "host-rendered view" protocol of shared-rules section 3 applied to FieldError's render function. The family dispatches **no** `ui-value-request`, `ui-input-request`, `ui-value-change` or any other event. Native `input`, `change`, `invalid`, `submit` and `reset` events are untouched, are never re-dispatched, and keep their native ordering and counts.

### 3.4 Part attributes (host-authored, read by the controller)

| Attribute | On | Values | Meaning |
| --- | --- | --- | --- |
| `data-ui-validation-behavior` | field wrapper | `native` \| `aria` | declarative field override (below `fields[name].validationBehavior`, above the form default) |
| `data-ui-content` | error part | `host` | the host renders the error content; the controller never writes its text (4.3) |

Precedence for a field's effective behaviour: `fields[name].validationBehavior` (or `FieldOptions.validationBehavior`), then `data-ui-validation-behavior`, then the form's behaviour, then `native`.

## 4. API mapping

Source rows come from the slice. "Disposition" uses the contract-compilation vocabulary. Rows for members that exist only to be spread onto a DOM element are grouped into enumerated native attribute groups; every behavioural member has its own row.

### 4.1 Form (`Form`, `FormProps`, `FormContext`, `SharedFormProps`, `ValidationErrors`)

| Source member | Source behaviour and default | Class | Keel surface | Type, default, update semantics, owner | Req | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `Form` (component) | renders `<form>`, provides validation and server-error context | behaviour | `ui-form` element or `attachForm`, wrapping a native `<form>` | host owns the form and its markup; controller owns the enumerated fields in section 5 | FORM-001, 011 | implement |
| `FormProps.action` | string or `(FormData) => void` | native-platform / framework-integration | native `action` attribute on the form | host-owned, never written. The function form is React-only | FORM-001 | native equivalent; function form: integration deferred (a host `submit` listener is the equivalent) |
| `FormProps.method` | `get`/`post`/`dialog` | native-platform | native `method` attribute | host-owned | FORM-001 | native equivalent |
| `FormProps.encType` | three enctypes | native-platform | native `enctype` attribute | host-owned | FORM-001 | native equivalent |
| `FormProps.target` | `_self`/`_blank`/`_parent`/`_top` | native-platform | native `target` attribute | host-owned | FORM-001 | native equivalent |
| `FormProps.autoComplete` | `on`/`off` | native-platform | native `autocomplete` attribute | host-owned | FORM-001 | native equivalent |
| `FormProps.autoCapitalize` | enumerated | native-platform | native `autocapitalize` attribute | host-owned | FORM-001 | native equivalent |
| `FormProps.onSubmit` | submit callback | native-platform | native `submit` event | untouched; submitter identity (`event.submitter`) stays native | FORM-001, 009 | native equivalent |
| `FormProps.onReset` | reset callback | native-platform | native `reset` event | untouched; observed by field owners (6.2) | FORM-005 | native equivalent |
| `FormProps.onInvalid` | called for each invalid field | native-platform | native `invalid` event (does not bubble; listen on the control or in capture on the form) | observed by native-mode fields, which call `preventDefault()` on it (6.2) | FORM-002, 003 | native equivalent |
| `FormProps.validationBehavior` | `native` \| `aria`, default `native`; aria sets `noValidate` | behaviour | option `validationBehavior`, attribute `validation-behavior` on `ui-form` | enum `native`/`aria`, default `native`. Explicit option over attribute over default (base). Update re-evaluates every field and re-projects `novalidate` | FORM-002 | implement |
| `FormProps.validationErrors` | `Record<name, string \| string[]>`, `?? {}` | behaviour | option `validationErrors` | `ValidationErrors \| null \| undefined`, default none; property only. A snapshot is **new when its object identity differs** from the previous snapshot; identity is what re-shows cleared errors (4.2) | FORM-004 | implement |
| `FormProps.role` | `search` \| `presentation` | native-platform | native `role` attribute | host-owned | FORM-011 | native equivalent |
| `FormProps` group `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `id`, `dir`, `lang`, `hidden`, `inert`, `translate` | global attributes | native-platform | the same native attributes on the form | host-owned, never written | FORM-011 | native attribute group |
| `FormProps` group event handlers `onClick…onTransitionStartCapture` (73 members from `GlobalDOMAttributes<HTMLFormElement>`) | React handler props | framework-integration | native DOM listeners on the form or host | none | n/a | framework-only; native listeners are the equivalent |
| `FormProps.children`, `className`, `style`, `render`; `DOMProps`, `DOMRenderProps`, `StyleRenderProps` | React composition and styling | framework-integration / appearance | none | none | n/a | framework-only / appearance deferred (no stylesheet or inline style in this phase) |
| `FormProps.suppressHydrationWarning` | React-only | framework-integration | none | none | n/a | framework-only |
| `FormContext` | provides form props to descendants; a nested Form ignores its parent | framework-integration | per-form context keyed by the `<form>` element (6.5); a nested form (a different `<form>` element) is independent by construction | internal | FORM-015 | native equivalent (shared controller) |
| `FormValidationContext`, `useFormValidationState`, `useFormValidation` | server errors and the validation state/DOM binding | behaviour | `attachField` plus the context | see sections 4.2 and 6 | FORM-002 to 005, 010 | implement |
| `ValidationErrors` | `Record<string, string \| string[]>` | behaviour | type `ValidationErrors` | falsy entries are ignored | FORM-004 | implement |
| `ValidationState` (`valid`/`invalid`) and `validationState` props | deprecated alias of `isInvalid` | compatibility | none | none | n/a | not adopted (deprecated; use `invalid`). Recorded difference D-1. |

### 4.2 Field validation (`useFormValidationState` semantics mapped onto fields)

| Source concept | Source behaviour | Keel mapping | Req | Disposition |
| --- | --- | --- | --- | --- |
| `isInvalid` (controlled) | highest precedence; shows `isInvalid` with no messages | `FieldSettings.invalid`. `undefined` means not controlled. `false` actively hides every other error (precedence is preserved) | FORM-107 | implement |
| `validate(value)` | sync; `ValidationError \| true \| null \| undefined`; not run for `value == null` | `FieldSettings.validate(value: string)`; results: non-empty string, array of non-empty strings; `true`, `false`, `''`, `null`, `undefined` and `[]` mean no error. A thrown error or a thenable is reported once with `reportError` and counts as no error. Async validation is not provided | FORM-003, 104 | implement; async: difference D-6 |
| `serverErrors` | per name; new snapshot (new identity) shows, user change clears | 4.2.1 | FORM-004 | implement |
| `builtinValidation` | native validity, committed on `invalid`/`change` | native control validity, with customError excluded | FORM-003 | implement; aria mode: Proposal P-1 |
| `realtimeValidation` | controlled, then server, then client, then builtin; drives `setCustomValidity` in native mode | `custom(ctx)`: controlled, then server, then client. Native mode writes `setCustomValidity(messages.join(' ') or 'Invalid value.')` while invalid, `''` otherwise, only while the control is enabled | FORM-002 | implement |
| `displayValidation` | native: controlled, server, committed. aria: controlled, server, client, builtin, committed | native: controlled, server, committed. aria: controlled, server, client, committed. `committed` is the last commit result (4.2.2) | FORM-002, 105, 106 | implement |
| `commitValidation` | on native `change`, on `invalid` when nothing is already displayed; also clears server errors | `change` or `commit()`: commit and clear. `invalid`: commit and clear only if nothing is currently displayed invalid | FORM-004, 105 | implement |
| `resetValidation` | on form `reset`: displayed state to valid, server errors cleared | form `reset` event (6.2): committed valid, server cleared, edited/touched cleared | FORM-004, 005 | implement |
| `useFormValidation` first-invalid focus | on `invalid`, if this is the form's first invalid element and the event is not default-prevented: focus it, set keyboard modality, `preventDefault()` | native-mode managed fields call `preventDefault()` on `invalid` and focus the control when it is the first element in `form.elements` with `validity.valid === false` and the event was not already prevented. Keyboard modality is not forced (D-4) | FORM-105 | implement |
| `title=""` write on the control (Firefox bug 605277) | prevents the title appearing in the validation bubble | not written (D-3) | FORM-006 | not adopted |
| `form.reset` monkey patch (ignore React-driven resets) | React server-action integration | none | n/a | framework-only (D-5) |

#### 4.2.1 Server-error rules (the documented messages)

A field's server messages are the concatenation, over each of its `names`, of the entries of `validationErrors[name]` (a string or array; falsy entries dropped). The rules, which FORM-004 tests:

1. A snapshot is **shown** when it is first supplied and whenever the supplied `validationErrors` object has a different identity from the previous snapshot. Showing a new snapshot clears the form context's cleared-names set.
2. A name is **cleared** when a managed field with that name commits an accepted value edit: a native `change` event (`events: 'native'`), or `commit()` (`events: 'manual'`, called after the consumer accepted the value). A `change` that the consumer refused is the consumer's business: with `events: 'manual'` it never calls `commit()`. Typing (`input` events) alone never clears.
3. A name is also cleared by a form `reset` (every name in the snapshot, whether or not a field currently exists for it).
4. Clearing is by name, and only for that name. Another name's messages stay.
5. A cleared name stays cleared for the life of that snapshot object, including across field replacement (FORM-010) and, for a `ui-form` element, across disconnect and reconnect (Proposal P-4). It returns only when a new snapshot object is supplied.
6. A native-mode `invalid` event does not clear a name that is already displaying (a user who has not changed the value cannot clear it by retrying submission).
7. `validationErrors: null` or `undefined` or `{}` is a new snapshot with no messages.
8. A snapshot is treated as immutable. Mutating it in place is unobserved.

#### 4.2.2 The commit result

`committed` is computed when a commit is accepted: the client (`validate`) result if it has messages, else the native constraint result if the control has a constraint failure (customError excluded, message from the browser's `validationMessage` sampled with custom validity momentarily cleared), else valid. It stays unchanged until the next commit or reset (as in the source: a native-mode error persists until the next `change`).

### 4.3 FieldError

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `FieldError` | renders only while the context result is invalid and the content is non-nullish | behaviour | the `error` part. Hidden (`hidden` attribute written) unless the field's displayed validation is invalid **and** the content is non-empty | FORM-007, 102 | implement |
| default content | `validationErrors.join(' ')` | behaviour | **auto mode (default)**: the controller writes the part's `textContent` as the displayed messages joined by one space, only when they change. Restored on destroy only if the text still equals the last write | FORM-102 | implement |
| `children` render function over `{isInvalid, validationErrors, validationDetails}` | host content | host-rendering | **host mode**: the part carries `data-ui-content="host"`. The controller never writes its content. Each change of the displayed result is announced as `ui-view-change` / `onViewChange` with a `ViewChange`. The part stays `hidden` and unreferenced until the host calls `refresh({viewRevision})` for that revision (or a later one) and the part has non-empty content. A plain `refresh()` does not acknowledge. A displayed-valid result hides the part at once | FORM-102 | implement (Issue 3) |
| `elementType` (default `span`) | element choice | native-platform | the host chooses the element (`span`, `div` for block content, `p`) | FORM-007 | native equivalent |
| `FieldErrorContext` | delivers the result | framework-integration | the per-field display result, read with `FieldHandle.validation()` / `FormHandle.validation(name)` | FORM-102 | native equivalent |
| `FieldErrorRenderProps`, `ValidationResult` (`isInvalid`, `validationErrors`, `validationDetails`) | result shape | behaviour | `ValidationResult` type (3.1); `validationDetails` is a plain snapshot of the 11 `ValidityState` flags | FORM-003 | implement |
| `className`, `style`, `render`, global DOM attributes (71 from `GlobalDOMAttributes<HTMLDivElement>`) | React and styling | framework-integration / appearance | host attributes on the part | n/a | framework-only / native attribute group |

### 4.4 Label, Text, Heading, Header, Keyboard

| Source member | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- |
| `Label` (`elementType` default `label`, `htmlFor`, `form`, global attributes, `LabelContext`) | native-platform | native `<label for>` or wrapping label; for a non-native label the controller adds `aria-labelledby` (6.4). `Label` group: `htmlFor`→`for`, `form`, `id`, `className`/`style`/`render`/handlers excluded | FORM-006, 007 | native equivalent plus relationship projection |
| `Text` (`elementType` default `span`, `slot`, `TextContext`) | native-platform | `description` (`slot="description"`) and `error` (`slot="errorMessage"`) parts. A `Text` with another slot has no marker and no behaviour | FORM-007 | native equivalent |
| `Heading` (`level` default 3) | native-platform | native `<h1>`…`<h6>`; the host chooses the element. Default level 3 is a host decision | FORM-008 | native equivalent (D-8) |
| `Header` | native-platform | native `<header>` | FORM-008 | native equivalent |
| `Keyboard` | native-platform | native `<kbd>`; the recommended markup is `<kbd dir="ltr">` (the source adds `dir="ltr"`). It installs no shortcut handler | FORM-008 | native equivalent (D-8) |
| `KeyboardProps` (from `useKeyboard`: `isDisabled`, `shortcuts`, `allowRepeats`, `allowComposing`), `KeyboardShortcutBindings`, `KeyboardEvents`, `KeyboardEvent` | behaviour (K06) | not this family: `Keyboard` as a component takes `HTMLAttributes`, not these. Keyboard shortcut policy belongs to K06 consumers | n/a | not applicable (name collision with the `useKeyboard` hook) |
| `HeadingContext`, `HeaderContext`, `KeyboardContext`, `LabelContext`, `TextContext`, `ContextValue`, `SlotProps` | framework-integration | none; slots are part names | n/a | framework-only |
| `className`, `style`, `render`, `children`, global attributes and handlers on all five | framework-integration / appearance | host attributes and native listeners | n/a | framework-only / appearance deferred |

### 4.5 Input and TextArea

| Source member | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- |
| `Input`, `TextArea` | native-platform | native `<input>`/`<textarea>` with `data-ui-part="input"` | FORM-007 | native equivalent |
| `value`, `defaultValue`, `onChange` | behaviour | native `value`/`defaultValue` and the native `input`/`change` events. **The native control is the authority**; no controller write after attach, no event re-dispatch, no `ui-value-request` (section 4.7) | FORM-007, 013 | native equivalent |
| `disabled`, `readOnly`, `required` | native-platform | native attributes, host-owned, read for projection (`disabled`, `readonly` tokens); `required` is native and is not projected | FORM-009, 103 | native equivalent |
| `name`, `form` | native-platform | native; `name` keys server errors and `fields`; `form` selects the owning form | FORM-001, 009 | native equivalent |
| `type` (Input), `inputMode`, `enterKeyHint`, `autoComplete`, `autoCorrect`, `spellCheck`, `autoCapitalize`, `autoFocus`, `placeholder`, `size`, `step`, `min`, `max`, `minLength`, `maxLength`, `pattern`, `list`, `multiple`, `accept`, `capture`, `src`, `alt`, `width`, `height`, `dirName`, `rows`, `cols`, `wrap`, `formAction`, `formEncType`, `formMethod`, `formNoValidate`, `formTarget`, `popover*` | native-platform | the same native attributes, host-owned. The constraint attributes (`required`, `pattern`, `minlength`, `maxlength`, `min`, `max`, `step`, `type`) drive native validity, which the field reads | FORM-003 | native attribute group |
| `aria-invalid` | native-platform / behaviour | **controller-owned on managed fields**: `"true"` while the field displays invalid, removed otherwise (existing CSS keys on `[aria-invalid='true']`). Host-authored on unmanaged controls | FORM-002, 006 | implement |
| `aria-describedby`, `aria-labelledby` | native-platform | host tokens preserved; the controller merges and removes only its own tokens (6.4) | FORM-006 | implement |
| other ARIA group (`aria-label`, `aria-controls`, `aria-autocomplete`, `aria-activedescendant`, `aria-required`, `aria-readonly`, …) and global attributes | native-platform | host-owned, never written | FORM-007 | native attribute group |
| `HoverEvents` (`onHoverStart`, `onHoverEnd`, `onHoverChange`) and `isHovered` | native-platform / appearance | CSS `:hover`; native `pointerenter`/`pointerleave` | n/a | native equivalent (no event added) |
| `InputRenderProps` `isFocused`, `isFocusVisible` | native-platform | CSS `:focus`, `:focus-visible`; no mutable duplicate | n/a | native equivalent |
| `InputRenderProps` `isDisabled`, `isInvalid` (`data-disabled`, `data-invalid`) | native-platform | `:disabled` and `[aria-invalid="true"]` on the control; the `disabled` and `invalid` tokens on the field wrapper (section 7) | FORM-103 | native equivalent plus projection |
| `FocusEvents`, `FocusableProps`, `FocusableOptions`, `FocusableElement`, `AriaTextFieldProps`, `InputProps`/`TextFieldProps` from `react-aria` (hook inputs), `excludeFromTabOrder` | framework-integration | native `focus`/`blur`/`focusin`/`focusout`, `tabindex`; hook-level option types, not public API of this family | n/a | framework-only |
| `className`, `style`, `render`, `children`, `dangerouslySetInnerHTML`, `suppress*Warning`, `defaultChecked`, `slot` and the 168 handler props of the React DOM typings | framework-integration / appearance | none, or native listeners | n/a | framework-only / appearance deferred |
| `TextField`, `TextFieldProps`, `TextFieldRenderProps` | behaviour | belongs to the `text-field` family (depends on this one). Listed here only because the slice's closure includes them | n/a | provided by another family |
| `Key`, `Node` | collection types | not this family (collections) | n/a | not applicable |
| `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `StyleRenderProps`, `RenderProps`, `DOMRenderFunction`, `DOMRenderProps` | framework-integration / appearance | none | n/a | framework-only |
| `HoverEvent`, `HoverEvents` | native-platform | none (see above) | n/a | native equivalent |

`Group` is named by the audit among the shared parts but is **not** in this assignment's owned parts or slice; this contract does not cover it (Issue 7).

### 4.6 Keel additions with no source member

| Keel surface | Purpose |
| --- | --- |
| `fields` option, `FieldSettings` | per-name `validate`, `invalid`, `validationBehavior`: the React props that live on field components |
| `attachField`, `FieldOptions`, `FieldSource`, `FieldHandle` | the shared field attachment consumed by dependent families |
| `ViewChange`, `FormViewDescriptor`, `onViewChange`, `ui-view-change` | host rendering of FieldError content |
| `FormHandle.validation(name)`, `FormHandle.remainingServerErrors()` | read-only queries; the second supports reconnection (P-4) |
| attributes `data-ui-validation-behavior`, `data-ui-content="host"` | declarative field override and host-content marker |
| tokens `dirty`, `touched`, `empty` | Keel policies, not inherited selectors (brief, "Behaviour and DOM projection") |

### 4.7 Value channels and form contract

The brief asks every contract to specify channels and to mark non-value families not applicable.

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Native control value (`Input`, `TextArea`) | none: the native element is the authority | the `value` attribute / `defaultValue`, restored by native reset | none | n/a: native edits are immediate | native reset restores `defaultValue`; the field then samples it (6.2) | the control's own `name`/`value` through `FormData(form, submitter)`. The family writes nothing to `FormData` and adds no hidden input or `ElementInternals` value |
| Server errors | `validationErrors` snapshot (host-owned, replaced by identity) | none | none | the host supplies a new snapshot | cleared by form `reset` (4.2.1) | not submitted |
| Field validity override | `FieldSettings.invalid` (host-owned) | not controlled | none | the host sets it | unchanged by reset (host-owned) | not submitted |
| Field source (consumers) | `FieldSource.value()` (consumer-owned, may be controlled there) | n/a | none | the consumer calls `commit()` after accepting | the consumer's baseline | n/a |

**FORM-013 disposition (Proposal P-5): not applicable to the family's own parts.** `Form`, `Input`, `TextArea`, `Label`, `Text`, `FieldError`, `Heading`, `Header` and `Keyboard` have no controlled request/accept channel: a controlled Input in this system is the `text-field` family's `ui-value-request` protocol layered on the field described here. Substitute cases keep the intent of the brief item: the family dispatches no value or input request on any interaction, host assignments converge DOM, tokens, validation and `FormData`, and a `manual` consumer field keeps controlled semantics for server-error clearing (matrix, FORM-013 rows).

Exact `FormData`: the family never alters `FormData`. For the fixtures in the matrix: disabled controls are absent, `readonly` controls are present, an empty text input contributes `[name, ""]`, a checkbox that is unchecked contributes nothing (it is outside this family), controls associated by the `form` attribute from outside the form are present in tree order of association, and the submitter contributes its `name`/`value` last.

## 5. DOM ownership and semantics

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| `ui-form` host | children, `id`, `class`, `validation-behavior` attribute | `data-ui-ready` (shared base), `data-ui-root="form"` | n/a | base removes/updates; `data-ui-root` restored per lifetime |
| `<form>` (form part, or the root of a direct attachment) | `action`, `method`, `enctype`, `target`, `autocomplete`, `autocapitalize`, `id`, `role`, all other attributes, all listeners, host `novalidate` | `novalidate` (written as `""` **only** while the form's behaviour is `aria`; a native-mode form leaves a host-authored `novalidate` alone), `data-ui-state` (`invalid`) | submission, reset, `elements`, `requestSubmit`, `checkValidity` | each attribute restored to its original presence and value only if it still equals the last write |
| Field wrapper | everything | `data-ui-root="form-field"`, `data-ui-state` tokens (section 7) | n/a | as above |
| Control (`input` part) | `name`, `type`, `value`, `defaultValue`, `required`, `pattern`, `min*`/`max*`, `step`, `disabled`, `readonly`, `form`, `id`, `placeholder`, listeners, and any `aria-*` other than the two below | `aria-invalid`, `aria-describedby` (owned tokens only), `aria-labelledby` (owned token only, for a non-native label), **custom validity** (`setCustomValidity`). The controller never writes the control's `id`, `value`, `checked`, `disabled` or `readonly` | value, editing, caret, selection, events, validity flags, focus | attributes: conditional restore. Custom validity: cleared on destroy if this controller last wrote a non-empty message (a host call to `setCustomValidity` on a managed control is not supported: single owner) |
| Label | `for`, text, element type, `id` | `id` only if it needs one (non-native label) and lacks one | label activation focuses the control natively | generated `id` removed on destroy if unchanged |
| Description | text, element, `id` | `id` only if missing | n/a | generated `id` removed on destroy if unchanged |
| Error (auto mode) | element type, `id`, `hidden` initial state, initial text | `hidden` (present unless displaying), `textContent` (the messages), `id` only if missing | n/a | `hidden` restored to its original presence; text restored to the original only if it still equals the last write |
| Error (`data-ui-content="host"`) | everything including text | `hidden`, `id` only if missing | n/a | `hidden` as above; text never written |
| Heading, Header, Keyboard, other Text | everything | nothing | n/a | n/a |

Generated IDs use the prefix `ui-form-` plus a per-document counter (conventions section 3); an existing ID is never replaced. Host IDs are required to be unique in the document.

Semantics and focus: the control keeps native focus and editing. Tab order is native; the family adds no `tabindex`, no focus trap, no roving focus, no shortcut handling and no pointer handling. The only focus movement is the first-invalid focus after a failed native-mode submission (4.2). Accessible name comes from the native label (or `aria-labelledby` for a non-native label); the accessible description is the description part, plus the error part while an error is displayed.

Owned functional style properties: **none**.

### 5.1 Relationship projection (K12)

Uses `mergeTokens` and `projectFieldRelations` from `src/internal/field.ts` unchanged. After each accepted step the field projects `{label, description, error, invalid}` with the previous call's relations as the managed token set, so:

- the control's `aria-describedby` is the host's tokens in their original order, then the description's ID, then the error's ID (only while displayed invalid and the error has non-empty text, and, in host mode, only after acknowledgement);
- a host change to `aria-describedby`/`aria-labelledby` after attach takes effect immediately and is merged onto at the next projection (any state change or `refresh()`); the controller does **not** observe those attributes, in line with conventions section 6;
- on destroy the attribute is restored to its original value only if it still equals the last value the controller wrote.

`reportValidity()` from `field.ts` is **not** used: it ties `setCustomValidity` and `aria-invalid` to one message, whereas the source separates the realtime result (custom validity) from the displayed result (`aria-invalid`). `observeFormReset()` is not used either (Issue 2).

## 6. State machines

Three flat owners exist. They never share state; they message each other through the per-form context (6.5).

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per `ui-form` | until the element is garbage collected; not counted |
| form | `form` | one per `attachForm` | `attachForm` to `destroy` |
| field | `field` | one per managed field (`attachField`) | `attachField` to its `destroy` or the end of the form it belongs to |

### 6.1 Form owner (`form`)

States: `active`, `destroyed`.

Context: `options` (validated snapshot), `behaviour` (effective form behaviour), `snapshotId` (increments when the `validationErrors` object identity changes), `groups` (last observed field wrappers, by identity), `invalid` (any registered field displays invalid), `revision` (last issued view revision, starts 0), `acked` (highest acknowledged revision, starts 0).

Effects: `publish` (write behaviour and snapshot to the per-form context), `discover` (read the DOM for field groups, report `DISCOVERED`), `reconcile` (bind new wrappers, `update` kept ones, destroy removed ones, in that order: destroys first), `emitView`, `ackFields`, `clearAll`, `release`.

Resources: the lifetime (attachment), `data-ui-root` and `novalidate`/`data-ui-state` writes, form `reset` listener (for `clearAll`), the context publication (a `services` count, released at destroy), the owner itself.

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| active (initial) | `START {options}` | options valid | active | options, behaviour, `snapshotId` set | `publish`, `discover` | accepted |
| active | `OPTIONS {options}` | valid and not identical to the current snapshot | active | options, behaviour; `snapshotId` + 1 only if `validationErrors` identity changed | `publish`, `reconcile` (settings reach every field) | accepted |
| active | `OPTIONS` | identical object | active | none | none | ignored (no change) |
| active | `OPTIONS` | wrong type (non-enum behaviour, non-object `validationErrors` or `fields`, non-function `validate`, non-boolean `invalid`) | active | none | none | rejected (`attachForm.update` throws `TypeError` before sending, state unchanged) |
| active | `REFRESH {}` | none | active | none | `discover`, `reconcile`, `refreshFields` | accepted |
| active | `REFRESH {ack: n}` | `n <= acked` | active | none | none | ignored (obsolete acknowledgement) |
| active | `REFRESH {ack: n}` | `n > revision` | active | none | none | ignored (unknown revision) |
| active | `REFRESH {ack: n}` | `acked < n <= revision` | active | `acked := n` | `ackFields(n)`, `discover` | accepted |
| active | `DISCOVERED {groups}` | same identities and structure as `groups` | active | none | none | ignored (no structural change) |
| active | `DISCOVERED {groups}` | changed | active | `groups` | `reconcile` | accepted |
| active | `FIELD_INVALID {invalid}` (from the context) | equals `invalid` | active | none | none | ignored |
| active | `FIELD_INVALID {invalid}` | differs | active | `invalid` | none (commit projects the token) | accepted |
| active | `VIEW_REQUESTED {view, reason}` (from a host-mode field) | none | active | `revision + 1` | `emitView {view, revision, reason}` | accepted |
| active | `RESET_OBSERVED` (form `reset` event) | none | active | none | `clearAll` (clears every name in the snapshot) | accepted |
| active | `DESTROY` | none | destroyed | none | `release` (destroy every bound field first, unpublish, remove listeners, `owner.stop()`, `life.destroy()`) | accepted |
| destroyed | any | none | destroyed | none | none | ignored (destroyed) |

Reentrancy: `emitView` calls host code (`onViewChange`/`ui-view-change` listeners). Events the host sends back (`update`, `refresh`) are queued on the owner and processed after the current step. Effect order within a step: projection first (commit hook), then effects in listed order.

### 6.2 Field owner (`field`)

States: `pristine` (no commit result is invalid), `reported` (the last commit result is invalid), `detached` (terminal).

Context:

- `settings`: `validate`, `invalid`, `behaviour` (field override), `events`, `names`;
- `attr`: the wrapper's `data-ui-validation-behavior` value as last observed;
- `form`: `{behaviour, snapshotId, cleared: ReadonlySet<string>, errors}` as last received from the context;
- `observed`: `{value, baseline, disabled, readOnly, details: ValidityDetails (customError excluded), nativeMessage, client: readonly string[]}` from the last `observe` effect;
- `revision` (observation revision), `edited`, `touched`, `committed: ValidationResult`, `resetEpoch`, `pendingView: number | null`, `lastShown` (last result announced in host mode).

Derived, pure: `effective = settings.behaviour ?? attr ?? form.behaviour ?? 'native'`; `server = names.flatMap(...)` unless every name is in `form.cleared`; `custom = controlled(settings.invalid) ?? server ?? client ?? valid`; `display = native ? controlled ?? server ?? committed : controlled ?? server ?? client ?? committed`; `dirty = !equals(value, baseline)`; `empty = isEmpty(value)`.

The `observe {cause}` effect is where native state is read (and host `validate` is called). Order inside it: remember the control's current custom message; `setCustomValidity('')`; read value, baseline, `disabled`, `readOnly`, the validity flags and `validationMessage`; call `validate(value)` in `try/catch`; restore the remembered custom message; send `OBSERVED {cause, revision, observed}`. The following `syncValidity` effect writes the new custom message. So a native observation always precedes any outcome that depends on it, and the transient clearing is never visible (no event fires on `setCustomValidity`).

Effects: `observe {cause}`, `syncValidity`, `notifyForm` (to the context: `invalid` flag, `clear(names)`), `requestView {reason}`, `focusControl`, `scheduleResetSample {epoch}` (a `life.timeout(0)`), `release`.

Resources: the field lifetime (kind `form-field`, so one attachment, `data-ui-root` on the wrapper), listeners on the control (`input`, `change`, `invalid` (it does not bubble, so it is heard on the control itself), `focusout`) when `events: 'native'`, listeners on the form (`submit` capture, `reset`), the context subscription and registration, one timer while a reset sample is pending, the owner.

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| pristine (initial) | `START {options, parts, form}` | options valid | pristine | settings, names, form config | `observe {attach}` | accepted |
| pristine, reported | `OPTIONS {options}` | valid | same | settings replaced as a complete snapshot (omitted revert), `revision + 1` | `observe {options}` | accepted |
| pristine, reported | `OPTIONS` | invalid type | same | none | none | rejected |
| pristine, reported | `PARTS_CHANGED {parts}` | parts differ by identity | same | parts | `observe {refresh}` (projection re-runs; previous relations passed so old tokens are removed) | accepted |
| pristine, reported | `REFRESH` | none | same | `revision + 1` | `observe {refresh}` | accepted |
| pristine, reported | `FORM_CONFIG {behaviour, snapshotId, cleared, errors}` | `snapshotId` differs | same | form replaced; a new snapshot un-clears display | `observe {form-config}` | accepted |
| pristine, reported | `FORM_CONFIG` | only `behaviour` or `cleared` differs | same | form replaced | `observe {form-config}` | accepted |
| pristine, reported | `FORM_CONFIG` | identical | same | none | none | ignored |
| pristine, reported | `EDITED` (native `input`, or `edited()`) | none | same | `edited := true`, `revision + 1` | `observe {input}` | accepted |
| pristine, reported | `COMMITTED` (native `change`, or `commit()`) | none | same | `revision + 1` | `observe {commit}` | accepted |
| pristine, reported | `INVALID {event, first}` (native `invalid`) | effective is native | same | `revision + 1` | `observe {invalid}`; the listener has already called `preventDefault()` | accepted |
| pristine, reported | `INVALID` | effective is aria | same | none | none (the browser's own behaviour is left alone) | ignored (aria mode never blocks) |
| pristine, reported | `SUBMITTED` (form `submit`, capture) | effective is aria | same | `revision + 1` | `observe {submit}` | accepted |
| pristine, reported | `SUBMITTED` | effective is native | same | none | none | ignored (native blocking already ran) |
| pristine, reported | `BLURRED` (native `focusout`) | `edited` and not `touched` | same | `touched := true` | none (projection) | accepted |
| pristine, reported | `BLURRED` | otherwise | same | none | none | ignored |
| pristine, reported | `OBSERVED {cause, revision, observed}` | `revision` is older than the context's | same | none | none | ignored (stale observation) |
| pristine, reported | `OBSERVED {cause: attach \| options \| refresh \| form-config \| input}` | current revision | same | `observed` applied | `syncValidity`; `requestView` if the displayed result changed | accepted |
| pristine, reported | `OBSERVED {cause: commit}` | current revision | `reported` if the commit result is invalid, else `pristine` | `observed` applied; `committed` per 4.2.2; the field's names are cleared | `syncValidity`, `notifyForm {clear(names)}`, `requestView` | accepted |
| pristine, reported | `OBSERVED {cause: invalid}` | current revision, nothing currently displayed invalid | as commit | as commit | as commit, plus `focusControl` if `first` | accepted |
| pristine, reported | `OBSERVED {cause: invalid}` | current revision, something is already displayed invalid (for example a server error) | same | `observed` applied, `committed` and clearing unchanged | `syncValidity`, plus `focusControl` if `first` | accepted (does not clear what the user has not fixed) |
| pristine, reported | `OBSERVED {cause: submit}` | current revision | as commit, guarded like `invalid` for server clearing | as above | `syncValidity`, `requestView` | accepted |
| pristine, reported | `RESET` (form `reset`) | none | `pristine` | `committed := valid`, `edited := false`, `touched := false`, `resetEpoch + 1`, names cleared | `syncValidity`, `notifyForm {clear(names)}`, `scheduleResetSample {epoch}`, `requestView` | accepted (host cancelling the reset does not stop this; the sample corrects dirty and empty) |
| pristine, reported | `RESET_SAMPLE {epoch}` | `epoch` is the current one | same | triggers an observation | `observe {reset}` | accepted |
| pristine, reported | `RESET_SAMPLE {epoch}` | superseded | same | none | none | ignored (stale reset sample) |
| pristine, reported | `OBSERVED {cause: reset}` | current revision | `pristine` | `observed` applied | `syncValidity`, `requestView` | accepted |
| pristine, reported | `ACK {revision}` | `pendingView !== null` and `revision >= pendingView` | same | `pendingView := null` | none (projection reveals the part) | accepted |
| pristine, reported | `ACK {revision}` | otherwise | same | none | none | ignored |
| pristine, reported | `DISCONNECT` / `DESTROY` | none | `detached` | none | `release` (clear custom validity if written, cancel the reset timer, unregister, `owner.stop()`, `life.destroy()`) | accepted |
| detached | any | none | detached | none | none | ignored (destroyed; late callbacks are counted and dropped) |

Projection (the `commit` hook, run for every accepted step, before that step's effects): writes the control's `aria-invalid`, the relations (5.1), the error part's `hidden` and (auto mode) text, and the wrapper's `data-ui-state`. It reads no DOM except the current attribute values it merges onto.

Stale-work rules: `observe` results carry the observation `revision`; a validator that sends events while running (a host callback that calls `update`) queues them, and any result computed for an older revision is discarded. The reset sample carries `resetEpoch`. Nothing else is asynchronous.

### 6.3 Lifecycle table (form and element)

| Situation | Behaviour |
| --- | --- |
| initial attach | the form owner starts, publishes, discovers wrappers, binds each valid field (each runs `START`, `observe {attach}`); fields attached before the form (consumer elements) read the context default and are updated when the form publishes |
| complete options replacement | `OPTIONS` (6.1); omitted `fields`, `validationErrors`, `validationBehavior` revert to defaults; stale validators and settings disappear on the next observation |
| `refresh()` | re-discovers wrappers: a wrapper that is gone or no longer valid has its field destroyed (its attributes restored) before a replacement binds; a wrapper whose control, label, description or error part changed identity is rebound or has `PARTS_CHANGED`; kept wrappers re-observe |
| `refresh({viewRevision})` | as `REFRESH` plus acknowledgement (6.1) |
| mutation of a watched attribute or subtree | base MutationObserver schedules `refresh`; watched extras: `required`, `pattern`, `minlength`, `maxlength`, `min`, `max`, `step`, `type`, `readonly`, `form`, `name`, `data-ui-validation-behavior`, `data-ui-content` (plus the base's `id`, `disabled`, `data-ui-part`, `for`, `name`, …). `aria-*`, `hidden` and `novalidate` are not observed (the controller writes them) |
| disconnect | the element lifecycle releases the handle; `preserve()` returns `{validationErrors: remainingServerErrors()}` (P-4); fields destroy, timers cancel, listeners and context publication are released |
| reconnect | a new attachment (new owners, new generation): dirty and touched are recomputed from the DOM, display state is fresh except for server errors already cleared (P-4); previously issued view revisions are meaningless and a stale acknowledgement is ignored |
| adoption into another document | `disconnectedCallback` then `connectedCallback` in the new document; the old document's resources are released before the new ones are acquired |
| idempotent `destroy()` | second call has no effect; an old handle cannot mutate a later attachment on the same root |
| `update` with a control-mode switch | not applicable (no value channel) |

### 6.4 Native observations (what is read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| `control.value`, `defaultValue` | `observe` | `dirty`, `empty`, `validate` input |
| `control.validity`, `validationMessage` | `observe` (custom validity momentarily cleared) | native constraint result, message |
| `control.disabled` and `:disabled` (fieldset, first-legend exception) | `observe` | `disabled` token; custom validity not written to a disabled control |
| `control.readOnly` | `observe` | `readonly` token |
| `form.elements` order, `validity.valid` | the `invalid` listener | first-invalid focus |
| `label.control` | projection | native label vs `aria-labelledby` |
| `event.defaultPrevented` on `invalid` | the `invalid` listener | do not focus if a host already prevented it |

### 6.5 Per-form context (shared service, internal to this family)

Keyed by the `<form>` element in a `WeakMap`. Not a module-level singleton: each entry exists only while it has a publisher, a subscriber or a registered field, is counted as one `services` resource, and is removed when the last one leaves.

| Message | From | To | Meaning |
| --- | --- | --- | --- |
| `publish {behaviour, errors, snapshotId}` | form owner | every subscribed field (`FORM_CONFIG`) | new form configuration or snapshot; a new `snapshotId` empties `cleared` |
| `clear(names)` | a field after commit, or the form owner after reset | every subscribed field, the publisher | adds names to `cleared` |
| `invalid(flag)` | each field when its displayed result changes | the publisher (`FIELD_INVALID` from the aggregate) | form-level `invalid` token |
| `requestView(view, reason)` | a host-mode field | the publisher (`VIEW_REQUESTED`) | descriptor and revision issue |
| `ack(revision)` | the publisher | every subscribed field (`ACK`) | acknowledgement |

Order independence: a field attaching before the publisher reads defaults; a publisher attaching later notifies it. A publisher that is destroyed restores the default configuration to its fields (so a consumer field still attached falls back to `native`, no errors). With no publisher, host-mode views are not emitted and a host-mode error part therefore stays hidden: host mode requires `attachForm`/`ui-form` (documented).

### 6.6 Effect and ordering summary

For one native event (for example `change`): listener sends `COMMITTED`; the field transition accepts it (`revision + 1`) and schedules `observe`; commit hook projects (nothing changed yet); `observe` reads native state and runs `validate`; `OBSERVED` is processed (commit result computed, state may change); commit hook projects the new display; `syncValidity` writes the custom message; `notifyForm` reaches the context (other fields and the publisher receive their messages as queued events); `requestView` (host mode only). The browser's own `change` and `input` events are not delayed, altered or duplicated by any of this.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic/native counterpart |
| --- | --- | --- | --- | --- |
| `ui-form` | `data-ui-ready="true\|false"` | attached and reconciled, or waiting/failed | element lifecycle machine | none |
| `<form>` (form part, or direct root) | `data-ui-state` containing `invalid` | at least one managed field displays invalid | form owner `invalid` | `:invalid` is native and broader; no ARIA counterpart |
| `<form>` | `novalidate` (functional attribute) | form behaviour is `aria` | form owner `behaviour` | native `novalidate` |
| field wrapper | `data-ui-state` tokens, canonical order, subset of `disabled readonly invalid empty dirty touched` | see below | field owner and observed native state | `:disabled`, `[aria-invalid]`, native `readonly` |
| control | `aria-invalid="true"` | the field's displayed result is invalid | field `display` | the ARIA attribute itself (existing CSS keys on it) |
| control | `aria-describedby` / `aria-labelledby` | owned relationship tokens | 5.1 | ARIA |
| error part | `hidden` | not displaying an error (host mode: or awaiting acknowledgement) | field `display` and `pendingView` | native `hidden` |

Token definitions (subject: the field wrapper; owner: the field):

- `disabled`: the control matches `:disabled` (own attribute, disabled fieldset, first-legend exception respected);
- `readonly`: `control.readOnly` is true;
- `invalid`: the field's **displayed** validation is invalid (not realtime);
- `empty`: the accepted value is empty (`''` for native controls, `isEmpty` for a source); a placeholder, whitespace or `"0"` is not empty;
- `dirty`: the accepted value differs from the baseline (native: `value !== defaultValue`); reverting to the baseline clears it;
- `touched`: a live edit occurred and the control later lost focus (`focusout`); reset clears both `touched` and the edit mark. A blur with no prior edit leaves it unset.

Not projected: `data-ui-activity` and `data-ui-result` (the form never infers loading or success from `submit`), `required` (native), `open`, `selected`, `checked`, `mixed`, `pressed`, `current`, `stale`. No new extension attribute is proposed. Existing CSS aliases: none required beyond `aria-invalid`.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform. `styleOwnership: []` in the spec. `hidden` is the only visibility mechanism and is a semantic attribute, not styling.

## 9. Acceptance matrix

Projects: **all** means the case runs in Chromium, Firefox and WebKit with the same assertions. Every case is a named test in `packages/design-system/tests/browser/form.spec.js` whose title starts with its requirement ID. The spec uses `componentFile` with `entry: '/build/elements/form.js'`, `tags: ['ui-form']`, `verifyReleased: expectReleased`, `styleOwnership: []` and `controlledClock: true` (the only timer is the reset sample, advanced with `suite.advance(1)`). Behaviour-module cases import `/build/behaviours/form.js` in the page. Engine differences (the text of `validationMessage`, whether a click focuses a button in WebKit) are asserted structurally and recorded in a comment; no case is skipped.

"Native" cases need no scripting where stated; they are listed because FORM-007 and FORM-008 require the unscripted baseline.

### FORM-001 native form facilities

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-001 | Form.tsx | `method="post"`, urlencoded | form in a named iframe-target inside the fixture; `page.route` fulfils the request; fill and click the submit button | the request has method POST, the form's action URL, `Content-Type: application/x-www-form-urlencoded`, and body entries in order | all | `FORM-001 post with urlencoded encoding sends the action, method and entries` |
| FORM-001 | Form.tsx | `method="get"` | same, GET | the request URL carries the entries in its query string, no body | all | `FORM-001 get appends the entries to the action query` |
| FORM-001 | Form.tsx | `enctype` multipart and text/plain | same | the two content types and bodies | all | `FORM-001 multipart and text-plain encodings reach the request` |
| FORM-001 | Form.tsx | `target` names a browsing context | `target` set to the iframe's name | the response loads in that frame; the top page does not navigate | all | `FORM-001 target selects the browsing context that receives the response` |
| FORM-001 | Form.tsx | submitter inside | two submit buttons with `name`/`value` | `new FormData(form, event.submitter)` has the clicked button's entry last and not the other's | all | `FORM-001 the clicked submitter name and value are submitted` |
| FORM-001 | brief | submitter outside, associated by `form` attribute | `<button form="id" name value>` outside the form and outside `ui-form` | the entry is submitted; `event.submitter` is that button | all | `FORM-001 an external submit button associated by form attribute submits with its name and value` |
| FORM-001 | HTML | submitter overrides | `formaction`, `formmethod`, `formenctype`, `formtarget` on the submitter | the request uses the overrides | all | `FORM-001 submitter form overrides win over the form facilities` |
| FORM-001 | brief | implicit submission | focus a text field and press Enter in a form with a default button | exactly one `submit` event, submitter is the default button | all | `FORM-001 pressing Enter in a field submits once with the default button` |
| FORM-001 | ownership | no writes to native facilities | attach `ui-form` over a form with all six facilities set | `action`, `method`, `enctype`, `target`, `autocomplete`, `autocapitalize` unchanged after attach, update, refresh and destroy | all | `FORM-001 enhancement never writes the native form facilities` |

### FORM-002 validation behaviour

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-002 | Form.tsx, useFormValidation | native default blocks | `ui-form` without the attribute; required field empty; click submit | no `submit` event; `invalid` fired on the control; form lacks `novalidate`; the control is `aria-invalid="true"` and focused; the browser's bubble is suppressed (`invalid` event is default-prevented for later listeners) | all | `FORM-002 native mode blocks an invalid submission and reports it through ARIA` |
| FORM-002 | Form.tsx | aria mode does not block | `validation-behavior="aria"`; same markup; click submit | `novalidate` present on the form; the `submit` event fires; the control becomes `aria-invalid="true"` and the error shows; `FormData` was readable; form token `invalid` | all | `FORM-002 aria mode reports invalid state while the submission goes ahead` |
| FORM-002 | Form.tsx | attribute enum | `validation-behavior` absent, `native`, `aria`, `bogus` | absent and `bogus` behave as native; the other two as written | all | `FORM-002 the validation-behavior attribute accepts only native and aria` |
| FORM-002 | brief | field override aria in a native form | form native, one field `data-ui-validation-behavior="aria"` with a `validate` error | that field's custom error does not set custom validity (`checkValidity()` true) and shows in realtime; a second native field with `required` still blocks submission | all | `FORM-002 a field override of aria wins over a native form` |
| FORM-002 | brief | field override native in an aria form | form aria, one field `native` with a `validate` error | `validity.customError` true on that control; the display waits for commit; the form still has `novalidate`, so submission is not blocked (documented limit) | all | `FORM-002 a field override of native wins over an aria form for reporting` |
| FORM-002 | brief | precedence order | option, wrapper attribute and form default all different | option wins, then attribute, then form, then native; removing each in turn falls through | all | `FORM-002 override precedence is option then attribute then form then native` |
| FORM-002 | Form.tsx | runtime behaviour switch | `update` native to aria and back | `novalidate` written then restored; custom validity cleared in aria and rewritten in native; a host-authored `novalidate` on a native-mode form is left alone | all | `FORM-002 switching behaviour re-projects novalidate and custom validity` |

### FORM-003 representative native validity

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-003 | useFormValidation | `required` | empty text input, submit, then type and blur | invalid, `validationDetails.valueMissing` true, only that field is `aria-invalid`; valid after typing; details flags match `control.validity` | all | `FORM-003 required identifies the field and its details` |
| FORM-003 | useFormValidation | `pattern` | pattern `[a-z]+`, type `A1` | `patternMismatch` true | all | `FORM-003 pattern mismatch is reported with details` |
| FORM-003 | useFormValidation | `minlength` after a real edit | type two characters with `minlength="4"` | `tooShort` true after commit | all | `FORM-003 minlength is reported after a user edit` |
| FORM-003 | useFormValidation | `maxlength` | type beyond `maxlength="3"` | native typing stops at three characters; the field stays valid | all | `FORM-003 maxlength is enforced natively and stays valid` |
| FORM-003 | useFormValidation | number `min`, `max`, `step` | `type=number`, values 0, 11, 2.5 against `min=1 max=10 step=1` | `rangeUnderflow`, `rangeOverflow`, `stepMismatch` respectively | all | `FORM-003 number min max and step report the matching flags` |
| FORM-003 | useFormValidation | `type=email`, `type=url` | invalid strings | `typeMismatch` true | all | `FORM-003 email and url type mismatch is reported` |
| FORM-003 | useFormValidation | textarea | `required` and `minlength` on a textarea | same reports as Input | all | `FORM-003 textarea constraints are reported like input constraints` |
| FORM-003 | FieldError | custom sync `validate` | returns a string; then an array of two strings | one message; two messages joined by one space in the error text; `customError` true; `FormHandle.validation(name)` lists them | all | `FORM-003 a synchronous validate result becomes the displayed messages` |
| FORM-003 | useFormValidationState | precedence of custom over native | field with both a failing `validate` and `required` empty | the custom message is displayed; clearing the custom failure then shows the native message | all | `FORM-003 a custom error takes precedence over a native constraint message` |
| FORM-003 | ValidationResult | details shape | read `validation(name).validationDetails` | exactly the eleven boolean keys, a plain object (not live) | all | `FORM-003 validation details are a plain snapshot of ValidityState` |

### FORM-004 server errors

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-004 | FormValidationContext | two names shown | `validationErrors {email: 'a', name: ['b', 'c']}` | each error part shows its text (`b c` joined), each control `aria-invalid`, described by its error, wrapper token `invalid`; native mode: `checkValidity()` false and a submit attempt is blocked | all | `FORM-004 server errors for two names reach their own fields` |
| FORM-004 | asArray | shapes | string, array, empty string, empty array, unknown name | falsy entries ignored; unknown name displays nowhere; unnamed control unaffected | all | `FORM-004 server error values are normalised and unmatched names are ignored` |
| FORM-004 | useFormValidationState | accepted edit clears one name | type in `email` and press Tab (a real `change`) | only `email` clears: its custom validity, text, `aria-invalid`; `name` still displays | all | `FORM-004 an accepted edit clears only that field's server error` |
| FORM-004 | useFormValidationState | typing alone does not clear | type without blurring | the error still shows; after blur it clears | all | `FORM-004 typing without a commit leaves the server error in place` |
| FORM-004 | useFormValidationState | replace by identity | clear `email`, then `update` with a new object holding the same messages | both names show again; `update` with the same object identity shows nothing new | all | `FORM-004 a new snapshot object re-shows errors and the same object does not` |
| FORM-004 | useFormValidation reset | reset | press the reset button | every server error clears, including names with no field; a following `update` with the old object shows nothing; only a new object shows | all | `FORM-004 reset clears server errors and the old snapshot cannot reappear` |
| FORM-004 | useFormValidation invalid | submit does not clear unfixed errors | submit while a server error displays | `invalid` fires; the message still shows (not cleared); after an accepted edit it clears | all | `FORM-004 a blocked submission does not clear an error the user has not fixed` |
| FORM-004 | Form.tsx | null and empty snapshots | `null`, `undefined`, `{}` | no messages; displayed state cleared | all | `FORM-004 a null or empty snapshot removes the displayed server errors` |
| FORM-004 | brief | aria mode | server errors in aria mode | shown and non-blocking; clearing rules identical | all | `FORM-004 server errors in aria mode show and clear by the same rules` |
| FORM-004 | rules 4.2.1.5 | shared names | two fields with the same name | both show; an accepted edit in one clears both | all | `FORM-004 fields sharing a name show and clear together` |

### FORM-005 reset, dirty and touched

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-005 | K13 | uncontrolled reset | type a value, blur, reset button | native value is restored; display cleared; `dirty`, `touched` unset after one `suite.advance(1)`; `FormData` equals defaults | all | `FORM-005 reset restores defaults and clears display, dirty and touched` |
| FORM-005 | K13 | programmatic `form.reset()` | same via script | identical result to the button | all | `FORM-005 form.reset behaves like the reset button` |
| FORM-005 | brief | dirty definition | edit, then type the baseline back | `dirty` set then cleared; `touched` set at the first blur after an edit and stays | all | `FORM-005 dirty follows the baseline and touched needs an edit then a blur` |
| FORM-005 | brief | blur without an edit | focus and blur only | neither `touched` nor `dirty` | all | `FORM-005 a blur with no edit does not touch the field` |
| FORM-005 | brief | host-assigned value | script sets `input.value`, then `refresh()` | `dirty` and `empty` follow; reset restores `defaultValue` | all | `FORM-005 a host-assigned value is sampled on refresh and reset restores the default` |
| FORM-005 | brief | host-moved baseline | script changes the `value` attribute (`defaultValue`) then `refresh()` | baseline moves; `dirty` recomputed; reset goes to the new default | all | `FORM-005 changing the default value moves the baseline` |
| FORM-005 | brief | reset cancelled by the host | a host `reset` listener calls `preventDefault()` | values stay; display and server errors clear (as in the source); after `suite.advance(1)` `dirty` still reflects the unreset value | all | `FORM-005 a cancelled reset leaves values and re-samples dirty` |
| FORM-005 | FORM-107 | controlled invalid across reset | `fields.x.invalid = true`, then reset | still invalid (host-owned) | all | `FORM-005 a host-controlled invalid survives reset` |
| FORM-005 | K13 | consumer source | `attachField` with `events: 'manual'` and a host source: user edit refused by the host | `commit()` not called: server error stays; accepted edit: `commit()` clears; reset moves to the source baseline | all | `FORM-005 a manual source clears server errors only when the host commits` |
| FORM-005 | finding | reset ordering | trusted reset click | the field observes restored values (not the pre-reset value) | all | `FORM-005 the post-reset observation sees the restored values after a trusted click` |

### FORM-006 relationships and generated IDs

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-006 | K12 | merge order | control with host `aria-describedby="host-a"`, description and error parts | `host-a`, then description ID; the error ID appears only while an error shows and disappears when valid | all | `FORM-006 owned description and error tokens merge after host tokens and leave cleanly` |
| FORM-006 | K12 | host change after attach | host sets `aria-describedby="host-b"` then `refresh()` | `host-b` kept; owned tokens re-merged after it | all | `FORM-006 a host change to describedby survives and owned tokens are re-merged` |
| FORM-006 | K12 | destroy restores | attach, display an error, destroy | attribute equals its original value (including absent); with a host change before destroy it is left alone | all | `FORM-006 destroy restores aria-describedby only if it still equals the last write` |
| FORM-006 | K12 | generated IDs | description and error parts without IDs | `ui-form-N` IDs are written, unique across two forms, never replace a host ID, and are removed on destroy | all | `FORM-006 missing part IDs are generated, unique and removed on destroy` |
| FORM-006 | K12 | native label | `<label for>` | no `aria-labelledby` added; `getByLabel` finds the control | all | `FORM-006 a native label needs no aria-labelledby` |
| FORM-006 | K12 | non-native label | a `<span data-ui-part="label">` | `aria-labelledby` merged with host tokens; accessible name is the span text | all | `FORM-006 a non-native label is attached with aria-labelledby` |
| FORM-006 | K12 | part removed | remove the description element, `refresh()` | its token leaves `aria-describedby` | all | `FORM-006 removing a part removes only its token` |
| FORM-006 | K12 | accessible description | native error displayed | `toHaveAccessibleDescription` contains description and error text | all | `FORM-006 the accessible description includes the displayed error` |

### FORM-007 Input, TextArea, Label, Text, FieldError

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-007 | Input.tsx | unscripted | the markup of 2.2 with `scripted` entry loaded but no `ui-form` upgrade (plain `<form>` without wrapper); real typing, label click | native editing, one `input` event per keystroke, label click focuses the control, `getByLabel` and role name work, no `data-ui-*` attribute on the page | all | `FORM-007 the parts work natively without enhancement` |
| FORM-007 | Input.tsx | enhanced | same inside `ui-form`; same input | identical native event counts and names; no extra event, no `ui-*` event on edit | all | `FORM-007 enhancement leaves native editing events and accessible names unchanged` |
| FORM-007 | TextArea.tsx | textarea | typing multi-line text, Enter inserts a newline and does not submit | native behaviour, value in `FormData` | all | `FORM-007 textarea editing and submission stay native` |
| FORM-007 | Input.tsx | editing operations | select-all, cut, paste text, undo | native results; the family never writes `value` after attach | all | `FORM-007 select, cut, paste and undo are not disturbed` |
| FORM-007 | Text.tsx | element choices | description as `span`, `p`, `div` | each keeps its element and is referenced from `aria-describedby` | all | `FORM-007 description and error keep the host's element type` |
| FORM-007 | FieldError.tsx | unscripted error | error part visible by host authorship, no enhancement | no controller writes; accessibility tree shows the text | all | `FORM-007 an unenhanced error part is plain host content` |

### FORM-008 Heading, Header, Keyboard

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-008 | Heading.tsx | levels | `h1` to `h6` in a form | `getByRole('heading', {level})` matches each | all | `FORM-008 Heading is a real heading at its chosen level` |
| FORM-008 | Header.tsx | header | `<header>` inside and outside a sectioning element | native role (`banner` vs generic) as the browser exposes | all | `FORM-008 Header is the native header element` |
| FORM-008 | Keyboard.tsx | kbd | `<kbd dir="ltr">Ctrl</kbd>` | element and `dir` unchanged; text content intact | all | `FORM-008 Keyboard is a kbd element` |
| FORM-008 | brief | no lifecycle, focus or shortcut | place all three inside an enhanced field and page; Tab, press shortcut keys | none receives focus or `tabindex`; no `data-ui-*` attribute; no handler runs; after attach/refresh/destroy their attributes are byte-identical | all | `FORM-008 the leaf parts gain no lifecycle, focus stop or shortcut behaviour` |
| FORM-008 | brief | resource neutrality | mount only the three leaf parts | the resource ledger remains at the detached baseline while mounted (no machine, listener, observer) | all | `FORM-008 leaf parts hold no resources` |

### FORM-009 submission, disabled and read-only

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-009 | K13 | disabled versus readonly | one disabled, one readonly, one enabled text field | `FormData` has the readonly and enabled entries only; same with and without enhancement; tokens `disabled` / `readonly` on the wrappers; the controller never writes `disabled` or `readonly` | all | `FORM-009 disabled fields are not submitted and read-only fields are` |
| FORM-009 | K13 | disabled fieldset and first legend | `<fieldset disabled>` with a control in its first `<legend>` | controls outside the legend are disabled and absent; the legend's control stays enabled and submitted; the `disabled` token matches each | all | `FORM-009 a disabled fieldset disables its fields except in the first legend` |
| FORM-009 | K13 | external associated input | `<input form="id" name>` outside the form | included in `FormData`; blocks native submission when invalid; **not** managed (no `aria-invalid` is written) | all | `FORM-009 an externally associated input is submitted and stays native` |
| FORM-009 | K12 | disabled and custom validity | managed field gets disabled while it has an error | custom validity is not written to the disabled control; on re-enable it is synced | all | `FORM-009 custom validity is not written to a disabled control` |
| FORM-009 | K12 | runtime disabled | host toggles `disabled` and `readonly` | tokens follow after the observer-driven refresh | all | `FORM-009 disabled and readonly tokens follow host changes` |

### FORM-010 replacement and stale registrations

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-010 | brief | replace the control | swap the field's `<input>` for a new one with the same name | the old control's owned attributes are restored and its custom validity cleared; the new control is bound; a cleared server name stays cleared; the old control receives nothing | all | `FORM-010 replacing a field control rebinds without touching the old one` |
| FORM-010 | brief | replace during validation | `validate` callback replaces the wrapper's `innerHTML` | the result computed for the removed control is discarded (stale revision); the replacement shows no stale error; no error is thrown | all | `FORM-010 replacing a field during validate leaves the replacement untouched` |
| FORM-010 | brief | remove and reinsert | move a wrapper elsewhere in the form | exactly one binding survives (listener count unchanged); no duplicate events | all | `FORM-010 moving a field wrapper keeps one binding` |
| FORM-010 | brief | replace the wrapper | remove a wrapper with an error and add a new one with the same IDs and name | no carried-over displayed error except an uncleared server error for that name; no duplicate registration (`remaining` and `invalid` aggregation correct) | all | `FORM-010 a replaced wrapper does not inherit display state` |
| FORM-010 | brief | late events on old nodes | dispatch `input`, `change`, `invalid`, `focusout` on a removed control | nothing happens to the replacement (black box) | all | `FORM-010 late events on a removed control do not reach its replacement` |
| FORM-010 | brief | field added later | append a wrapper after attach | bound at the next observer refresh, receives the server snapshot | all | `FORM-010 a field added after attach is bound and receives the snapshot` |

### FORM-011 initialisation and upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-011 | brief | complete markup by `innerHTML` | markup of 2.2 | `data-ui-ready="true"`; accessible names and descriptions resolve; owned attributes only (`data-ui-root`, generated IDs, relationship tokens, tokens); no `style` attribute; no initial `aria-invalid` | all | `FORM-011 complete markup initialises with names, relationships and readiness` |
| FORM-011 | brief | properties before upgrade | reserved tag subclassing the production class; `options` with `validate` and `validationErrors` set before it is defined | the first attach uses them; the server error shows on first projection | all | `FORM-011 options assigned before upgrade are recovered` |
| FORM-011 | base | attribute and option precedence | attribute `aria` with option `native`, then change the attribute | explicit option wins at first attach; a later attribute change updates the field through the same owner | all | `FORM-011 an explicit option beats the attribute and a later attribute change applies` |
| FORM-011 | base | missing form part | `ui-form` without a `<form data-ui-part="form">`, then add it | `data-ui-ready="false"` and no error; `true` after the part appears | all | `FORM-011 readiness waits for the form part` |
| FORM-011 | base | invalid structure | two `form` parts, or a `form` part that is a `div` | error reported (consumed with `suite.consumeBrowserErrors`), stays `false`; fixing it attaches | all | `FORM-011 an invalid form structure is reported and stays unready` |
| FORM-011 | shared 6 | registration module | import `elements/form.js` twice; `customElements.define('ui-form', other)` | same class identity; the conflicting definition throws | all | `FORM-011 registration is idempotent and a conflicting definition fails` |
| FORM-011 | shared 5 | direct attachment | `attachForm` on a `<form>`, on a wrapper, on a disconnected root, twice on one root | handle works for the first two; the last two throw; `destroy()` twice is safe | all | `FORM-011 direct attachment accepts a form or wrapper and rejects misuse` |
| FORM-011 | shared 6 | no stylesheet | assert the fixture and document | no stylesheet or `style` attribute is needed or written | all | `FORM-011 nothing relies on a stylesheet` |

### FORM-012 snapshots, parts and one notification

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-012 | shared 5 | complete replacement | set options with `fields.a.validate`, `validationErrors`, `aria`; replace with `{}` | validator gone (error clears at the next observation), errors gone, behaviour back to native, `novalidate` removed | all | `FORM-012 replacing the options snapshot removes everything the old one set` |
| FORM-012 | shared 5 | child part replacement | replace the error part, description part and label elements; `refresh()` | relationships re-point to the new elements; old tokens and generated IDs gone | all | `FORM-012 replaced child parts are re-projected on refresh` |
| FORM-012 | shared 5 | nested boundaries | a `<div data-ui-root>` and a `<ui-x>` containing `field`/`input` parts inside the form | not bound; the outer form's tokens and server errors ignore them; the nested control keeps its host attributes | all | `FORM-012 nested instance roots are excluded from the form's queries` |
| FORM-012 | shared 7 | one action one notification | host-mode error; one `change` that changes the display | exactly one `ui-view-change`; native `change` is seen once; no value or input request event | all | `FORM-012 one user action produces one notification` |
| FORM-012 | shared 7 | no repeat notification | `update` with an equivalent snapshot and `refresh()` | no new `ui-view-change` | all | `FORM-012 options updates and refresh emit no notification when nothing changed` |
| FORM-012 | shared 4 | reentrancy | `validate` calls `handle.update(...)` | the update is queued; final state is the later snapshot; no stale result commits | all | `FORM-012 an update made inside validate is queued and wins` |
| FORM-012 | shared 7 | `update` emits no request | any `update()` | no `ui-view-change` for unchanged display and nothing else is dispatched | all | `FORM-012 update never dispatches a user request` |

### FORM-013 value channel (proposed not applicable) and substitutes

The brief item for controlled channels does not apply to this family's own parts (Proposal P-5). The substitutes below keep its intent.

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-013 | P-5 | no requests | log every event on the page while typing, committing, resetting, submitting and updating options | no `ui-value-request`, `ui-input-request`, `ui-value-change`; only `ui-view-change` in host mode | all | `FORM-013 the family dispatches no value or input request` |
| FORM-013 | P-5 | external replacement converges | script assigns `value`, `refresh()` | DOM value, `empty`/`dirty` tokens, validation and `FormData` agree | all | `FORM-013 an external value assignment converges tokens, validation and FormData` |
| FORM-013 | P-5 | manual consumer, refuse then accept | `attachField` with `events: 'manual'` and a host source; refuse one edit, accept the next synchronously, then replace the source value | validation reflects the source value only; server errors clear only on `commit()`; no request is dispatched by the field | all | `FORM-013 a manual field follows its host source through refusal, acceptance and replacement` |

### FORM-014 lifecycle and races

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-014 | shared 6 | disconnect with a pending reset sample | click reset, remove the fixture, `suite.advance(1)` | no error, `lateCallbacks` unchanged (the timer was cancelled), ledger at baseline | all | `FORM-014 a pending reset sample is cancelled on disconnect` |
| FORM-014 | shared 3 | disconnect with a pending acknowledgement | host mode, descriptor emitted, element removed, ack called on the detached element | no effect, no throw; after reconnect the old revision is ignored and a new descriptor starts again | all | `FORM-014 a stale view acknowledgement after disconnect is ignored` |
| FORM-014 | shared 6 | reconnect the same element | move the element out and back | one set of listeners (compare resource counts); cleared server errors stay cleared (P-4); dirty and touched recomputed; custom validity matches the display | all | `FORM-014 reconnecting preserves cleared server errors and rebinds once` |
| FORM-014 | shared 6 | replace the fixture with the same names and IDs | exercise the previous nodes after replacement | no change to the new instance | all | `FORM-014 a replacement instance is unaffected by the previous one` |
| FORM-014 | shared 4 | destroy during validate | direct handle `destroy()` inside a `validate` callback | no throw; the result is dropped; attributes restored | all | `FORM-014 destroying inside validate drops the late result` |
| FORM-014 | shared 5 | old handle after replacement | destroy then attach again on the same root; call the old handle | no effect on the new attachment | all | `FORM-014 an old handle cannot mutate a later attachment` |
| FORM-014 | shared 5 | adoption | move the element into an iframe document (plain DOM `adoptNode`) | resources of the old document released, new attachment made; an engine that refuses is recorded with an assertion that the old attachment is released | all | `FORM-014 adopting the element releases the old document's resources` |
| FORM-014 | worker prompt | black-box leak regression | count listener add/remove through a page-level wrapper during attach, edits, replacement and removal | adds equal removes for the form, controls and parts | all | `FORM-014 listeners added on form and controls are removed on disconnect` |

### FORM-015 independence and ownership

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-015 | brief | two simultaneous forms | two `ui-form`s with the same field names | server errors, tokens, focus and generated IDs are independent | all | `FORM-015 two forms with the same field names stay independent` |
| FORM-015 | brief | two fields in one form | edit and blur one | the other's display, tokens and validity are untouched | all | `FORM-015 fields in one form are independent` |
| FORM-015 | brief | nested composition | a nested root inside the form (see FORM-012) with its own `input` part | independent values, IDs and events; part queries exclude it | all | `FORM-015 a nested root's parts are not captured by the form` |
| FORM-015 | shared 5 | restore matrix | for each owned attribute (`aria-invalid`, `aria-describedby`, `aria-labelledby`, `hidden`, `id`, `data-ui-state`, `data-ui-root`, `novalidate`) and custom validity | unchanged by the host: restored to the original (absent or value); changed by the host after attach: left as the host set it | all | `FORM-015 destroy restores only attributes that still equal the last write` |
| FORM-015 | shared 8 | focus ownership | trigger server errors, options update, refresh | focus never moves except first-invalid focus after a blocked submission | all | `FORM-015 the controller only moves focus for the first invalid field after a blocked submit` |

### FORM-016 repeatability

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-016 | brief | forward twice | a table of scenario functions (reset, server errors, host mode, replacement, reconnect, behaviour switch) run twice on the same page, each followed by `innerHTML = ''` and `expectReleased` | baseline restored after every scenario; a failing assertion names the scenario's requirement ID | all | `FORM-016 the scenario sequence leaves the detached baseline on the first pass` |
| FORM-016 | brief | forward twice | second pass | same | all | `FORM-016 the scenario sequence leaves the detached baseline on the second pass` |
| FORM-016 | brief | reversed | deterministic reverse order | same | all | `FORM-016 the scenario sequence in reverse order leaves the detached baseline` |

### New requirements (FORM-101 onward)

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| FORM-101 | 2.3 | field without an input part | wrapper with no `input` | unmanaged; reported once; rest of the form works; the form stays ready | all | `FORM-101 a field with no input part is unmanaged and reported` |
| FORM-101 | 2.3 | two input parts | wrapper with two | unmanaged; reported | all | `FORM-101 a field with two input parts is unmanaged and reported` |
| FORM-101 | 2.3 | duplicate optional parts | two `error` parts (and `label`, `description`) | unmanaged; reported | all | `FORM-101 duplicate label, description or error parts are reported` |
| FORM-101 | 2.3 | unsupported control types | checkbox, radio, file, hidden, submit as the `input` part | unmanaged; reported; native behaviour unchanged | all | `FORM-101 unsupported control types are unmanaged and reported` |
| FORM-101 | 2.3 | externally associated control inside a wrapper | `form="other"` | not bound by this form; native | all | `FORM-101 a control associated with another form is not bound` |
| FORM-101 | 2.3 | unnamed control | no `name` | managed, tokens and validate by the wrapper's attribute work, server errors cannot reach it | all | `FORM-101 an unnamed control is managed but has no server errors` |
| FORM-101 | 2.3 | recoverability | fix the structure and `refresh()` | the field binds | all | `FORM-101 a repaired field structure binds on refresh` |
| FORM-102 | 4.3 | auto content | invalid then valid | text is the messages joined by one space; `hidden` toggles; controlled invalid with no message stays hidden and unreferenced | all | `FORM-102 auto error content is the joined messages and hidden follows validity` |
| FORM-102 | 4.3 | host-authored initial text | text present at attach and a valid field | the part is hidden; the text is not erased; after the first error it is replaced; destroy restores the original text only if unchanged | all | `FORM-102 pre-existing error text is respected until the controller writes` |
| FORM-102 | 4.3 | block container | `div` error with `data-ui-content="host"` and a `ul` rendered by the host | host content untouched; revealed only after acknowledgement | all | `FORM-102 host-rendered block error content is never written by the controller` |
| FORM-102 | 3.3 | descriptor protocol | host mode | `ui-view-change` is non-cancelable, bubbling, composed, with `{view, revision, reason}`; revisions are 1, 2, 3 in order across fields | all | `FORM-102 host mode announces each change with a monotonic revision` |
| FORM-102 | 3.3 | acknowledgement | after the descriptor: `refresh()`, then `refresh({viewRevision: n})` | still hidden after plain refresh; revealed after the matching acknowledgement | all | `FORM-102 only refresh with the matching viewRevision reveals host content` |
| FORM-102 | 3.3 | obsolete and unknown acknowledgements | ack an older revision, a future one | ignored | all | `FORM-102 obsolete and unknown acknowledgements are ignored` |
| FORM-102 | 3.3 | back to valid | valid result while pending | the part hides at once and a descriptor with `isInvalid: false` is emitted | all | `FORM-102 a valid result hides host content immediately` |
| FORM-102 | 3.3 | no publisher | consumer field in host mode without `ui-form` | stays hidden; no event | all | `FORM-102 host mode requires a form publisher` |
| FORM-103 | 7 | all tokens | exercise `disabled readonly invalid empty dirty touched` | canonical order, exact strings, each cleared appropriately; empty is false for a placeholder, `0` and whitespace | all | `FORM-103 field tokens are exact and ordered` |
| FORM-103 | 7 | form token | one invalid field, then none | `invalid` on the form appears and disappears; present only with a displayed error | all | `FORM-103 the form token reflects any displayed invalid field` |
| FORM-103 | 7 | no activity or result | submit, edit, reset | `data-ui-activity` and `data-ui-result` never appear on the form or fields | all | `FORM-103 the form never infers activity or result from submit` |
| FORM-103 | 7 | invalid is the display | native field with an uncommitted custom error | token absent until commit; present after | all | `FORM-103 the invalid token follows the displayed result, not the realtime one` |
| FORM-104 | 4.2 | result forms | `validate` returns `true`, `false`, `''`, `null`, `undefined`, `[]`, `['a','']`, a number | only non-empty strings count; the rest are valid | all | `FORM-104 validate result forms are normalised` |
| FORM-104 | 4.2 | throws | `validate` throws | reported once via `reportError`; the field behaves as valid | all | `FORM-104 a throwing validate is reported and treated as valid` |
| FORM-104 | 4.2 | thenable | returns a Promise | reported; treated as valid; no async work is started | all | `FORM-104 a validate that returns a promise is rejected as an invalid type` |
| FORM-104 | 4.2 | when it runs | attach, `input`, refresh, options update | runs once per observation, with the current string value; not run after destroy | all | `FORM-104 validate runs once per observation with the current value` |
| FORM-105 | 4.2.2 | native timing | type an invalid value, no blur | no error displayed; custom validity (from `validate`) already blocks submission; after `change` the error shows | all | `FORM-105 native mode displays an error at commit, not while typing` |
| FORM-105 | 4.2 | invalid event handling | blocked submit | exactly one `invalid` per invalid control; the browser bubble suppressed; the first invalid control focused; second invalid control is not focused | all | `FORM-105 a blocked submit focuses only the first invalid control` |
| FORM-105 | 4.2 | host already prevented | a host `invalid` listener registered earlier (capture on the form) prevents default | no focus move | all | `FORM-105 an already prevented invalid event does not move focus` |
| FORM-105 | 4.2.2 | stale until next commit | commit invalid, then type a valid value without blurring | still displayed until `change`; then cleared | all | `FORM-105 the displayed error persists until the next commit` |
| FORM-105 | 4.2 | `checkValidity()` | script calls `checkValidity()` | the `invalid` path commits the display like a submission | all | `FORM-105 checkValidity triggers the same reporting as a submission` |
| FORM-106 | 4.2 | aria timing | `validate` fails; `required` empty | `validate` shows in realtime; the native constraint shows at commit or submit; nothing sets custom validity | all | `FORM-106 aria mode shows custom errors live and native constraints at commit or submit` |
| FORM-106 | P-1 | aria submit pass | submit with `required` empty | the `submit` handler of the host runs after the pass (capture order); the control already `aria-invalid`; submission not prevented | all | `FORM-106 the aria submit pass runs before host handlers and never prevents submission` |
| FORM-106 | 4.2 | aria `checkValidity` | script calls `checkValidity()` | no display change from the `invalid` events (ignored in aria mode) | all | `FORM-106 aria mode ignores native invalid events` |
| FORM-107 | 4.2 | controlled true | `fields.x.invalid = true`, no message | `aria-invalid`, token, form token; error part hidden (no content); `validity.customError` true in native mode | all | `FORM-107 a controlled invalid shows invalid without a message` |
| FORM-107 | 4.2 | controlled false suppresses | `invalid = false` while server and client errors exist | nothing displayed; custom validity cleared | all | `FORM-107 a controlled valid hides every other error` |
| FORM-107 | 4.2 | uncontrolled again | remove `invalid` in the next snapshot | normal precedence returns | all | `FORM-107 removing invalid returns the field to normal precedence` |
| FORM-108 | 3.2 | `attachField` directly | a consumer element root with the parts; `attachField` | same behaviour as a `ui-form` field; `validation()`, `names`, `edited()`, `commit()` work | all | `FORM-108 attachField drives a consumer root directly` |
| FORM-108 | 6.5 | order independence | field before `ui-form`; form before field | both end in the same state | all | `FORM-108 a field and its form attach in either order` |
| FORM-108 | 6.5 | publisher destroyed | destroy the form while the field lives | field falls back to native, no errors, tokens updated | all | `FORM-108 a field falls back to defaults when its form is destroyed` |
| FORM-108 | 3.2 | multiple names | `names: ['a', 'b']` | errors for either name display | all | `FORM-108 a field can listen to several names` |
| FORM-108 | 3.2 | external form | control with `form="id"` outside | uses that form's context | all | `FORM-108 a field uses the form its control is associated with` |
| FORM-108 | 3.2 | single attachment | `attachField` twice on one root | second throws | all | `FORM-108 a second field attachment on the same root is rejected` |
| FORM-109 | 3.1 | invalid option types | `update` with a non-function `validate`, non-boolean `invalid`, `validationErrors: 3`, `fields: []`, `validationBehavior: 'x'` | each throws `TypeError` from the direct handle; state unchanged | all | `FORM-109 invalid option values are rejected and leave state unchanged` |
| FORM-109 | 3.1 | element path | assign a bad `options` to `ui-form` | the assignment throws; the attached state does not change; a valid snapshot recovers | all | `FORM-109 an invalid options assignment on the element is loud and recoverable` |
| FORM-110 | P-4 | reconnect keeps clearing | clear one name, disconnect, reconnect | only the uncleared name shows; replacing `.options.validationErrors` with a new object shows both | all | `FORM-110 reconnection preserves cleared server errors until a new snapshot arrives` |
| FORM-110 | P-4 | explicit options reset preservation | assign `options` while detached | the assignment wins over the preserved value | all | `FORM-110 a new options assignment supersedes the preserved server errors` |

### Counts

The matrix has **154 named cases**, each with a unique title that starts with its requirement ID: FORM-001 (9), 002 (7), 003 (10), 004 (10), 005 (10), 006 (8), 007 (6), 008 (5), 009 (5), 010 (6), 011 (8), 012 (7), 013 (3, proposed not applicable plus substitutes), 014 (8), 015 (5), 016 (3), and the newly resolved FORM-101 (7), 102 (8), 103 (4), 104 (4), 105 (5), 106 (3), 107 (3), 108 (6), 109 (2), 110 (2). All run in all three engines. Cases that read `validationMessage` text assert that the message is non-empty and tied to the right field, not its wording, because the text differs per engine.

New requirement IDs, with their rationale: FORM-101 field structure and invalid inputs; 102 FieldError content ownership and host rendering; 103 token and projection definitions; 104 `validate` result forms and failures; 105 native-mode commit timing and invalid handling; 106 aria-mode timing and submit pass; 107 controlled `invalid`; 108 the shared `attachField` consumer interface; 109 invalid option values; 110 reconnection preserving cleared server errors.

## 10. Assignment boundary

- Allowed paths: `src/behaviours/form/`, `src/elements/form.ts`, `tests/browser/form.spec.js`, `docs/components/form.md`, this contract, `docs/implementation/reports/form.json`.
- Files planned: `src/behaviours/form/index.ts` (public exports), `form.ts` (form owner), `field.ts` (field owner), `context.ts` (per-form context), `native.ts` (pure helpers: sampling, validity snapshot, token composition), `types.ts`; `src/elements/form.ts` (the `ui-form` adapter).
- Test file: `tests/browser/form.spec.js`. Port 43221.
- Commands (from `packages/design-system`, per conventions section 10):
  - `npm run build:browser`
  - `KEEL_TEST_PORT=43221 KEEL_TEST_OUTPUT=test-results/form npx playwright test -c playwright.config.js tests/browser/form.spec.js --workers=1 --project=chromium`
  - the same without `--project` (all three engines, one worker)
  - `npx tsc -p tsconfig.json --noEmit`
  - `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/form src/elements/form.ts tests/browser/form.spec.js`
- Browser projects: chromium, firefox, webkit.
- Documentation output: `docs/components/form.md` (anatomy, attributes, options, field rules, server-error rules, consumer API).
- No shared file edits. Package `exports` entries are for the orchestrator.
- Reused unchanged: `machine.ts`, `scope.ts`, `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`, `setText`), `events.ts` (`emit`), `state.ts` (`projectTokens`), `field.ts` (`mergeTokens`, `projectFieldRelations`, `formOf`, `disabledByForm`), `resources.ts` (`acquire`, for the context's `services` count), `elements/base.ts`.
- Blocked dependencies: none that stop implementation. Open items affecting wording are the issues in section 11.

## 11. Differences, proposals and contract issues

### 11.1 Source differences

| ID | Difference | Reason | Affected |
| --- | --- | --- | --- |
| D-1 | `validationState` / `ValidationState` not adopted | deprecated alias of `isInvalid` | none |
| D-2 | A cleared server error persists per name for the life of a snapshot, by name rather than per field instance | needed so field replacement and reconnection cannot resurrect cleared errors | FORM-004, 010, 112 |
| D-3 | No `title=""` write on the control | an invisible attribute write on the host control for a browser bug in a bubble that this family suppresses anyway | FORM-006 |
| D-4 | First-invalid focus does not force keyboard modality | native `:focus-visible` already shows focus on text fields; the modality service has no public setter | FORM-105 |
| D-5 | No `form.reset` interception | exists in the source only to ignore React action resets | FORM-005 |
| D-6 | No async validation | the source `validate` is synchronous; host-owned async validation arrives through `fields[name].invalid` and `validationErrors` | FORM-104 |
| D-7 | `hover`, `focused`, `focus-visible`, `disabled` render states are native pseudo-classes, not `data-*` mirrors | shared rule: no mutable duplicates of native state | FORM-007 |
| D-8 | `Heading` default level 3 and `Keyboard`'s added `dir="ltr"` are host markup, not behaviour | native-first; no element for static parts | FORM-008 |
| D-9 | Native `title`, `onHover*`, React-only members and appearance members (`className`, `style`, `render`) have no Keel counterpart | framework or appearance, listed in section 4 | n/a |

### 11.2 Proposals (not approved until the orchestrator decides)

| ID | Proposal | Why | Cases |
| --- | --- | --- | --- |
| P-1 | In aria mode the native constraints of the control (`required`, `pattern`, length, range, type) are evaluated at commit and at the form's `submit`, and shown through ARIA, never blocking. The source does not evaluate them for text fields in aria mode. | The brief says aria mode "reports validity". A host cannot remove its `required` attribute, so without this aria mode would silently ignore it | FORM-002, 106 |
| P-2 | `ui-form` is a wrapper around one native `<form>` (the form is the `form` part) | a custom element cannot be the native form; the wrapper keeps the form native | FORM-011 |
| P-3 | Field grouping by `[data-ui-part="field"]` | see Issue 1 | FORM-101 |
| P-4 | `preserve()` returns `{validationErrors: remainingServerErrors()}` so that a reconnect does not re-show cleared server errors | a source `Form` remount re-shows them; this keeps "old errors cannot reappear" true across moves in the DOM | FORM-110, 014 |
| P-5 | FORM-013 is not applicable to this family's own parts (no value channel), with three substitute cases | the brief itself allows marking non-value families not applicable | FORM-013 |
| P-6 | FieldError content ownership: auto text by default, `data-ui-content="host"` for host rendering through `ui-view-change` | Issue 3 | FORM-102 |
| P-7 | The reset observation samples after one task (`life.timeout(0)`) instead of after a microtask | Issue 2 | FORM-005, 014 |

### 11.3 Contract issues for the orchestrator

1. **Field wrapper part (new `data-ui-part="field"`).** The brief's markup has no grouping element, which cannot associate several fields' description and error parts with their inputs. Proposal: require the `field` wrapper (plain element, not an instance root) as in section 2. A single field with parts as direct children of the form would be left unenhanced. Decision needed: approve, or name another grouping rule (for example `data-ui-for="<input id>"` on description and error parts).
2. **Shared service defect: `observeFormReset` in `src/internal/field.ts`.** It calls `onReset` in a microtask "once native controls have restored their default values". A probe I ran in Chromium, Firefox and WebKit shows that for a trusted click on a reset button the microtask runs **before** the browser restores the values (observed `edited` instead of the default); for a scripted `form.reset()` it runs after. Dependent families (text-field, number-field, select, …) will hit it. Proposed replacement interface (orchestrator-owned file, exact):
   ```ts
   export interface FormResetObservation { readonly event: Event; /** true if a listener cancelled the reset */ readonly cancelled: boolean }
   export function observeFormReset(scope: Scope, control: Element, onReset: (observation: FormResetObservation) => void): void;
   // Implementation: scope.listen(form, 'reset', event => { const cancelledNow = ...; scope.timeout(() => onReset({event, cancelled: event.defaultPrevented}), 0) })
   ```
   This family does not call it (it owns its own listener and timer), so nothing here is blocked; only dependants are affected.
3. **Host-rendered FieldError content through `ui-view-change`.** Uses the existing event and the shared `refresh({viewRevision})` acknowledgement without a new event name. Decision needed: approve this, or restrict FieldError to auto text content in this phase (which removes FORM-102's host-mode rows and `onViewChange`, `ViewChange`, `FormViewDescriptor`, `data-ui-content`).
4. **Per-document ID counter.** Generated IDs need `ui-form-<n>`, unique per document. `conventions.md` section 3 permits it but there is no shared helper; this family keeps a private `WeakMap<Document, number>` in `native.ts`. Decision needed only if the orchestrator prefers a shared helper in `src/internal/` so other families generate IDs the same way.
5. **State extension and token usage.** No new extension attribute and no new event name are requested. Tokens `empty`, `dirty`, `touched` are used on the field wrapper with the definitions in section 7; dependants (`text-field`) should reuse them rather than redefine.
6. **Validity carrier for groups.** `checkbox-group` and `radio-group` need `setCustomValidity` on one input of the group. `FieldOptions.control` (an `HTMLInputElement` other than the `input` part) is not included. Decision needed: add it now (one optional field and one extra row in the field machine) or leave it to those families' contracts.
7. **`Group` ownership.** The audit lists `Group` among the shared composition parts, but it is not in this assignment's `ownedParts` and not in the source slice. Confirm it belongs to another family.
8. **Shared test API.** FORM-005 and FORM-014 rely on `suite.advance(1)`; FORM-014 black-box listener counting needs a page-level wrapper installed and removed with `suite.trackHostCleanup`. No shared change is needed, noted for the orchestrator's review of the harness constraints.

### 11.4 Approval

Set `contract-ready` only after the orchestrator has resolved the issues above, decided the proposals, and hashed the final text. Until then no implementation or test code exists for this family.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 59cd069. These amendments override anything above that conflicts with them.

- **A-1 (issue 1, P-3).** The `[data-ui-part="field"]` wrapper is approved as the grouping rule for a field's input, label, description and error parts. Text-field and the other field families will reuse it.
- **A-2 (issue 2, P-7).** Fixed centrally (decision D-023). `observeFormReset(scope, control, onReset({event, cancelled}))` now runs `onReset` in the next task through the counted `scope.task`, independent of the fake clock. Use it; do not add a private reset listener or one-task sample. Reset cases do not need `suite.advance`; wait for the observable result with web-first assertions.
- **A-3 (issue 3, P-6).** FieldError host-rendered content through `data-ui-content="host"`, a `ui-view-change` descriptor `{view, revision, reason}` and `refresh({viewRevision})` acknowledgement is approved as specified.
- **A-4 (issue 4).** Use the shared `generateId(doc, 'form')` from `src/internal/controller.ts` (decision D-024) instead of a private counter.
- **A-5 (issue 5).** The `empty`, `dirty` and `touched` definitions on the field wrapper are adopted as the shared field definitions.
- **A-6 (issue 6).** No `FieldOptions.control` in this revision. Group validity carriers are decided in the checkbox-group and radio-group contracts.
- **A-7 (issue 7).** `Group` is owned by the `group` family.
- **A-8 (P-1 rejected).** Source parity: in `aria` mode the field does not evaluate the control's native constraints for display; invalid state in `aria` mode comes from `validate`, `invalid` and server `validationErrors` only (the form carries `novalidate`). Remove the P-1 cases and replace them with cases asserting that a native-constraint failure in `aria` mode neither blocks submission nor marks the field invalid. In `native` mode native constraints behave as written.
- **A-9.** P-2, P-4, P-5 (FORM-013 not applicable, with its substitute cases) and D-1 to D-9 are recorded as orchestrator-classified compatibility differences, not user-approved deviations.
- **A-10.** `suite.consumeBrowserErrors(pattern)` is async (decision D-026); await it.
- **A-11.** Before implementing: delete your untracked draft of this contract (the integration branch carries this frozen file), then `git merge --ff-only components/implementation`.

## Orchestrator extension (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control, for CheckboxGroup (its contract issue CG-02, the validity carrier left open by A-6).

- **R2-1.** `attachField` gains an additive, fixed-per-attachment `FieldOptions.group?: FieldGroup` (`{ surface: HTMLElement; items(): readonly FieldControl[] }`). When present: no `input` part is required; the validity carrier is the first item that is not `:disabled`, re-read on every observation, and custom validity moves with it; `input`, `change` and `focusout` are delegated on the root and `invalid` is captured, for targets in `items()` only; `focusout` counts toward `touched` only when `relatedTarget` is outside the surface; ARIA (`aria-invalid`, owned `aria-labelledby`/`aria-describedby` tokens) goes on the surface; the form is `formOf(items()[0])`; `focusControl` focuses the carrier; default names are the unique non-empty item names. When absent, behaviour is unchanged.
- **R2-2.** Implemented by the checkbox-group worker under this revision (single writer; the form worker has finished). Every existing case in form, text-field, checkbox and select must pass unmodified; new FORM cases (FORM-111 upward) protect group mode.

## Orchestrator correction (revision 3)

- **A-R3-1 (manual mode observes focus and validity).** Found by the date-field worker. With `events: 'manual'` the field listened to none of the control's events, so a manual consumer had no way to report focus leaving the field (touched) or a blocked submission (`invalid`). `manual` exists so that a controlled consumer commits only after accepting a value; leaving the field and a blocked submission do not depend on acceptance. In both modes the field now listens to `focusout` (group mode: only when focus leaves the surface) and `invalid`; `manual` leaves only `input` and `change` to the consumer's `edited()` and `commit()`. Section 4's sentence "With `events: 'manual'` it listens to none of them" is superseded. New case: FORM-005 "a manual field still observes leaving the field and a blocked submission". Every existing case passes unmodified.
