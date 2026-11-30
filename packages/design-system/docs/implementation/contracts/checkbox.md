# Checkbox implementation contract

Status: **draft for orchestrator review, revision 0, not frozen.** Drafted by the `checkbox` worker (attempt `checkbox-1`). The worker cannot approve its own omissions or differences. Every item that needs a decision is labelled **CK-n** (section 0) or **SD-n** (a source difference, section 11) and is not approved until the orchestrator says so. Nothing in this contract is implemented yet.

## 0. Decisions needed from the orchestrator

Each row says what I will do on "go with the recommendation" and what changes if it is rejected.

| ID | Question | Recommendation | If rejected | Section |
| --- | --- | --- | --- | --- |
| CK-01 | **One element for three owned parts.** `Checkbox`, `CheckboxField` and `CheckboxButton` all map to `ui-checkbox` (the field owner and the compact checkbox) plus markup: the `CheckboxButton` is the native `<label>` that contains the input (no tag of its own), and the `input` part is the native checkbox. The deprecated compact source shape (the root *is* the label) is not reproduced. | Approve. Three tags would add wrappers with no behaviour of their own. | A `ui-checkbox-button` tag needs its own part contract and press owner; the matrix would gain a second family of cases. | 2.1, SD-1 |
| CK-02 | **Request and notification events.** `ui-value-request` (cancelable) carries `{value: boolean, reason: 'input' \| 'reset', originalEvent?}`; `ui-value-change` (non-cancelable, **uncontrolled only**, after a real accepted change) carries `{value: boolean, reason}`. This follows D-044 and the text-field decision TF-03. No new event name, state token or extension attribute is needed. | Approve. | Rename in sections 3.3 and 9 only. | 3.3 |
| CK-03 | **The request is raised on the native `input` event**, never on `click` or `change`, and a controlled refusal restores the native state inside that same event. A read-only checkbox is prevented at `click` (the native default is cancelled, so no `input` or `change` fires), with an `input`-time restoration as a fallback for a click that never reached the family's listener. | Approve. `input` is the earliest event after the browser has finished the activation (checkedness toggled, `indeterminate` cleared), fires once per activation for pointer, label, Space, assistive-technology and programmatic `click()`, and runs before the form field's own listeners observe the control. | Using `change` makes the field observe an unrestored control for one event. Using `click` needs `preventDefault` to refuse, which is not "after the browser default action" (brief 007). | 5.2, 5.4, 6.1 |
| CK-04 | **Press phases and the `pressed` token.** The assignment lists capabilities K01, K07, K12, K13 and K29 but not K02 (press). The source nevertheless exposes `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp` and the `isPressed` render state. I implement them with the shared press service: `ui-press` events and `data-ui-state~="pressed"` on the interactive part, using two `attachPress` handles when the button is a wrapping label (pointer from the label, keyboard from the input; see 6.3) and one on the input otherwise. Enter is filtered out because it does not activate a checkbox. No shared change is needed. | Approve. Keyboard `:active` is **not** set by Space on a checkbox in any engine (5.7), so the browser cannot give this state. | Delete section 6.3, the `PHASE` rows of 6.1, the `ui-press` row of 3.3, the `pressed` projection, option `onPressPhase`, and requirement 103 (8 cases). `onPress*` and `isPressed` become SD rows (compatibility difference: native `click` and CSS `:active` only). | 3.3, 6.3, 7 |
| CK-05 | **`readOnly` writes `aria-readonly="true"` on the input and nothing else.** No native `readonly` attribute is written (it has no meaning for a checkbox type and is invalid HTML), and a host-authored `readonly` on the checkbox input is not read. The `readonly` token is projected by this family. | Approve (source parity: `aria-readonly`). | Writing native `readonly` changes only `:read-only` matching (checkboxes always match it) and the field's own `readonly` token. | 5.3 |
| CK-06 | **`indeterminate` is a managed presentation channel, default `false`.** The controller always asserts the native `indeterminate` property from `options.indeterminate` (at attach, on update, refresh, reset and after every native activation, because the browser clears it on click). A host script that sets `input.indeterminate` directly is overwritten at the next reconcile; the host uses the option or the `indeterminate` attribute. The original property value is restored on destroy if it still equals the last write. There is no uncontrolled `indeterminate` and no cycle. | Approve. | An "unmanaged unless defined" option would let the browser's clear-on-click leak into the presentation. | 5.3, 6.1 |
| CK-07 | **`defaultChecked` writes a host-owned field** (the input's `checked` content attribute, via `control.defaultChecked`) so native form reset restores to it, as TF-04 does for `defaultValue`. Destroy restores the attribute (if unchanged) but **never changes `control.checked`**: before restoring, the controller assigns the current checkedness so the visible state cannot flip. | Approve. | The alternative (a baseline kept only in the controller) cannot make the browser's own reset produce the default; it needs a re-apply after every reset and flickers. | 5.3, 6.4 |
| CK-08 | **Validation commit after a late acceptance.** The form field commits validation on the native `change` event. When a controlled host accepts a refused proposal *later* (the same value arrives in a following `update`), the family calls `field.commit()` once so the committed result reflects the accepted value. Programmatic `update` changes of `checked` never commit (they do not clear server errors). | Approve. | A required checkbox could keep showing its "unchecked" error after the host accepted the check. | 6.1 |
| CK-09 | **Group-facing surface for the later `checkbox-group` family.** (a) `handle.control` and element `control`: the `input` part, the natural validity carrier; (b) optional option/attribute `grouped` (boolean, default `false`): the item attaches **no** validation field (no `aria-invalid`, custom validity, error display, server errors, `dirty`, `touched`); the group owns validity. Form contract A-6 left `FieldOptions.control` to the group contract, so the group, not the item, will call `attachField` with the carrier. The `checkbox-group` brief's markup uses bare `<input data-ui-part="item">` inputs rather than `ui-checkbox` items, so (b) may be unnecessary. | Approve (a) now. Approve (b) only if the group contract adopts `ui-checkbox` items; otherwise strike requirement 105's grouped cases (2 of 3) and the option. | Remove `grouped` from 3.1, the element attributes, 6.1 and 105. | 3.1, 3.2, 105 |
| CK-10 | **`name`, `value` and `form` are not options.** The brief's option table lists `value / name / form`; they stay host-owned native attributes of the `input` part (a second writer would fight the host and the browser). The controller never reads or writes them. The boolean `checked` and the submitted string never mix. | Approve. | Options that forward to the input add a writer and a restore rule for each. | 4.2, 4.6 |
| CK-11 | **Controlled reset proposes the native default**, the input's `checked` attribute baseline (`defaultChecked` option, else the host's own `checked` attribute), not the initial controlled value that the source's `useToggleState` records when `defaultSelected` is absent. This is D-044's rule for text fields. | Approve as SD-6. | A "first controlled value" baseline would disagree with what the browser restores and with `dirty`. | 4.6, SD-6 |
| CK-12 | **Interaction with `ui-form`.** (1) `ui-form` does not bind checkboxes (its field wrapper must hold a text control, form FORM-101), so a `ui-checkbox` attaches its own field and joins the form's context (server errors by `name`, behaviour, reset clearing, aggregate `invalid`, first-invalid focus). (2) A `ui-form` `fields` entry for the checkbox's name does **not** reach it (only wrappers `ui-form` itself binds receive them); `validate`, `invalid` and `validationBehavior` come from the checkbox's own options. (3) Do not wrap a checkbox in a `[data-ui-part="field"]` element: `ui-form` reports it as unmanaged until the checkbox has attached. Same limits as TF-09. | Confirm. | `ui-form` would have to bind non-text controls (a form change). | 2.4 |
| CK-13 | **Engine facts used by the design** (5.7) were measured in Chromium, Firefox and WebKit with Playwright 1.65.1. They agree in all three engines except where stated. | Confirm that the suite may assert them. | n/a | 5.7 |
| CK-14 | **Evidence boundary.** Touch is Playwright emulation (`tap`). No assistive-technology, physical-device or visual evidence is claimed. ARIA snapshots establish exposed role, name, checked/mixed state and description only in the three engines' accessibility trees. | Accept. | n/a | 11.3 |

