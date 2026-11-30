# CheckboxGroup implementation contract

Status: **draft for orchestrator review, revision 0, not frozen.** Drafted by the `checkbox-group` worker (attempt `checkbox-group-1`). The worker cannot approve its own omissions or differences. Every item that needs a decision is labelled **CG-n** (section 0) or **SD-n** (a source difference, section 11) and is not approved until the orchestrator says so. Nothing in this contract is implemented yet.

## 0. Decisions needed from the orchestrator

Each row says what I will do on "go with the recommendation" and what changes if it is rejected.

| ID | Question | Recommendation | If rejected | Section |
| --- | --- | --- | --- | --- |
| CG-01 | **Items are bare native inputs, not `ui-checkbox` elements.** An item is an `<input type="checkbox" data-ui-part="item" value="…">` owned by the group. Its identity is its native `value` (not `data-ui-key`): the value is also the member of the group's value array, so a second key would have to be kept equal to it. Reasons: (1) `part()`/`owned()` exclude parts inside any nested `ui-*` element (conventions section 3), so a `ui-checkbox` item would be invisible to the group's own queries unless the group bound it through its public API; (2) a `ui-checkbox` item would be a second owner of the same boolean (the group would have to drive it as a controlled checkbox and consume its request, giving two request/accept rounds per click, one of them synthetic); (3) the brief's markup uses bare inputs. Cost: no per-item `pressed`, `ui-press` or `mixed` projection (the checkbox family's CK-04/CK-06 are not reachable from a group item). A host that needs them for a single box uses a standalone `ui-checkbox`. A `ui-checkbox` placed inside the group is a nested root and is simply not an item (matrix 112). | Approve. | Rewrite section 2 and the machine so the group binds `ui-checkbox` through `control`/`grouped` (checkbox A-3) and drives each as controlled. About 40 matrix cases change; the group's machine gains an item-driving effect and a second request path. | 2, 5, SD-1, SD-2 |
| CG-02 | **A shared change to `attachField` is required (blocking).** Form A-6 left group validity carriers to this contract. The field today needs exactly one `input` part, listens on that one control and writes `aria-invalid`, `aria-describedby`, `aria-labelledby` and the validity there. A group has no single control. I propose one additive option, `FieldOptions.group`, defined exactly in section 5.5 (`{surface, items()}`): with it the field takes its events by delegation from the root for events whose target is one of `items()`, carries custom validity on the **carrier** (the first item in `items()` that is not `:disabled`, re-read at every observation), writes the ARIA relationships on `surface`, reads the form from the first item, and does not need an `input` part. Without `group` nothing changes. This is the only way to reuse the field rather than copy it (shared rules 3). | Approve and apply centrally (form family files are orchestrator-owned from this assignment's point of view; I do not edit them). I will implement against the interface in 5.5. | The group would have to implement its own validation display, server-error lookup, aria/native modes and reset clearing, which duplicates the form family. I advise against it. | 5.5, 6 |
| CG-03 | **One internal option, `restoredValue`.** `UiElement.preserve()` carries values across disconnect/reconnect and structural reattach (D-051). Item checkedness lives in the items, which survive, but an uncontrolled `defaultValue` option would otherwise overwrite the user's selection on every reconnect. The element's `preserve(handle, options)` therefore returns `{restoredValue: handle.value}` for an uncontrolled group, and the controller starts from it in preference to `defaultValue` and the DOM. It is documented as element-internal (never an attribute, ignored in controlled mode), but it is in the option type because `preserve` merges into options. | Approve. | Drop the option: an uncontrolled group with `defaultValue` loses its user changes on reconnect (matrix 011 changes to assert the loss). | 3.1, 6.3 |
| CG-04 | **Required is carried natively by one item and exposed by ARIA on all items.** While `required` is true and the accepted value is empty: (a) in native behaviour the **carrier** gets the native `required` attribute (so the browser's own `valueMissing` and message apply, the form blocks submission and focuses the carrier); (b) every item gets `aria-required="true"` in both behaviours. Once one value is accepted both are removed. No item is ever *individually* required for good: this matches the source (`isRequired` becomes false once one item is selected) and the brief ("do not make every child individually required"). In aria behaviour nothing native is written and nothing blocks (A-8, source parity). | Approve. | Alternative: custom validity on the carrier instead of native `required` (needs our own message text and loses real `valueMissing` in `validationDetails`). | 5.3, SD-6 |
| CG-05 | **Event details.** `ui-value-request`: `{value: string[], reason: 'input' \| 'reset', item?: string, checked?: boolean, originalEvent?: Event}`. `item` and `checked` are the toggled value and its proposed checkedness for `reason: 'input'` (absent for a reset). `ui-value-change`: `{value: string[], reason}`, uncontrolled only. No new event name or state attribute. `value` is always a fresh array (the host may mutate it). | Approve. | Drop `item`/`checked`; the host diffs `value` against its own copy. | 3.3 |
| CG-06 | **Array semantics.** The value is a duplicate-free `string[]` in **acceptance order**: a newly selected item is appended, a deselected one is removed, and nothing sorts by DOM order (source `concat`/`filter`). A controlled snapshot is de-duplicated keeping the first occurrence and otherwise kept as supplied. "Same as accepted", dirty and reset comparisons are **set equality** (order never matters); `ui-value-request` is raised for a changed membership only. The readout (`handle.value`, `element.value`) is a new array copy on every read. | Approve. | Order-sensitive equality would make a host that re-sorts its array look dirty and would raise needless requests. | 4.3, 6.1 |
| CG-07 | **Dynamic items and removed values.** An accepted value whose item is not in the markup is **kept** (a value-array member is host data, never discarded because markup is temporarily absent; brief 005). Its absence from the DOM means no `FormData` entry (no hidden input is created). Items present at attach or inserted later are made to show the accepted value. In uncontrolled mode `refresh()` additionally adopts native checkedness the host assigned from script: for an item present at the previous scan, a differing `checked` property replaces the membership (silent, no request, no change event, as checkbox 3.2); for a newly inserted item, a `checked` item whose value is not accepted is added silently, and an unchecked item whose value is accepted is checked. In controlled mode the DOM never adds or removes membership. | Approve. | Alternative: new items always take the accepted state (a host inserting a default-checked item uncontrolled could never select it without a re-render of the whole group). | 5.2, 6.1, SD-8 |
| CG-08 | **Reset baseline.** The baseline is `defaultValue` when defined, otherwise the values of the items whose `checked` **attribute** is present at the moment of reset (what the browser restores). The family does not write `checked` attributes on items (unlike checkbox CK-07): with an item set mapped from `defaultValue`, the browser's reset first restores the attributes and the group's post-reset task (one task later, D-023) then asserts the baseline. Uncontrolled: adopt and notify `reason: 'reset'`. Controlled: request `reason: 'reset'` with the baseline; the host decides (D-044, as checkbox SD-6). | Approve. | Writing item attributes makes a group own many host fields and needs a restore rule per item. | 4.3, 6.1 |
| CG-09 | **Group `disabled` and `readOnly`.** `disabled` writes native `disabled` on **every owned item** (so keyboard, pointer, form inclusion and validity all follow natively) and `aria-disabled="true"` on the group surface (source `groupProps`). A host's own per-item `disabled` is untouched and survives the option going false. `readOnly` writes `aria-readonly="true"` on every item and prevents toggling by cancelling the item's `click` (checkbox 5.4), with an `input`-time fallback; items stay focusable and checked ones stay submitted. Both are restored conditionally (only when still equal to the last write). | Approve. | Alternative for `disabled`: write only `fieldset[disabled]` on the surface (not available when the surface is not a fieldset). | 5.1, 5.4 |
| CG-10 | **Group description and error are exposed on the group, not repeated on items.** The source adds the group's description and error ids to every item's `aria-describedby`. Here `aria-describedby`, `aria-labelledby` and `aria-invalid` are written on the group **surface** only; item `aria-describedby` and `aria-labelledby` stay host-owned. | Approve. | Writing the group's ids into each item makes each item a second writer of a host-owned field and repeats the text for every item on a screen reader. | 5.1, SD-4 |
| CG-11 | **The group surface.** The element that carries `role="group"` semantics and receives the field's relationships is, in order: the single owned `[data-ui-part="group"]`; else the single owned `<fieldset>`; else the root itself, on which the controller writes `role="group"` (only when the root has no `role`; restored). Two or more owned fieldsets and no marker is invalid input (reported). A `<fieldset>` surface keeps its native role and legend naming. | Approve. | Always the root: wrong when the brief's own markup puts a fieldset inside the root (a nested group role). | 2.1, 5.1 |
| CG-12 | **Interaction with `ui-form`** is exactly checkbox CK-12 (the group attaches its own field, joins the form's per-form context, is not bound by `ui-form` and must not sit inside a `[data-ui-part="field"]` wrapper). `FormHandle.validation(name)` returns `null` for it; use the group's own `validation()`. | Confirm. | `ui-form` would have to bind groups (a form change). | 2.4 |
| CG-13 | **Evidence boundary.** Touch is Playwright emulation (`tap`). No assistive-technology, physical-device or visual evidence. ARIA snapshots show what each engine's accessibility tree exposes (role, name, checked state, description). The browser's `valueMissing` message text differs per engine and locale and is only compared with the engine's own message for a probe checkbox. | Accept. | n/a | 11.3 |

Inputs checked: worktree `HEAD` is `17d32bd5bfc64d12904b80b7b77401976b4a612b` on branch `comp/checkbox-group`, equal to the assignment base commit. The SHA-256 values of the conventions, shared rules, browser contract and brief match `assignments-checkbox-group.json` (`87e11f8f…`, `4874624c…`, `f58627c7…`, `9a99d4b4…`).

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `checkbox-group`, CheckboxGroup |
| Owned parts | `CheckboxGroup` (the group: value array, group constraints, group validation, label/description/error relationships). The items are native checkboxes (CG-01); the standalone `Checkbox` family is a separate assignment |
| Element tag | `ui-checkbox-group` |
| Contract revision / hash | revision 0 (draft) / not hashed (`assignments-checkbox-group.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/checkbox-group.md`, sha256 `9a99d4b41abcdbd8ecc52035e763ebe85d456f8c1fb68b0c5d0ff7c4a153d2b0` |
| Repository base commit | `17d32bd5bfc64d12904b80b7b77401976b4a612b` (branch `comp/checkbox-group`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/checkbox-group.json` (49 records; the group records are `CheckboxGroup`, `CheckboxGroupProps`, `CheckboxGroupRenderProps`, `CheckboxGroupState`, `CheckboxGroupContext`, `CheckboxGroupStateContext`, `AriaCheckboxGroupProps`, the stately `CheckboxGroupProps`/`CheckboxGroupState`, `ValidationResult`; the `Checkbox*` records belong to the `checkbox` family, see 4.4) |
| Dependencies | `checkbox`: frozen revision 1 (`contracts/checkbox.md`, `docs/components/checkbox.md`, `src/behaviours/checkbox/`). This family uses it only as a **pattern** (request/accept, read-only guard, field ordering, reset) and consumes nothing at run time (CG-01); the `grouped` option and `control` readout stay unused. `form`: frozen revision 1 (`contracts/form.md`, `docs/components/form.md`, `src/behaviours/form/`): `attachField` (needs CG-02) and `observeFormValidation`, plus `ui-form` for server errors |
| Capabilities | K07 controlled and uncontrolled value (the string array), K09 collection-like item registration (values, dynamic insertion/removal; no selection model beyond the array), K12 naming, descriptions and validation (through `form`), K13 submission, reset and restoration, K29 state projection |
| Shared services used | `controller.ts` (`lifetime`, `owned`, `optionalPart`, `isInstanceRoot`), `machine.ts`, `scope.ts`, `events.ts` (`emit`), `field.ts` (`formOf`, `observeFormReset`, `disabledByForm`), `state.ts` (`projectTokens`), `resources.ts` through the scopes, `elements/base.ts`; `behaviours/form` (`attachField`, `observeFormValidation`). Not used: `press.ts` (no press projection, CG-01), `navigation.ts`/`collection.ts` (no roving focus, no keyed collection; the brief says arrows must not be substituted) |
| Implementation level | Level 1 native checkboxes in a `<fieldset>` with a `<legend>` (no JavaScript): activation, focus, repeated-name submission. Level 2 labelled group with description and error parts (no JavaScript). Level 3 native enhancement (`ui-checkbox-group`, `attachCheckboxGroup`): value array with request/acceptance, group disabled/read-only/required, group validation and server errors, reset, dynamic items. No level 4 or 5 variant |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files as text. I did not execute downloaded code.

- [Checkbox.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Checkbox.tsx): `CheckboxGroup` calls `useCheckboxGroupState({...props, validationBehavior})` with `validationBehavior = props.validationBehavior ?? FormContext.validationBehavior ?? 'native'`, renders a `div` with `data-readonly`, `data-required`, `data-invalid`, `data-disabled`, provides `CheckboxGroupStateContext`, a `Label` (`span`), description/errorMessage `Text` slots and a `FieldErrorContext` for the group. Inside a group the item's own `FieldErrorContext` is null.
- [useCheckboxGroup.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/checkbox/useCheckboxGroup.ts): `groupProps` is `role="group"`, `aria-disabled` when disabled and the `useField` props (label, description, error ids, `aria-labelledby`/`aria-describedby`, group-level `aria-invalid` is not written by the hook); focus-within events.
- [useCheckboxGroupState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/checkbox/useCheckboxGroupState.ts): `useControlledState(props.value, props.defaultValue || [], props.onChange)`; `isRequired = !!props.isRequired && selectedValues.length === 0`; `addValue` appends, `removeValue` filters, `toggleValue` concatenates/filters; every mutator is a no-op when read-only or disabled; `defaultValue` readout is `props.defaultValue ?? <first value>`; validation through `useFormValidationState({...props, value: selectedValues})`.
- [useCheckboxGroupItem.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/checkbox/useCheckboxGroupItem.ts): an item is controlled by `state.isSelected(value)`; it inherits `isDisabled`, `isReadOnly`, `name`, `form`, `isRequired` (`props.isRequired ?? state.isRequired`) and the validation behaviour; its own validation is merged into the group (`setInvalid`); its `aria-describedby` also lists the group's description and (when the group is invalid) error ids. Server validation is at the group level (the item's `name` is not passed to its own validation state).
- The validation model is the `form` family's (`useFormValidationState`, `useFormValidation`, `FieldError`), mapped in `contracts/form.md` 4.2.
- Audit sections: "Common contract for this family", "Checkbox and CheckboxGroup", "Shared contracts" and "Public DOM state vocabulary" in `docs/component-kit/reference/react-aria-audit.md`. Claims C09, C10, C02.

## 2. Public anatomy

### 2.1 What exists

| Public part | Representation | Selector or tag | Count |
| --- | --- | --- | --- |
| CheckboxGroup (enhanced) | element `ui-checkbox-group`, an instance root | `ui-checkbox-group` | root |
| CheckboxGroup (direct attachment) | any connected element that owns the parts below | `attachCheckboxGroup(root)` | root |
| Item | native `<input type="checkbox">` | `[data-ui-part="item"]` | zero or more, tree order |
| Group surface | any element; `<fieldset>` preferred | `[data-ui-part="group"]`, else the one owned `<fieldset>`, else the root (CG-11) | exactly one resolved |
| Label | `<legend>` of the fieldset, or any text element | `[data-ui-part="label"]` | zero or one |
| Description | any text element | `[data-ui-part="description"]` | zero or one |
| FieldError | any text container | `[data-ui-part="error"]` | zero or one |

The label, description and error parts are the `form` family's parts with the same markers and rules (`contracts/form.md` 2.2 to 4.4). The group root *is* the field wrapper, so it needs no `data-ui-part="field"` marker and must not sit inside one (CG-12).

**Item rules.** An item is an owned `<input>` whose normalised `type` is `checkbox`, whose `value` **attribute** is present and non-empty, and whose value is unique among the group's items. Items may be nested in labels, wrappers or other markup at any depth, but not inside a nested instance root (`[data-ui-root]` or any `ui-*`), which includes a nested `ui-checkbox-group` and a standalone `ui-checkbox`. Position is never identity; the value is. The submitted `name`, `form`, `id`, `class`, `tabindex`, `autofocus`, `title`, per-item `aria-*` and the label are host-owned and never written (except the owned fields in 5.1).

**The group surface** (CG-11) carries the group's naming: a `<fieldset>` keeps its native `group` role and legend name. When the surface is not a fieldset, the field writes `aria-labelledby` from the label part; when it is the root with no host `role`, the controller writes `role="group"`.

### 2.2 Markup and plain-JavaScript initialisation

The brief's anatomy, with a description:

```html
<ui-checkbox-group>
  <fieldset>
    <legend data-ui-part="label">Channels</legend>
    <label><input data-ui-part="item" type="checkbox" name="channels" value="email"> Email</label>
    <label><input data-ui-part="item" type="checkbox" name="channels" value="sms"> SMS</label>
    <label><input data-ui-part="item" type="checkbox" name="channels" value="push"> Push</label>
  </fieldset>
  <span data-ui-part="description" id="channels-help">Pick the ways we may contact you.</span>
  <span data-ui-part="error" id="channels-error" hidden></span>
</ui-checkbox-group>
```

Without a fieldset (the root becomes the group), and with an explicit surface:

```html
<ui-checkbox-group required>
  <span data-ui-part="label">Channels</span>
  <label><input data-ui-part="item" type="checkbox" name="channels" value="email"> Email</label>
  <label><input data-ui-part="item" type="checkbox" name="channels" value="sms"> SMS</label>
</ui-checkbox-group>

<ui-checkbox-group>
  <div data-ui-part="group" aria-label="Channels"> … items … </div>
</ui-checkbox-group>
```

```js
import '@keel/design-system/elements/checkbox-group';   // registers ui-checkbox-group once

const group = document.querySelector('ui-checkbox-group');

// Uncontrolled (default): the element owns the accepted array. A cancelled request reverts the activation.
group.options = { defaultValue: ['email'], required: true };
group.addEventListener('ui-value-request', (event) => {
  if (event.detail.item === 'sms' && event.detail.checked && !smsAllowed) event.preventDefault();
});
group.addEventListener('ui-value-change', (event) => console.log(event.detail.value));   // ['email', 'push']

// Controlled: any non-undefined `value`. The host accepts by assigning the next snapshot.
group.options = { value: ['email'] };
group.addEventListener('ui-value-request', (event) => {
  group.options = { ...group.options, value: event.detail.value };   // a synchronous update is the acceptance
});

group.options = { ...group.options, readOnly: false, disabled: false,
  validate: (value) => (value.includes('sms') && !value.includes('email') ? 'SMS needs Email too.' : true) };
group.value;           // the accepted string[] (a fresh copy, read-only)
group.items;           // the owned item inputs in tree order (read-only)
group.validation();    // {isInvalid, validationErrors, validationDetails}
group.focus();         // focuses the first enabled item
```

Direct attachment (no custom element):

```js
import { attachCheckboxGroup } from '@keel/design-system/behaviours/checkbox-group';

const handle = attachCheckboxGroup(document.getElementById('channels'), {
  defaultValue: ['email'],
  required: true,
  onValueRequest: ({ value }) => value.length <= 2,    // return false to refuse (uncontrolled only)
  onValueChange: ({ value }) => save(value),
});
handle.update({ defaultValue: ['email'], disabled: true });   // complete snapshot: required and the callbacks are gone
handle.refresh();                                             // re-scan items and native state
handle.destroy();                                             // idempotent
```

Native-only use needs no module: `<fieldset><legend>Channels</legend><label><input type="checkbox" name="channels" value="email"> Email</label> …</fieldset>` (level 1) with optional description and error parts (level 2). Enhancement is opt-in per group.

Package `exports` entries (`./behaviours/checkbox-group`, `./elements/checkbox-group`) are added by the orchestrator (conventions section 2). The behaviour module is importable without a DOM; the element module registers `ui-checkbox-group` and imports neither `elements/checkbox` nor `elements/form`.

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| `attachCheckboxGroup` on a disconnected root, or on a root that already has a `checkbox-group` attachment | throws `Error` (shared lifetime rule) |
| zero owned `item` parts | **valid**: the element is `data-ui-ready="true"`, value is `[]` (or the controlled/default value), items inserted later are picked up by `refresh()` |
| an `item` that is not an `<input>`, or is an `<input>` whose normalised `type` is not `checkbox` | direct: throws; element: `reportError`, stays `data-ui-ready="false"`, retries on subtree mutation, `.options` assignment or attribute change (D-025). The message names the element or type and the owning family (`radio` → radio-group, `text` → text-field) |
| an `item` without a `value` attribute, or with `value=""` | same handling; the message names the item (D-1: a missing value would submit `"on"` and collide) |
| two items with the same `value` | same handling; the message names the value |
| two or more owned `<fieldset>` elements and no `group` part, or two `group` parts | same handling |
| more than one `label`, `description` or `error` part | `attachField` throws; same handling |
| items inside a nested instance root | excluded from this group's queries; a nested group, `ui-checkbox` or other `ui-*` keeps its own checkboxes |
| an item associated with another form through `form="…"`, or outside any form | managed normally; the field's form context is that of the first item (`formOf`) |
| the `type` of an item changes from `checkbox`, or a value becomes empty or duplicate, after attach | the structure identity changes (it includes the validity of the item set): the controller is destroyed and attachment fails (reported once). Fixing the markup reattaches (D-025). An uncontrolled value survives the reattach (CG-03) |
| replacing the group surface element | structure identity changes: destroy (owned writes restored on the old surface and items) then attach |
| inserting, removing or reordering items, replacing label/description/error | `refresh()`: items rescanned, the field rediscovers its parts; relationship tokens and generated IDs of old parts are removed (matrix 005, 009) |
| a `[data-ui-part="field"]` wrapper around the group | reported by `ui-form` as unmanaged (CG-12). Not a defect of this family |

The element's structure identity is `[surface, itemsValid]`. `partsComplete()` is always true (an empty group is valid). The failure is raised by `attachCheckboxGroup`, which validates the whole structure first.

### 2.4 Composition with `ui-form`

- A `ui-checkbox-group` inside a `ui-form` is a nested instance root. `ui-form` does not bind it; the group's field joins the form's per-form context itself (`formOf(firstItem)`): server errors by the **names of the items** (the unique non-empty `name`s, in tree order), validation behaviour, reset clearing of server errors, the form-level `invalid` token and first-invalid focus (the carrier) all reach it, in either attachment order (CG-12).
- `FormHandle.validation(name)` returns `null` for a group; use the group's own `validation()`.
- Dependants: none. The `checkbox` family's `control`/`grouped` surface is unused (CG-01).

## 3. API

### 3.1 Options

Options are camelCase. `update(options)` replaces the complete snapshot: omitted fields revert to defaults. The control mode (controlled when `value !== undefined`) is fixed for an attachment. Arrays are options only, never JSON attributes (conventions section 4).

```ts
import type { Controller } from '../../internal/controller';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type CheckboxGroupReason = 'input' | 'reset';

export interface CheckboxGroupValueRequest {
  readonly value: string[];            // the proposed complete array (a fresh copy)
  readonly reason: CheckboxGroupReason;
  readonly item?: string;              // reason 'input': the toggled item's value
  readonly checked?: boolean;          // reason 'input': its proposed checkedness
  readonly originalEvent?: Event;      // the native `input` event ('input') or the form `reset` event ('reset')
}
export interface CheckboxGroupValueChange {
  readonly value: string[];            // the accepted complete array (a fresh copy)
  readonly reason: CheckboxGroupReason;
}

export interface CheckboxGroupOptions {
  value?: readonly string[];           // controlled when defined (`[]` is a controlled empty value; null is a TypeError)
  defaultValue?: readonly string[];    // uncontrolled initial value and reset baseline
  disabled?: boolean;                  // true writes native `disabled` on every item and aria-disabled on the surface (CG-09)
  readOnly?: boolean;                  // true writes aria-readonly on every item and prevents toggling
  required?: boolean;                  // at least one value (CG-04)
  invalid?: boolean;                   // controlled isInvalid (form FieldSettings.invalid); undefined is not controlled
  validate?: (value: string[]) => ValidateResult;       // synchronous; form field semantics; receives a copy of the accepted array
  validationBehavior?: ValidationBehavior;              // field override of the form's behaviour
  restoredValue?: readonly string[];   // CG-03: element-internal; uncontrolled start value; never an attribute
  onValueRequest?: (request: CheckboxGroupValueRequest) => boolean | void;   // direct attachment; the element replaces it with ui-value-request
  onValueChange?: (change: CheckboxGroupValueChange) => void;                // direct attachment; the element replaces it with ui-value-change
}

export interface CheckboxGroupHandle extends Controller<CheckboxGroupOptions> {
  refresh: () => void;
  /** Focus the first enabled item. No-op when there is none. */
  focus: (options?: FocusOptions) => void;
  /** The accepted array: a new copy on every read. */
  readonly value: string[];
  /** The owned item inputs in tree order (a new array). */
  readonly items: HTMLInputElement[];
  /** The displayed validation (the form family's `FieldHandle.validation()`). */
  validation: () => ValidationResult;
}
export function attachCheckboxGroup(root: HTMLElement, options?: CheckboxGroupOptions): CheckboxGroupHandle;
export function checkboxGroupStructure(root: HTMLElement): readonly unknown[];
```

Types for `ValidateResult`, `ValidationBehavior` and `ValidationResult` are re-exported. Invalid option types throw `TypeError` before anything changes (matrix 102): non-array `value`/`defaultValue`/`restoredValue`, a non-string member, non-boolean flags, non-function `validate` or callbacks, an unknown `validationBehavior`. Unknown keys are ignored. An empty-string member is allowed (it matches no item).

The element exposes `options` (the complete snapshot excluding the callbacks), `value` and `items` (read-only; `[]` while not attached), `validation()`, `focus(options?)`, `refresh()` and these scalar attributes:

| Attribute | Option field | Type |
| --- | --- | --- |
| `disabled` | `disabled` | boolean (presence) |
| `readonly` | `readOnly` | boolean (presence) |
| `required` | `required` | boolean (presence) |
| `validation-behavior` | `validationBehavior` | enum `native` \| `aria` (absent or invalid means not set) |

There is no `value` or `default-value` attribute (arrays are options only). Default selection in markup is the items' native `checked` attribute (uncontrolled baseline, CG-08). Controlled `value`, `invalid`, `validate` and the callbacks are property-only (as checkbox 3.1). `focus()` on the host overrides `HTMLElement.focus`. Watched subtree attributes beyond the base set: `value`, `name`, `checked`, `type`, `form`, `data-ui-part`, `data-ui-validation-behavior`, `data-ui-content`.

### 3.2 Handle semantics

- `update(options)`: validates the complete snapshot (types, control-mode switch) synchronously and throws `TypeError` without changing state; otherwise it rescans the items and queues `OPTIONS`. It emits no request and no notification, including when it changes the accepted value.
- `refresh()`: rescans parts and items and reads native state (6.3). An invalid item set reaches `refresh` only through the element's structure comparison, so the direct handle's `refresh()` throws the structure `Error` and leaves the previous state unchanged.
- `destroy()`: idempotent. A destroyed handle cannot affect a later attachment on the same root. After destroy `update`, `refresh`, `focus` and `destroy` are no-ops that do not throw; `value` and `items` return what they last held.
- `value`: the accepted array (controlled: the last snapshot's value de-duplicated; uncontrolled: the last committed value). `items`: the owned inputs of the current scan.

### 3.3 Events

| Event | Dispatched on | Cancelable | Detail | When |
| --- | --- | --- | --- | --- |
| `ui-value-request` | the `ui-checkbox-group` host (bubbles, composed) | yes | `CheckboxGroupValueRequest` | once per eligible user activation of an item whose proposed membership differs from the accepted value: a native `input` event on an owned item (pointer on the input or label, Space, assistive technology, `click()` from script), or a form reset that changes a **controlled** value (`reason: 'reset'`) |
| `ui-value-change` | the host (bubbles, composed) | no | `CheckboxGroupValueChange` | uncontrolled mode only: after a request was not cancelled and the DOM write is done, or after a form reset changed the accepted value. Never for `update()`, `refresh()` or silent adoption. Never in controlled mode |

Both names exist in `UI_EVENTS` (D-014). No new event name, state extension or token is needed. Events bubble and are composed, so an outer element sees an inner group's events: a listener on an outer group's host must compare `event.target`.

Rules:

1. **One request per activation.** The request is raised inside the group's own delegated `input` listener (on the root, target must be an owned item), never on `click` or `change`. Order for one click on an item: native `click` (the item is already toggled), `input` listeners registered before ours, `ui-value-request`, (uncontrolled and not cancelled) `ui-value-change`, restoration of the native state when needed, the form field's own delegated `input` listener (validation observation), later `input` listeners, then the native `input` event bubbles, then native `change`, then the field's `change` listener (validation commit).
2. **Cancellation.** Uncontrolled: `preventDefault()` (element) or a callback returning `false` (direct) refuses: every item reverts to the accepted value and nothing is notified. Controlled: `preventDefault()` has no special effect; the items always end equal to the accepted value, and the host accepts by assigning the next snapshot. A throwing callback is reported with `reportError` and never counts as a refusal.
3. **Native events are untouched.** `click`, `input`, `change`, `invalid`, `focus`, `blur` and key events keep their names, order and counts. The group calls `preventDefault()` only on the `click` of a read-only item (5.4) and, in native validation mode, on the carrier's `invalid` event (the field's own handling).
4. **Direct attachments dispatch no DOM `ui-*` event**; they call the callbacks.
5. `update()` never emits a request or a notification.

### 3.4 Part attributes (host-authored, read by the form field)

Inherited unchanged: `data-ui-validation-behavior` on the root (`native` or `aria`) and `data-ui-content="host"` on the error part. Effective behaviour: `options.validationBehavior`, then `data-ui-validation-behavior`, then the form's behaviour, then `native` (the source's `props.validationBehavior ?? formContext ?? 'native'`).

## 4. API mapping

Source rows come from the slice and the source files above. Disposition vocabulary: **implement**, **native equivalent**, **integration deferred**, **appearance deferred**, **compatibility difference**, **blocked**. Rows carrying **CG-n** or **SD-n** are not approved until the orchestrator accepts them. Members that only spread onto a DOM element are grouped (4.2); every behavioural member has its own row.

### 4.1 Source members that carry behaviour

| Source member | Keel surface | Type and allowed values | Default | Initial / update / reset semantics | Owner and reflection | Requirement IDs | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `CheckboxGroup` (value) | `ui-checkbox-group` / `attachCheckboxGroup` plus parts (2.1) | see anatomy | n/a | one attachment per root; the element attaches when the structure is valid | items are native; the group owns only what 5.1 lists | 008, 009, 011, 012, 101 | implement |
| `value` (`CheckboxGroupProps`, `AriaCheckboxGroupProps`, `ValueBase<string[]>`) | option `value` (property only) | `readonly string[]`; `undefined` uncontrolled; anything else throws `TypeError`; members must be strings | `undefined` | at attach the accepted array is the de-duplicated `options.value`; `update` replaces it; items follow (written only when they differ). No request for an update | host (items); each item's `checked` property mirrors it | 001, 005, 010, 105 | implement (CG-06) |
| `defaultValue` | option `defaultValue` | `readonly string[]` | none (the items' `checked` attributes are the baseline) | initial value for an uncontrolled attachment; reset baseline. Changing it while the accepted value still equals the old baseline moves the accepted value; after a user change it moves only the baseline | host (items) | 001, 007, 010 | implement (CG-08) |
| `onChange(string[])` | `ui-value-request` (cancelable) then, uncontrolled only, `ui-value-change`; direct `onValueRequest`/`onValueChange` | `{value, reason, item?, checked?}` | n/a | see 3.3. The source's `onChange` is the request in controlled mode | controller emits; host consumes | 001, 004, 010, 104 | implement. D-044, CG-05, SD-5 |
| `name` | native `name` attribute on each item | string | absent | submission and server-error key (the field reads each item's `name`); several items normally share one name; the repeated entries are native | native | 001, 108 | native equivalent (SD-3) |
| `form` | native `form` attribute on each item | form id | absent | external association; the field's form context follows `formOf(firstItem)` | native | 108 | native equivalent (SD-3) |
| `isDisabled` | option `disabled`; attribute `disabled` | `boolean` | `false` | writes native `disabled` on every item (restored conditionally, a host's own `disabled` untouched) and `aria-disabled="true"` on the surface; the value array is retained (the source keeps it) | host (items); controller writes the attributes; token `disabled` | 004 | implement (CG-09) |
| `isReadOnly` | option `readOnly`; attribute `readonly` | `boolean` | `false` | writes `aria-readonly="true"` on every item; cancels the item `click`; no request or notification; items focusable; checked items submitted; validation unchanged. Token `readonly` | host (items); controller writes the ARIA attribute and token | 004 | implement (CG-09) |
| `isRequired` | option `required`; attribute `required` | `boolean` | `false` | at least one value is required: while required and the accepted array is empty, the carrier gets native `required` (native behaviour) and every item `aria-required="true"` (both behaviours); removed once one value is accepted. Never "every item" | host (items); controller writes the attributes | 002, 106 | implement (CG-04) |
| `isInvalid` | option `invalid` | `boolean` | `undefined` (not controlled) | controlled invalid (form `FieldSettings.invalid`): `true` displays invalid with no message, `false` suppresses native and client results | field projects `aria-invalid` on the surface and the `invalid` token | 112 | implement |
| `validate(string[])` | option `validate` | synchronous; string, string[], boolean, null or undefined; a returned promise is reported and ignored (form behaviour) | none | called with a copy of the **accepted** array, never with a refused proposal. Native mode: custom validity on the carrier (blocks submission); aria mode: live display | field | 002, 112 | implement |
| `validationBehavior` | option; attribute `validation-behavior` | `'native' \| 'aria'` | unset: then `data-ui-validation-behavior`, then the form, then `native` | see form contract. Native validation can block submission; aria reports only | field | 002, 108 | implement |
| `validationState` (deprecated) | none | n/a | n/a | deprecated in favour of `isInvalid`; its RAC props type omits it | n/a | none | not applicable (deprecated, omitted) |
| `label` (`AriaCheckboxGroupProps`), `Label` slot | the `label` part | host text element or `<legend>` | absent | naming: native legend for a fieldset surface, otherwise `aria-labelledby` written by the field | field | 006, 008 | implement (form behaviour) |
| `description`, `Text slot="description"` | the `description` part | host text element | absent | referenced from the surface `aria-describedby`, host tokens preserved | field | 006 | implement (form behaviour) |
| `errorMessage`, `Text slot="errorMessage"`, `FieldErrorContext` | the `error` part | host text container | absent | the field writes `hidden`, the message (or the host-content view protocol) and the `aria-describedby` token while displayed | field | 006, 109 | implement (form behaviour) |
| `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-errormessage` | native attributes on the surface | strings | absent | host-owned; the field merges its own `aria-labelledby`/`aria-describedby` tokens after the host's; `aria-errormessage` is never written (D-044) | native | 006, 008 | native equivalent |
| `role="group"` and `aria-disabled` (`groupProps`) | native fieldset role, or `role="group"` written on the root when no fieldset/marker (CG-11); `aria-disabled="true"` while `disabled` | token | absent | restored conditionally | controller | 006, 106 | implement |
| `onFocus`, `onBlur`, `onFocusChange` (`useFocusWithin`) | native `focusin`/`focusout` on the group host | DOM events | n/a | host listeners; both bubble. A focus-within aggregate (`onFocusChange`) is not provided: the host compares `relatedTarget` | native | 003, 113 | **SD-9** compatibility difference |
| `CheckboxGroupState.value`, `defaultValue` | readouts `group.value`, handle `value` | `string[]` | n/a | new copy per read; `defaultValue` readout is not provided (the host knows its own default) | controller | 103, 105 | implement (value); native equivalent (default) |
| `CheckboxGroupState.isDisabled`, `isReadOnly`, `isInvalid`, `isRequired` (state and `CheckboxGroupRenderProps`) | tokens `disabled`, `readonly`, `invalid` on the root; `aria-required` on items while required and empty; `required` has no token | tokens | absent | derived projections (section 7) | read-only | 106 | implement. Tokens on the root (the group) |
| `CheckboxGroupState.isSelected(value)` | `handle.value.includes(value)` or the item's `checked` | n/a | n/a | n/a | native | 105 | native equivalent |
| `setValue`, `addValue`, `removeValue`, `toggleValue` | none (a user activation or a controlled/replaced snapshot is the only way in) | n/a | n/a | the source exposes them to render-prop consumers; programmatic selection is an uncontrolled script assignment plus `refresh()` (CG-07) or a controlled update | n/a | 111 | **SD-7** compatibility difference |
| `setInvalid`, `realtimeValidation`, `displayValidation`, `updateValidation`, `resetValidation`, `commitValidation` (`FormValidationState`) | the form family's field owner (`validation()`, native `change` commit, reset) | n/a | n/a | one commit per activation, including a refused one | field | 002, 007, 112 | native equivalent (form family) |
| `ValidationResult` (`isInvalid`, `validationErrors`, `validationDetails`) | `validation()` on the handle and element | `{isInvalid, validationErrors: string[], validationDetails}` | valid | the displayed validation. `validationDetails` is a plain snapshot of the carrier's `ValidityState` | field | 002, 112 | implement |
| item inheritance (`useCheckboxGroupItem`): `isDisabled`, `isReadOnly`, `isRequired`, `name`, `form`, `validationBehavior` | group options on the items (CG-09, CG-04); `name`/`form` stay native | n/a | n/a | an item's own native `disabled` is respected; per-item `isRequired`, per-item validation and per-item `validationBehavior` have no counterpart | controller / native | 004, 002 | implement; per-item overrides **SD-2** |
| item `value` (`AriaCheckboxGroupItemProps.value`) | the item's native `value` attribute | non-empty unique string | required | the item's identity and its array member (CG-01) | native | 101, 105 | native equivalent |
| `CheckboxGroupContext`, `CheckboxGroupStateContext` | none | n/a | n/a | React context plumbing | n/a | none | integration deferred (React) |
| `className`, `style`, `render`, `children` (function or node), `slot`, `suppressHydrationWarning`, `RenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderProps`, `DOMRenderFunction`, `StyleRenderProps`, `SlotProps`, `ContextValue` | host markup and CSS keyed to the projections | n/a | n/a | n/a | n/a | none | integration deferred / appearance deferred |
| `data-readonly`, `data-required`, `data-invalid`, `data-disabled` | `data-ui-state` tokens `readonly`, `invalid`, `disabled` (no `required` token) | tokens | absent | n/a | read-only | 106 | implement; `required` token is **SD-6**-adjacent compatibility difference (the audit's list has no `required` token) |

### 4.2 Native attribute groups (host-owned, never written by the controller unless 5.1 says so)

| Group | Members | Disposition |
| --- | --- | --- |
| Form participation of items | `name`, `value`, `form` on each item input | native equivalent (SD-3) |
| Identity and naming | `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `title`, label content on items and on the surface | native equivalent (CG-10) |
| Item focus | `autofocus`, `tabindex`, `accesskey` | native equivalent |
| Global attributes (`AriaCheckboxGroupProps` via `DOMProps`, `GlobalDOMAttributes<HTMLDivElement>`) | `dir`, `lang`, `hidden`, `inert`, `translate`, `draggable`, `class`, `slot`, `data-*` | native equivalent. The controller never writes `class` |
| DOM event handler props | `onClickCapture`, `onAuxClick(Capture)`, `onContextMenu(Capture)`, `onDoubleClick(Capture)`, `onMouseDown/Enter/Leave/Move/Out/Over/Up` (+`Capture`), `onTouchCancel/End/Move/Start` (+`Capture`), `onPointerDown/Move/Up/Cancel/Enter/Leave/Over/Out` (+`Capture`), `onGotPointerCapture(Capture)`, `onLostPointerCapture(Capture)`, `onScroll(Capture)`, `onWheel(Capture)`, `onAnimationStart/End/Iteration(Capture)`, `onTransitionCancel/End/Run/Start(Capture)` | native equivalent: `addEventListener` on the group host or an item. The group stops no pointer or key event |

### 4.3 Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| `value` (`string[]`) | option `value` (an array, `[]` allowed) | `defaultValue`, else the values of the items whose native `checked` property is true at attach (`restoredValue` wins on reconnect, CG-03) | `ui-value-request` `{value, reason: 'input' \| 'reset', item?, checked?, originalEvent?}`, cancelable | controlled: the host assigns the next snapshot (synchronous inside the handler is the acceptance; later is a *late acceptance*, 6.1); uncontrolled: the request is not cancelled, then `ui-value-change` | native reset restores each item's `checked` attribute baseline; the baseline is `defaultValue` if defined, else the values of the items with the attribute (CG-08). Uncontrolled: adopt and `ui-value-change` `reason: 'reset'`. Controlled: a request `reason: 'reset'`; the host decides | native: for each **owned item in tree order**, `[item.name, item.value]` iff `item.checked && item.name !== '' && !item.disabled` (including disabled by the group option, by a host attribute or by an ancestor `fieldset` outside its first `legend`). Items sharing a name give repeated entries. Accepted values with no item give no entry. No hidden input, no ElementInternals value |
| validation (`invalid`, `validate`, server errors, required) | options `invalid`, `validate`, `required`; the form's `validationErrors` keyed by the items' names | valid | none | form family semantics | form reset clears the displayed result and the server errors of this group's names | none (validation never alters `FormData`; a native-mode custom or `required` failure on the carrier blocks submission) |

The API value is always a `string[]` of item `value` strings; each item's checkedness is the boolean `accepted.includes(item.value)`. Exact `FormData` for the matrix fixtures: `new FormData(form)` for F-GRP with items email, sms, push all named `channels` and accepted `['sms','email']` is `[['channels','email'], ['channels','sms']]` (DOM order, not acceptance order). With email disabled it is `[['channels','sms']]` and the accepted array is still `['sms','email']`. A submitter button contributes its own entry last. During a controlled `ui-value-request` dispatch the toggled item shows the proposal (it is the edit buffer for one synchronous step); after the event the items always equal the accepted value, so `FormData` read at any later time is the accepted state.

### 4.4 Source records handled elsewhere

`Checkbox`, `CheckboxField`, `CheckboxButton`, their props and render props, `CheckboxContext`, `CheckboxFieldContext`, `AriaCheckboxProps`, `CheckboxProps` (aria), `ToggleProps`, `ToggleStateOptions`, `HoverEvent(s)`, `PressEvent`, `FocusableElement`, `FocusableOptions`, `FocusableProps`, `FocusEvents`, `KeyboardEvent`, `Key`, `Node`, `ValidationState` are in the slice as closure records. They are the `checkbox` family's or have no runtime counterpart here (D-4).

## 5. DOM ownership and semantics

### 5.1 Ownership table

| Element / part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| each item `<input type="checkbox">` | `id`, `name`, `value`, `form`, `type`, `class`, `tabindex`, `autofocus`, `title`, `hidden`, `inert`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `checked` and `disabled` **attributes** as authored, `required` (host-authored) | attributes: `disabled` (only while option `disabled` is true), `aria-readonly="true"` (only while `readOnly`), `aria-required="true"` (only while `required` and the accepted array is empty). Property: `checked` (always `accepted.includes(value)`, written only when it differs). On the **carrier** only: native `required` (native behaviour, `required` and empty accepted), and via the field the custom validity | checkedness, activation, constraint validation, focus, label association, form owner, submission, `:checked`, `:disabled`, `:required` | attributes through `lifetime`: restored on destroy only if they still equal the last write (a host-disabled item stays disabled). The `checked` property is **never** restored or changed on destroy. Custom validity cleared by the field on release |
| group surface | tag, `id`, `aria-label`, `aria-labelledby` host tokens, `aria-describedby` host tokens, `role` when host-authored, content | `aria-disabled="true"` (only while `disabled`), `role="group"` (only when the surface is the root, it has no `role` and no fieldset/marker was resolved); via the field: `aria-invalid`, owned `aria-labelledby`/`aria-describedby` tokens | native fieldset role and legend naming | restored conditionally; tokens removed if unchanged |
| label part | element, content, `id` | generated `id` and, for a non-legend label, the surface's `aria-labelledby` token (field) | native legend naming | removed on destroy if unchanged |
| description part | element, content, `id` | generated `id` when absent (field, prefix `ui-form-`) | none | removed on destroy if unchanged |
| error part | element, `id`, `class`; content only in host-content mode (`data-ui-content="host"`) | `hidden`; text content in non-host mode; generated `id` | none | `hidden` and text restored only if unchanged |
| root (`ui-checkbox-group` or direct root) | tag, the attributes of 3.1, children, `data-ui-validation-behavior` | `data-ui-ready` (base, element only), `data-ui-root="checkbox-group"` (see 5.5), `data-ui-state` tokens (section 7) | none | `data-ui-root` and `data-ui-state` restored by the lifetime and `projectTokens` |

Roles, names and relationships: each item keeps native role `checkbox`; its accessible name is host content (wrapping label or `for`), `aria-label` or `aria-labelledby`. The group is a `group` named by its legend/label/`aria-label`, described by its description part and, while invalid and displayed, its error part. The controller writes no `aria-checked`, no `aria-errormessage` and no item `aria-describedby`/`aria-labelledby` (CG-10).

Focus model: native. Every enabled item is a tab stop; Tab and Shift+Tab traverse them; arrow keys do nothing (no roving focus, no `radiogroup` model); Space toggles the focused item on key release (native, via `click`); Enter does nothing to a checkbox. A read-only item stays focusable, a disabled one does not. Nothing moves focus at attach, update, refresh, reset or destroy. `focus()` focuses the first enabled item. After the focused item is removed focus goes where the browser puts it; the group does not move it. A pointer press focuses the item in Chromium and Firefox, not in WebKit; the group does not compensate (D-017, D-043).

Owned functional style properties: **none.** The controller never calls `life.style`. The spec's `styleOwnership` is `[]`.

### 5.2 Value ownership and controlled refusal

The native items are the edit buffer **for one synchronous step only**. After the browser toggles an item, the group's `input` listener asks the machine; the machine decides; before the listener returns, every item equals the accepted value. Hosts that need an accepted change to be visible without a flicker accept synchronously inside the `ui-value-request` handler. A host that accepts later sees the refusal first (the item reverts at once) and the accepted state when it arrives; the arrival also triggers one validation commit (late acceptance, as checkbox CK-08).

| Situation | Items after the event | Accepted | `ui-value-change` |
| --- | --- | --- | --- |
| controlled, accepted synchronously inside the handler | proposed membership | proposed array (or whatever the host supplied) | never in controlled mode |
| controlled, not accepted | reverted | unchanged | never |
| controlled, accepted later (next `update`) | reverted, then the new value | the new value | never |
| uncontrolled, not cancelled | proposed membership | proposed array | once |
| uncontrolled, cancelled | reverted | unchanged | never |
| read-only | reverted by the cancelled click (nothing toggled) | unchanged | never; no request either |

Script writes: in uncontrolled mode a script assignment `item.checked = x` is silent and adopted at the next `refresh()` (the contract does not observe property writes); in controlled mode it is overwritten with the accepted value at the next reconcile (any native event, update, refresh or reset). Inserted and removed items follow CG-07.

### 5.3 Owned native writes

`disabled` writes the native attribute on every item while the option is `true`, and `aria-disabled="true"` on the surface. `readOnly` writes `aria-readonly="true"` on every item. `required` (CG-04) writes `aria-required="true"` on every item while the accepted array is empty, and in native behaviour native `required` on the carrier, the first owned item that is not `:disabled`; when the carrier changes (an earlier item is enabled, an item before it is inserted or the carrier is removed or disabled) the previous carrier is restored and the new one written, then the field is refreshed. Each write is restored conditionally (only if it still equals the last write) when the option becomes `false`/omitted, when the effective behaviour changes, when the item leaves the group (its next `refresh`), and on destroy. A host-authored attribute is never removed by an omitted or `false` option. Items inserted later receive the current owned writes at the next `refresh` (the base observes child list mutations).

### 5.4 Read-only prevention

As checkbox 5.4, applied per item. A delegated `click` listener on the root whose target is an owned item sends `CLICK`; while `options.readOnly` the machine returns `preventClick`, which calls `event.preventDefault()`; the browser then restores checkedness and fires neither `input` nor `change`. A label press, Space and `click()` from script all pass through this. An `input`-time fallback restores the accepted state and raises no request when the click guard was bypassed. Read-only keeps focus, `aria-readonly`, submission of checked items and validation.

### 5.5 The field, the form context and the root attribute

The group attaches the form family's `attachField` to its own root with `events: 'native'` and the group mode that CG-02 asks for:

```ts
// Proposed addition to src/behaviours/form/types.ts (orchestrator-owned). Absent => behaviour unchanged.
export interface FieldGroup {
  /** Receives aria-invalid, owned aria-labelledby/aria-describedby tokens. Must be inside or equal to the root. */
  readonly surface: HTMLElement;
  /** The current owned controls in tree order, re-read on every observation. Empty is allowed. */
  items(): readonly FieldControl[];
}
export interface FieldOptions<V = string> extends FieldSettings<V> {
  // ...existing fields...
  /** Group mode. Fixed for an attachment. */
  group?: FieldGroup;
}
```

Behaviour of `attachField` with `group` (all other behaviour is unchanged):

1. `discoverParts` does not require an `input` part; label, description and error are optional parts as today.
2. The **carrier** is the first control in `items()` for which `disabledByForm` is false, re-read at every `observe`; `null` when there is none (then no custom validity is set, the field is barred like a disabled control, and the `disabled` token is shown). When the carrier changes the previous carrier's custom validity is cleared and the new one gets the current message.
3. Native events are taken by delegation on the root: `input`, `change` and `focusout` (bubbling) and `invalid` (capture, because it does not bubble), each only when the event target is in `items()`. `focusout` counts for `touched` only when `relatedTarget` is not inside `surface` (moving between items is not leaving the group). The `invalid` handler sends `first` as "the carrier is the first invalid control of the form".
4. `aria-invalid`, `aria-labelledby` and `aria-describedby` are written on `surface` instead of on a control. `focusControl` focuses the carrier.
5. The form is `formOf(items()[0])` (or none), rebound on `refresh()`. Default `names` are the unique non-empty `name`s of `items()` in tree order (the group passes them explicitly after every item scan with `update`).
6. `refresh()` does not throw because "the input part was replaced".

The group passes `source: {value: () => accepted copy, baseline: () => baseline copy, equals: set equality, isEmpty: (v) => v.length === 0}` so `dirty`, `touched`, `empty`, `validate` input and the displayed validation follow the **accepted** array (`validate` is never called with a refused proposal). Ordering rules:

1. The group registers its own delegated `click` and `input` listeners on the root and its form `reset` observation **before** calling `attachField`. Its `input` listener resolves the request (and restores the items) before the field's `input` listener observes them.
2. `events: 'manual'` is not used (it cannot give native-mode first-invalid focus, TF-09).
3. After a reset the machine always calls `field.refresh()`; for late acceptance it calls `field.commit()`; host-driven changes call `field.update()` and `field.refresh()`.
4. `lifetime(root, 'checkbox-group')` and `attachField`'s `lifetime(root, 'form-field')` both write `data-ui-root`; after `attachField` returns the group writes `data-ui-root="checkbox-group"` again through `life.attr` so conditional restoration works in either destroy order and `ui-form` skips the root.
5. The field's generated IDs use the prefix `ui-form-` and are removed on destroy.

### 5.6 Everything the controller never does

It never writes `name`, `value`, `form`, `type`, `id` of an item, `tabindex`, `autofocus`, `aria-checked`, `aria-errormessage`, item `aria-describedby`/`aria-labelledby`, `title`, `class` or any style; never installs a `keydown`, `keyup`, `change`, `beforeinput` or clipboard canceller; never calls `preventDefault()` on a native event except the read-only `click` and the field's `invalid` handling; never replaces, clones, wraps or reorders host nodes; never creates a hidden input or an ElementInternals value; never submits or resets the form; never moves focus; never sets `checked` or `indeterminate` attributes.

### 5.7 Engine facts

The checkbox family measured these in Chromium, Firefox and WebKit (Playwright 1.65.1) and the suite may rely on them for each item (`contracts/checkbox.md` 5.7): activation toggles before `click` listeners run; a cancelled `click` fires neither `input` nor `change`; restoring in an `input` listener sticks and `change` still follows; form reset restores the `checked` attribute baseline; Space toggles on key release; Enter never toggles; mouse press focuses the input in Chromium and Firefox but not WebKit. Facts specific to this family that I will measure before implementing, and report as contract issues if they differ: (a) `validationMessage` and `validity.valueMissing` of a `required` unchecked checkbox in each engine; (b) a `required` checkbox is invalid while an unrelated same-name checkbox is checked (it is: no group semantics for checkboxes), which is why `required` is removed from the carrier once a value exists; (c) `invalid` fires only on controls that fail, so only the carrier reports; (d) the first-legend exception for a `disabled` fieldset.

## 6. State machines

Two independent flat owners plus the element lifecycle. They never share state; they exchange explicit messages.

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per `ui-checkbox-group` | until garbage collected; not counted |
| group (this family) | `checkbox-group` | one per `attachCheckboxGroup` | attach to destroy |
| field validation | `field` (form family; unchanged apart from CG-02's group mode) | one per attachment (through `attachField`) | attach to destroy or the end of the form's context |

The group owner drives the field owner only through the field's public handle (`refresh()`, `update()`, `commit()`), and the field reads this owner only through `source.value()`, `source.baseline()` and `group.items()`.

### 6.1 Owner `checkbox-group`

States: `resting`, `proposing`, `detached`.

- `resting`: the items equal the accepted value; no request in flight.
- `proposing`: a request is being dispatched. This state exists only inside one synchronous step; every reentrant host call queues behind it, so `OPTIONS` made inside the request handler is processed before `REQUESTED`.
- `detached`: terminal.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated complete snapshot |
| `controlled` | fixed at `START`; `options.value !== undefined` |
| `accepted` | the accepted `string[]` (controlled: the last de-duplicated `options.value`; uncontrolled: the last committed value). Never mutated, replaced |
| `scan` | `{values, checked, defaults, names, carrier}`: item values in tree order, the values of items whose `checked` property is true, the values of items whose `checked` attribute is present, the unique non-empty names, and the carrier item's value or `null`. Read by the adapter at `START`, `OPTIONS` and `REFRESH` |
| `late` | the proposal array of the last controlled proposal that was not accepted synchronously, or `null` |
| `proposal` | `{id, value, item, checked, reason, originalEvent?}` or `null` |
| `nextId` | proposal identity, monotonic |
| `attr`, `form` | `data-ui-validation-behavior` and the form's validation behaviour; with `options.validationBehavior` they decide the effective behaviour, which decides the carrier's native `required` |

Set helpers used by guards (pure): `same(a, b)` set equality; `toggled(accepted, item, checked)` appends or filters; `baseline(options, scan)` is `options.defaultValue ?? scan.defaults`.

Events:

| Event | Sent by |
| --- | --- |
| `START {options, scan, attr, form}` | `attachCheckboxGroup`, once, after the group's listeners exist and before `attachField` |
| `OPTIONS {options, scan}` | `handle.update` |
| `CLICK {event, item}` | the delegated `click` listener, only when the target is an owned item |
| `INPUT {item, checked, event}` | the delegated `input` listener, only when the target is an owned item; `checked` is `item.checked` as the browser left it |
| `REQUESTED {id, cancelled}` | the `request` effect after the host callback returned |
| `RESET {restored, cancelled, event}` | `observeFormReset`, one task after the form's `reset` event; `restored` is the values of the items' `checked` properties after the browser restored them |
| `REFRESH {scan, attr}` | `handle.refresh()` and the base's reconciliation |
| `FORM_CONFIG {behaviour}` | `observeFormValidation` |
| `DESTROY` | `handle.destroy` |

Effects (executed after `commit`, in the order listed per row): `request {proposal}`, `syncNative` (write each item's `checked` only when it differs from `accepted.includes(value)`), `preventClick {event}`, `notifyChange {value, reason}`, `fieldUpdate` (`field.update` with `names`, `validate`, `invalid`, `validationBehavior`, `source`), `fieldRefresh`, `fieldCommit`, `rebindForm`, `release`.

`commit` is the projection. For every accepted step except into `detached` it writes through `life.attr` and `projectTokens`: the owned attributes of 5.3 (item `disabled`, `aria-readonly`, `aria-required`, the carrier's native `required`; surface `aria-disabled`, `role`) and the root tokens `disabled` and `readonly`. Because it runs on every accepted step, a host edit to a controller-owned field is overwritten at the next accepted step.

| State | Event | Guard | Next state | Context change | Effect / cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| any | START | | same | `options`; `controlled`; `scan`; `accepted = dedupe(controlled ? options.value : options.restoredValue ?? options.defaultValue ?? scan.checked)`; `attr`, `form` | `syncNative` | accepted |
| resting | CLICK | `options.readOnly` | resting | | `preventClick(event)` | accepted |
| resting | CLICK | not read-only | resting | | | ignored ("not read-only") |
| proposing | CLICK | | proposing | | | ignored ("request in flight") |
| resting | INPUT | `options.readOnly` or `options.disabled` | resting | | `syncNative` | accepted (restores the items; no request) |
| resting | INPUT | `checked === accepted.includes(item)` | resting | | | ignored ("no change") |
| resting | INPUT | otherwise | proposing | `proposal = {id: nextId + 1, value: toggled(accepted, item, checked), item, checked, reason: 'input', originalEvent}`; `nextId + 1`; `late = null` | `request(proposal)` | accepted |
| proposing | INPUT | | proposing | | | ignored ("request in flight") |
| proposing | REQUESTED | stale `id` | proposing | | | ignored ("stale request result") |
| proposing | REQUESTED | controlled, `same(accepted, proposal.value)` | resting | `proposal = null`, `late = null` | `syncNative` | accepted (accepted synchronously) |
| proposing | REQUESTED | controlled, not same | resting | `proposal = null`, `late = proposal.value` | `syncNative` | accepted (refused, or accepted differently or later; the items show the accepted array) |
| proposing | REQUESTED | uncontrolled, `cancelled` | resting | `proposal = null` | `syncNative` | accepted (reverted) |
| proposing | REQUESTED | uncontrolled, not cancelled | resting | `accepted = proposal.value`, `proposal = null` | `syncNative`, `notifyChange(value, reason)` | accepted |
| any | OPTIONS | `(options.value !== undefined) !== controlled` | same | | | rejected ("control mode cannot change") |
| any | OPTIONS | identical snapshot and identical scan | same | | | ignored ("identical options") |
| proposing | OPTIONS | | proposing | `options`, `scan`; controlled: `accepted = dedupe(options.value)` | `fieldUpdate` | accepted (a host update inside the request handler; resolved by `REQUESTED`) |
| resting | OPTIONS | controlled, `same(options.value, late)` | resting | `options`, `scan`, `accepted`, `late = null` | `syncNative`, `fieldUpdate`, `fieldRefresh`, `fieldCommit` | accepted (late acceptance) |
| resting | OPTIONS | controlled otherwise | resting | `options`, `scan`, `accepted = dedupe(options.value)`, `late = null` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted (external replacement; no request, no commit) |
| resting | OPTIONS | uncontrolled, baseline changed and `same(accepted, oldBaseline)` | resting | `options`, `scan`, `accepted = newBaseline` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted (the unchanged default follows) |
| resting | OPTIONS | uncontrolled otherwise | resting | `options`, `scan` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted |
| resting | REFRESH | controlled | resting | `scan`, `attr` | `syncNative`, `rebindForm`, `fieldUpdate`, `fieldRefresh` | accepted (the DOM never changes membership) |
| resting | REFRESH | uncontrolled | resting | `scan`, `attr`; `accepted` adopts per CG-07: for each item in both the old and new scan, a differing `checked` property replaces the membership; for each new item, checked and not accepted is appended, unchecked and accepted is left (checked by `syncNative`) | `syncNative`, `rebindForm`, `fieldUpdate`, `fieldRefresh` | accepted (silent adoption) |
| proposing | REFRESH | | proposing | `attr` | `fieldRefresh` | accepted |
| resting | RESET | `cancelled` | resting | | | ignored ("reset cancelled") |
| resting | RESET | `same(accepted, baseline(options, restored))` | resting | | `syncNative`, `fieldRefresh` | accepted |
| resting | RESET | uncontrolled, differs | resting | `accepted = baseline` | `notifyChange(baseline, 'reset')`, `syncNative`, `fieldRefresh` | accepted |
| resting | RESET | controlled, differs | proposing | `proposal = {…, value: baseline, reason: 'reset', originalEvent: event}`; `late = null` | `request(proposal)`; the field is refreshed after `REQUESTED` | accepted |
| proposing | RESET | | proposing | | | ignored ("request in flight") |
| any | FORM_CONFIG | behaviour unchanged | same | | | ignored ("unchanged") |
| any | FORM_CONFIG | behaviour changed | same | `form = behaviour` | (the commit rewrites the carrier's `required`) | accepted |
| any | DESTROY | | detached | | `release` | accepted |
| detached | START, OPTIONS, CLICK, INPUT, REQUESTED, RESET, REFRESH, FORM_CONFIG, DESTROY | | detached | | | ignored ("detached"; a late callback that reaches a stopped owner is counted by the ledger) |

Invariants:

1. When `resting` and the last event has been processed: for every owned item `item.checked === accepted.includes(item.value)` (except an uncontrolled script write awaiting `refresh`).
2. A request is raised only from `INPUT` or a controlled `RESET`; `OPTIONS`, `REFRESH`, `CLICK` and `FORM_CONFIG` never raise one. At most one request is in flight.
3. `late` is set only after a controlled proposal that was not accepted synchronously, and cleared by the next proposal or by the `OPTIONS` that consumes it.
4. `accepted` contains no duplicates and is only ever replaced, never mutated; every array handed to a host is a copy.
5. The read-only guard has two authorities that agree: `CLICK` and `INPUT` both consult `options.readOnly` in the machine; neither listener decides by itself.
6. The carrier's native `required` is present only while `options.required`, the accepted array is empty, the effective behaviour is native and the item is the first not-`:disabled` item.

Effect ordering and reentrancy:

- One serial queue per owner. A host callback invoked by `request` or `notifyChange` may call `handle.update(…)`, `handle.focus()`, `handle.refresh()` or `handle.destroy()` synchronously. Those sends are queued while the owner drains and run after the current effect returns; the outermost call drains the queue before it returns.
- `release` runs in this order: destroy the field handle (it clears custom validity and generated IDs), restore the owned attributes conditionally (`life.destroy()`; item `checked` properties are never touched), then `owner.stop()`. Destroy is idempotent.
- Disconnecting an element leaves no document listener behind and raises no request. A host promise that resolves after destroy reaches a stopped owner, is counted and dropped.

### 6.2 Field owner (reused)

`field` is the form family's machine (`contracts/form.md` 6.2). This family supplies `source`, `events: 'native'`, `group` (CG-02) and the settings `validate`, `invalid`, `validationBehavior`, `names`. The form family's rows apply as written: a native `input` event on any owned item is an "edit" (`dirty`, then `touched` on `focusout` leaving the group); the native `change` event is the validation commit.

### 6.3 Lifecycle table

| Situation | Behaviour |
| --- | --- |
| initial attach | (1) validate options; (2) `lifetime(root, 'checkbox-group')`; (3) validate the structure (2.3) and resolve the surface and items; (4) read the `scan`, apply owned writes (5.3), write the accepted value to the items; (5) register the delegated `click` and `input` listeners and the form `reset` observation (5.5 rule 1); (6) send `START`; (7) `attachField(root, {group, source, …})`; a failure destroys the lifetime and rethrows; (8) rewrite `data-ui-root`. No request is raised at attach |
| complete options replacement | `update()` validates synchronously, rescans, then `OPTIONS`. Omitted fields revert to defaults; owned attributes restore; `validate`, `invalid`, `validationBehavior` and callbacks disappear; the field is updated and re-observes |
| `refresh()` | rescans items and parts; `REFRESH`; the field rediscovers label, description and error parts. A replaced surface or a structure that becomes invalid is not a refresh: the element's structure identity changes and the controller reattaches or fails |
| mutation of a watched attribute or subtree | the base schedules `refresh` (watched extras in 3.1; the base adds `id`, `disabled`, `data-ui-part`, `for`, `name`). `aria-*`, `hidden` and the controller's own writes are not observed |
| disconnect | the element lifecycle destroys the handle: owned writes restore (checkedness kept), listeners and the pending reset task release, the field is destroyed. A pending late acceptance is dropped. `preserve()` returns `{restoredValue: handle.value}` for an uncontrolled group (CG-03); the items keep their own checkedness |
| reconnect | a new attachment: new owners and generation; uncontrolled starts from `restoredValue`; controlled writes the options' value. Nothing from the previous attachment (`late`, `proposal`) survives |
| structural reattach | as disconnect plus attach, with `restoredValue` carried (D-051) |
| adoption into another document | `disconnectedCallback`, then `connectedCallback` in the new document; old-document resources are released before new ones are acquired |
| idempotent `destroy()` | a second call has no effect; an old handle cannot mutate a later attachment on the same root |
| `update` with a control-mode switch | rejected (6.1); `TypeError` for a direct handle; the element restores its last accepted snapshot and the assignment throws (D-038) |

### 6.4 Native observations (what is read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| each item's `checked` property | the `INPUT`, `RESET`, `REFRESH` and `START` events | the proposal; whether `syncNative` writes anything; uncontrolled adoption |
| each item's `checked` attribute presence (`defaultChecked`), the form `reset` event and its `defaultPrevented` | scans; the reset observation (next task) | the baseline; reset policy |
| `item.matches(':disabled')`, `item.form`, `item.name` | scans and the field | the carrier, form binding, names, tokens |
| `item.validity`, `validationMessage` on the carrier | the field | validation display |

### 6.5 Resources

One attachment (`checkbox-group`) plus the field's (`form-field`); two delegated listeners on the root (`click`, `input`) plus the field's delegated listeners (`input`, `change`, `focusout`, `invalid`) and the form `reset` listener, all through the lifetime or a child scope; one task while a reset sample is pending (`scope.task`); one machine owner for this family and the form's. No timer, frame, observer, capture or operation is owned. All are released on destroy; the suite's `expectReleased` is the check.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic / native counterpart |
| --- | --- | --- | --- | --- |
| `ui-checkbox-group` | `data-ui-ready="true\|false"` | attached and reconciled, or waiting/failed | element lifecycle machine | none |
| root | `data-ui-root="checkbox-group"` | instance boundary | the lifetime (5.5 rule 4) | none |
| root | `data-ui-state` tokens `disabled`, `readonly` | `disabled`: `options.disabled`, or no item can act (the field's observation when there is no carrier and items exist); `readonly`: `options.readOnly` | this owner and the field | `[aria-disabled]`, `[aria-readonly]` on the items |
| root | tokens `invalid`, `empty`, `dirty`, `touched` | the form family's definitions: `invalid` (the **displayed** validation), `empty` (the accepted array is empty), `dirty` (the accepted value differs by set from the baseline `defaultValue ?? default-checked items`), `touched` (a live edit, even a refused one, then focus leaving the group; reset clears) | the field | `[aria-invalid]` on the surface |
| root | tokens in canonical order from `disabled readonly invalid empty dirty touched` (the `checked`, `mixed`, `selected` tokens are not used: the group has no boolean value, its items are native), merged by `projectTokens` (two contributors: this owner and the field) | | `projectTokens` | |
| group surface | `aria-invalid="true"` | the displayed validation is invalid | the field | the ARIA attribute |
| group surface | `aria-labelledby`, `aria-describedby` | owned relationship tokens merged after host tokens | the field | ARIA |
| group surface | `aria-disabled="true"`, `role="group"` | option `disabled`; the root as surface without a `role` | this owner | ARIA |
| each item | `disabled`, `aria-readonly`, `aria-required`; carrier `required` | the matching option is set (5.3) | options | native / ARIA |
| each item | native `checked` property | `accepted.includes(value)` | this owner | the exposed `checked` state |
| error part | `hidden` | not displaying an error (host mode: or awaiting acknowledgement) | the field | native `hidden` |

Not projected: `data-ui-activity` and `data-ui-result` (the family performs no operation; an invalid value is not an operation error), `selected`, `checked`, `mixed`, `pressed`, `required` (`:required`, `aria-required` say it), `open`, `expanded`, `current`, `stale`, `highlighted`, hover and focus (browser pseudo-classes). No new extension attribute is proposed. Existing CSS aliases: none are required.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform; `hidden` and the other attributes above are semantic. `styleOwnership: []` in the spec.

## 9. Acceptance matrix

Notation. Cases keep a log on `window.__log`: host listeners on the `ui-checkbox-group` push `request:<value joined by ,>:<reason>:<item>:<checked>` and `change:<value joined by ,>:<reason>`; listeners on each item push `click`, `input` and `change` with the item value and `checked`. A host `submit` listener inside the form fixture calls `preventDefault()` and records `[...new FormData(form)]`; it disappears with the fixture.

- **F-GRP** is the compact element fixture of 2.2 (fieldset, legend label, items email/sms/push all `name="channels"`, description, hidden error). **F-FORM** is a `<form>` holding F-GRP, a text input `note=n`, a submit button and a reset button. **F-DIR** is a plain wrapper with the same children attached through `attachCheckboxGroup` in the case. **F-ROOT** is the no-fieldset root-group fixture and **F-MARK** the explicit `data-ui-part="group"` fixture of 2.2.
- Pointer cases use the shared `pointerPress`/`pointerPressAt` helpers (D-047); keyboard is used wherever a requirement is not about the pointer. Touch cases use real `tap()` in a context created with `hasTouch: true`; they are emulation (CG-13).
- The spec uses `componentFile` with `entry: '/build/elements/checkbox-group.js'`, `tags: ['ui-checkbox-group']`, `controlledClock: false` (the family owns no timer; late acceptance uses host deferred promises), `styleOwnership: []`, `verifyReleased: expectReleased`, `contextOptions: { hasTouch: true }`. Direct cases import `/build/behaviours/checkbox-group.js`; the `ui-form` cases (108, 109, 007 server errors) import `/build/elements/form.js` in the page.
- "3" in the projects column means chromium, firefox and webkit. A "Cases" figure above 1 is the number of generated, individually named cases.
- Where the WebKit tab order excludes checkboxes (D-043) sequential-navigation cases use `Alt+Tab` there; they name this in a comment and still assert in every engine.
- Firefox native validation bubbles swallow mouse input until the invalid control blurs (D-043): native-validation cases move on with keyboard input after a blocked submit.

### CHECKBOX-GROUP-001 value selection and FormData

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 001 ×2 | brief 001 | select in different orders, then deselect, two modes | F-FORM; click sms, email, push in that order, then email; uncontrolled, and controlled accepting synchronously | requests carry `[sms]`, `[sms,email]`, `[sms,email,push]`, `[sms,push]`; `value` readout equals each accepted array; items' `checked` match; `FormData` after the last is `[channels,sms],[channels,push]` (DOM order); uncontrolled: one `change` per click; controlled: none | 3 | 2 | `CHECKBOX-GROUP-001 selecting and deselecting in any order keeps DOM, array and FormData in agreement (<mode>)` (generated, 2 cases) |
| 001 | brief 001, CG-06 | DOM order is not identity | uncontrolled; select push then email | `value` is `[push, email]`; `FormData` entries are email then push | 3 | 1 | `CHECKBOX-GROUP-001 the array keeps acceptance order while FormData keeps DOM order` |
| 001 | brief 001 | several names | items email and push `name="a"`, sms `name="b"`; check all | entries `[a,email],[b,sms],[a,push]` | 3 | 1 | `CHECKBOX-GROUP-001 items with different names submit under their own names` |
| 001 | CG-07 | markup defaults | `checked` attribute on sms, no options | `value` is `[sms]` at attach; no request, no change; `empty` token absent | 3 | 1 | `CHECKBOX-GROUP-001 checked attributes are adopted silently at attach` |
| 001 | brief 001 | `defaultValue` wins | `checked` on sms, options `defaultValue: ['email','push']` | items email and push checked, sms unchecked; `FormData` follows | 3 | 1 | `CHECKBOX-GROUP-001 defaultValue overrides checked attributes` |
| 001 | brief 001 | nothing selected | no values, form submitted | `FormData` has no `channels` entry; `value` is `[]`; `empty` token present | 3 | 1 | `CHECKBOX-GROUP-001 an empty group submits nothing` |

### CHECKBOX-GROUP-002 required

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 002 | brief 002 | native, none selected | F-FORM, `required`, native behaviour; submit with the keyboard | submit blocked (no `submit` event), `form.checkValidity()` false, the carrier (email) `validity.valueMissing` true, `validation().isInvalid` true and the error part shows the browser's message; focus on the carrier | 3 | 1 | `CHECKBOX-GROUP-002 a required group with nothing selected blocks submission` |
| 002 ×3 | brief 002 | one selected passes | same; select email, then (separate cases) sms, then push; submit | `form.checkValidity()` true, submission proceeds with exactly one entry, the other two items unchecked and never required | 3 | 3 | `CHECKBOX-GROUP-002 selecting only <item> satisfies required` (generated, 3 cases) |
| 002 | brief 002 | deselect to empty | select then deselect email, submit | blocked again; error displayed after the commit | 3 | 1 | `CHECKBOX-GROUP-002 deselecting the last value makes the group invalid again` |
| 002 | CG-04 | attribute writes | `required`; inspect items; select email; inspect; deselect | empty: native `required` only on the first item, `aria-required="true"` on all three; one value: neither present on any item; back to empty: both again | 3 | 1 | `CHECKBOX-GROUP-002 required is written natively on one item and in ARIA on all while empty` |
| 002 | brief 002, A-8 | aria behaviour | `validation-behavior="aria"`, `required`, submit | no native `required` anywhere, submit not blocked, no error shown, `aria-required` on all items while empty | 3 | 1 | `CHECKBOX-GROUP-002 aria behaviour reports required to assistive technology only` |
| 002 | brief 002 | carrier follows availability | first item `disabled` (host), then enabled | native `required` is on sms while email is disabled and moves back to email when enabled and `refresh()`ed; custom validity never sits on a disabled item | 3 | 1 | `CHECKBOX-GROUP-002 the required carrier is the first enabled item` |
| 002 | brief 002, 004 | all items disabled | `required`, `disabled` option, submit | no item is invalid, submission proceeds, no `required` written, no error | 3 | 1 | `CHECKBOX-GROUP-002 a required group whose items are all disabled does not block` |
| 002 | CG-04, CG-13 | message text | native, none selected | `validation().validationErrors[0]` equals the `validationMessage` of an unchecked required probe checkbox in that engine (non-empty) | 3 | 1 | `CHECKBOX-GROUP-002 the required message is the engine's own` |

### CHECKBOX-GROUP-003 keyboard

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 003 | brief 003 | Tab and Shift+Tab | F-GRP between two sentinels; Tab ×3, then Shift+Tab ×3 | focus visits email, sms, push in order and back (WebKit: `Alt+Tab`, comment); no other stop inside the group; no `input` events | 3 | 1 | `CHECKBOX-GROUP-003 Tab and Shift+Tab visit every enabled item in order` |
| 003 ×2 | brief 003 | Space toggles only the focused item | focus sms; Space; Space; uncontrolled and controlled-accept | each press: one request for sms only (`item: sms`), sms toggles, email and push unchanged | 3 | 2 | `CHECKBOX-GROUP-003 Space toggles only the focused item (<mode>)` (generated, 2 cases) |
| 003 | brief 003, 5.1 | no roving focus | focus email; ArrowDown, ArrowRight, Home, End | focus stays on email, nothing toggles, no request | 3 | 1 | `CHECKBOX-GROUP-003 arrow keys neither move focus nor change the value` |
| 003 | 5.1 | Enter | focus email; Enter (in F-FORM with no submit button) | no request, no `input`, unchecked (native) | 3 | 1 | `CHECKBOX-GROUP-003 Enter does not toggle an item` |
| 003 | brief 003 | disabled item skipped | sms `disabled`; Tab through | focus goes email then push; Space on a focused neighbour never affects sms | 3 | 1 | `CHECKBOX-GROUP-003 a disabled item is skipped by Tab` |
| 003 | 5.1 | read-only item stays a tab stop | `readOnly`; Tab through; Space on sms | all three focusable; Space leaves everything unchanged; no request | 3 | 1 | `CHECKBOX-GROUP-003 a read-only group stays in the tab order` |

### CHECKBOX-GROUP-004 disabled and read-only

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 004 | brief 004, CG-09 | group disabled | F-FORM, value `[email]`, `disabled` option | every item has native `disabled`; none focusable; label press does nothing; `FormData` omits all; surface `aria-disabled="true"`; token `disabled`; `value` is still `[email]`; a required empty-state error does not apply | 3 | 1 | `CHECKBOX-GROUP-004 a disabled group is inert, unsubmitted and keeps its value` |
| 004 | CG-09 | host-disabled item survives | sms host-`disabled`; set group `disabled` true then false | after false: email and push enabled again, sms still disabled and still carries no group write | 3 | 1 | `CHECKBOX-GROUP-004 group disabled never removes an item's own disabled` |
| 004 | brief 004 | one disabled item | `[email, sms]`, sms `disabled` | sms not focusable, not submitted, still in `value`; email toggles normally and its request carries the full array, for example `[sms]` after deselecting email | 3 | 1 | `CHECKBOX-GROUP-004 a disabled item is excluded from FormData but kept in the value` |
| 004 ×2 | brief 004 | group read-only: pointer and Space | `readOnly`, value `[email]`; press the sms label with the pointer; focus sms and press Space | no request, no `input`/`change`, sms stays unchecked, email stays checked; all items focusable; `aria-readonly="true"` on all; token `readonly`; `FormData` still has email | 3 | 2 | `CHECKBOX-GROUP-004 a read-only group cannot be changed by <pointer\|Space>` (generated, 2 cases) |
| 004 | brief 004 | read-only plus disabled item | `readOnly` and sms host-disabled | combined: sms inert and unsubmitted, others read-only; nothing mutates | 3 | 1 | `CHECKBOX-GROUP-004 read-only and a disabled item combine` |
| 004 | brief 004 | script click | `readOnly`; `input.click()` on sms | the click is cancelled, no `input` event, no request | 3 | 1 | `CHECKBOX-GROUP-004 a programmatic click on a read-only item is refused` |
| 004 | brief 004, 5.7(d) | disabled fieldset ancestor | F-FORM inside `<fieldset disabled>`; enable and `refresh()` | not focusable, not submitted, token `disabled` (field observation); after enabling and `refresh()` it works | 3 | 1 | `CHECKBOX-GROUP-004 a disabled ancestor fieldset disables the items` |
| 004 | brief 004 | first-legend exception | the group inside the first `<legend>` of a disabled fieldset | enabled, focusable, activates, submits | 3 | 1 | `CHECKBOX-GROUP-004 the first legend of a disabled fieldset stays enabled` |
| 004 | CG-09 | disabled toggled by attribute | `disabled` attribute on the host added then removed | items disabled then restored; value unchanged; token follows | 3 | 1 | `CHECKBOX-GROUP-004 the disabled attribute toggles the group` |

### CHECKBOX-GROUP-005 dynamic items

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 005 ×2 | brief 005, CG-07 | remove and reinsert a selected item | value `[email, sms]`; remove sms, `refresh()`; read; reinsert, `refresh()`; uncontrolled and controlled | after removal: `value` still `[email, sms]`, no request, `FormData` only email; after reinsert: sms checked again, `FormData` has both | 3 | 2 | `CHECKBOX-GROUP-005 a removed selected item keeps its value and returns checked (<mode>)` (generated, 2 cases) |
| 005 | brief 005 | remove and insert unselected items | value `[email]`; remove push; insert `fax` | no request or change; `value` unchanged; the new item is unchecked and operable | 3 | 1 | `CHECKBOX-GROUP-005 inserting and removing unselected items changes no value` |
| 005 | CG-07 | new checked item, uncontrolled | insert `fax` with `checked`; `refresh()` | adopted silently: `value` gains `fax`; no request, no `change` | 3 | 1 | `CHECKBOX-GROUP-005 a newly inserted checked item is adopted silently when uncontrolled` |
| 005 | CG-07 | new checked item, controlled | controlled `[email]`; insert `fax` with `checked`; `refresh()` | forced unchecked; `value` unchanged | 3 | 1 | `CHECKBOX-GROUP-005 a controlled group overrides a newly inserted item's checkedness` |
| 005 | brief 005 | controlled value absent from markup | controlled `['email','fax']` (no fax item) | `value` keeps `fax`; `FormData` only email; the next request still carries `fax`; inserting a `fax` item shows it checked | 3 | 1 | `CHECKBOX-GROUP-005 a controlled value without a matching item is preserved` |
| 005 | brief 005, 101 | duplicate item inserted | insert a second `sms`; then remove it | reported (consumed), `data-ui-ready="false"`; after removal ready again and the value unchanged | 3 | 1 | `CHECKBOX-GROUP-005 a duplicate item value is reported and recovers` |
| 005 | brief 005 | reorder | uncontrolled `[sms]`; reverse the three items; `refresh()` | sms still checked wherever it is; no request | 3 | 1 | `CHECKBOX-GROUP-005 reordering items keeps checkedness by value` |
| 005 | brief 005 | focus after removal | focus sms; remove it | no error; the group still operable by Tab and Space; focus is wherever the browser leaves it (asserted not to be a removed node) | 3 | 1 | `CHECKBOX-GROUP-005 removing the focused item leaves the group usable` |
| 005 | brief 005 | empty then refilled | remove all items; insert two | `value` retained, required carrier none while empty, no throw; after insert items reflect the value | 3 | 1 | `CHECKBOX-GROUP-005 a group may lose and regain all its items` |

### CHECKBOX-GROUP-006 labelling, descriptions and errors

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 006 | brief 006 | group and item descriptions coexist | F-GRP; an item with its own `aria-describedby` to a host description | ARIA snapshot: group named "Channels" with the group description; the item's own description remains its description; item names unchanged; the surface `aria-describedby` has the group description id | 3 | 1 | `CHECKBOX-GROUP-006 group and item descriptions coexist` |
| 006 | brief 006, CG-10 | invalid message (native submit) | `required`, submit blocked | error shown, surface `aria-invalid="true"` and `aria-describedby` includes the error id; no item has `aria-invalid`; item accessible names unchanged; item `aria-describedby` untouched | 3 | 1 | `CHECKBOX-GROUP-006 an invalid group message does not change item names` |
| 006 | brief 006 | invalid message (aria live) | `validation-behavior="aria"`, `validate` rejecting `[sms]` | after selecting sms the error appears at once (no blur); cleared when email is added | 3 | 1 | `CHECKBOX-GROUP-006 aria validation reports live and clears` |
| 006 | 5.1 | host tokens preserved | surface `aria-describedby="host-note"` | host token preserved, owned tokens appended after it, removed on clear | 3 | 1 | `CHECKBOX-GROUP-006 host aria-describedby tokens survive` |
| 006 ×3 | CG-11 | surface variants | F-GRP, F-ROOT, F-MARK | role `group` named by the label in each (fieldset native; root writes `role="group"`; marker keeps host role); ARIA snapshot shows one group, not two | 3 | 3 | `CHECKBOX-GROUP-006 the <fieldset\|root\|marked> surface is the group` (generated, 3 cases) |
| 006 | brief 006 | cleared error | valid again | error part `hidden`, its text empty, `aria-describedby` loses the error id | 3 | 1 | `CHECKBOX-GROUP-006 a cleared error hides its part` |
| 006 | 5.1 | external naming | no label part; `aria-label` on the surface | accessible name from the host attribute; no `aria-labelledby` written | 3 | 1 | `CHECKBOX-GROUP-006 a host aria-label names the group` |

### CHECKBOX-GROUP-007 reset

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 007 | brief 007 | uncontrolled after changes | F-FORM, `checked` on email; select sms; click the reset button | items restored to `[email]`; `ui-value-change` once with `reason: 'reset'`; `dirty` and `touched` cleared; no request | 3 | 1 | `CHECKBOX-GROUP-007 reset restores the markup defaults and notifies once` |
| 007 | CG-08 | `defaultValue` baseline | `defaultValue: ['push']` with `checked` on email; select sms; reset | accepted `[push]`; email unchecked despite its attribute; one change | 3 | 1 | `CHECKBOX-GROUP-007 reset restores defaultValue rather than the attributes` |
| 007 | brief 007 | server errors cleared | `ui-form` with `validationErrors` for `channels`; reset | displayed error and the server entry cleared, the group valid | 3 | 1 | `CHECKBOX-GROUP-007 reset clears server errors` |
| 007 | brief 007 | validation error cleared | native-mode required error shown; reset | error hidden, `invalid` and `touched` cleared, value back to the baseline | 3 | 1 | `CHECKBOX-GROUP-007 reset clears a validation error` |
| 007 | brief 007 | controlled refusal | controlled `[email]`; select sms (host accepts); reset; the host refuses | one request `reason: 'reset'` whose value is the baseline (`[email]`); the items stay at the accepted array `[email, sms]`; no change event | 3 | 1 | `CHECKBOX-GROUP-007 a refused controlled reset leaves the accepted value` |
| 007 | brief 007 | controlled acceptance (sync) | same; the host accepts inside the handler | items follow the baseline; no `ui-value-change` | 3 | 1 | `CHECKBOX-GROUP-007 an accepted controlled reset applies the baseline` |
| 007 | brief 007 | controlled acceptance (late) | the host accepts after a deferred promise | items revert at once, then follow when the update arrives; one validation commit | 3 | 1 | `CHECKBOX-GROUP-007 a late accepted controlled reset applies once` |
| 007 | 6.1 | reset cancelled | a `reset` listener calls `preventDefault()` | nothing restored, no request, no change | 3 | 1 | `CHECKBOX-GROUP-007 a cancelled reset does nothing` |
| 007 | 6.1 | already at baseline | reset with no change made | no request, no change event | 3 | 1 | `CHECKBOX-GROUP-007 a reset at the baseline raises nothing` |

### CHECKBOX-GROUP-008 initialisation, names and upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 008 ×3 | brief 008 | complete markup by `innerHTML` | F-GRP, F-ROOT, F-MARK, no stylesheet | `data-ui-ready="true"`; ARIA snapshot: a group with its name, three checkboxes with names; owned attributes exactly those of 5.1; no `aria-checked`; no style attribute written | 3 | 3 | `CHECKBOX-GROUP-008 <fieldset\|root\|marked> markup initialises with names and state` (generated, 3 cases) |
| 008 | brief 008 | property before upgrade | a reserved unregistered tag with `options = {value: ['sms'], disabled: true}` assigned, then the production class registered on it | recovered: sms checked, items disabled, `value` `['sms']` | 3 | 1 | `CHECKBOX-GROUP-008 options assigned before upgrade are recovered` |
| 008 ×4 | brief 008 | declarative attributes | each of `disabled`, `readonly`, `required`, `validation-behavior="aria"` | the matching owned writes and token appear; removal reverts them | 3 | 4 | `CHECKBOX-GROUP-008 the <attribute> attribute maps to its option` (generated, 4 cases) |
| 008 | 2.3 | no items yet | an empty group, then items inserted | ready true with `[]`; after insert and refresh items operable | 3 | 1 | `CHECKBOX-GROUP-008 an empty group is ready and accepts items later` |

### CHECKBOX-GROUP-009 options replacement and refresh

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 009 | brief 009 | complete snapshot | options with `disabled`, `readOnly`, `required`, `validate`; replace with `{}` | items' `disabled`, `aria-readonly`, `aria-required`, the carrier `required`, the validator and the callbacks are gone; host attributes remain | 3 | 1 | `CHECKBOX-GROUP-009 replacing the options reverts every omitted field` |
| 009 | brief 009 | stale validator | validator A then B; interact | only B is called after the replacement | 3 | 1 | `CHECKBOX-GROUP-009 a replaced validator is never called again` |
| 009 | brief 009 | replace child parts | replace the legend, description and error parts; `refresh()` | relations point at the new parts; the old parts lose generated ids and tokens | 3 | 1 | `CHECKBOX-GROUP-009 replacing label, description and error parts is reconciled` |
| 009 | brief 009 | nested boundary | a nested `ui-checkbox-group` and a standalone `ui-checkbox` inside the outer group | their inputs are not outer items; outer `disabled` leaves them untouched | 3 | 1 | `CHECKBOX-GROUP-009 nested components are excluded from the outer group` |
| 009 | brief 009 | single request | update options, then one click | exactly one request and no request from the update | 3 | 1 | `CHECKBOX-GROUP-009 an options update raises no request and a click raises one` |
| 009 | 2.3 | surface replacement | replace the fieldset with a new one; uncontrolled value `[sms]` | structural reattach; `value` still `[sms]` (CG-03); ready true | 3 | 1 | `CHECKBOX-GROUP-009 replacing the surface reattaches and keeps the value` |

### CHECKBOX-GROUP-010 controlled channel

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 010 | brief 010 | reject | controlled `[email]`; click sms; the host does not update | one request `[email,sms]`; items revert at once; `value`, `FormData` unchanged; no `ui-value-change` | 3 | 1 | `CHECKBOX-GROUP-010 a rejected request leaves DOM, value and FormData unchanged` |
| 010 | brief 010 | accept synchronously | click push; the handler assigns the proposed array | items show it, `value` and `FormData` agree; no change event | 3 | 1 | `CHECKBOX-GROUP-010 a synchronously accepted request applies` |
| 010 | brief 010 | accept differently | click sms; the handler assigns `[push]` | items show only push; `value` `[push]` | 3 | 1 | `CHECKBOX-GROUP-010 the host may accept a different array` |
| 010 | brief 010 | external replacement | `update` with `[email, push]` | items follow; no request, no event; tokens (`dirty`, `empty`) follow | 3 | 1 | `CHECKBOX-GROUP-010 an external replacement emits no request` |
| 010 | brief 010 | empty controlled value | `value: []` then `[email]` | `[]` is controlled (a click requests, does not commit); items reflect each | 3 | 1 | `CHECKBOX-GROUP-010 an empty array is a controlled value` |
| 010 | brief 010, 6.1 | mode switch refused | `update` from controlled to uncontrolled and back | `TypeError` for the handle; the element's setter throws and the last snapshot stays | 3 | 1 | `CHECKBOX-GROUP-010 the control mode cannot change` |

### CHECKBOX-GROUP-011 lifecycle and races

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 011 | brief 011 | late acceptance after removal | controlled click refused; remove the element; resolve the host promise; update the old element | nothing reaches a replacement group with the same item values; no error | 3 | 1 | `CHECKBOX-GROUP-011 a late acceptance after removal does nothing` |
| 011 | brief 011, CG-03 | reconnect uncontrolled | `defaultValue: [email]`; select sms; remove and re-append the same element | `value` `[email, sms]` (not reset to the default); one request per later click | 3 | 1 | `CHECKBOX-GROUP-011 an uncontrolled value survives reconnect` |
| 011 | brief 011 | reconnect controlled | controlled value; remove, change options, re-append | the options' value is written to the items | 3 | 1 | `CHECKBOX-GROUP-011 a controlled value is reapplied on reconnect` |
| 011 | brief 011 | stale target | replace the fixture; click the old, detached item through a held reference | no request, no change reaches the new group | 3 | 1 | `CHECKBOX-GROUP-011 an old item reference cannot affect a new instance` |
| 011 | brief 011 | pending reset | click reset, remove the element in the same task | no late request or change after removal | 3 | 1 | `CHECKBOX-GROUP-011 a pending reset sample is dropped on removal` |
| 011 | 6.1 | destroy in a handler (direct) | the request callback calls `handle.destroy()` | no throw, one request, later clicks do nothing, a second `destroy()` is harmless | 3 | 1 | `CHECKBOX-GROUP-011 destroying inside a request handler is safe` |
| 011 | 6.1 | update in a handler | controlled; the handler calls `update` accepting a different array | the update applies, `REQUESTED` resolves after it, no duplicate request | 3 | 1 | `CHECKBOX-GROUP-011 an update inside a request handler is queued` |
| 011 | brief 011 | stale handle | destroy a direct handle, attach a new one to the same root, call the old handle | the old `update`, `refresh`, `focus` and `destroy` are no-ops that do not affect the new attachment | 3 | 1 | `CHECKBOX-GROUP-011 an old handle cannot mutate a replacement attachment` |
| 011 | shared 6 | adoption | move the element into an iframe document | old-document listeners released, works in the new document | 3 | 1 | `CHECKBOX-GROUP-011 adoption into another document rebinds` |

### CHECKBOX-GROUP-012 independence and ownership

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 012 | brief 012 | two groups | two groups with identical item values in one form; act in one | the other's value, events, tokens and ids are unaffected; each contributes its own `FormData` entries | 3 | 1 | `CHECKBOX-GROUP-012 two simultaneous groups are independent` |
| 012 | brief 012 | nested composition | an outer group whose label region contains an inner group | each has its own value and events; the outer sees the inner's bubbled events only with a different `target`; the inner's items are not the outer's | 3 | 1 | `CHECKBOX-GROUP-012 a nested group keeps its own value and focus` |
| 012 | brief 012 | standalone checkbox inside | a `ui-checkbox` inside the outer group | not an item; its value and requests are its own; outer `disabled` does not disable it | 3 | 1 | `CHECKBOX-GROUP-012 a ui-checkbox inside the group is not an item` |
| 012 ×3 | brief 012 | later host writes survive destroy | after attach the host changes `aria-readonly` on an item, `role` on the surface, and `disabled` on an item; destroy | each later host value survives; only attributes still equal to the last write are restored | 3 | 3 | `CHECKBOX-GROUP-012 destroy keeps a later host change to <aria-readonly\|role\|disabled>` (generated, 3 cases) |
| 012 | brief 012 | originals restored | host-authored `disabled` item and `role` on the surface at attach; options set and cleared; destroy | originals unchanged | 3 | 1 | `CHECKBOX-GROUP-012 destroy restores original attributes and never changes checkedness` |
| 012 | brief 012 | shared names across groups | two groups in one form share the item name | `FormData` contains the entries of both in tree order | 3 | 1 | `CHECKBOX-GROUP-012 groups sharing a name each contribute their entries` |

### CHECKBOX-GROUP-013 repeatability

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 013 | brief 013 | sequence twice | a representative sequence (select, reset, required submit, dynamic insert, destroy) run twice on the page | leak and reset assertions return to the recorded baseline each time | 3 | 1 | `CHECKBOX-GROUP-013 the sequence is repeatable on one page` |
| 013 | brief 013 | alternative order | the same cases in reverse order | same baseline | 3 | 1 | `CHECKBOX-GROUP-013 the reversed order leaves the same baseline` |
| 013 | brief 013 | baseline identity | after each innerHTML replacement | `expectReleased` and harness invariants pass with the requirement ID in the failure | 3 | 1 | `CHECKBOX-GROUP-013 each replacement returns to the detached baseline` |

### New requirements (101 onward)

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 101 | 2.3 | zero items | `ui-checkbox-group` with only a label | ready, `value` `[]`, no error | 3 | 1 | `CHECKBOX-GROUP-101 a group without items is valid` |
| 101 | 2.3 | item without value | `<input data-ui-part="item" type="checkbox">` | reported (consumed with `suite.consumeBrowserErrors`), unready; fixing it attaches | 3 | 1 | `CHECKBOX-GROUP-101 an item without a value is reported and recoverable` |
| 101 | 2.3 | empty value | `value=""` | reported, unready | 3 | 1 | `CHECKBOX-GROUP-101 an empty item value is reported` |
| 101 | brief 005 | duplicate values | two items with `value="sms"` at attach | reported with the value named; unready; fixing attaches | 3 | 1 | `CHECKBOX-GROUP-101 duplicate item values are reported` |
| 101 ×3 | 2.3 | item is not a checkbox | `radio`, `text`, and a `<div data-ui-part="item">` | reported with the type or tag named; unready | 3 | 3 | `CHECKBOX-GROUP-101 a <radio\|text\|div> item is reported` (generated, 3 cases) |
| 101 | CG-11 | ambiguous surface | two owned fieldsets and no marker; and two `group` parts | reported; unready; adding one marker fixes the first | 3 | 1 | `CHECKBOX-GROUP-101 an ambiguous group surface is reported` |
| 101 ×3 | 2.3 | duplicate optional parts | two `label`, two `description`, two `error` parts | reported, unready; fixing attaches | 3 | 3 | `CHECKBOX-GROUP-101 duplicate <label\|description\|error> parts are reported` (generated, 3 cases) |
| 101 | 2.3 | structure becomes invalid | after attach, change an item's `type` to `text`, then back | fails and is reported; back reattaches and the uncontrolled value survives | 3 | 1 | `CHECKBOX-GROUP-101 switching an item type fails and recovers` |
| 101 | 2.3 | nested roots | items only inside a nested group | counted as zero items for the outer group | 3 | 1 | `CHECKBOX-GROUP-101 items inside nested roots are not owned` |
| 101 ×2 | shared 5 | direct attachment errors | `attachCheckboxGroup` on a disconnected root and twice on one root | throws both times | 3 | 2 | `CHECKBOX-GROUP-101 direct attachment <disconnected\|twice> throws` (generated, 2 cases) |
| 101 | CG-12 | field wrapper conflict | a group inside `[data-ui-part="field"]` within `ui-form` | `ui-form` reports the wrapper (consumed); the group still works; recorded limit, not a defect | 3 | 1 | `CHECKBOX-GROUP-101 a field wrapper around a group is reported by ui-form` |
| 102 ×13 | 3.1 | invalid option values | `value: 'a'`, `value: null`, `value: ['a', 1]`, `defaultValue: 'a'`, `defaultValue: [1]`, `restoredValue: 'a'`, `disabled: 'no'`, `readOnly: 1`, `required: 'x'`, `invalid: 'y'`, `validate: true`, `validationBehavior: 'x'`, `onValueRequest: 1` to `attachCheckboxGroup` and `update` | `TypeError` before anything changes (state, DOM and handle unchanged) | 3 | 13 | `CHECKBOX-GROUP-102 option <name> with a bad type throws TypeError` (generated, 13 cases) |
| 102 | D-038 | element refusal | `.options = {value: 'sms'}` on a ready element | the setter throws; the last accepted snapshot stays; still ready | 3 | 1 | `CHECKBOX-GROUP-102 a refused element snapshot is rolled back` |
| 103 | shared 5 | direct parity | the same interaction through `attachCheckboxGroup` callbacks and through the element | callbacks receive the details the events carry; no DOM `ui-*` event from a direct attachment | 3 | 1 | `CHECKBOX-GROUP-103 direct callbacks match the element events` |
| 103 | 3.3 | direct refusal | `onValueRequest` returns `false` (uncontrolled); and a throwing callback | returned `false` reverts; a throw is reported and never counts as a refusal | 3 | 1 | `CHECKBOX-GROUP-103 a returned false refuses and a throw does not` |
| 103 | 3.2 | handle shape | `value`, `items`, `validation()`, `focus()`, `destroy()` on a direct handle and `value`/`items` on the element (empty while detached) | values and identities as documented; arrays are fresh copies; mutating one changes nothing | 3 | 1 | `CHECKBOX-GROUP-103 the handle exposes value, items, validation and focus` |
| 103 | 3.2 | complete snapshot | `update` with fewer fields | omitted fields revert; callbacks of the previous snapshot are gone | 3 | 1 | `CHECKBOX-GROUP-103 update replaces the complete snapshot` |
| 104 ×12 | brief 001, 3.3 | six paths, two modes | F-GRP; pointer on an item, pointer on its label, Space, `input.click()`, `label.click()`, touch `tap()` on the label; uncontrolled and controlled (accepts synchronously) | native `input` and `change` counts 1 each; exactly one request `{value, reason: 'input', item, checked: true, originalEvent.type: 'input'}`; uncontrolled: one `change`; the event bubbles, is composed and cancelable; a second activation gives `checked: false` | 3 | 12 | `CHECKBOX-GROUP-104 <path> produces one request (<mode>)` (generated, 12 cases) |
| 104 ×3 | brief 001 | uncontrolled refusal | `preventDefault()`; paths: pointer on the label, Space, `input.click()` | items revert, no `ui-value-change`, `FormData` unchanged, one request | 3 | 3 | `CHECKBOX-GROUP-104 cancelling the request reverts an uncontrolled <path>` (generated, 3 cases) |
| 104 | 3.3 | event order | log request, change, native `input`, native `change` on the host and an ancestor | order: `request`, `value-change`, `input`, `change` | 3 | 1 | `CHECKBOX-GROUP-104 events arrive in the documented order` |
| 104 | 3.3 | bubbling through nested groups | an inner group's click | the outer host sees the inner request with `target` equal to the inner element; the outer's own value does not change | 3 | 1 | `CHECKBOX-GROUP-104 an outer listener can tell an inner group's events by target` |
| 105 | CG-06 | append order | uncontrolled; select push, email, sms; deselect email | requests `[push]`, `[push,email]`, `[push,email,sms]`, `[push,sms]` | 3 | 1 | `CHECKBOX-GROUP-105 selection appends and deselection filters` |
| 105 | CG-06 | de-duplication | controlled `['email','email','sms']` | `value` is `[email, sms]`; one entry each in `FormData` | 3 | 1 | `CHECKBOX-GROUP-105 a controlled array is de-duplicated` |
| 105 | CG-06 | set equality | controlled `[email, sms]`, then `update` with `[sms, email]` | no request, no event; `dirty` unchanged; items unchanged | 3 | 1 | `CHECKBOX-GROUP-105 reordering a controlled array changes nothing observable` |
| 105 | CG-06 | copies | mutate `request.detail.value`, `group.value` and the array passed in options | the accepted value is unaffected | 3 | 1 | `CHECKBOX-GROUP-105 arrays handed out and in are copies` |
| 105 | CG-05 | absent values kept in requests | controlled `[email, fax]`; click sms | request value `[email, fax, sms]` | 3 | 1 | `CHECKBOX-GROUP-105 a request carries values that have no item` |
| 106 | 7 | token set and order | combinations of disabled, readonly, empty, dirty, touched, invalid | tokens in canonical order `disabled readonly invalid empty dirty touched`; none of `checked`, `mixed`, `selected`, `pressed`, `required` | 3 | 1 | `CHECKBOX-GROUP-106 state tokens appear in canonical order on the root` |
| 106 | 7 | accepted, not native | controlled refusal observed from a host listener during the request | the tokens and `empty` follow the accepted value, never the transient native state | 3 | 1 | `CHECKBOX-GROUP-106 tokens follow the accepted value` |
| 106 | 7 | surface attributes | F-ROOT with and without a host `role`; `disabled` on and off | `role="group"` written only without a host role; `aria-disabled="true"` only while disabled; both restored | 3 | 1 | `CHECKBOX-GROUP-106 role and aria-disabled are written and restored` |
| 106 | 5.3 | item attributes | `readOnly` and `required` toggled, items inserted while on | `aria-readonly`, `aria-required` on every item including inserted ones after `refresh()`; removed when off | 3 | 1 | `CHECKBOX-GROUP-106 item ARIA attributes follow the options` |
| 106 | 7 | nothing else projected | any state | no `aria-checked`, no `data-ui-activity`, no `data-ui-result`, no inline style | 3 | 1 | `CHECKBOX-GROUP-106 nothing outside the declared projections is written` |
| 107 | 7 | dirty | uncontrolled with `checked` on email; select sms; deselect sms | `dirty` present while the set differs from the baseline, regardless of order, gone when equal | 3 | 1 | `CHECKBOX-GROUP-107 dirty compares sets with the baseline` |
| 107 | 5.5 | touched | edit then move focus from item to item; then leave the group | `touched` absent while focus moves within the group; set when focus leaves after an edit; a refused edit counts; reset clears | 3 | 1 | `CHECKBOX-GROUP-107 touched is set when focus leaves the group after an edit` |
| 107 | 7 | empty | none selected, then one | `empty` token present then absent | 3 | 1 | `CHECKBOX-GROUP-107 empty means no accepted value` |
| 108 | 2.4 | server errors by name | `ui-form` with `validationErrors: {channels: 'Pick another'}`; items share `channels` | error shown on the group (surface `aria-invalid`, error part text); a selection change clears it | 3 | 1 | `CHECKBOX-GROUP-108 server errors reach the group by item name` |
| 108 | 2.4 | two names | items under `a` and `b`; error for `b` | shown; a change clears both names' entries | 3 | 1 | `CHECKBOX-GROUP-108 an error for any item name is shown` |
| 108 ×2 | 3.4 | behaviour inheritance | `ui-form validation-behavior="aria"` and `"native"` | `required` is written natively on the carrier only in native; the field override beats the form | 3 | 2 | `CHECKBOX-GROUP-108 the form's <aria\|native> behaviour is followed` (generated, 2 cases) |
| 108 | 2.4 | first invalid focus | two invalid fields in a native form; submit | the group's carrier receives focus when it is the first invalid control | 3 | 1 | `CHECKBOX-GROUP-108 native submit focuses the carrier of an invalid group` |
| 108 | 4.1 | external association | items with `form="f"` outside the form element | `FormData` includes them; the form's server errors reach the group | 3 | 1 | `CHECKBOX-GROUP-108 items associated by form attribute join that form` |
| 109 | A-3 of form | host-content error view | `data-ui-content="host"` on the error part | a `ui-view-change` descriptor with the group's names; `refresh({viewRevision})` acknowledges; the host-rendered text displays | 3 | 1 | `CHECKBOX-GROUP-109 host-rendered errors use the view protocol` |
| 110 | CG-08, 6.1 | late acceptance commits | native-mode `required` error showing; controlled; the host accepts a refused selection later | one validation commit; the error clears when the accepted array satisfies required | 3 | 1 | `CHECKBOX-GROUP-110 a late acceptance commits validation once` |
| 110 | 6.1 | update never commits | server error shown; `update` with a different value | the server error and display stay until an edit; no commit | 3 | 1 | `CHECKBOX-GROUP-110 an options update does not clear server errors` |
| 111 | CG-07 | uncontrolled adoption | script sets `sms.checked = true`; `refresh()` | `value` gains `sms`; no request, no change; tokens follow | 3 | 1 | `CHECKBOX-GROUP-111 a script assignment is adopted by refresh when uncontrolled` |
| 111 | CG-07 | controlled overwrite | same assignment in controlled mode | overwritten at the next reconcile; value unchanged | 3 | 1 | `CHECKBOX-GROUP-111 a script assignment is overwritten when controlled` |
| 112 | CG-02 | carrier moves on disable | first item becomes disabled in a native, invalid group | custom validity is on the next enabled item; the old carrier is valid; submit focuses the new carrier | 3 | 1 | `CHECKBOX-GROUP-112 validity moves to the next enabled item` |
| 112 | CG-02 | carrier removed | remove the carrier item | validity moves; no error | 3 | 1 | `CHECKBOX-GROUP-112 removing the carrier hands validity on` |
| 112 | 4.1 | native custom validation | `validate` returns a message for `[sms]`; native mode | submit blocked, carrier `validationMessage` is the message, `customError` true in `validationDetails` | 3 | 1 | `CHECKBOX-GROUP-112 a native validate failure blocks submission` |
| 112 | 4.1 | validate input | a refused controlled proposal | `validate` is never called with the refused array (log of its arguments), only with copies of accepted arrays | 3 | 1 | `CHECKBOX-GROUP-112 validate sees only accepted values` |
| 112 ×2 | 4.1 | controlled invalid | `invalid: true` and `invalid: false` with a failing `validate` | `true`: invalid without a message; `false`: suppresses the validator's result; neither writes activity or result | 3 | 2 | `CHECKBOX-GROUP-112 invalid <true\|false> overrides validation` (generated, 2 cases) |
| 113 | 5.1 | focus command | `group.focus()` and `handle.focus()` | the first enabled item has focus; with every item disabled nothing happens and nothing throws | 3 | 1 | `CHECKBOX-GROUP-113 focus() focuses the first enabled item` |
| 113 | 4.2 | native focus attributes | `autofocus` and `tabindex="-1"` on an item | untouched by the group; sequential navigation skips the tabindex item; pointer still focuses it (Chromium, Firefox) | 3 | 1 | `CHECKBOX-GROUP-113 autofocus and tabindex stay host-owned` |
| 113 | SD-9, D-017 | pointer focus per engine | real press on an item and on its label | Chromium and Firefox: the item is the active element; WebKit: it is not; each engine asserts its own result | 3 | 1 | `CHECKBOX-GROUP-113 pointer focus follows the engine (recorded difference)` |
| 113 | SD-9 | focus events | focus and blur an item | native `focusin` and `focusout` reach the host with `relatedTarget`; none are synthesised | 3 | 1 | `CHECKBOX-GROUP-113 focus events reach the host` |

### Counts

Computed from the matrix above (one row per line, "Cases" column summed):

| Requirement | Cases |
| --- | --- |
| 001 | 7 |
| 002 | 10 |
| 003 | 7 |
| 004 | 10 |
| 005 | 10 |
| 006 | 9 |
| 007 | 9 |
| 008 | 9 |
| 009 | 6 |
| 010 | 6 |
| 011 | 9 |
| 012 | 8 |
| 013 | 3 |
| 101 | 16 |
| 102 | 14 |
| 103 | 4 |
| 104 | 17 |
| 105 | 5 |
| 106 | 5 |
| 107 | 3 |
| 108 | 6 |
| 109 | 1 |
| 110 | 2 |
| 111 | 2 |
| 112 | 6 |
| 113 | 4 |
| **Total** | **188** |


Machine coverage supplements, never replaces, the observable cases: every row of 6.1 is reachable by a public path (options, native events, form reset, host callbacks, dynamic items) in the cases above.

## 10. Assignment boundary

- Allowed paths: `packages/design-system/src/behaviours/checkbox-group/`, `packages/design-system/src/elements/checkbox-group.ts`, `packages/design-system/tests/browser/checkbox-group.spec.js`, `packages/design-system/docs/components/checkbox-group.md`, `packages/design-system/docs/implementation/contracts/checkbox-group.md`, `packages/design-system/docs/implementation/reports/checkbox-group.json`.
- Forbidden shared paths: as listed in `assignments-checkbox-group.json` (`internal/`, `elements/base.ts`, `tests/browser/support/`, package and config files, `src/index.ts`, other files under `docs/implementation/`). **CG-02 asks for a change to `src/behaviours/form/` (field.ts, types.ts, index.ts), which is outside this assignment's paths and is therefore the orchestrator's.**
- One browser test file: `tests/browser/checkbox-group.spec.js`, with the `componentFile` options in section 9. Browser projects: `chromium`, `firefox`, `webkit`.
- Commands (from the worktree, after the `node_modules` symlink): from `packages/design-system`, `npm run build:browser`, then `KEEL_TEST_PORT=43205 KEEL_TEST_OUTPUT=test-results/checkbox-group npx playwright test -c playwright.config.js tests/browser/checkbox-group.spec.js --workers=1 --project=chromium`, then the same without `--project`, plus `npx tsc -p tsconfig.json --noEmit` and `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/checkbox-group src/elements/checkbox-group.ts tests/browser/checkbox-group.spec.js`.
- Documentation output: `packages/design-system/docs/components/checkbox-group.md` (the public contract in prose with the markup examples of 2.2) and the worker report JSON.
- Blocked dependencies: **CG-02** (the field's group mode). Everything else needs only an orchestrator answer to CG-01 to CG-13; none of the others changes a shared file.

## 11. Differences, proposals and issues

### 11.1 Source differences

Nothing below is approved. Authority for every row is "pending orchestrator".

| ID | Source behaviour | Keel behaviour | Reason | Affected requirements |
| --- | --- | --- | --- | --- |
| SD-1 | the group renders a `div` and its children are React `Checkbox` components that read the group's state through context | one root `ui-checkbox-group`; items are native inputs owned by the group (CG-01); the surface is a fieldset, a marked element or the root (CG-11) | native-first and shared rule 3; nested `ui-*` elements are excluded from part queries | 008, 101 |
| SD-2 | each item can override the group (`isDisabled`, `isReadOnly`, `isRequired`, `validate`, `validationBehavior`, `isInvalid`) and its validation is merged into the group's (`setInvalid`); items also have `pressed`, `hovered`, `indeterminate` | an item's own native `disabled` is respected; there are no other per-item overrides, no per-item validation and no `pressed`/`mixed` projection. Group validation covers the value array only | the host owns bare inputs; a second validation channel per item would need the checkbox family's `grouped` machinery (CG-01) | 004, 112 |
| SD-3 | `name` and `form` are group props applied to every item | native `name`/`form` on each item, never written | no second writer (as checkbox CK-10) | 001, 108 |
| SD-4 | each item's `aria-describedby` also lists the group's description and (when invalid) error | the group's description and error are referenced from the group surface only; item `aria-describedby` stays host-owned (CG-10) | one writer per field; no repeated announcements | 006 |
| SD-5 | `onChange(string[])` is both the request and the notification | request (`ui-value-request`) and, uncontrolled only, `ui-value-change`; request detail also carries `item` and `checked` | shared request/acceptance protocol (D-044) | 104, 010 |
| SD-6 | `isRequired` flows to every item as `isRequired` and becomes false once one value exists; in native behaviour every item is natively `required` while empty | native `required` only on the carrier while empty, `aria-required` on every item while empty (CG-04); no `required` token | one item carries native validity; the audit's token list has no `required` | 002, 106 |
| SD-7 | `CheckboxGroupState` exposes `setValue`, `addValue`, `removeValue`, `toggleValue`, `isSelected`, `defaultValue` to render props | no programmatic setters: a controlled `value` or an uncontrolled script assignment plus `refresh()` (CG-07); `isSelected` is `value.includes`; no `defaultValue` readout | React render-prop plumbing; the host owns its own default | 111 |
| SD-8 | selection is React state; items are rendered from it | an accepted value without a matching item is kept; item checkedness is made to follow it, and in uncontrolled mode silent adoption of host-assigned checkedness is added (CG-07) | the DOM is host-owned and may change independently of the state | 005, 111 |
| SD-9 | `onFocus`, `onBlur`, `onFocusChange` use `useFocusWithin` | native `focusin`/`focusout`; no aggregate focus-within flag | no wrapper listener adds value over native events and `:focus-within` | 113 |
| SD-10 | a controlled reset requests the first controlled `value` (`useFormReset` default) | controlled reset requests the baseline (`defaultValue`, else the default-checked items) | the browser's reset restores the attributes and `dirty` compares against that baseline (CG-08, as checkbox SD-6) | 007 |
| SD-11 | the group's validation `validationDetails` is the `ValidityState` of a native control it does not own | a snapshot of the carrier's `ValidityState` (`valueMissing` true for a required empty group; `customError` for `validate` failures) | native validity lives on the carrier | 002, 112 |

### 11.2 Smaller points recorded

- D-1. A missing `value` attribute would submit `"on"` for every such item; the group rejects it as invalid input rather than guessing.
- D-2. `validationState` (deprecated) has no Keel counterpart.
- D-3. `CheckboxGroupContext`, `CheckboxGroupStateContext`, `ContextValue`, `SlotProps`/`slot`, `RenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `StyleRenderProps`, `DOMRenderFunction`, `DOMRenderProps`/`render`, `className`, `style`, `children` functions and `suppressHydrationWarning` are React integration or appearance (**integration deferred / appearance deferred**).
- D-4. Type-only declarations of the closure (`FocusableElement`, `FocusableOptions`, `FocusableProps`, `FocusEvents`, `HoverEvent(s)`, `PressEvent`, `Key`, `KeyboardEvent`, `Node`, `ToggleProps`, `ToggleStateOptions`, `ValidationState`) have no runtime counterpart beyond the rows of 4.1; `Key` and `Node` belong to collection families.
- D-5. A group's `form` association is native: the field's form context follows `formOf(items[0])`, so a group of items associated by `form="…"` receives that form's server errors. Items that belong to different forms are unsupported; the first item decides.
- D-6. The element does not import `elements/checkbox`; a page that nests a standalone `ui-checkbox` imports both.
- D-7. Item identity is the native `value`, not `data-ui-key` (conventions section 3 asks collection items to carry `data-ui-key`): the value is also the array member and a second key would have to be kept equal to it (CG-01). `scanCollection` is not used.

### 11.3 Evidence boundary

Touch is Playwright emulation (`tap`); no physical device. ARIA snapshots establish what each engine's accessibility tree exposes for role, name, checked state and description, not assistive-technology behaviour. Real input is used for pointer, Space, Tab and Enter; `input.click()` and `label.click()` are programmatic activations and are named as such. No visual or appearance evidence is claimed (nothing is styled). The WebKit pointer-input loss under load (D-039, D-043) is mitigated by the shared helpers and keyboard paths; final verification runs without concurrent workers. The browser's own `required` message differs by engine and locale; case 002 compares it only with a probe checkbox in the same engine.

### 11.4 Contract issues for the orchestrator

Decisions CG-01 to CG-13 in section 0. The ones that change the shape of the implementation are **CG-02** (blocking: the shared field's group mode, exact interface in 5.5), CG-01 (bare inputs as items), CG-04 (how required is carried), CG-03 (`restoredValue`) and CG-07 (dynamic items and adoption). No other shared service change is requested.

### 11.5 Approval

Not approved. Proposed freeze: the orchestrator answers CG-01 to CG-13, applies CG-02 to `src/behaviours/form/` (with the form family's tests for the unchanged non-group path), amends this document, increments the revision and sets `sha256` and state `contract-ready` in `assignments-checkbox-group.json`.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 5cadd1f. These amendments override anything above that conflicts with them.

- **A-1 (CG-02).** Approved as form contract revision 2 (decision D-065). Your allowed paths now include `src/behaviours/form/`, `tests/browser/form.spec.js` and `docs/components/form.md`. Implement `FieldOptions.group` there first, additive and inert when absent; add FORM-111 upward for group mode; run form, text-field, checkbox and select specs in three engines with every existing case unmodified and passing; commit that separately before the group.
- **A-2 (CG-01 accepted with conditions, SD-2 narrowed).** Items are bare native checkboxes, but per-item capabilities stay: each item gets press phases (`ui-press` dispatched on the item) and the `pressed` token on the item through the shared `attachPress`, as the checkbox family does; a host-set native `indeterminate` on an item is never written or cleared by the group (the platform clears it on click as usual), and its `mixed` token is projected on the item while set. Add cases. Per-item validation overrides remain a recorded difference.
- **A-3.** CG-03 to CG-13 are approved as written.
- **A-4.** SD-1 and SD-3 to SD-11 are recorded compatibility differences, not user-approved deviations.
- **A-5.** Measure the section 5.7 engine facts first and return a contract issue if one fails. Use `pointerPress`/`pointerPressAt` (D-047). Before implementing: delete your untracked draft, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded at integration of `839c3ba` (form group mode `26e62eb`), after reviewing the worker's report.

- **A-R2-1 (role on a marked surface).** Accepted. The controller writes `role="group"` on whichever non-fieldset element is the group surface (the root, or a `[data-ui-part="group"]` marker) when the host set no role, and restores it on destroy. Restricting it to the root would leave a marked `div` with no group semantics.
- **A-R2-2 (listener order).** Accepted as a documented boundary. The order `ui-value-request`, `ui-value-change`, `input`, `change` holds for listeners on ancestors of the group host. A listener on the host itself, registered before attach, runs before the group's delegated listener. CHECKBOX-GROUP-104 observes from an ancestor.
- **A-R2-3 (`mixed` token).** Accepted. The item's `mixed` token is read from the native `indeterminate` property after each click, on commit and on `refresh()`. Setting `indeterminate` from script raises no event, so a host that does so calls `refresh()`. The consumer doc states this.
- **A-R2-4 (case strength, orchestrator edits).** Three cases were rewritten at integration so that they can fail:
  - CHECKBOX-GROUP-101 "a field wrapper around a group is reported by ui-form" now asserts the exact report, `Expected one input part in div, found 0`, instead of an always-true count.
  - CHECKBOX-GROUP-114 "ui-press is dispatched on the item" now asserts the keyboard phase sequence `start, change, up, end, change` and that every event targets the item and is bubbling, composed and not cancelable.
  - CHECKBOX-GROUP-005 "a controlled value without a matching item is preserved" now asserts the value, the checked items and the FormData directly.
- **A-R2-5 (remaining weak evidence).** CHECKBOX-GROUP-013 repeatability relies on the harness's resource-ledger and error checks; that is the shared evidence model for repeatability and is accepted as such.