Inputs checked: worktree `HEAD` is `bd48f3cd83af8734286e5fec4b4fe6c06c315999` on branch `comp/checkbox`, equal to the assignment base commit. The SHA-256 values for the conventions, shared rules, browser contract and brief match `assignments-checkbox.json` (`87e11f8f…`, `4874624c…`, `f58627c7…`, `e00f7559…`).

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `checkbox`, Checkbox |
| Owned parts | `Checkbox` (the compact checkbox), `CheckboxField` (the field owner: boolean selection, validation, submitted value, description relationships) and `CheckboxButton` (the interactive labelled control). All three are one element, `ui-checkbox`, plus markup (CK-01): the field owner is the element, the `CheckboxButton` is the native `<label>` that contains the input (or the input itself when no wrapping label exists), and the native `<input type="checkbox">` is the `input` part |
| Element tag | `ui-checkbox` |
| Contract revision / hash | revision 0 (draft) / not hashed (`assignments-checkbox.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/checkbox.md`, sha256 `e00f755971362a2e454ccb15edd0c2036b938ddecebe1950291d9b69088ea896` |
| Repository base commit | `bd48f3cd83af8734286e5fec4b4fe6c06c315999` (branch `comp/checkbox`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/checkbox.json` (49 records, 520 field rows; records for `CheckboxGroup*` and the type closure belong to other families or to framework integration, see 4.4) |
| Dependencies | `form`: frozen contract revision 1 (`contracts/form.md`), consumer document `docs/components/form.md`, code `src/behaviours/form/` (`attachField`, `observeFormValidation`, the per-form context) and `src/elements/form.ts`, all contained in the base commit. The integrated `text-field` family is the worked pattern for composing `attachField` |
| Capabilities | K01 native input semantics (the checkbox, its label, activation, focus and form participation), K07 controlled and uncontrolled value channel (the boolean `checked`), K12 naming, descriptions, validation (through `form`), K13 submission, reset, restoration, K29 state projection. K02 (press) is used only if CK-04 is approved |
| Shared services used | `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`, `isInstanceRoot`), `machine.ts`, `scope.ts`, `events.ts` (`emit`), `field.ts` (`formOf`, `observeFormReset`, `disabledByForm`), `state.ts` (`projectTokens`), `press.ts` (`attachPress`, CK-04), `resources.ts` through the scopes, `elements/base.ts`; `behaviours/form` (`attachField`, `observeFormValidation`) |
| Implementation level | Level 1 native `<input type="checkbox">` inside a `<label>` (no JavaScript): activation, focus, `name`/`value` submission, `required` constraint validation, form reset. Level 2 field composition: label, description and error parts with host-authored IDs and `aria-describedby` (no JavaScript). Level 3 native enhancement (`ui-checkbox`, `attachCheckbox`): controlled `checked` with request/acceptance and refusal restoring the native state, `defaultChecked`, `indeterminate` projection, read-only prevention, validation display in native and aria modes, reset requests, press phases. No level 4 or 5 variant |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files as text. I did not execute any downloaded code.

- [Checkbox.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Checkbox.tsx): `Checkbox` is `CheckboxButton` inside an internal context; `CheckboxField` is a `div` that provides the internal context, description and error `Text` slots and a `FieldErrorContext` (null inside a `CheckboxGroup`); `CheckboxButton` is a `label` with `data-selected`, `data-indeterminate`, `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`, `data-disabled`, `data-readonly`, `data-invalid`, `data-required`, whose `input` is visually hidden and receives `useFocusRing`. The validation behaviour is `props.validationBehavior ?? (groupState ? undefined : FormContext.validationBehavior ?? 'native')`. Hover is disabled when the control is disabled or read-only.
- [useCheckbox.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/checkbox/useCheckbox.ts): `isIndeterminate` is assigned to `input.indeterminate` in an effect that runs after every render; the label prevents default on `mousedown` so a label press does not move focus by itself.
- [useToggle.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/toggle/useToggle.ts): `onChange` reads `target.checked` and calls `state.setSelected`; the label's `onClick` is `preventDefault`ed and a label press calls `state.toggle()`, `ref.focus()` and `commitValidation()`; `required` is written natively only for `validationBehavior === 'native'`, `aria-required` otherwise; `aria-readonly` for read-only; `aria-invalid` from the display validation; `useFormReset(ref, state.defaultSelected, state.setSelected)`; `value` is forwarded only when not null.
- [useToggleState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/toggle/useToggleState.ts): `useControlledState(isSelected, defaultSelected || false, onChange)`; read-only makes `setSelected` and `toggle` no-ops; `defaultSelected` readout is `props.defaultSelected ?? <first isSelected>`.
- The validation model is the `form` family's (`useFormValidationState`, `useFormValidation`, `FieldError`), mapped in `contracts/form.md` 4.2.
- Audit sections: "Common contract for this family", "Checkbox and CheckboxGroup", "Shared contracts" and "Public DOM state vocabulary" in `docs/component-kit/reference/react-aria-audit.md`. Claims C03, C09 (checkbox), C02 (validation).

## 2. Public anatomy

### 2.1 What exists

| Public part | Representation | Selector or tag | Count |
| --- | --- | --- | --- |
| Checkbox, CheckboxField (enhanced) | element `ui-checkbox`, an instance root | `ui-checkbox` | root |
| Checkbox, CheckboxField (direct attachment) | any connected element that owns the parts below | `attachCheckbox(root)` | root |
| Input | native `<input type="checkbox">` | `[data-ui-part="input"]` | exactly one |
| Label (and CheckboxButton) | a native `<label>` containing the input or associated by `for`; any element when not native | `[data-ui-part="label"]` | zero or one |
| Description (`Text slot="description"`) | any text element | `[data-ui-part="description"]` | zero or one |
| FieldError | any text container | `[data-ui-part="error"]` | zero or one |

The label, description and error parts are exactly the `form` family's parts with the same markers and rules (`contracts/form.md` 2.2 to 4.4); this family neither redefines nor extends them. The element or direct root *is* the field wrapper, so a `ui-checkbox` needs no `data-ui-part="field"` marker (and must not carry one, CK-12).

**The CheckboxButton (the interactive part).** It is the nearest `<label>` ancestor of the input that lies inside the instance root (unmarked or marked `data-ui-part="label"`). When the input has no such ancestor (a `for` label elsewhere, no label, an `aria-label` only), the interactive part is the input itself. It is the subject of the `pressed` projection (CK-04) and nothing else; it carries no other family state. A `<label for>` that does not contain the input still labels and activates the input natively; it just does not show `pressed` (SD-2).

The `value`, `name` and `form` attributes, `autofocus`, `tabindex`, `class` (for example the existing `ui-choice` class) and every other native attribute belong to the host on the input and are never written by the family.

### 2.2 Enhanced markup and plain-JavaScript initialisation

Compact (the `Checkbox` shape), with description and error:

```html
<ui-checkbox>
  <label data-ui-part="label"><input data-ui-part="input" type="checkbox" name="terms" value="accepted"> Accept terms</label>
  <span data-ui-part="description" id="terms-help">Required for submission.</span>
  <span data-ui-part="error" id="terms-error" hidden></span>
</ui-checkbox>
```

Field plus button arrangement (the same element; the description and error sit beside the label, outside the accessible name):

```html
<ui-checkbox default-checked required>
  <label data-ui-part="label" for="news">Send me the newsletter</label>
  <input id="news" data-ui-part="input" type="checkbox" name="news">
  <span data-ui-part="description">At most one email a week.</span>
</ui-checkbox>
```

```js
import '@keel/design-system/elements/checkbox';     // registers ui-checkbox once

const box = document.querySelector('ui-checkbox');

// Uncontrolled (the default). The element owns the accepted boolean; a cancelled request reverts the activation.
box.addEventListener('ui-value-request', (event) => {
  if (!event.detail.value && mustStayOn) event.preventDefault();   // refuse unchecking
});
box.addEventListener('ui-value-change', (event) => console.log(event.detail.value));   // true or false, after acceptance

// Controlled: any non-undefined `checked` in the complete options snapshot. The host accepts by assigning the next snapshot.
box.options = { checked: false };
box.addEventListener('ui-value-request', (event) => {
  box.options = { ...box.options, checked: event.detail.value };     // accept; a synchronous update is the acceptance
});

box.options = { ...box.options, indeterminate: true, required: true,
  validate: (checked) => (checked ? true : 'Please accept.') };
box.checked;         // the accepted boolean (read-only)
box.control;         // the native input (read-only)
box.validation();    // {isInvalid, validationErrors, validationDetails}
box.focus();         // focuses the input part
```

Direct attachment (no custom element):

```js
import { attachCheckbox } from '@keel/design-system/behaviours/checkbox';

const handle = attachCheckbox(document.getElementById('terms-field'), {
  defaultChecked: false,
  required: true,
  onValueRequest: ({ value }) => value || canUncheck,   // return false to refuse (uncontrolled only)
  onValueChange: ({ value }) => console.log(value),
});
handle.update({ defaultChecked: false, indeterminate: true });   // complete snapshot: required and the callbacks above are gone
handle.refresh();                                                // re-read parts and native state
handle.destroy();                                                // idempotent
```

Native-only use needs no module: `<label><input type="checkbox" name="terms" value="accepted"> Accept terms</label>` (level 1) with optional description and error parts (level 2). Enhancement is opt-in per field.

Package `exports` entries (`./behaviours/checkbox`, `./elements/checkbox`) are added by the orchestrator at integration (conventions section 2). The behaviour module is importable without a DOM; the element module registers `ui-checkbox`.

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| `attachCheckbox` on a disconnected root, or on a root that already has a `checkbox` attachment | throws `Error` (shared lifetime rule) |
| zero owned `input` parts | element: stays `data-ui-ready="false"`, no error, probes on mutation and attaches when the part arrives; direct: throws `Error` ("Expected one input part…"). The native control, if any, stays fully usable |
| two or more owned `input` parts | `attachCheckbox` throws; `ui-checkbox` reports it with `reportError`, stays `data-ui-ready="false"` and retries on any subtree mutation, `.options` assignment or attribute change (D-025) |
| the `input` part is not an `<input>` (for example a `<div>` or `<select>`), or is an `<input>` whose normalised `type` is not `checkbox` | same handling; the message names the element or type and says which family owns it (`radio` belongs to radio-group, `text` to text-field) |
| more than one `label`, `description` or `error` part | `attachField` throws; same handling (the field is the component here, it cannot stay "unmanaged" as it can inside `ui-form`) |
| parts inside a nested instance root (`[data-ui-root]` or any `ui-*`) | excluded from this instance's queries (shared boundary rule). An input only inside a nested root counts as missing |
| a control associated with another form through `form="…"`, including a control outside any form element | managed normally; its form context is the associated form's (`formOf`) |
| the `type` of the input changes from `checkbox` after attach | structure identity changes: the controller is destroyed and attachment fails (reported once); switching back reattaches |
| replacing the `input` part element | structure identity changes: destroy (owned writes restored on the old control) then attach on the new one. Controlled hosts get their accepted value written to the new control; uncontrolled adopts the new control's checkedness |
| replacing or removing the label, description or error part, or the wrapping label | `refresh()`: `attachField` rediscovers its parts; relationship tokens and generated IDs of the old ones are removed; the interactive part (2.1) is re-resolved and the press handles are moved to it |
| a `[data-ui-part="field"]` wrapper around the checkbox | reported by `ui-form` as unmanaged (CK-12). Not a defect of this family |

The element's structure identity is `[inputPart, isCheckboxInput]`. `partsComplete()` is true when at least one owned `input` part exists, so a missing input waits while a malformed one is reported by the failed attachment.

### 2.4 Composition with `ui-form`, and consumption by dependants

- A `ui-checkbox` inside a `ui-form` is a nested instance root. `ui-form` does not bind it; its field joins the form's per-form context itself (`formOf(control)`): server errors by the control's `name`, validation behaviour, reset clearing of server errors, the form-level `invalid` token and first-invalid focus all reach it, in either attachment order (CK-12).
- `FormHandle.validation(name)` looks only at fields `ui-form` bound itself, so it returns `null` for a checkbox. Use the checkbox's own `validation()`.
- Dependants (`checkbox-group`): see CK-09. The item exposes its `input` part as `control` and, if approved, a `grouped` mode in which it attaches no validation field. The group's own `attachField` call needs `FieldOptions.control` (form A-6), which the group contract must request.
- `switch` is a separate family; it can reuse the controller shape but is not specified here.

## 3. API

### 3.1 Options

Options are camelCase. `update(options)` replaces the complete snapshot: omitted fields revert to their defaults. The control mode (controlled when `checked !== undefined`) is fixed for an attachment.

```ts
import type { Controller } from '../../internal/controller';
import type { PressDetail } from '../../internal/press';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type CheckboxReason = 'input' | 'reset';

export interface CheckboxValueRequest {
  readonly value: boolean;            // the proposed checkedness
  readonly reason: CheckboxReason;
  readonly originalEvent?: Event;     // the native `input` event ('input') or the form `reset` event ('reset')
}
export interface CheckboxValueChange {
  readonly value: boolean;            // the accepted checkedness
  readonly reason: CheckboxReason;
}

export interface CheckboxOptions {
  checked?: boolean;                  // controlled when defined (false is a controlled unchecked value; null is a TypeError)
  defaultChecked?: boolean;           // uncontrolled initial value and reset baseline; writes the input's `checked` attribute
  indeterminate?: boolean;            // presentation only; default false; the host owns it (no cycle, no request)
  disabled?: boolean;                 // true writes the native `disabled` attribute on the input part
  readOnly?: boolean;                 // true writes aria-readonly="true" and prevents mutation
  required?: boolean;                 // native `required` (native behaviour) or aria-required="true" (aria behaviour)
  invalid?: boolean;                  // controlled isInvalid (form FieldSettings.invalid); undefined is not controlled
  validate?: (checked: boolean) => ValidateResult;      // synchronous; form field semantics; receives the accepted boolean
  validationBehavior?: ValidationBehavior;              // field override of the form's behaviour
  grouped?: boolean;                  // CK-09 (b): attach no validation field; the group owns validity
  onValueRequest?: (request: CheckboxValueRequest) => boolean | void;   // direct attachment; the element replaces it with ui-value-request
  onValueChange?: (change: CheckboxValueChange) => void;                // direct attachment; the element replaces it with ui-value-change
  onPressPhase?: (detail: PressDetail) => void;                          // CK-04; direct attachment; the element replaces it with ui-press
}

export interface CheckboxHandle extends Controller<CheckboxOptions> {
  refresh: () => void;
  /** Focus the input part. */
  focus: (options?: FocusOptions) => void;
  /** The accepted boolean. */
  readonly checked: boolean;
  /** The native input part (CK-09 a). */
  readonly control: HTMLInputElement;
  /** The displayed validation (the form family's `FieldHandle.validation()`). Not-applicable result when `grouped`. */
  validation: () => ValidationResult;
}
export function attachCheckbox(root: HTMLElement, options?: CheckboxOptions): CheckboxHandle;
```

Types for `ValidateResult`, `ValidationBehavior` and `ValidationResult` are re-exported from `behaviours/checkbox`. Invalid option types throw `TypeError` before anything changes (matrix 102). Unknown keys are ignored.

The element exposes `options` (the complete snapshot excluding the three callbacks), `checked` and `control` (read-only, `null` while not attached), `validation()`, `focus(options?)`, `refresh()` and these scalar attributes:

| Attribute | Option field | Type |
| --- | --- | --- |
| `default-checked` | `defaultChecked` | boolean (presence) |
| `indeterminate` | `indeterminate` | boolean (presence) |
| `disabled` | `disabled` | boolean (presence) |
| `readonly` | `readOnly` | boolean (presence) |
| `required` | `required` | boolean (presence) |
| `validation-behavior` | `validationBehavior` | enum `native` \| `aria` (absent or invalid means not set) |
| `grouped` | `grouped` | boolean (presence), CK-09 (b) |

There is **no `checked` attribute** on the element: boolean attributes only express presence, which cannot tell controlled-false from uncontrolled, so controlled `checked`, `invalid`, `validate` and callbacks are property-only (same reasoning as text-field SD-9). `focus()` on the host overrides `HTMLElement.focus` and forwards to the input part. Watched subtree attributes beyond the base set: `required`, `checked`, `type`, `form`, `data-ui-validation-behavior`, `data-ui-content`.

### 3.2 Handle semantics

- `update(options)`: validates the complete snapshot (types, control-mode switch) synchronously and throws `TypeError` without changing state; otherwise it queues `OPTIONS`. It emits no request and no notification, including when it changes the accepted value.
- `refresh()`: re-reads parts and native state (6.4). Uncontrolled: a checkedness assigned to the control from script is adopted silently as the accepted value. Controlled: a script assignment is overwritten with the accepted value (the host's accepted value is the authority).
- `destroy()`: idempotent. A destroyed handle cannot affect a later attachment on the same root.
- `checked`: the accepted boolean (controlled: the last snapshot's value; uncontrolled: the last committed value). `control`: the input part of the current attachment.

### 3.3 Events

| Event | Dispatched on | Cancelable | Detail | When |
| --- | --- | --- | --- | --- |
| `ui-value-request` | the `ui-checkbox` host (bubbles, composed) | yes | `CheckboxValueRequest` | once per eligible user activation whose proposed checkedness differs from the accepted value: a native `input` event on the control (pointer on the input or label, Space, assistive technology, `click()` from script), or a form reset that changes a **controlled** value (`reason: 'reset'`) |
| `ui-value-change` | the host (bubbles, composed) | no | `CheckboxValueChange` | uncontrolled mode only: after a request was not cancelled and the DOM write is done, or after a form reset changed the accepted value. Never for `update()`, `refresh()` or option changes. Never in controlled mode |
| `ui-press` | the host (bubbles, composed) | no | `PressDetail` from `internal/press` | CK-04. Press phases on the interactive part, in the order the press service reports them. None while disabled or read-only; none for Enter |

All three names already exist in `UI_EVENTS`. No new event name, state extension attribute or state token is needed.

Rules:

1. **One request per activation.** The request is raised inside the family's own `input` listener on the control, so the order for one click is: native `click` (the control is already toggled and `indeterminate` already cleared), native `input` listeners registered on the control before ours, `ui-value-request`, (uncontrolled and not cancelled) `ui-value-change`, the restoration of the native state (when needed), the form field's own `input` listener (validation observation), later `input` listeners, then the native `input` event bubbles to the host and ancestors, then native `change` (the control then already shows the accepted state), then the field's `change` listener (validation commit). A listener on the host or an ancestor therefore sees `ui-value-request`, then `ui-value-change`, then the bubbled `input`, then `change`. The family never raises a request on `click` or `change`, so the several native events of one activation cannot duplicate it.
2. **Cancellation.** Uncontrolled: `preventDefault()` (element) or a callback returning `false` (direct) refuses: the control reverts to the accepted value, `indeterminate` is re-asserted and nothing is notified. Controlled: `preventDefault()` has no special effect; the control always ends equal to the accepted value, and the host accepts by assigning the next snapshot. A throwing callback is reported with `reportError` and never counts as a refusal.
3. **Native events are untouched.** `click`, `input`, `change`, `invalid`, `focus`, `blur`, key and pointer events keep their native names, order and counts. The family never re-dispatches them. It calls `preventDefault()` only on the `click` of a read-only checkbox (5.4), on a repeated Enter `keydown` (done by the press service, CK-04) and, in native validation mode, on the `invalid` event (the form field's own handling).
4. **Direct attachments dispatch no DOM `ui-*` event**; they call the callbacks.
5. `update()` never emits a request, a notification or a press event.

### 3.4 Part attributes (host-authored, read by the form field)

Inherited from the form family unchanged: `data-ui-validation-behavior` on the root (`native` or `aria`) and `data-ui-content="host"` on the error part. Precedence for the effective behaviour: `options.validationBehavior` (attribute `validation-behavior`), then `data-ui-validation-behavior`, then the form's behaviour, then `native`.

## 4. API mapping

Source rows come from the slice and the three source files above. Disposition uses the contract-compilation vocabulary: **implement**, **native equivalent**, **integration deferred**, **appearance deferred**, **compatibility difference**, **blocked**. Rows carrying **CK-n** or **SD-n** are not approved until the orchestrator accepts them. Members that exist only to be spread onto a DOM element are grouped into enumerated native groups (4.2); every behavioural member has its own row.

### 4.1 Source members that carry behaviour

| Source member | Keel surface | Type and allowed values | Default | Initial / update / reset semantics | Owner and reflection | Requirement IDs | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `Checkbox`, `CheckboxField`, `CheckboxButton` (values) | `ui-checkbox` / `attachCheckbox` plus parts (2.1) | see anatomy | n/a | one attachment per root; the element attaches when its `input` part exists and reattaches if that part is replaced | native checkbox owns semantics; the controller owns only what the ownership table (5.1) lists | 008, 009, 011, 012, 101 | implement (CK-01) |
| `isSelected` (`CheckboxProps`, `CheckboxFieldProps`, `ToggleStateOptions`) | option `checked` (property only) | `boolean`; `undefined` is uncontrolled; anything else throws `TypeError` | `undefined` | at attach the accepted value is `options.checked`; `update` replaces it; the control follows (written only when it differs). No request is raised for an update | host (input); the control's `checked` property mirrors it; token `checked` on the root | 001, 007, 010 | implement. Token name `checked`, not `selected` (audit) |
| `defaultSelected` | option `defaultChecked`; attribute `default-checked` | `boolean` | `false` (the host's own `checked` attribute is the baseline when the option is omitted) | writes the input's `checked` content attribute (CK-07). Initial value for an uncontrolled attachment whose control is not already dirty. Changing it while the accepted value still equals the old baseline moves the accepted value; after a user change it moves only the reset baseline. Reset restores it | host (input) and the controller's write of the attribute; reflected on the control | 006, 010 | implement (CK-07) |
| `onChange(isSelected)` | `ui-value-request` (cancelable) then, uncontrolled only, `ui-value-change`; direct `onValueRequest` / `onValueChange` | `{value: boolean, reason}` | n/a | see 3.3. The source's `onChange` is the request in controlled mode | controller emits; host consumes | 002, 007, 010, 104 | implement. D-044, SD-5 |
| `isIndeterminate` | option `indeterminate`; attribute `indeterminate` | `boolean` | `false` | presentation override kept apart from `checked`. Asserted on the native `indeterminate` property at attach, update, refresh, reset and after every activation. User activation never changes it and never creates a third state. Token `mixed` on the root | host (input); native property and token are projections | 001, 006, 007 | implement (CK-06) |
| `value` | native `value` attribute on the input | string | native default `"on"` | submitted string only; independent of `checked`. Never read by the controller | native | 004 | native equivalent (CK-10) |
| `name` | native `name` attribute on the input | string | absent | submission and server-error key (the form field reads `control.name`) | native | 004, 005 | native equivalent (CK-10) |
| `form` | native `form` attribute on the input | form id | absent | external association; the field's form context follows `formOf(control)` | native | 004 | native equivalent (CK-10) |
| `isDisabled` | option `disabled`; attribute `disabled`; native `disabled` on the input; a disabled ancestor `fieldset` | `boolean` | `false` | option `true` writes native `disabled` on the input (restored when `false`/omitted, conditionally). Native disabled state is read at attach, update, refresh and at the start of every pointer press. Token `disabled` is the form field's observation | native (disabled input: no focus, no activation, no submission, barred from validation) | 003, 004 | implement. First-legend exception is native |
| `isReadOnly` | option `readOnly`; attribute `readonly` | `boolean` | `false` | writes `aria-readonly="true"`; prevents mutation by cancelling the native `click` (5.4); no request or notification; focusable; submitted when checked; validation unchanged. Token `readonly` | host (input); controller writes the ARIA attribute and token | 003, 004, 006 | implement (CK-03, CK-05) |
| `isRequired` | option `required`; attribute `required` | `boolean` | `false` | effective behaviour `native`: writes native `required` on the input (constraint validation, `:required`); `aria`: writes `aria-required="true"` and no native attribute (A-3 of text-field). A host-authored native `required` stays host-owned. Required means this checkbox must be checked (not "at least one of a group") | host (input); controller writes the attribute | 004, 005, 012 | implement |
| `isInvalid` | option `invalid` | `boolean` | `undefined` (not controlled) | controlled invalid (form `FieldSettings.invalid`): `true` displays invalid with no message, `false` suppresses native and client results. Changing it never writes `data-ui-activity` or `data-ui-result` | host (input); the field projects `aria-invalid` and the `invalid` token | 005 | implement |
| `validate(isSelected)` | option `validate`; `(checked: boolean) => ValidateResult` | synchronous; string, string[], boolean, null or undefined; a returned promise is reported and ignored (form behaviour) | none | called with the **accepted** boolean, never with a refused proposal. Native mode: custom validity (blocks submission); aria mode: live display | host (input) | 005, 010 | implement |
| `validationBehavior` | option `validationBehavior`; attribute `validation-behavior` | `'native' \| 'aria'` | unset: then `data-ui-validation-behavior`, then the form, then `native` | see form contract. Native validation can block submission; aria reports only | host (input) | 005 | implement |
| `validationState` (deprecated, omitted by `CheckboxProps`) | none | n/a | n/a | the source deprecated it in favour of `isInvalid` and its React Aria Components types omit it | n/a | none | not applicable (deprecated, omitted) |
| `inputRef` | `control` on the handle and element; the `input` part is host-authored markup | `HTMLInputElement` | n/a | read-only readout (CK-09 a) | n/a | 105 | implement as a readout (SD-3) |
| `autoFocus` | native `autofocus` attribute on the input | boolean attribute | absent | native; the controller never moves focus at attach | native | 106 | native equivalent (SD-4) |
| `excludeFromTabOrder` | native `tabindex="-1"` on the input | integer attribute | absent | native; the label stays pointer-activatable | native | 106 | native equivalent (SD-4) |
| `onPress`, `onClick` | the native `input` event via `ui-value-request` for the value effect; the native `click` event for hosts that want activation itself | DOM events | n/a | one request per activation; `click` keeps its native count | native; controller emits the request | 002 | native equivalent. The source's press-then-toggle is the browser's own label activation (SD-5) |
| `onPressStart`, `onPressEnd`, `onPressUp`, `onPressChange`, `PressEvent.type`, `pointerType`, modifiers, `x`, `y`, `key` | `ui-press` event; direct `onPressPhase`; `detail.phase` `'start' \| 'end' \| 'up' \| 'change'`, `detail.pressed` for `change` | `PressDetail` from `internal/press` | n/a | phases from the press service on the interactive part; none while disabled or read-only; none for Enter (a checkbox does not activate on Enter). `up` can occur without a prior `start` | controller emits | 103, 104 | implement (CK-04). `continuePropagation` has no counterpart (events bubble normally) |
| `PressEvent.target` | `event.target` of `ui-press` (the host) or `originalEvent.target` | n/a | n/a | n/a | native | 103 | native equivalent |
| `isPressed` (render state) | `data-ui-state~="pressed"` on the interactive part | token | absent | follows the press service `change` phase; false for disabled and read-only | read-only projection | 103 | implement (CK-04) |
| `onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp` | native `focus`, `blur`, `focusin`, `focusout`, `keydown`, `keyup` listeners on the input | DOM events | n/a | host listeners; the family does not wrap them. `focusin`/`focusout` bubble to the host | native | 106 | native equivalent |
| `onHoverStart`, `onHoverEnd`, `onHoverChange`, `HoverEvents`, `isHovered` (render state) | native `pointerenter`/`pointerleave` and `:hover` | DOM events | n/a | not wrapped. The source disables hover for disabled and read-only controls; here `:hover` and host listeners keep working | native | none | **SD-7** compatibility difference |
| `isFocused`, `isFocusVisible` (render state) | `:focus`, `:focus-visible` on the input | pseudo-classes | n/a | no duplicate flag (shared rules 10) | native | 106 | native equivalent |
| `isDisabled`, `isReadOnly`, `isInvalid`, `isRequired`, `isSelected`, `isIndeterminate` (render state, `CheckboxRenderProps`, `CheckboxFieldRenderProps`, `CheckboxButtonRenderProps`) | `data-ui-state` tokens `disabled`, `readonly`, `invalid`, `checked`, `mixed` on the root; `aria-required`/`required` for required | tokens | absent | derived projections (section 7). `required` has no token (`:required` and `aria-required` already say it) | read-only | 001, 003, 005, 108 | implement. Token on the field owner (root), not on the interactive part (SD-8) |
| `data-selected`, `data-indeterminate`, `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`, `data-disabled`, `data-readonly`, `data-invalid`, `data-required` | `data-ui-state`, `:hover`, `:focus`, `:focus-visible` | n/a | n/a | n/a | read-only | 108 | implement or native. No old CSS aliases exist for these in the repository (the existing `.ui-choice` class styles the native input by pseudo-classes and stays host-authored) |
| `ValidationResult` (`isInvalid`, `validationErrors`, `validationDetails`) | `validation()` on the handle and element | `{isInvalid, validationErrors: string[], validationDetails}` | valid | the displayed validation (form family) | form field | 005 | implement |
| `FieldError` consumption (`FieldErrorContext`) | the `error` part | host text container | absent | the form field writes `hidden`, the message text (or host-content protocol), `aria-describedby` tokens | form field | 005 | implement (form behaviour) |
| `CheckboxField` description `Text slot="description"` | the `description` part | host text container | absent | referenced from the input's `aria-describedby`, host tokens preserved | form field | 005, 008 | implement (form behaviour) |
| `Label` slot of the compact `Checkbox` | native `<label>` containing or pointing at the input | native | n/a | native labelling and activation; the label's `onClick` `preventDefault` in the source is React's way of avoiding a double toggle and has no counterpart | native | 002, 008 | native equivalent |
| label `onMouseDown` `preventDefault` (source: label press must not move focus by itself) and the explicit `ref.focus()` after a label press | native label activation (focuses the input in Chromium and Firefox, not in WebKit) | n/a | n/a | not reproduced; engine behaviour recorded (5.7, 106) | native | 106 | **SD-9** compatibility difference |
| `commitValidation()` after a label press | the form field's commit on the native `change` event | n/a | n/a | one commit per activation, including a refused one | form field | 005, 007 | native equivalent (SD-10) |
| `useFormReset` | native form reset observed in the next task; uncontrolled: adopt and notify; controlled: request `reason: 'reset'` | n/a | n/a | section 4.6 | controller | 006 | implement. CK-11, SD-6 |

### 4.2 Native attribute groups (host-owned, never written by the controller unless 5.3 says so)

| Group | Members | Disposition |
| --- | --- | --- |
| Form participation | `name`, `value`, `form` on the input (also `formaction` and other `form*` belong to submitters, not to a checkbox) | native equivalent (CK-10) |
| Identity and naming | `id` (the source deletes it from the label and puts it on the input), `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-controls`, `aria-errormessage`, `title`, label content | native equivalent. The form field merges its own `aria-describedby` and (for a non-native label) `aria-labelledby` tokens after the host's; `aria-errormessage` is never written (D-044); `aria-controls` is passed through untouched |
| Focus | `autofocus`, `tabindex`, `accesskey` | native equivalent |
| Global attributes | `dir`, `lang`, `hidden`, `inert`, `translate`, `draggable`, `class`, `slot`, `data-*` | native equivalent. The controller never writes `class`. A `hidden` input or `inert` subtree is the host's choice |
| DOM event handler props (`on*` and `on*Capture`) | `onClickCapture`, `onAuxClick(Capture)`, `onContextMenu(Capture)`, `onDoubleClick(Capture)`, `onMouseDown/Enter/Leave/Move/Out/Over/Up` (+`Capture` where listed), `onTouchCancel/End/Move/Start` (+`Capture`), `onPointerDown/Move/Up/Cancel/Enter/Leave/Over/Out` (+`Capture`), `onGotPointerCapture(Capture)`, `onLostPointerCapture(Capture)`, `onScroll(Capture)`, `onWheel(Capture)`, `onAnimationStart/End/Iteration(Capture)`, `onTransitionCancel/End/Run/Start(Capture)` | native equivalent: `addEventListener`. The source spreads them on the label (`CheckboxProps`, `CheckboxButtonProps`) or the field `div` (`CheckboxFieldProps`); here a host listener on the same element sees the same events. The family stops no pointer event |
| Label's `onClick` | omitted from `CheckboxProps` by the source (`Omit<…, 'onClick'>`) and deleted before spreading | native equivalent: a host `click` listener sees the label click, then the synthetic input click, then the bubbled input click (5.7) |

### 4.3 Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| `checked` (boolean) | option `checked` (`true` or `false`) | `defaultChecked` option, else the host's `checked` attribute, else `false` | `ui-value-request` `{value, reason: 'input' \| 'reset', originalEvent?}`, cancelable | controlled: the host assigns the next snapshot (a synchronous update inside the request handler is the acceptance; a later update is a *late acceptance*, 6.1); uncontrolled: the request is not cancelled, then `ui-value-change` | native reset restores the baseline (`defaultChecked`, else the host `checked` attribute). Uncontrolled: adopted, `ui-value-change` `reason: 'reset'`. Controlled: a request `reason: 'reset'` with the native default; the host decides | native: `[name, value]` when checked, `name` is non-empty and the control is not disabled; `value` defaults to `"on"`; an empty `value=""` submits `""`; nothing when unchecked, nameless or disabled. `readonly` (the option) does not remove the entry. `indeterminate` never changes submission. No hidden input and no ElementInternals value |
| `indeterminate` (presentation) | option `indeterminate` | `false` | none (not a request channel: nothing the user does changes it) | `update()` or the attribute takes effect at once | form reset does not clear it (5.7); the family re-asserts it | none |
| validation (`invalid`, `validate`, server errors) | options `invalid`, `validate`; the form's `validationErrors` keyed by `name` | valid | none | form family semantics | form reset clears the displayed result and the server errors of this name | none (validation never alters `FormData`; a native-mode custom validity message blocks submission) |

Value forms. The API value is always a boolean (`checked`, `ui-value-request.detail.value`, `ui-value-change.detail.value`, `handle.checked`); the submitted value is always the native string (`value` attribute or `"on"`). They never stand in for each other (matrix 004).

Exact `FormData` for the fixtures in the matrix: `new FormData(form)` contains, for each checkbox in tree order, `[name, value]` iff `control.checked && control.name !== '' && !control.disabled` (including disabled by an ancestor `fieldset` outside its first `legend`). Checkboxes associated by `form="f"` from outside the form are included in tree order of the form's `elements`. Two checkboxes with the same `name` contribute one entry each when checked. A submitter button contributes its own `name`/`value` last. During a controlled `ui-value-request` dispatch the control shows the proposal (it is the edit buffer for one synchronous step); after the event it always equals the accepted value, so `FormData` read at any later time is the accepted state.

## 5. DOM ownership and semantics

### 5.1 Ownership table

| Element / part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| `<input type="checkbox">` (the `input` part) | `id`, `name`, `value`, `form`, `type`, `class`, `tabindex`, `autofocus`, `title`, `hidden`, `inert`, `aria-label`, `aria-labelledby` host tokens, `aria-describedby` host tokens, `aria-details`, `aria-controls`, `aria-errormessage`, host-authored `required` and `disabled` | attributes: `disabled` (only while option `true`), `required` (only in native behaviour while option `true`), `aria-required` (only in aria behaviour while option `true`), `aria-readonly` (only while `readOnly`), `checked` content attribute (only while `defaultChecked` is defined); via the form field: `aria-invalid`, `aria-describedby` and `aria-labelledby` owned tokens, generated IDs, custom validity. Properties: `checked` (always the accepted value; written only when it differs), `indeterminate` (always `options.indeterminate`) | checkedness, activation, `indeterminate` clearing on click, constraint validation, focus, label association, form owner and submission, `:checked`, `:indeterminate`, `:disabled`, `:required`, `:focus-visible` | attributes through `lifetime`: restored on destroy only if they still equal the last write. `checked` property **never** restored: before the `checked` attribute is restored the controller assigns the current checkedness, so destroy cannot flip the visible state (CK-07). `indeterminate` restored to its original value only if it still equals the last write. Custom validity cleared by the field on release |
| interactive part (wrapping `<label>`, or the input when none) | content, `id`, `for`, `class`, all attributes | `data-ui-state` token `pressed` (CK-04) | label activation, hover, `:active` | the token is restored through `projectTokens` (host original value restored if the attribute still holds the merged write) |
| label part (when not the interactive part, or a non-native element) | element, content, `id`, `for` | generated `id` and, for a non-native label, the input's `aria-labelledby` token (form field) | native label association | generated ID and token removed on destroy if unchanged |
| description part | element, content, `id` | generated `id` when absent (form field, prefix `ui-form-`) | none | removed on destroy if unchanged |
| error part | element, `id`, `class`; content only in host-content mode (`data-ui-content="host"`) | `hidden`; text content in non-host mode; generated `id` | none | `hidden` and text restored only if unchanged. The host's original text is restored after the last write |
| root (`ui-checkbox` or direct root) | tag, the attributes of 3.1, children, `data-ui-validation-behavior` | `data-ui-ready` (base, element only), `data-ui-root="checkbox"` (see 5.5), `data-ui-state` tokens (see 7) | none | `data-ui-root` and `data-ui-state` restored by the lifetime and `projectTokens`; the base removes nothing it did not write |

Roles, names and relationships: the native input keeps role `checkbox`; the accessible name is host content (wrapping label or `for`), `aria-label` or `aria-labelledby`. The controller writes no `role` and **no `aria-checked`** (native `checked` and `indeterminate` already expose `checked`, `unchecked` and `mixed`). The label, description and error relationships are the form field's. A label press and a click on the description are not equivalent: only the label activates the input.

Focus model: native. The input is a tab stop when enabled and not excluded by `tabindex`. A read-only input stays focusable (and a disabled one does not). Nothing moves focus at attach, update, refresh, reset or destroy. Pointer press focuses the input in Chromium and Firefox, not in WebKit (5.7); the family does not compensate.

Keyboard: Space toggles on key release (native, via `click`), Enter does nothing to the checkbox (native; implicit form submission is the browser's). The family installs no `keydown` canceller. Read-only: Space and clicks are cancelled at `click` (5.4).

Pointer: primary press on the input or its label. Secondary and middle buttons do nothing (native). Touch: a tap is a click (emulated in the suite, CK-14).

Owned functional style properties: **none.** The controller never calls `life.style`. The spec's `styleOwnership` is `[]`.

### 5.2 Value ownership and controlled refusal

The native control is the edit buffer **for one synchronous step only**. After the browser toggles it, the family's `input` listener asks the machine; the machine decides; before the listener returns the control equals the accepted value (and `indeterminate` is re-asserted). Hosts that need an accepted change to be visible without a flicker accept synchronously inside the `ui-value-request` handler. A host that accepts later sees the refusal first (the control reverts at once) and the accepted state when it arrives; the arrival also triggers one validation commit (CK-08).

| Situation | Control after the event | Accepted | `ui-value-change` |
| --- | --- | --- | --- |
| controlled, accepted synchronously inside the handler | proposed value (unchanged by restoration) | proposed value | never in controlled mode |
| controlled, not accepted | reverted to the accepted value | unchanged | never |
| controlled, accepted later (next `update`) | reverted, then the new value | the new value | never |
| uncontrolled, not cancelled | proposed value | proposed value | once |
| uncontrolled, cancelled | reverted | unchanged | never |
| read-only | reverted by the cancelled click (nothing toggled) | unchanged | never; no request either |

Script writes: an uncontrolled script assignment `input.checked = x` is silent and is adopted at the next `refresh()` (the contract does not observe property writes); a controlled one is overwritten with the accepted value at the next reconcile (any native event, update, refresh or reset).

### 5.3 Owned native writes

`disabled` writes the native attribute on the input while the option is `true`; `required` writes native `required` in native behaviour and `aria-required="true"` in aria behaviour while the option is `true` (A-3 of text-field); `readOnly` writes `aria-readonly="true"` while `true` (CK-05). Each is restored (conditionally, only if it still equals the last write) when the option becomes `false` or omitted, when the effective behaviour changes (the other attribute is written, this one restored), and on destroy. A host-authored attribute is never removed by an omitted or `false` option. `defaultChecked` writes `control.defaultChecked` (the `checked` content attribute) when the option is defined, remembers the host's original presence, and restores it when the option is omitted or on destroy if it still equals the last write, **after** assigning the current checkedness to the control so the visible state never flips (CK-07). `indeterminate` writes the native property from `options.indeterminate` (CK-06), remembering the original property value for restoration.

### 5.4 Read-only prevention

HTML has no read-only checkbox. The family prevents mutation with two independent guards, both in the machine:

1. **`click` guard.** A `click` listener on the input sends `CLICK`; while `options.readOnly` the machine returns the effect `preventClick`, which calls `event.preventDefault()`. The browser then restores checkedness and `indeterminate` and fires neither `input` nor `change` (5.7). This covers pointer on the input, a label press (the label's synthetic click is cancelable), Space and programmatic `click()`.
2. **`input` fallback.** If a `click` never reached the family's listener (an earlier host listener called `stopImmediatePropagation`, or the click was dispatched in a way that skipped it) but an `input` event follows, the machine restores the accepted state and raises no request (`INPUT` with `readOnly`).

Read-only keeps focus and inspection, keeps `aria-readonly="true"`, keeps the checkbox in `FormData` when checked, and does not change validation (a required unchecked read-only checkbox stays invalid). The label's `click` is not cancelled by the family (the cancelled event is the input's own click), so a host `click` listener on the label still sees the label click.

### 5.5 The field, form context and the root attribute

The family attaches the form family's `attachField` to its own root with `events: 'native'` and a source:

```ts
source: {
  value: () => accepted,                         // the accepted boolean, never an unaccepted proposal
  baseline: () => defaultChecked ?? hostDefault,
  isEmpty: () => false,                          // a boolean is never empty: no `empty` token
}
```

so `dirty`, `touched`, `validate` input and the displayed validation follow the **accepted** value (`validate` is never called with a refused value). Ordering rules the implementation must keep:

1. The family registers its own `click` and `input` listeners on the control, and its own form `reset` observation, **before** calling `attachField`. Its `input` listener therefore resolves the request (and restores the control) before the field's `input` listener observes the control, and its post-reset task runs before the field's.
2. `events: 'manual'` is not used: it leaves the control's `invalid` and `focusout` unhandled and cannot give native-mode first-invalid focus (TF-09).
3. After a reset the machine always also calls `field.refresh()`, so correctness does not depend on task order. For the cases where no native `input` event follows an accepted change (late acceptance), the machine calls `field.commit()` (CK-08); host-driven changes call `field.refresh()` after `field.update()`.
4. `lifetime(root, 'checkbox')` and `attachField`'s `lifetime(root, 'form-field')` both write `data-ui-root` on the root. After `attachField` returns, the family writes `data-ui-root="checkbox"` again through `life.attr`. Conditional restoration then works in either destroy order, and `ui-form` (which only keeps wrappers whose `data-ui-root` is `form-field`) skips the root.
5. The field's generated IDs use the prefix `ui-form-` (form A-4) and are removed on destroy.
6. With `grouped` (CK-09 b) no field is attached: no `aria-invalid`, custom validity, error display, `dirty`, `touched` or server errors. The family then projects the `disabled` token itself (otherwise it is the field's). `required` is not written in grouped mode (the group owns the requirement).

### 5.6 Everything the controller never does

It never writes `name`, `value`, `form`, `type`, `id` of the input, `tabindex`, `autofocus`, `aria-checked`, `aria-errormessage`, `title`, `class` or any style; never installs a `keydown`, `keyup` (other than through the press service when CK-04 is approved), `change`, `beforeinput` or clipboard canceller; never calls `preventDefault()` on a native event except the read-only `click` (5.4) and the field's `invalid` handling; never replaces, clones, wraps or reorders host nodes; never creates a hidden input or an ElementInternals value; never submits or resets the form; never moves focus.

### 5.7 Engine facts measured for this draft

Measured with Playwright 1.65.1 in Chromium, Firefox and WebKit of this checkout, in all three with identical results unless noted. The suite may assert them (CK-13).

| Fact | Result |
| --- | --- |
| Native activation | the browser toggles checkedness and sets `indeterminate` to `false` **before** `click` listeners run; `input` then `change` follow, each with the toggled values |
| Cancelled `click` (`preventDefault`) | checkedness and `indeterminate` are both restored; **no** `input` or `change` is fired. Holds for pointer, `click()` and Space |
| Restoring in an `input` listener | setting `checked` and `indeterminate` back inside `input` sticks; `change` still fires afterwards and observes the restored values |
| Form reset | restores checkedness to the `checked` attribute baseline (also when the control is dirty); it does **not** clear `indeterminate` |
| `defaultChecked` write | follows checkedness while the control is not dirty (never assigned); has no effect on checkedness once a user or script has changed it. Removing the attribute while not dirty unchecks |
| `readonly` on a checkbox | `control.readOnly` reflects the attribute, but constraint validation is unchanged: a required unchecked read-only checkbox still has `valueMissing` |
| `FormData` | `[name, value]` for checked named checkboxes; `value` defaults to `"on"`; unchecked absent |
| Label activation order | listeners see: label `click` (target label), input `click`, label `click` again (bubbled from the input) |
| Space | toggles on key **release**; `:active` is **not** set on the checkbox while Space is held; Enter never toggles |
| Mouse press focus | pressing the input or its label focuses the input in Chromium and Firefox; **WebKit does not** focus it |

Every case that depends on focus after a pointer press records the WebKit difference and asserts the engine's actual behaviour (conventions section 9; D-017, D-043).

## 6. State machines

Two independent flat owners plus the element lifecycle and, under CK-04, one shared press handle per interactive target. They never share state; they exchange explicit messages.

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per `ui-checkbox` | until garbage collected; not counted |
| checkbox (this family) | `checkbox` | one per `attachCheckbox` | attach to destroy |
| field validation | `field` (form family, unchanged) | one per attachment (through `attachField`); none when `grouped` | attach to destroy or the end of the form's context |
| press (shared, CK-04) | `press` (`internal/press.ts`, unchanged) | one or two per attachment | attach to destroy |

The checkbox owner drives the field owner only through the field's public handle (`refresh()`, `update()`, `commit()`), and the field reads this owner only through `source.value()` and `source.baseline()`. The press handles report to the checkbox owner through `PHASE`; the checkbox owner does not command them.

### 6.1 Owner `checkbox`

States: `resting`, `proposing`, `detached`.

- `resting`: the control equals the accepted value and `indeterminate`; no request in flight.
- `proposing`: a request is being dispatched. This state exists only inside one synchronous step; every reentrant host call queues behind it, so `OPTIONS` made inside the request handler is processed before `REQUESTED`.
- `detached`: terminal.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated complete snapshot |
| `controlled` | fixed at `START`; `options.checked !== undefined` |
| `accepted` | the accepted boolean (controlled: the last `options.checked`; uncontrolled: the last committed value) |
| `hostDefault` | the control's `defaultChecked` before the family wrote anything (re-read by `REFRESH` only while the family has not written it) |
| `late` | the value of the last controlled proposal that was not accepted synchronously, or `null` (used to recognise a late acceptance) |
| `proposal` | `{id, value, reason, originalEvent?}` or `null` |
| `nextId` | proposal identity, monotonic |
| `pressed` | latest `pressed` from an accepted press `change` phase (CK-04) |
| `enter` | true while an Enter keyboard press is being filtered out (CK-04) |
| `attr`, `form` | `data-ui-validation-behavior` and the form's validation behaviour; with `options.validationBehavior` they decide the effective behaviour (field override, wrapper attribute, form, `native`) which decides `required` vs `aria-required` |

Events:

| Event | Sent by |
| --- | --- |
| `START {options, dom, hostDefault, attr, form}` | `attachCheckbox`, once, after the family's listeners exist and before `attachField` |
| `OPTIONS {options}` | `handle.update` (the element's `update` effect) |
| `CLICK {event}` | the family's `click` listener on the control |
| `INPUT {checked, event}` | the family's `input` listener on the control; `checked` is `control.checked` as the browser left it |
| `REQUESTED {id, cancelled}` | the `request` effect after the host callback returned |
| `RESET {checked, cancelled, event}` | `observeFormReset`, one task after the form's `reset` event; `checked` is the restored `control.checked` |
| `REFRESH {dom, hostDefault, attr}` | `handle.refresh()` and the base's reconciliation |
| `FORM_CONFIG {behaviour}` | `observeFormValidation` |
| `PHASE {detail, disabled}` | a press handle's `onPhase` callback (CK-04); `disabled` is `control.matches(':disabled')` read at that moment |
| `DESTROY` | `handle.destroy` |

Effects (executed after `commit`, in the order listed per row): `request {proposal}`, `syncNative` (write `control.checked` only when it differs from `accepted`, then assert `control.indeterminate = options.indeterminate`), `preventClick {event}`, `notifyChange {value, reason}`, `notifyPhase {detail}`, `fieldUpdate`, `fieldRefresh`, `fieldCommit`, `rebindForm`, `rediscover` (re-resolve the interactive part and move the press handles), `release`.

`commit` is the projection. For every accepted step except into `detached` it writes through `life.attr` and `projectTokens`: the owned attributes of 5.3 (`disabled`, `required` or `aria-required`, `aria-readonly`, the `checked` content attribute), the root tokens `checked`, `mixed`, `readonly` (and `disabled` when `grouped`), and the interactive part's token `pressed` (`context.pressed` and not read-only). Because it runs on every accepted step, a host edit to a controller-owned field is overwritten at the next accepted step.

| State | Event | Guard | Next state | Context change | Effect / cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| any | START | | same | `options`; `controlled = options.checked !== undefined`; `accepted = controlled ? options.checked : dom`; `hostDefault`, `attr`, `form` | `syncNative` (writes the accepted value in controlled mode when `dom` differs; always asserts `indeterminate`) | accepted |
| resting | CLICK | `options.readOnly` | resting | | `preventClick(event)` | accepted |
| resting | CLICK | not read-only | resting | | | ignored ("not read-only") |
| proposing | CLICK | | proposing | | | ignored ("request in flight") |
| resting | INPUT | `options.readOnly` | resting | | `syncNative` | accepted (restores the control; no request) |
| resting | INPUT | `checked === accepted` | resting | | | ignored ("no change") |
| resting | INPUT | otherwise | proposing | `proposal = {id: nextId + 1, value: checked, reason: 'input', originalEvent}`; `nextId + 1`; `late = null` | `request(proposal)` | accepted |
| proposing | INPUT | | proposing | | | ignored ("request in flight") |
| proposing | REQUESTED | stale `id` | proposing | | | ignored ("stale request result") |
| proposing | REQUESTED | controlled, `accepted === proposal.value` | resting | `proposal = null`, `late = null` | `syncNative` | accepted (accepted synchronously) |
| proposing | REQUESTED | controlled, `accepted !== proposal.value` | resting | `proposal = null`, `late = proposal.value` | `syncNative` | accepted (refused or not yet accepted; the control reverts) |
| proposing | REQUESTED | uncontrolled, `cancelled` | resting | `proposal = null` | `syncNative` | accepted (reverted) |
| proposing | REQUESTED | uncontrolled, not cancelled | resting | `accepted = proposal.value`, `proposal = null` | `syncNative`, `notifyChange(value, reason)` | accepted |
| any | OPTIONS | `(options.checked !== undefined) !== controlled` | same | | | rejected ("control mode cannot change") |
| any | OPTIONS | identical snapshot | same | | | ignored ("identical options") |
| proposing | OPTIONS | | proposing | `options`; controlled: `accepted = options.checked` | `fieldUpdate` | accepted (a host update inside the request handler; resolved by `REQUESTED`) |
| resting | OPTIONS | controlled, `options.checked === late` | resting | `options`, `accepted`, `late = null` | `syncNative`, `fieldUpdate`, `fieldRefresh`, `fieldCommit` | accepted (late acceptance, CK-08) |
| resting | OPTIONS | controlled otherwise | resting | `options`, `accepted = options.checked`, `late = null` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted (external replacement; no request, no commit) |
| resting | OPTIONS | uncontrolled, baseline changed and `accepted === oldBaseline` | resting | `options`, `accepted = newBaseline` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted (the unchanged default follows) |
| resting | OPTIONS | uncontrolled otherwise | resting | `options` | `syncNative` (asserts `indeterminate`), `fieldUpdate`, `fieldRefresh` | accepted |
| resting | REFRESH | controlled | resting | `hostDefault`, `attr` | `syncNative`, `rebindForm`, `rediscover`, `fieldRefresh` | accepted |
| resting | REFRESH | uncontrolled | resting | `accepted = dom`, `hostDefault`, `attr` | `syncNative`, `rebindForm`, `rediscover`, `fieldRefresh` | accepted (a script assignment is adopted silently) |
| proposing | REFRESH | | proposing | `attr` | `fieldRefresh` | accepted |
| resting | RESET | `cancelled` | resting | | | ignored ("reset cancelled") |
| resting | RESET | `checked === accepted` | resting | | `syncNative`, `fieldRefresh` | accepted |
| resting | RESET | uncontrolled, differs | resting | `accepted = checked` | `notifyChange(checked, 'reset')`, `syncNative`, `fieldRefresh` | accepted |
| resting | RESET | controlled, differs | proposing | `proposal = {…, value: checked, reason: 'reset', originalEvent: event}`; `late = null` | `request(proposal)`; the field is refreshed after `REQUESTED` | accepted |
| proposing | RESET | | proposing | | | ignored ("request in flight") |
| any | FORM_CONFIG | behaviour unchanged | same | | | ignored ("unchanged") |
| any | FORM_CONFIG | behaviour changed | same | `form = behaviour` | (the commit rewrites `required` / `aria-required`) | accepted |
| any | PHASE | `disabled` or `options.readOnly` | same | | | ignored ("blocked") |
| any | PHASE | keyboard `start` with `key === 'Enter'` | same | `enter = true` | | ignored ("Enter does not activate a checkbox") |
| any | PHASE | `enter` and phase is not `change` with `pressed === false` | same | | | ignored ("Enter press") |
| any | PHASE | `enter` and `change` with `pressed === false` | same | `enter = false` | | ignored ("Enter press ended") |
| any | PHASE | `change` | same | `pressed = detail.pressed` | `notifyPhase(detail)` | accepted |
| any | PHASE | other phase | same | | `notifyPhase(detail)` | accepted |
| any | DESTROY | | detached | | `release` | accepted |
| detached | START, OPTIONS, CLICK, INPUT, REQUESTED, RESET, REFRESH, FORM_CONFIG, PHASE, DESTROY | | detached | | | ignored ("detached"; a late callback that reaches a stopped owner is counted by the ledger) |

Invariants:

1. When `resting` and the last event has been processed: `control.checked === accepted` (except an uncontrolled script write awaiting `refresh`) and `control.indeterminate === !!options.indeterminate`.
2. A request is raised only from `INPUT` or a controlled `RESET`; `OPTIONS`, `REFRESH`, `CLICK` and `FORM_CONFIG` never raise one. At most one request is in flight (`proposing`).
3. `late` is set only after a controlled proposal that was not accepted synchronously, and cleared by the next proposal or by the `OPTIONS` that consumes it.
4. The read-only guard has two authorities that agree: `CLICK` and `INPUT` both consult `options.readOnly` in the machine; neither listener decides by itself.
5. `pressed` is true only between an accepted press `change: true` and the next `change: false`; read-only and disabled never set it.

Effect ordering and reentrancy:

- One serial queue per owner. A host callback invoked by `request`, `notifyChange` or `notifyPhase` may call `handle.update(…)`, `handle.focus()`, `handle.refresh()` or `handle.destroy()` synchronously. Those sends are queued while the owner drains and run after the current effect returns; the outermost call drains the queue before it returns.
- `release` runs in this order: destroy the press handles, destroy the field handle (it clears custom validity and generated IDs), assign the current checkedness to the control then restore the owned attributes and the `indeterminate` property conditionally (`life.destroy()`), then `owner.stop()`. Destroy is idempotent. After destroy the handle's `update`, `refresh`, `focus` and `destroy` are no-ops that do not throw.
- Disconnecting an element mid-press emits no `ui-press` phase from the detached element, leaves no document listener behind and raises no request. A host promise that resolves after destroy reaches a stopped owner, is counted and dropped.

### 6.2 Field owner (reused unchanged)

`field` is the form family's machine (`contracts/form.md` 6.2). This family supplies `source`, `events: 'native'` and the settings `validate`, `invalid`, `validationBehavior`. The form family's rows for `EDITED`, `COMMITTED`, `INVALID`, `BLURRED`, `RESET`, `FORM_CONFIG`, `REFRESH`, `OPTIONS`, `ACK` and `DESTROY` apply as written. The native `input` event of a checkbox is an "edit" (`dirty`, then `touched` on `focusout`); the native `change` event is the validation commit.

### 6.3 Press handles (CK-04)

One `attachPress(target, scope, {onPhase})` per target, with the callbacks routing to `PHASE`; `onActivate` is not used (the native `input` event is the activation authority, D-006's native-click rule), and `disabled`/`pending` are never passed to the press service, because a blocked service would `preventDefault` and `stopImmediatePropagation` the click. The checkbox owner filters instead (`PHASE` rows).

| Interactive part | Handles | Routing |
| --- | --- | --- |
| a wrapping `<label>` | two: one on the label, one on the input | the label handle reports **pointer** phases only (it cannot see `blur`, which does not bubble); the input handle reports **keyboard** phases only (its `blur` ends a held Space press when focus moves away). The other kind of phase from each handle is dropped by the adapter before it becomes an event |
| none (the input itself is the part) | one on the input | all phases |

The press service labels pointer type `mouse`, `pen`, `touch`, `keyboard` or `virtual`. Its `keydown` handling prevents the default of a *repeated* Enter on the target; that is accepted as a documented side effect (SD-11): a held Enter on a focused checkbox in a form triggers one implicit submission at most.

### 6.4 Lifecycle table

| Situation | Behaviour |
| --- | --- |
| initial attach | (1) validate options; (2) `lifetime(root, 'checkbox')`; (3) discover and validate the `input` part (2.3) and the interactive part; (4) read `hostDefault`, the original `indeterminate` property and apply owned writes (5.3), controlled: write `control.checked`; (5) register the family's `click` and `input` listeners on the control and the form `reset` observation (5.5 rule 1); (6) send `START`; (7) `attachField(root, …)` unless `grouped` (a failure destroys the lifetime and rethrows); (8) rewrite `data-ui-root`; (9) attach the press handles. No request is raised at attach |
| complete options replacement | `update()` validates synchronously, then `OPTIONS`. Omitted fields revert to defaults; owned attributes and `defaultChecked` restore; `validate`, `invalid`, `validationBehavior` and callbacks disappear; the field is updated and re-observes |
| `refresh()` | `REFRESH`; the field rediscovers label, description and error parts; the interactive part is re-resolved. A replaced `input` part is not a refresh: the element's structure identity changes and the controller reattaches |
| mutation of a watched attribute or subtree | the base schedules `refresh` (watched extras: `required`, `checked`, `type`, `form`, `data-ui-validation-behavior`, `data-ui-content`; the base adds `id`, `disabled`, `data-ui-part`, `for`, `name`). `aria-*`, `hidden`, `tabindex` and the controller's own writes are not observed |
| disconnect | the element lifecycle destroys the handle: owned writes restore (checkedness kept), listeners, press handles and the pending reset task release, the field is destroyed. A pending late acceptance is dropped. The control keeps its checkedness (the retained element keeps its own dirty value, so an uncontrolled checkbox is unchanged on reconnect) |
| reconnect | a new attachment: new owners and generation; `hostDefault` is read again; uncontrolled starts from the control's checkedness; controlled writes the options' value. Nothing from the previous attachment (`late`, `proposal`, `pressed`) survives. `preserve()` is not overridden |
| adoption into another document | `disconnectedCallback`, then `connectedCallback` in the new document; old-document resources are released before new ones are acquired |
| idempotent `destroy()` | a second call has no effect; an old handle cannot mutate a later attachment on the same root |
| `update` with a control-mode switch | rejected (6.1); `TypeError` for a direct handle; the element restores its last accepted snapshot and the assignment throws (D-038) |

### 6.5 Native observations (what is read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| `control.checked` | the `INPUT`, `RESET`, `REFRESH` and `START` events | the proposal; the equality that decides whether `syncNative` writes anything |
| `control.defaultChecked`, the form `reset` event and its `defaultPrevented` | `START`/`REFRESH`; the reset observation (next task) | the baseline; reset policy |
| `control.indeterminate` | `START` (original value for restoration) | restoration only; the property is otherwise written, not read |
| `control.matches(':disabled')`, `label.control`, `control.validity`, `control.readOnly` | the form field; the `PHASE` event | tokens, validation, relationships; press filtering |

### 6.6 Resources

One attachment (`checkbox`) plus the field's (`form-field`); two listeners on the control (`click`, `input`) and one `reset` listener on the form, all through the lifetime or a child scope; one task while a reset sample is pending (the shared `scope.task`); one or two press handles (each owns its `pointerdown`, `mousedown`, `pointerup`, `keydown`, `keyup`, `blur` and `click` listeners plus, only while pressed, document listeners in a child scope); one machine owner for this family and the form's. No timer, frame, observer, capture or operation is owned. All are released on destroy; the suite's `expectReleased` is the check.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic / native counterpart |
| --- | --- | --- | --- | --- |
| `ui-checkbox` | `data-ui-ready="true\|false"` | attached and reconciled, or waiting/failed | element lifecycle machine | none |
| root (host or direct root) | `data-ui-root="checkbox"` | instance boundary | the lifetime (5.5 rule 4) | none |
| root | `data-ui-state` tokens `checked`, `mixed`, `readonly` | `checked`: the **accepted** boolean is `true`. `mixed`: `options.indeterminate` is `true` (independent of `checked`). `readonly`: `options.readOnly` is `true`. Never `selected`: the audit maps a checkbox's value to `checked` and its presentation to `mixed` | this owner (accepted value and options) | `:checked`, `:indeterminate`, `[aria-readonly]` |
| root | `data-ui-state` tokens `disabled`, `invalid`, `dirty`, `touched` | the form family's definitions, unchanged: `disabled` (control `:disabled`), `invalid` (the **displayed** validation), `dirty` (accepted value differs from the baseline `defaultChecked ?? host default`), `touched` (a live edit, even a refused one, then `focusout`; reset clears). With `grouped`, `disabled` is projected by this owner and the other three are absent | the field | `:disabled`, `[aria-invalid]` |
| root | tokens in canonical order from `disabled readonly invalid checked mixed dirty touched`, merged by `projectTokens` (two contributors: this owner and the field) | | `projectTokens` | |
| interactive part (wrapping `<label>` or the input) | `data-ui-state="pressed"` | a press is in progress on the part (pointer inside, or Space held); absent for Enter, disabled and read-only (CK-04) | press service `change` phase through the owner | `:active` (not set by Space, 5.7) |
| input | `aria-invalid="true"` | the displayed validation is invalid | the field | the ARIA attribute |
| input | `aria-describedby`, `aria-labelledby` | owned relationship tokens merged after host tokens | the field | ARIA |
| input | `aria-readonly="true"` | `options.readOnly` | this owner | ARIA |
| input | `disabled`, `required`, `aria-required`, the `checked` attribute | the matching option is set (5.3) | options | native / ARIA |
| input | native `checked` and `indeterminate` properties | accepted value and presentation | this owner | the exposed `checked` / `mixed` accessibility state |
| error part | `hidden` | not displaying an error (host mode: or awaiting acknowledgement) | the field | native `hidden` |

Not projected: `data-ui-activity` and `data-ui-result` (the family performs no operation; an invalid value is not an operation error, and nothing may set a result from a request, a submit or a change of `invalid`), `empty`, `selected`, `required` (a token), `open`, `expanded`, `current`, `stale`, `highlighted`, hover and focus (browser pseudo-classes). No new extension attribute is proposed. Existing CSS aliases: none are required; `aria-invalid` stays on the input and the existing `.ui-choice` class is host-authored.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform; `hidden` and the other attributes above are semantic. `styleOwnership: []` in the spec.

## 9. Acceptance matrix

Notation. Cases keep a log on `window.__log`: host listeners on the `ui-checkbox` push `request:<value>:<reason>`, `change:<value>:<reason>` and `press:<phase>[:<pressed>]:<pointerType>`; listeners on the control push `click`, `input` and `change` with `checked` and `indeterminate`. A host `submit` listener inside the form fixture calls `preventDefault()` and records `[...new FormData(form)]`; it disappears with the fixture.

- **F-EL** is the compact element fixture of 2.2 (label wrapping the input, description, error), `name="terms"`, `value="accepted"`, unless a row changes it. **F-FORM** is a `<form>` holding F-EL, a text input `note=n` and a submit button. **F-DIR** is a plain wrapper with the same children attached through `attachCheckbox` in the case. **F-SEP** is the field plus button arrangement (a `for` label beside the input).
- Pointer cases use the shared `pointerPress`/`pointerPressAt` helpers (D-047); keyboard is used wherever a requirement is not about the pointer. Touch cases use real `tap()` in a context created with `hasTouch: true`; they are emulation (CK-14).
- The spec uses `componentFile` with `entry: '/build/elements/checkbox.js'`, `tags: ['ui-checkbox']`, `controlledClock: false` (the family owns no timer; late acceptance uses host deferred promises), `styleOwnership: []`, `verifyReleased: expectReleased`, `contextOptions: { hasTouch: true }`. Direct cases import `/build/behaviours/checkbox.js` in the page.
- "3" in the projects column means chromium, firefox and webkit. A "Cases" figure above 1 is the number of generated, individually named cases.
- Where the WebKit tab order excludes checkboxes (D-043) the case uses `Alt+Tab` there; sequential-navigation cases name this in a comment and still assert in every engine.
- Firefox native validation bubbles swallow mouse input until the invalid control blurs (D-043): native-validation cases move on with keyboard input after the blocked submit.

### CHECKBOX-001 checked and mixed

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 001 ×4 | brief 001 | each cell of {unchecked, checked} × {not mixed, mixed} | F-EL with `default-checked` and `indeterminate` attributes per cell | `input.checked` and `input.indeterminate` match; ARIA snapshot shows `checked`, `unchecked` or `mixed` for the named checkbox; root tokens `checked` and `mixed` present exactly per cell; no `aria-checked` written; `data-ui-ready="true"` | 3 | 4 | `CHECKBOX-001 <checked>/<mixed> projects native state and tokens` (generated, 4 cases) |
| 001 ×4 | brief 001 | three activations per cell | uncontrolled F-EL per cell; click the input three times | each click: one `request` alternating true, false, true; `input.checked` alternates; `indeterminate` equals its configured value after every click; never a third state; root tokens follow | 3 | 4 | `CHECKBOX-001 <cell> three activations never cycle through a third state` (generated, 4 cases) |
| 001 ×2 | brief 001 | the host clears mixed | mixed fixture; `update` with `indeterminate` omitted; then (second case) remove the `indeterminate` attribute | native `indeterminate` false, token removed, ARIA snapshot not mixed; no `request`, no `change` | 3 | 2 | `CHECKBOX-001 removing mixed by <options\|attribute> updates native state without events` (generated, 2 cases) |
| 001 | brief 001 | native clears, the family restores | mixed + controlled-accept fixture; a host `click` listener on the control records `indeterminate` (browser already cleared it) and a host `change` listener records it again | `click` sees `false`, the `change` listener sees `true`, and it stays `true` afterwards (5.7); token `mixed` unchanged throughout | 3 | 1 | `CHECKBOX-001 the browser's clearing of mixed on activation is undone` |
| 001 | brief 001 | mixed survives a refused activation | mixed, controlled, host refuses | `indeterminate` true after the refusal; checked unchanged | 3 | 1 | `CHECKBOX-001 a refused activation leaves mixed in place` |

### CHECKBOX-002 activation

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 002 ×12 | brief 002 | six paths × two modes | F-EL; paths: real pointer on the input, real pointer on the label text, Space on the focused input, `input.click()`, `label.click()`, touch `tap()` on the label; modes: uncontrolled (not cancelled) and controlled (host accepts inside the handler) | native `input` and `change` counts are 1 each; exactly one `request` with `{value: true, reason: 'input'}` and `originalEvent.type === 'input'`; uncontrolled: one `change:true:input`; controlled: none; `input.checked` true; `FormData` has `[terms, accepted]`; a second activation gives `value: false` | 3 | 12 | `CHECKBOX-002 <path> produces one request (<mode>)` (generated, 12 cases) |
| 002 ×3 | brief 002 | uncontrolled refusal | `preventDefault()` on the request; paths: pointer on the label, Space, `input.click()` | control reverts, `mixed` restored, no `ui-value-change`, `FormData` unchanged, one request | 3 | 3 | `CHECKBOX-002 cancelling the request reverts an uncontrolled <path>` (generated, 3 cases) |
| 002 | brief 002 | Enter | focused checkbox; `Enter` | no request, no `input`, `checked` unchanged (native: Enter does not toggle) | 3 | 1 | `CHECKBOX-002 Enter does not activate the checkbox` |

### CHECKBOX-003 disabled and read-only

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 003 | brief 003 | disabled by option | F-FORM, checked, `disabled` option | `focus()` and sequential navigation skip it; pointer on the label does nothing (no request, no change); `FormData` omits it; token `disabled`; a required disabled unchecked box does not block submission | 3 | 1 | `CHECKBOX-003 a disabled checkbox is unfocusable, immutable and not submitted` |
| 003 | brief 003 | disabled by host attribute | native `disabled` on the input; remove it at runtime | same observables; after the attribute removal (observed mutation) it activates and the token clears | 3 | 1 | `CHECKBOX-003 native disabled is observed and removed` |
| 003 | brief 003 | disabled by `fieldset` | F-FORM inside `<fieldset disabled>`; then enable the fieldset and `refresh()` | not focusable, not submitted, token `disabled`; after enabling and `refresh()` it works | 3 | 1 | `CHECKBOX-003 a disabled fieldset disables the checkbox` |
| 003 | brief 003 | first-legend exception | the checkbox inside the first `<legend>` of a disabled fieldset | enabled, focusable, activates and submits | 3 | 1 | `CHECKBOX-003 the first legend of a disabled fieldset stays enabled` |
| 003 | brief 003 | disabled toggled by option | `disabled` true then omitted via `update` | attribute written then restored (host `disabled` untouched); activation works again | 3 | 1 | `CHECKBOX-003 enabling by options restores activation` |
| 003 ×3 | brief 003 | read-only paths | `readOnly`; pointer on the input, pointer on the label, Space | `checked` unchanged, `indeterminate` unchanged, no request, no `input`/`change`, no `ui-value-change`; `aria-readonly="true"`; token `readonly` | 3 | 3 | `CHECKBOX-003 a read-only checkbox ignores <path>` (generated, 3 cases) |
| 003 | brief 003 | read-only focus | read-only, unchecked and checked | reachable by sequential navigation and `focus()`; `focus` and `focusin` delivered; arrow keys do nothing | 3 | 1 | `CHECKBOX-003 a read-only checkbox stays focusable` |
| 003 | brief 003 | read-only submission | F-FORM, read-only checked and unchecked | checked is submitted, unchecked is absent | 3 | 1 | `CHECKBOX-003 a read-only checkbox is submitted when checked` |
| 003 | brief 003 | read-only validation | `required`, read-only, unchecked then checked | unchecked: native `valueMissing`, submission blocked (the user cannot fix it); checked: valid | 3 | 1 | `CHECKBOX-003 read-only does not change validation` |
| 003 | brief 003 | read-only removed | `readOnly` then omitted | `aria-readonly` removed, activation works | 3 | 1 | `CHECKBOX-003 removing read-only restores activation` |
| 003 | brief 003 | disabled and read-only together | both set | disabled wins: not focusable; tokens `disabled` and `readonly` | 3 | 1 | `CHECKBOX-003 disabled wins over read-only` |
| 003 | 5.4 | `input` fallback | read-only; a host `click` listener registered before attach calls `stopImmediatePropagation()`; press the label | the browser toggles, the family restores inside `input`; accepted unchanged; no request; the native events the host listeners saw are listed in the case | 3 | 1 | `CHECKBOX-003 read-only is enforced even when the click guard is bypassed` |

### CHECKBOX-004 forms

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 004 | brief 004 | selected and unselected | F-FORM: submit unchecked, then check and submit | unchecked: no `terms` entry; checked: `[terms, accepted]` once, `note` present | 3 | 1 | `CHECKBOX-004 only a checked checkbox is submitted` |
| 004 ×2 | brief 004 | value string forms | no `value` attribute; then `value=""` | `[terms, on]`; `[terms, ""]` | 3 | 2 | `CHECKBOX-004 the submitted string is <on\|empty>` (generated, 2 cases) |
| 004 | brief 004 | boolean is not the string | check it; change the `value` attribute at runtime | `box.checked === true` and `handle.checked === true` (booleans) while `FormData` holds the string; changing `value` changes the string only, no request | 3 | 1 | `CHECKBOX-004 the submitted string never becomes the boolean value` |
| 004 | brief 004 | required, native | `required`, F-FORM, unchecked then checked | unchecked: `submit` not fired, `invalid` event on the control; checked: submits | 3 | 1 | `CHECKBOX-004 a required unchecked checkbox blocks native submission` |
| 004 | brief 004 | external form | input with `form="f"` while the `ui-checkbox` sits outside the form | included in `FormData` in association order; server errors of that form reach it by name | 3 | 1 | `CHECKBOX-004 an externally associated checkbox is submitted with its form` |
| 004 | brief 004 | two checkboxes, one name | two `ui-checkbox` with the same `name` and different values, both checked | two entries in tree order; only checked ones | 3 | 1 | `CHECKBOX-004 several checked checkboxes with one name submit one entry each` |
| 004 | brief 004 | no name | `name` absent, checked | no entry | 3 | 1 | `CHECKBOX-004 a nameless checkbox submits nothing` |
| 004 ×2 | brief 004 | mixed does not affect submission | mixed + checked; mixed + unchecked | entry present / absent by `checked` only | 3 | 2 | `CHECKBOX-004 a mixed <checked\|unchecked> checkbox submits by checkedness` (generated, 2 cases) |
| 004 | brief 004 | submitter | `new FormData(form, submitter)` with a named submit button | the checkbox entry and the submitter entry (last) both present | 3 | 1 | `CHECKBOX-004 the submitter entry follows the checkbox entry` |

### CHECKBOX-005 validation

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 005 | brief 005 | native, blocked submission | `required`, F-FORM, press the submit button | `submit` not fired; error part shown (`hidden` removed, non-empty text); `aria-invalid="true"`; `aria-describedby` holds the description id, the error id and a host token; root token `invalid`; the checkbox has focus (first invalid) | 3 | 1 | `CHECKBOX-005 native required blocks submission and displays the error` |
| 005 | brief 005 | native, cleared | continue: check the box | `change` commits a valid result: `aria-invalid` gone, error hidden, token gone; submit succeeds | 3 | 1 | `CHECKBOX-005 satisfying a required checkbox clears the error` |
| 005 | brief 005 | native `validate` | `validate: (c) => c \|\| 'Accept the terms.'`; submit unchecked | custom validity blocks submission; error text is the message; every `validate` call received a boolean | 3 | 1 | `CHECKBOX-005 a synchronous validation message blocks native submission` |
| 005 | brief 005 | aria mode, required | `validation-behavior="aria"`, `required`, submit unchecked | `aria-required="true"` and no native `required`; submission proceeds; no `aria-invalid` (the host reports validity through `validate`/`invalid`; native constraints are not evaluated in aria mode, D-027) | 3 | 1 | `CHECKBOX-005 aria mode writes aria-required and does not block` |
| 005 | brief 005 | aria mode, live `validate` | aria mode; `validate` returns a message while unchecked; toggle | the message shows live on the change (no submit needed), clears when valid; `aria-invalid` follows | 3 | 1 | `CHECKBOX-005 aria validation displays and clears live` |
| 005 | brief 005 | server errors | `ui-form` with `validationErrors: {terms: 'Server says no'}`; the form is submitted | the message shows; a user activation clears the server error for `terms`; the form `invalid` token follows | 3 | 1 | `CHECKBOX-005 a server error is shown and cleared by the next user change` |
| 005 | brief 005 | controlled `invalid` | `invalid: true`, then `false`, then omitted | `true`: `aria-invalid="true"` and token `invalid`, no text; `false`: suppresses a native result; omitted: not controlled. Never writes `data-ui-result` or `data-ui-activity` | 3 | 1 | `CHECKBOX-005 controlled invalid projects state and never a result` |
| 005 | brief 005 | no activity or result | run every case above in sequence | `data-ui-activity` and `data-ui-result` are absent on the root, the input and the interactive part throughout | 3 | 1 | `CHECKBOX-005 no activity or result attribute is ever written` |
| 005 | brief 005 | `validate` sees accepted values only | controlled, host refuses, spy on `validate` | the spy never received the refused proposal | 3 | 1 | `CHECKBOX-005 validate is never called with a refused value` |
| 005 ×2 | brief 005 | inherited behaviour | `ui-form` with `validationBehavior: 'aria'`: the checkbox follows; then the checkbox `validation-behavior="native"` overrides | aria: `aria-required`, no blocking; override: native `required` | 3 | 2 | `CHECKBOX-005 the checkbox follows the form unless it overrides (<follows\|overrides>)` (generated, 2 cases) |
| 005 | form | host tokens preserved | host `aria-describedby="x"`; show then clear the error | tokens `x`, description id, error id (while invalid); after clearing only `x` and the description; byte-for-byte original after destroy | 3 | 1 | `CHECKBOX-005 host aria-describedby tokens are preserved` |
| 005 | form | host-content error | error part `data-ui-content="host"` inside `ui-form`; the host renders on `ui-view-change` and acknowledges with `refresh({viewRevision})` | the error is referenced from `aria-describedby` only after acknowledgement | 3 | 1 | `CHECKBOX-005 a host-rendered error is referenced after acknowledgement` |
| 005 | A-3 | host `required` stays host-owned | native `required` authored on the input, option omitted, aria mode | the attribute is untouched; `aria-required` not written | 3 | 1 | `CHECKBOX-005 a host-authored required attribute is left alone` |
| 005 ×2 | A-3 | `required` mapping per mode | option `required`, native and aria mode, outside `ui-form` | native: `required` attribute, no `aria-required`; aria: `aria-required="true"`, no `required` | 3 | 2 | `CHECKBOX-005 required writes <required\|aria-required> in <native\|aria> mode` (generated, 2 cases) |

### CHECKBOX-006 reset

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 006 | brief 006 | uncontrolled, default unchecked | F-FORM, check, press a real reset button | unchecked; `change:false:reset` once; no `FormData` entry | 3 | 1 | `CHECKBOX-006 reset restores an unchecked default and notifies` |
| 006 | brief 006 | uncontrolled, `default-checked` | `default-checked`, uncheck, reset | checked; `change:true:reset`; the input carries the `checked` attribute; destroy removes it (013) | 3 | 1 | `CHECKBOX-006 reset restores the defaultChecked option` |
| 006 | brief 006 | host-authored default | `checked` attribute on the input, no option; uncheck, reset | checked again | 3 | 1 | `CHECKBOX-006 reset restores the host's checked attribute` |
| 006 | brief 006 | nothing to reset | reset with the value at its default | no `ui-value-change`, no request | 3 | 1 | `CHECKBOX-006 a reset that changes nothing notifies nothing` |
| 006 ×2 | brief 006 | mixed presentation | mixed true and mixed false; check; reset | `indeterminate` equals its option after the reset (reset does not clear it); token `mixed` unchanged | 3 | 2 | `CHECKBOX-006 reset keeps mixed <mixed\|unmixed> as configured` (generated, 2 cases) |
| 006 | brief 006 | controlled, refused | controlled `checked: true`, default unchecked; reset; host does nothing | one request `{value: false, reason: 'reset', originalEvent: reset event}`; the control returns to checked; `FormData` still checked | 3 | 1 | `CHECKBOX-006 a controlled reset requests and a refusal restores` |
| 006 | brief 006 | controlled, accepted | same, host accepts `false` | unchecked; `FormData` empty; no `ui-value-change` | 3 | 1 | `CHECKBOX-006 a controlled reset waits for acceptance` |
| 006 | brief 006 | controlled, no difference | controlled at the native default; reset | no request | 3 | 1 | `CHECKBOX-006 a controlled reset at the default raises no request` |
| 006 | form | validation cleared | native required error displayed, server error present, dirty and touched; reset (inside `ui-form`) | error hidden, `aria-invalid` gone, tokens `invalid`, `dirty`, `touched` gone, server error cleared | 3 | 1 | `CHECKBOX-006 reset clears validation, dirty, touched and server errors` |
| 006 | form | cancelled reset | host `reset` listener calls `preventDefault()` | no value change, no request | 3 | 1 | `CHECKBOX-006 a cancelled reset changes nothing` |
| 006 | brief 006 | baseline moves | uncontrolled, untouched: `defaultChecked` changes from false to true; then the user unchecks and it changes back | untouched: the value follows; after the user change only the reset baseline moves | 3 | 1 | `CHECKBOX-006 a changed default moves an untouched value only` |

### CHECKBOX-007 refused controlled activation

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 007 ×3 | brief 007 | refusal after the default action | controlled `checked: false`, host never accepts; paths: real pointer on the label, real pointer on the input, Space | at the end of the `input` event (observed from a later `change` listener on the control) the control is unchecked; `FormData` has no entry; no `ui-value-change`; tokens unchanged; exactly one request | 3 | 3 | `CHECKBOX-007 a refused <path> leaves the DOM and FormData at the accepted state` (generated, 3 cases) |
| 007 | brief 007 | mixed on refusal | controlled, mixed, refused | `indeterminate` true after the event | 3 | 1 | `CHECKBOX-007 a refusal restores mixed` |
| 007 | brief 007, CK-08 | late acceptance | required, controlled unchecked, native mode; host resolves a deferred promise later with `checked: true` | the control first reverts, then becomes checked; one request; the displayed error is cleared after the acceptance; `FormData` has the entry | 3 | 1 | `CHECKBOX-007 a late acceptance applies the value and recommits validation` |
| 007 | brief 007 | accept on a second attempt | refuse the first activation, accept the second | the second request has `value: true` again (the accepted value stayed false); final state checked | 3 | 1 | `CHECKBOX-007 a refusal does not block the next request` |

### CHECKBOX-008 initialisation, names and upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 008 ×5 | brief 008 | naming variants | the markup assigned through `innerHTML` (no stylesheet): wrapping label; `<label for>` (F-SEP); `aria-label` only; `aria-labelledby` to a host element; a non-native `label` part (span with an id, the family writes `aria-labelledby`) | `getByRole('checkbox', {name})` resolves the expected name; the ARIA snapshot shows the description; `data-ui-ready="true"` | 3 | 5 | `CHECKBOX-008 <variant> exposes the accessible name` (generated, 5 cases) |
| 008 | brief 008 | description and error relations | description and error parts without ids | generated `ui-form-*` ids; the input's description lists them; error id only while invalid | 3 | 1 | `CHECKBOX-008 description and error relationships use generated ids` |
| 008 | brief 008 | readiness | element with no input; add the input later | `data-ui-ready="false"` and no error, then `"true"`; a native checkbox elsewhere in the page works throughout | 3 | 1 | `CHECKBOX-008 a late input part makes the element ready` |
| 008 | brief 008 | attributes at connection | `default-checked indeterminate required disabled readonly` | first reconcile applies all: tokens, `required`, `disabled`, `aria-readonly`, native properties | 3 | 1 | `CHECKBOX-008 attributes are applied at first attachment` |
| 008 | brief 008 | properties before upgrade | reserved unregistered tag; `options` assigned (including `checked`, `validate`); then the production class registered under it | options recovered; controlled value written; the same path as the registered tag | 3 | 1 | `CHECKBOX-008 properties assigned before upgrade are recovered` |
| 008 | shared 6 | production registration | import the module again; define the tag with another class | same class, no error; the conflicting registration throws a clear error | 3 | 1 | `CHECKBOX-008 registration is idempotent and conflicts fail clearly` |
| 008 | brief 008 | unstyled | any fixture | no `style`, `class`, or stylesheet is written by the family; computed state comes from user-agent styles only | 3 | 1 | `CHECKBOX-008 the family writes no style or class` |
| 008 | native | level 1 | plain `<label><input type=checkbox name=a>` with the module imported | no `data-ui-*` attribute appears; native toggle, `FormData` and reset behave | 3 | 1 | `CHECKBOX-008 a plain native checkbox stays untouched` |

### CHECKBOX-009 options replacement and parts

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 009 | brief 009 | complete snapshot replaced | set every option (including `validate`, `invalid`, `validationBehavior: 'aria'`), then `.options = {}` | every owned write is gone: attributes, `aria-*`, tokens, custom validity, `indeterminate`; `validate` is no longer called | 3 | 1 | `CHECKBOX-009 replacing the snapshot removes every stale option` |
| 009 ×5 | brief 009 | omitted fields revert | each of `disabled`, `readOnly`, `required`, `indeterminate`, `defaultChecked` set then omitted | the one write reverts; the others stay | 3 | 5 | `CHECKBOX-009 omitting <option> reverts it` (generated, 5 cases) |
| 009 | brief 009 | precedence | explicit option, then attribute, then a later attribute change, then a later `.options` | at attach the explicit option wins over the attribute; a later attribute change updates the field; a later `.options` is a new complete snapshot | 3 | 1 | `CHECKBOX-009 options, attributes and defaults compose as documented` |
| 009 ×3 | brief 009 | part replacement | replace the description element; replace the error element; replace the wrapping label by a `for` label | relationship tokens, generated ids and the interactive part follow after the refresh; the old parts keep nothing; names stay correct | 3 | 3 | `CHECKBOX-009 replacing the <description\|error\|label> part reconciles` (generated, 3 cases) |
| 009 ×2 | brief 009 | `input` replacement | replace the input element: controlled, then uncontrolled | controlled: the accepted value is written to the new control; uncontrolled: the new control's checkedness is adopted; old control keeps its checkedness and has no owned writes | 3 | 2 | `CHECKBOX-009 replacing the input reattaches (<controlled\|uncontrolled>)` (generated, 2 cases) |
| 009 | brief 009 | nested boundary | a `[data-ui-root]` div inside the element holding its own `input`, `description` and `error` parts | the outer instance ignores them (a lone nested input counts as missing); the outer parts and relationships are untouched | 3 | 1 | `CHECKBOX-009 parts inside a nested root are excluded` |
| 009 | brief 009 | one action, one request | five `.options` assignments and three `refresh()` calls, then one activation | exactly one request, one `change` (uncontrolled), one native `input` | 3 | 1 | `CHECKBOX-009 updates never multiply requests` |

### CHECKBOX-010 controlled channel

`checked` is the family's only value channel. `indeterminate` is host-owned presentation (no request, so nothing to reject or accept); validation channels are host inputs. The cases below apply the brief's reject, accept, replace sequence to `checked` and check the other two stay independent.

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 010 | brief 010 | reject | controlled `false`; activate; host does nothing | `box.checked`, the control and `FormData` all still false; one request | 3 | 1 | `CHECKBOX-010 a rejected request changes nothing` |
| 010 | brief 010 | accept synchronously | host assigns `{checked: true}` inside the handler | `box.checked`, the control, the token and `FormData` all true; one request; no `ui-value-change` | 3 | 1 | `CHECKBOX-010 a synchronous acceptance commits` |
| 010 | brief 010 | external replacement | host assigns `{checked: false}` afterwards | all three agree on false; no request, no notification | 3 | 1 | `CHECKBOX-010 an external replacement is not a user request` |
| 010 | shared 7 | updates are silent | assignments, attribute changes, `refresh()`, `destroy` | no `ui-value-request`, `ui-value-change` or `ui-press` at any point | 3 | 1 | `CHECKBOX-010 options updates emit nothing` |
| 010 | shared 5 | mode switch | `.options` switching controlled to uncontrolled and back; direct `update` | the element assignment throws and the last accepted snapshot stays in force (D-038); the direct handle throws `TypeError`; nothing changes | 3 | 1 | `CHECKBOX-010 switching control mode is refused` |
| 010 | shared 7 | `false` is controlled | `checked: false` versus `checked` omitted | with `false` the user's activation is refused until accepted; with it omitted the activation commits | 3 | 1 | `CHECKBOX-010 an explicit false is a controlled value` |
| 010 | brief 010 | independent channels | change `indeterminate`, `invalid` and `validate` while `checked` is controlled | `checked` is untouched; no request | 3 | 1 | `CHECKBOX-010 presentation and validation do not touch the value channel` |
| 010 | shared 4 | reentrancy | the handler assigns `{checked: true}` then `{checked: false}` synchronously | the last snapshot wins; one request; the control equals it | 3 | 1 | `CHECKBOX-010 reentrant updates inside the handler settle on the last snapshot` |
| 010 | shared 7 | uncontrolled external value | script writes `input.checked`; `refresh()` | adopted silently; no notification | 3 | 1 | `CHECKBOX-010 refresh adopts a script write when uncontrolled` |

### CHECKBOX-011 lifecycle and races

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 011 | brief 011 | disconnect mid-pointer-press | hold the mouse down on the label (CK-04), remove the element, release | no request, no `ui-press` from the detached element, no listener or capture left (`expectReleased`) | 3 | 1 | `CHECKBOX-011 removal during a pointer press leaves nothing behind` |
| 011 | brief 011 | disconnect mid-key-press | Space down on the input, remove, Space up | no request; resources released | 3 | 1 | `CHECKBOX-011 removal during a key press leaves nothing behind` |
| 011 | brief 011 | late completion | controlled; the host holds a deferred promise, removes the element, then resolves it and calls `update` on the stored element | no error, nothing reaches a replacement with the same ids; the stopped owner counts the late callback | 3 | 1 | `CHECKBOX-011 a late host completion after removal is dropped` |
| 011 | brief 011 | reconnect | uncontrolled checked, `indeterminate`, options; remove and re-append the same element | still checked and mixed; one request per activation (no duplicated listeners) | 3 | 1 | `CHECKBOX-011 reconnecting keeps the checkedness and one listener set` |
| 011 | brief 011 | reconnect, controlled | controlled value true; remove, change the options while detached, re-append | the new accepted value is written on reconnect | 3 | 1 | `CHECKBOX-011 options assigned while detached apply on reconnect` |
| 011 | brief 011 | replacement | mount a replacement with the same ids and names; exercise the old nodes (`click()`, form `reset`, `focus`) and the old handle | nothing reaches the new instance; no duplicate request | 3 | 1 | `CHECKBOX-011 a replacement instance is unaffected by the previous one` |
| 011 | shared 5 | destroyed handle | direct handle: `destroy()` twice, then `update`, `refresh`, `focus`, then a second attachment on the same root | no throw from the stale calls; the second attachment is independent and the old handle cannot change it | 3 | 1 | `CHECKBOX-011 a destroyed handle is inert and idempotent` |
| 011 | form | reset in flight | press reset and remove the element in the same task | no stale reset observation, no error, resources released | 3 | 1 | `CHECKBOX-011 removal while a reset observation is pending is safe` |
| 011 | shared 5 | adoption | move the element into an iframe document | old-document resources released, new attachment made, the checkbox works there | 3 | 1 | `CHECKBOX-011 adopting the element releases the old document's resources` |
| 011 | brief 011 | removal inside the handler | the request handler removes the element | no exception; the owner ends detached | 3 | 1 | `CHECKBOX-011 removal inside the request handler is safe` |
| 011 | brief 011 | event order | a `click` registered before and after attach, then `update`s | the request still fires exactly once per activation and before the field's observation | 3 | 1 | `CHECKBOX-011 listener order stays valid across updates` |

### CHECKBOX-012 independence and ownership

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 012 | brief 012 | two instances | two checkboxes with the same `name`, no ids | values, generated ids (unique), events, tokens and focus are independent | 3 | 1 | `CHECKBOX-012 two checkboxes stay independent` |
| 012 | brief 012 | composition | a checkbox inside `ui-form` next to a text field, a native checkbox and a nested root | each owner binds only its own parts; the form's server errors reach only the matching name | 3 | 1 | `CHECKBOX-012 a checkbox in a form does not capture its neighbours' parts` |
| 012 | brief 012 | restore matrix, unchanged | direct attach then destroy; fields: `data-ui-root`, `data-ui-state`, `aria-invalid`, `aria-describedby`, `aria-labelledby`, `aria-readonly`, `aria-required`, `required`, `disabled`, the `checked` attribute, `indeterminate`, `hidden`, error text, generated ids, custom validity | each is back at its original presence and value | 3 | 1 | `CHECKBOX-012 destroy restores every owned write that is unchanged` |
| 012 | brief 012 | restore matrix, changed by host | the host rewrites each of the above after attach, then destroy | the host's later write survives | 3 | 1 | `CHECKBOX-012 destroy leaves later host writes alone` |
| 012 | 5.5 | root attribute | observe `data-ui-root` during life and after destroy in both destroy orders (family first, field first) | `checkbox` while attached, absent afterwards; `ui-form` does not bind a direct-attachment wrapper that carries the marker | 3 | 1 | `CHECKBOX-012 data-ui-root reads checkbox while attached and is restored` |
| 012 | CK-07 | checkedness is never restored | controlled attach then destroy; uncontrolled with `defaultChecked` written then destroy | the control keeps its last accepted checkedness in both cases (the attribute is restored, the state does not flip) | 3 | 1 | `CHECKBOX-012 destroying keeps the checkedness` |
| 012 | brief 012 | focus ownership | focus the input; run update, refresh, reset observation, destroy | focus never moves | 3 | 1 | `CHECKBOX-012 the family never moves focus` |

### CHECKBOX-013 repeatability

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 013 | brief 013 | forward, first pass | a table of scenario functions (activation, refusal, late acceptance, read-only, reset, validation modes, mixed, reconnect), each followed by `innerHTML = ''` and `expectReleased` | baseline restored after each; a failing assertion names the scenario's requirement ID | 3 | 1 | `CHECKBOX-013 the scenario sequence leaves the detached baseline on the first pass` |
| 013 | brief 013 | forward, second pass | the same table again | same | 3 | 1 | `CHECKBOX-013 the scenario sequence leaves the detached baseline on the second pass` |
| 013 | brief 013 | reversed | the same table in reverse order | same | 3 | 1 | `CHECKBOX-013 the scenario sequence in reverse order leaves the detached baseline` |

### New requirements (101 onward)

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 101 | 2.3 | no input part | element without the part, then add it | unready without error, then ready | 3 | 1 | `CHECKBOX-101 a missing input part waits and then attaches` |
| 101 | 2.3 | two input parts | two owned `input` parts | attachment fails and is reported (consumed with `suite.consumeBrowserErrors`); unready; fixing it attaches | 3 | 1 | `CHECKBOX-101 two input parts are reported and recoverable` |
| 101 ×2 | 2.3 | input part is not an input | `<div>`, `<select>` | reported, unready | 3 | 2 | `CHECKBOX-101 a <div\|select> input part is reported` (generated, 2 cases) |
| 101 ×4 | 2.3 | input is not a checkbox | `text`, `radio`, `number`, `submit` | attachment fails and is reported with the type named; unready | 3 | 4 | `CHECKBOX-101 type <type> is reported and left native` (generated, 4 cases) |
| 101 | 2.3 | type switch | `checkbox` to `text` after attach, then back | fails and is reported; back reattaches | 3 | 1 | `CHECKBOX-101 switching the input type fails and recovers` |
| 101 ×3 | 2.3 | duplicate optional parts | two `label`, two `description`, two `error` parts | reported, unready; fixing attaches | 3 | 3 | `CHECKBOX-101 duplicate <label\|description\|error> parts are reported` (generated, 3 cases) |
| 101 | 2.3 | minimal markup | only the `input` part (no label part, description or error) | ready; name from `aria-label`; no error | 3 | 1 | `CHECKBOX-101 the input part alone is enough` |
| 101 | CK-12 | field wrapper conflict | `ui-checkbox` wrapped in `[data-ui-part="field"]` inside `ui-form` | `ui-form` reports the wrapper (consumed); the checkbox still works; recorded limit, not a defect | 3 | 1 | `CHECKBOX-101 a field wrapper around a checkbox is reported by ui-form` |
| 102 ×8 | 3.1 | invalid option values | `checked: 'yes'`, `checked: null`, `defaultChecked: 1`, `indeterminate: 'x'`, `disabled: 'no'`, `validate: true`, `validationBehavior: 'x'`, `onValueRequest: 1` passed to `attachCheckbox` and `update` | `TypeError` before anything changes (state, DOM and handle unchanged) | 3 | 8 | `CHECKBOX-102 option <name> with a bad type throws TypeError` (generated, 8 cases) |
| 102 | D-038 | element refusal | `.options = {checked: 'yes'}` on a ready element | the setter throws; the last accepted snapshot stays in force; still ready | 3 | 1 | `CHECKBOX-102 a refused element snapshot is rolled back` |
| 103 | CK-04 | pointer press | F-EL, hold the mouse on the label text | token `pressed` on the label (not on the root); phases `start`, `change:true` with pointer type `mouse`; after release `up`, `end`, `change:false` and the token is gone; one request | 3 | 1 | `CHECKBOX-103 a pointer press projects pressed on the label` |
| 103 | CK-04 | leave and re-enter | hold, move off the label, move back, release | `change:false` then `change:true`; token follows | 3 | 1 | `CHECKBOX-103 pressed follows the pointer in and out` |
| 103 | CK-04 | Space | focus, hold Space, release | token on the label while held (the Space press is routed from the input handle); phases carry pointer type `keyboard` and `key: ' '`; request on release | 3 | 1 | `CHECKBOX-103 a held Space shows pressed` |
| 103 | CK-04 | Enter | focus, hold Enter, release | no token, no `ui-press`, no request | 3 | 1 | `CHECKBOX-103 Enter shows no pressed state` |
| 103 | CK-04 | blocked states | disabled; read-only; each pointer press and Space | no token, no `ui-press` | 3 | 1 | `CHECKBOX-103 disabled and read-only checkboxes show no press` |
| 103 | CK-04 | focus leaves mid-press | hold Space, move focus away, release elsewhere | token cleared at the blur; no request | 3 | 1 | `CHECKBOX-103 moving focus ends a held key press` |
| 103 | CK-04 | no wrapping label | F-SEP (`for` label); press the input and the label | the part is the input: pressing the input shows the token on it; pressing the separate label does not (SD-2) | 3 | 1 | `CHECKBOX-103 without a wrapping label the input carries pressed` |
| 103 | CK-04 | event shape | one press | `ui-press` bubbles, composed, not cancelable; `change` has boolean `pressed`; modifiers are booleans; `x`/`y` on pointer phases, `key` on keyboard phases | 3 | 1 | `CHECKBOX-103 ui-press has the declared shape` |
| 104 | shared 5 | direct parity | the same interaction through `attachCheckbox` callbacks and through the element | `onValueRequest`, `onValueChange`, `onPressPhase` receive the details the events carry; no DOM `ui-*` event from a direct attachment | 3 | 1 | `CHECKBOX-104 direct callbacks match the element events` |
| 104 | 3.3 | direct refusal | `onValueRequest` returns `false` (uncontrolled) | reverts; callback errors are reported and never count as a refusal | 3 | 1 | `CHECKBOX-104 a returned false refuses and a throw does not` |
| 104 | 3.2 | handle shape | `checked`, `control`, `validation()`, `focus()` on a direct handle and `checked`/`control` on the element (null while detached) | values and identities as documented | 3 | 1 | `CHECKBOX-104 the handle exposes checked, control, validation and focus` |
| 104 | 3.2 | complete snapshot | `update` with fewer fields | omitted fields revert; callbacks from the previous snapshot are gone | 3 | 1 | `CHECKBOX-104 update replaces the complete snapshot` |
| 105 | CK-09 a | validity carrier | element and handle | `control` is the `input` part and is the element that holds custom validity when the field sets it | 3 | 1 | `CHECKBOX-105 control is the input part` |
| 105 | CK-09 b | grouped item | `grouped`, `required`, server error for the name, `validate` returning a message | no `aria-invalid`, no custom validity, error part untouched, no `invalid`, `dirty`, `touched` tokens, `required` and `aria-required` not written; `disabled` token still projected; requests and `ui-value-change` still work | 3 | 1 | `CHECKBOX-105 a grouped item attaches no validation field` |
| 105 | CK-09 b | grouped toggled | `grouped` on then off | the field attaches and displays validation; off to on destroys it and restores its writes | 3 | 1 | `CHECKBOX-105 grouped can be toggled by options` |
| 106 | 5.1 | focus command | `box.focus()`, `handle.focus()` | the input has focus; a disabled checkbox ignores it | 3 | 1 | `CHECKBOX-106 focus() focuses the input part` |
| 106 | SD-4 | native focus attributes | `autofocus` and `tabindex="-1"` on the input | untouched by the family; sequential navigation skips the tabindex input; pointer still focuses (Chromium, Firefox) | 3 | 1 | `CHECKBOX-106 autofocus and tabindex stay host-owned` |
| 106 | SD-9, D-017 | focus after pointer press | real press on the label and on the input | Chromium and Firefox: the input is the active element; WebKit: it is not. Each engine asserts its own result | 3 | 1 | `CHECKBOX-106 pointer focus follows the engine (recorded difference)` |
| 106 | 4.1 | focus events | focus and blur the input | native `focusin` and `focusout` reach the host; `touched` set only after an edit | 3 | 1 | `CHECKBOX-106 focus events reach the host` |
| 107 | 7 | dirty | uncontrolled, default false: check, uncheck | `dirty` token present while the accepted value differs from the baseline, gone when it matches; with `defaultChecked` true the baseline moves | 3 | 1 | `CHECKBOX-107 dirty compares the accepted value with the baseline` |
| 107 | 7 | touched | activate, then blur | `touched` appears at `focusout` after an edit; a refused edit counts; reset clears | 3 | 1 | `CHECKBOX-107 touched follows an edit then blur` |
| 107 | 7 | never empty | unchecked and checked | no `empty` token in either state | 3 | 1 | `CHECKBOX-107 a boolean value is never empty` |
| 108 | 7 | token set and order | every combination of readonly, checked, mixed, disabled in one fixture | tokens appear in canonical order `disabled readonly invalid checked mixed dirty touched`; no `selected`, `pressed` on the root or `required` token | 3 | 1 | `CHECKBOX-108 state tokens appear in canonical order on the root` |
| 108 | 7 | accepted, not native | controlled refusal observed from a host listener during the request | the `checked` token follows the accepted value and never the transient native state | 3 | 1 | `CHECKBOX-108 the checked token follows the accepted value` |

### Counts

Computed from the matrix above (one row per line, "Cases" column summed):

| Requirement | Cases |
| --- | --- |
| 001 | 12 |
| 002 | 16 |
| 003 | 14 |
| 004 | 11 |
| 005 | 16 |
| 006 | 12 |
| 007 | 6 |
| 008 | 12 |
| 009 | 14 |
| 010 | 9 |
| 011 | 11 |
| 012 | 7 |
| 013 | 3 |
| 101 | 14 |
| 102 | 9 |
| 103 | 8 |
| 104 | 4 |
| 105 | 3 |
| 106 | 4 |
| 107 | 3 |
| 108 | 2 |
| **Total** | **190** |

Machine coverage supplements, never replaces, the observable cases: every row of 6.1 is reachable by a public path (options, native events, form reset, host callbacks) in the cases above.

## 10. Assignment boundary

- Allowed paths: `packages/design-system/src/behaviours/checkbox/`, `packages/design-system/src/elements/checkbox.ts`, `packages/design-system/tests/browser/checkbox.spec.js`, `packages/design-system/docs/components/checkbox.md`, `packages/design-system/docs/implementation/contracts/checkbox.md`, `packages/design-system/docs/implementation/reports/checkbox.json`.
- Forbidden shared paths: as listed in `assignments-checkbox.json` (`internal/`, `elements/base.ts`, `tests/browser/support/`, package and config files, `src/index.ts`, other files under `docs/implementation/`).
- One browser test file: `tests/browser/checkbox.spec.js`, with the `componentFile` options in section 9. Browser projects: `chromium`, `firefox`, `webkit`.
- Commands (from the worktree, after the `node_modules` symlink): from `packages/design-system`, `npm run build:browser`, then `KEEL_TEST_PORT=43204 KEEL_TEST_OUTPUT=test-results/checkbox npx playwright test -c playwright.config.js tests/browser/checkbox.spec.js --workers=1 --project=chromium`, then the same without `--project`, plus `npx tsc -p tsconfig.json --noEmit` and `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/checkbox src/elements/checkbox.ts tests/browser/checkbox.spec.js`.
- Documentation output: `packages/design-system/docs/components/checkbox.md` (the public contract in prose with the markup examples of 2.2) and the worker report JSON.
- Blocked dependencies: none. Decisions CK-01 to CK-14 need an orchestrator answer before the contract is frozen; **none requires a shared-file change** (CK-04 uses the press service as it stands; its side effect on a repeated Enter is SD-11).

## 11. Differences, proposals and issues

### 11.1 Source differences

Nothing below is approved. Authority for every row is "pending orchestrator".

| ID | Source behaviour | Keel behaviour | Reason | Affected requirements |
| --- | --- | --- | --- | --- |
| SD-1 | `Checkbox` (deprecated) renders the label as its root; `CheckboxField` is a `div`; `CheckboxButton` is a label | one root `ui-checkbox` (field owner and compact checkbox); the label is a child (the `CheckboxButton`); no deprecated root shape | native labels cannot wrap a custom-element root, and a wrapper with no behaviour of its own is not worth a tag (CK-01) | 008, 101 |
| SD-2 | the label (including a label elsewhere composed as `CheckboxButton`) always carries the press state because the input is inside it | `pressed` is projected on the nearest wrapping `<label>` or on the input; a `<label for>` that does not contain the input still activates the input but shows no `pressed` | the press service needs one target element per handle and the keyboard events of the input do not reach a detached label | 103 |
| SD-3 | `inputRef` points at the internal input | `control` readout on the handle and element; the host writes the input itself | the host owns the input markup | 104, 105 |
| SD-4 | `autoFocus` and `excludeFromTabOrder` are options | native `autofocus` and `tabindex="-1"` on the input; the controller never writes them | native equivalents, no second writer | 106 |
| SD-5 | `onChange(boolean)` is both the request and the notification; `onPress` toggles | request (`ui-value-request`) and, uncontrolled only, `ui-value-change`; the activation authority is the browser's label and input activation, observed on `input` | shared request/acceptance protocol (D-044) | 002, 007, 010 |
| SD-6 | controlled reset, with no `defaultSelected`, requests the first controlled `isSelected` value | controlled reset requests the native default: `defaultChecked`, else the host's `checked` attribute | the browser's reset restores that baseline and `dirty` compares against it (CK-11, D-044) | 006 |
| SD-7 | hover handling and `isHovered` are disabled for disabled and read-only controls | no hover API; `:hover` and host listeners always work | K03 is not assigned; pseudo-classes cover appearance | none |
| SD-8 | `invalid`, `selected`, `indeterminate`, `readonly`, `disabled` are exposed on the label (the `CheckboxButton`) as well as on the field | the tokens are on the root only, `pressed` on the interactive part only. CSS addresses the label through the root: `ui-checkbox[data-ui-state~="invalid"] label` | one owner per token and no second observation of the field's invalid state | 108 |
| SD-9 | the label's `mousedown` is cancelled and a label press calls `ref.focus()` | native label activation: Chromium and Firefox focus the input on a pointer press, WebKit does not | the platform's own behaviour; compensating would add a focus writer | 106 |
| SD-10 | `commitValidation()` runs after a label press | the form field commits on the native `change` event, once per activation (also for keyboard and a refused activation) | one authority for validation commit | 005, 007 |
| SD-11 | usePress would not suppress Enter repeat on a checkbox | the shared press service prevents the default of a repeated `Enter` keydown on its target | CK-04 reuses the service unchanged; a repeated implicit submission is not worth an extra option. If unacceptable, add `PressOptions.keys` (default `['Enter', ' ']`) and the checkbox passes `[' ']` (an orchestrator-owned shared change) | 103 |
| SD-12 | read-only: `setSelected` is a no-op and `usePress` is disabled on the label | read-only cancels the native click; a keyboard press shows no `pressed` and emits no `ui-press` (the source keeps keyboard press events) | one rule for blocked states | 003, 103 |
| SD-13 | required in aria mode writes `aria-required` and evaluates no native constraint | the same (A-3, D-027): the host reports validity with `validate` or `invalid` | source parity | 005 |

### 11.2 Smaller points recorded

- D-1. The `validationState` prop (deprecated) is omitted by the source's component props and has no Keel counterpart.
- D-2. `CheckboxGroup*` records in the slice (`CheckboxGroup`, `CheckboxGroupContext`, `CheckboxGroupProps`, `CheckboxGroupRenderProps`, `CheckboxGroupState`, `CheckboxGroupStateContext`, `AriaCheckboxGroupProps` and the `react-stately` `CheckboxGroupProps`/`CheckboxGroupState`) belong to the `checkbox-group` family.
- D-3. `CheckboxContext`, `CheckboxFieldContext`, `ContextValue`, `SlotProps`/`slot`, `RenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `StyleRenderProps`, `DOMRenderFunction`, `DOMRenderProps`/`render`, `className`, `style`, `children` functions and `suppressHydrationWarning` are React integration or appearance (**integration deferred / appearance deferred**): Keel uses explicit `data-ui-part` markup, host CSS keyed to the projections and plain children.
- D-4. Type-only declarations of the closure (`FocusableElement`, `FocusableOptions`, `FocusableProps`, `FocusEvents`, `HoverEvent(s)`, `PressEvent`, `Key`, `KeyboardEvent`, `Node`, `ValidationState`, `ToggleProps`, `ToggleStateOptions`) have no runtime counterpart beyond the rows of 4.1; `Key` and `Node` belong to collection families.
- D-5. A checkbox's `form` association is native: the field's form context follows `formOf(control)`, so a checkbox outside any form element but associated with one still receives that form's server errors.
- D-6. The family never reads `input.indeterminate` as an input (CK-06); a host that wants mixed uses the option or attribute.

### 11.3 Evidence boundary

Touch is Playwright emulation (`tap`); no physical device. ARIA snapshots establish what each engine's accessibility tree exposes for role, name, checked/mixed state and description, not assistive-technology behaviour. Real input is used for pointer, Space and Enter; `input.click()` and `label.click()` are programmatic activations and are named as such. No visual or appearance evidence is claimed (nothing is styled). The WebKit pointer-input loss under load (D-039, D-043) is mitigated by the shared helpers and keyboard paths; final verification runs without concurrent workers.

### 11.4 Contract issues for the orchestrator

Decisions CK-01 to CK-14 in section 0. The ones most likely to change the shape of the implementation are CK-04 (press phases and `pressed`), CK-09 (group-facing surface, in particular whether `grouped` is needed at all), CK-12 (`ui-form` limits) and CK-06/CK-07 (the two managed native properties). No shared service change is requested; a form change is requested **only** if CK-12 is rejected.

### 11.5 Approval

Not approved. Proposed freeze: orchestrator answers CK-01 to CK-14, amends this document, increments the revision and sets `sha256` and state `contract-ready` in `assignments-checkbox.json`.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 2b4e44a. These amendments override anything above that conflicts with them.

- **A-1.** CK-01 to CK-03, CK-05 to CK-08 and CK-10 to CK-14 are approved as written.
- **A-2 (CK-04).** Approved: `ui-press` phases and the `pressed` token on the interactive part through the unchanged shared `attachPress` (label pointer phases, input keyboard phases, Enter filtered).
- **A-3 (CK-09).** Approved: the handle's `control` readout is the group's validity carrier, and the optional `grouped` option attaches no validation field. Checkbox-group decides in its own contract whether it composes `ui-checkbox` items or bare inputs.
- **A-4 (SD-12 changed).** Source parity: a read-only checkbox still reports press phases (`ui-press`, the `pressed` token) for pointer and keyboard as the source does; read-only only blocks the toggle and its request. Adjust the read-only rows and requirement 103 accordingly.
- **A-5.** The remaining SD-1 to SD-13 and D-1 to D-6 are recorded compatibility differences, not user-approved deviations.
- **A-6.** Use `pointerPress`/`pointerPressAt` (D-047); WebKit does not focus a checkbox on mouse press (assert per engine with a comment). Before implementing: delete your untracked draft, merge the integration branch and confirm the hash.
