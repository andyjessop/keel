# RadioGroup implementation contract

Status: **draft for orchestrator review, revision 0, not frozen.** Drafted by the `radio-group` worker (attempt `radio-group-1`). The worker cannot approve its own omissions or differences. Every item that needs a decision is labelled **RG-n** (section 0), **SD-n** (a source difference, section 11), or **EF-n** (an engine fact that must be measured before implementation, section 5.7). Nothing in this contract is implemented yet, and nothing here is verified.

## 0. Decisions needed from the orchestrator

Each row says what I will do on "go with the recommendation" and what changes if it is rejected.

| ID | Question | Recommendation | If rejected | Section |
| --- | --- | --- | --- | --- |
| RG-01 | **Items are bare native radios, not `ui-radio` elements.** An item is `<input type="radio" data-ui-part="radio" name=… value=…>` owned by the group. Its identity is its native `value` (unique within the group), as for checkbox-group CG-01 (accepted with conditions, A-2). The brief's markup uses this part name, so it is kept. The source `RadioField` and `RadioButton` are host markup (a wrapping `<label>` and an optional wrapping `<div>`), not parts the controller owns. The source `Radio` is deprecated and maps to the same native item (no separate element). Per-item press phases and the `pressed` token follow checkbox-group A-2. | Approve. | Rewrite section 2 around a `ui-radio` element and a second selection channel. This duplicates the group's single string value and is what the brief's markup avoids. | 2, 4.1 |
| RG-02 | **Group surface and role.** Resolution order: the single owned `[data-ui-part="group"]`; else the single owned `<fieldset>`; else the root. A fieldset keeps its native `group` role and legend naming. Any other surface with no host `role` gets `role="radiogroup"` (source parity: `useRadioGroup` writes `radiogroup`), restored on destroy. The `aria-required`, `aria-readonly`, `aria-orientation` and `aria-disabled` attributes are written on a surface that is a `radiogroup`; on a fieldset the group role does not take `aria-readonly` or `aria-orientation`, so those facts are carried by behaviour and `data-ui-*` only (EF-9 checks the accessibility tree). | Approve. | Always `radiogroup` on the root: it would replace the group role of a fieldset the host wrote, which is the native-first surface the brief asks for. | 2.1, 5.1 |
| RG-03 | **Keyboard ownership (the main native-first gap).** Native arrow keys move focus and check the target. Source `useRadioGroup` owns the arrow keys itself. I recommend **native arrows while enabled** (they keep `input`/`change` events and `checked` semantics) and a **controller-owned arrow path only while `readOnly`**, where the controller moves focus without checking anything. The controller's arrow mapping is the source mapping (section 5.4), not the shared `moveForKey`, because `moveForKey` differs from the source for vertical right-to-left (section 5.4 note). Whether native and source mappings agree in RTL is EF-3. | Approve, and treat any EF-3 mismatch as a recorded difference (SD-K1), not as something the controller silently overrides. | Take over arrows in every mode (one authority, identical in all engines). Cost: a keyboard selection then has no native `input`/`change` event, because the controller would have to set `checked` from script, so consumers that listen for native change lose it. I advise against this. | 5.4, 11.1 SD-K1 |
| RG-04 | **Required is carried natively by every enabled item, not by one carrier.** A radio group is one constraint: the browser treats a same-name radio group as missing when any member is `required` and none is checked, so the native attribute belongs on each enabled item (source parity: `useRadio` writes `required` on every input in native mode). While `options.required` is true and no enabled owned item matches the accepted value, every enabled owned item gets native `required`. Once an enabled item matches, the attribute is removed. Custom validity (`validate`) still uses a single carrier (the first enabled item), as the form family's group mode requires. Fallback if EF-5 shows several `invalid` events per required group: write `required` on the carrier only. | Approve. | Carrier-only `required` (the checkbox rule). It works too, but it relies on the carrier being the only enabled item, which changes as items come and go, and it does not match the source. | 5.3, 6.1 |
| RG-05 | **`name` and `form` stay host-authored on each item, and the group has no `name` option.** The native group depends on every item sharing one non-empty `name`. Structural rule: if any owned item has an empty name, or the owned names differ, the structure is invalid and is reported (section 2.3). The source generates a name when none is given; that is a React-only convenience and is recorded as SD-3. | Approve. | Add a `name` option that writes `name` on every item (owned, restored conditionally). That makes the group a second writer of a host field, and it has to restore names on destroy. | 2.3, 4.1 |
| RG-06 | **Group focus notification needs a registered event.** Brief RADIO-GROUP-007 requires group focus and blur notifications at the boundary, not for each internal move. Native `focusin` and `focusout` fire for every item, so the host would have to compare `relatedTarget` itself. I propose a new registered event **`ui-focus-change`**: non-cancelable, detail `{focused: boolean}`, bubbling and composed, dispatched on the group host when focus enters the group from outside its surface and when it leaves to outside. Internal moves dispatch nothing. The name is new to `UI_EVENTS` and needs the orchestrator to register it (D-014 process). | Register `ui-focus-change` as described. | Drop the event and document a host-side `focusin`/`focusout` pattern with `relatedTarget`. That contradicts the brief's 007 and the source's `onFocus`/`onBlur` at group level, so it would be a recorded difference (SD-9). | 3.3, 6.1 |
| RG-07 | **Reset baseline and disabled or read-only resets.** The baseline is `defaultValue` when the option is given, otherwise the value of the item carrying the `checked` attribute (or `null`), as checkbox-group CG-08. Controlled reset sends a `ui-value-request` with `reason: 'reset'` and the baseline. A reset while the group is disabled or read-only changes nothing and raises no request, because the source's `setSelectedValue` is a no-op in both states (source parity, implemented rather than recorded). | Approve. | Source-literal controlled reset (request the value at mount, SD-8). That needs the mount value kept, which conflicts with `defaultValue` as the single reset baseline. | 4.3, 6.1 |
| RG-08 | **`restoredValue` (internal) with a meaningful `null`.** `UiElement.preserve()` returns `{restoredValue: handle.value}` for an uncontrolled group (D-051). `restoredValue` is typed `string | null | undefined`: `undefined` means absent, `null` is a valid restored empty value. Element-internal, never an attribute, ignored in controlled mode. | Approve. | Drop it, so an uncontrolled group loses the user's selection on reconnect (matrix 011 then asserts the loss). | 3.1, 6.3 |
| RG-09 | **Event details.** `ui-value-request`: `{value: string | null, reason: 'input' \| 'reset', originalEvent?: Event}`. `value` is the proposed accepted value (the item's value for `input`; the baseline for `reset`). There is no `item` or `checked` field: for a radio the value identifies the item, and it is always checked after an input. `ui-value-change`: `{value: string | null, reason}`, uncontrolled only. | Approve. | Add `item` and `checked` as checkbox-group does. Harmless but redundant. | 3.3 |
| RG-10 | **Press projection per item**, as checkbox-group A-2: `ui-press` dispatched on the item through `attachPress`; the `pressed` token on the item (and on its wrapping label when the label is the pointer target). No `mixed` token (radios have no indeterminate state). Native click remains the only activation authority (D-006). | Approve. | Omit press projection. The brief asks for shared press handling, so this would be a missing requirement. | 3.3, 7 |
| RG-11 | **Validation argument for `validate`.** `validate` receives the accepted value, `string` or `null` (`null` when empty), never a refused proposal. The source's type is `(value: string) => …`. The form family decides whether empty values are validated; this family follows that rule. | Approve. | Skip validation when empty (differs from the form family). | 4.1 |
| RG-12 | **Uncontrolled value with no matching item.** A controlled `value` naming no owned item is kept (as checkbox-group CG-07) and is valid unless `required` applies. Under RG-04 `required` applies when no enabled item matches, so a value naming only a disabled item fails `required`. That differs from the source (any non-null value satisfies `isRequired`). Recorded as SD-6. | Approve. | Treat any non-empty accepted value as satisfying `required` and set custom validity on the carrier to match. More code, and the browser's own `valueMissing` would then disagree with submission. | 4.1, 11.1 SD-6 |
| RG-13 | **Use of existing shared services.** No new shared module. Required: `controller.ts`, `machine.ts`, `scope.ts`, `events.ts`, `state.ts` (`projectTokens`, `projectExtension` for `data-ui-orientation`), `field.ts` (`formOf`, `observeFormReset`, `disabledByForm`), `press.ts`, `navigation.ts` (`moveIndex`, `directionOf`), `form` (`attachField` group mode, `observeFormValidation`). Not used: `collection.ts` (items are identified by `value`, as the checkbox family decided), `moveForKey` (see 5.4). | Approve. | n/a | 1, 5.4 |
| RG-14 | **Legacy React exports stay.** `src/native/controls.tsx` exports a React `Radio` and a `RadioGroup` (a fieldset with a `legend` prop), and `src/index.ts` re-exports them. This family adds only the element `ui-radio-group` and the behaviour module `behaviours/radio-group`, so nothing existing changes. Migrating or removing the React exports is a separate decision for the orchestrator. | Approve, and record that the React exports are untouched. | n/a | 11.4 |

Inputs checked: worktree `HEAD` is `48051fa0d14090706abb22c4f99544147ba409a0` on branch `comp/radio-group`, equal to the assignment base commit. The SHA-256 values of the conventions (`87e11f8f…`), shared rules (`4874624c…`), browser contract (`f58627c7…`) and brief (`c4375d08…`) match `assignments-radio-group.json`. The contract file's own hash is not yet recorded because the assignment still says `state: drafting`.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `radio-group`, RadioGroup |
| Owned parts | `RadioGroup` (the group: exclusive string value, group constraints, group validation, label, description and error relationships); `Radio`, `RadioField` and `RadioButton` as item roles of one native `<input type="radio">` (RG-01) |
| Element tag | `ui-radio-group` |
| Contract revision / hash | revision 0 (draft) / not hashed (`assignments-radio-group.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/radio-group.md`, sha256 `c4375d087b914c28db543d94a7d971cf98f236e8db990dd23571d706d8747978` |
| Repository base commit | `48051fa0d14090706abb22c4f99544147ba409a0` (branch `comp/radio-group`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components, as the audit pins it) |
| Source slice | `packages/design-system/docs/implementation/slices/radio-group.json`: 85 records and 716 member fields. The radio records are `RadioGroup`, `RadioGroupProps`, `RadioGroupRenderProps`, `RadioGroupStateContext`, `RadioGroupContext`, `Radio`, `RadioProps`, `RadioRenderProps`, `RadioField`, `RadioFieldProps`, `RadioFieldRenderProps`, `RadioFieldContext`, `RadioButton`, `RadioButtonProps`, `RadioButtonRenderProps`, `RadioContext`, `AriaRadioGroupProps`, `AriaRadioProps`, `RadioProps` (react-aria and react-aria-components), and the stately `RadioGroupProps` and `RadioGroupState`. The remaining records are the shared closure (validation, press and focus types). Section 4 gives a disposition for each behavioural member. |
| Dependencies | `form`: frozen revision 2 (`contracts/form.md`, group mode of `attachField`, D-065), `docs/components/form.md`, `src/behaviours/form/`. Used through `attachField` with `group`, `observeFormValidation`, `formOf` and `observeFormReset`. `checkbox-group` (frozen, revision 2) is a **pattern** only: this family imports nothing from it at run time |
| Capabilities | K05 roving focus, here native (the tab stop and arrow movement belong to the browser; the controller adds only the read-only arrow path, section 5.4). K07 controlled and uncontrolled value (one string or `null`). K12 naming, descriptions and validation (through `form`). K13 submission, reset and restoration. K02 press (per item, through `press.ts`). K29 state projection |
| Shared services used | `controller.ts` (`lifetime`, `owned`, `optionalPart`, `isInstanceRoot`, `generateId`), `machine.ts` (`defineMachine`, `createOwner`), `scope.ts` (through the lifetime), `events.ts` (`emit`), `state.ts` (`projectTokens`, `projectExtension`), `field.ts` (`formOf`, `observeFormReset`, `disabledByForm`), `press.ts` (`attachPress`), `navigation.ts` (`moveIndex`, `directionOf`), `elements/base.ts` |
| Implementation level | Level 1 native radios in a `<fieldset>` with a `<legend>` (no JavaScript; browser owns activation, arrows, the tab stop, checkedness, submission and reset). Level 2 declarative labels, group description and group error (no JavaScript). Level 3 native enhancement (`ui-radio-group`, `attachRadioGroup`): the string value channel with request and acceptance, group disabled, read-only, required and invalid, group validation and server errors, reset, dynamic items, the read-only arrow path, focus-boundary notifications and press projection. No level 4 or 5 variant: the browser's radio group already is the roving focus model, which is why the controller does not replace arrow handling in the normal case |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files as text. I did not run any downloaded code. Each link is to the same path at the pinned commit:

- [RadioGroup.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/RadioGroup.tsx). `RadioGroup` resolves `validationBehavior = props.validationBehavior ?? FormContext ?? 'native'`, renders a `div` with `data-orientation`, `data-invalid`, `data-disabled`, `data-readonly`, `data-required`, and provides the state, label, text slots and `FieldErrorContext`. `Radio` is deprecated; `RadioField` renders the item container; `RadioButton` renders the `label`, with `interactionDisabled = isDisabled || state.isReadOnly`. Source tests at the same commit (`packages/react-aria-components/test/RadioGroup.test.js`) give the edge cases used in section 9: repeated arrow keydown, Tab not navigating within the group, skipping non-radio content, required with a disabled last radio, and no focus or blur for repeated presses on one radio.
- [useRadioGroup.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/radio/useRadioGroup.ts). Group props are `role="radiogroup"`, `aria-invalid`, `aria-errormessage`, `aria-readonly`, `aria-required`, `aria-disabled`, `aria-orientation`. Arrow keys are handled on the group: `ArrowDown` next, `ArrowUp` previous, `ArrowRight` next except that it is previous when `rtl` and horizontal, `ArrowLeft` the reverse. Movement wraps. Each move focuses the target and calls `setSelectedValue` (a no-op when read-only or disabled). `onBlurWithin` resets `lastFocusedValue` to `null` when nothing is selected.
- [useRadio.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/radio/useRadio.ts). The input gets `type="radio"`, `name`, `form`, `checked`, `value`, `disabled` and `required` (`state.isRequired && validationBehavior === 'native'`), and `tabIndex` by a rule: the selected radio is `0`; with nothing selected, every radio is `0` while `lastFocusedValue` is `null`, otherwise only the last focused one. Its `aria-describedby` lists the item description, the group description and (when invalid) the group error.
- [useRadioGroupState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/radio/useRadioGroupState.ts). `useControlledState(props.value, props.defaultValue ?? null, props.onChange)`; `defaultSelectedValue` is the value at mount for a controlled group and `defaultValue` otherwise; `setSelectedValue` ignores calls while read-only or disabled and commits validation.
- Audit sections: "RadioGroup and Radio", "Control state projection register", "Control hook counterparts", and capability K05 in `docs/component-kit/reference/react-aria-audit.md`. Claim C11.

## 2. Public anatomy

### 2.1 What exists

| Public part | Representation | Selector or tag | Count |
| --- | --- | --- | --- |
| RadioGroup (enhanced) | element `ui-radio-group`, an instance root | `ui-radio-group` | root |
| RadioGroup (direct attachment) | any connected element that owns the parts below | `attachRadioGroup(root)` | root |
| Radio (item) | native `<input type="radio">`, which is also the RadioField's and RadioButton's control | `[data-ui-part="radio"]` | zero or more, tree order |
| RadioButton (interactive label) | host `<label>` wrapping the item (the item's `labels[0]`), or the item alone | host markup, no part marker | optional |
| RadioField (item container) | host element around the label and any item description; host markup | none | optional |
| Group surface | `<fieldset>` preferred; else `[data-ui-part="group"]`; else the root (RG-02) | exactly one resolved | one |
| Label | `<legend>` of the fieldset, or any text element | `[data-ui-part="label"]` | zero or one |
| Description | any text element | `[data-ui-part="description"]` | zero or one |
| Error | any text container | `[data-ui-part="error"]` | zero or one |

The label, description and error parts are the `form` family's parts, with the same markers and rules (`contracts/form.md` 2.2 to 4.4). The group root is the field wrapper, so it needs no `data-ui-part="field"` marker and must not sit inside one (checkbox-group CG-12 applies unchanged).

**Item rules.** An item is an owned `<input>` whose normalised `type` is `radio`, whose `value` attribute is present and non-empty and unique in the group, and whose `name` attribute is non-empty and identical to every other owned item's name (section 2.3). Items may be nested in labels, wrappers or other markup, but not inside a nested instance root (`[data-ui-root]` or any `ui-*` element). Position is never identity; the value is. The `name`, `form`, `id`, `class`, `tabindex`, `autofocus`, `title`, per-item `aria-*` and the item's label are host-owned and never written, except the owned fields listed in 5.1.

Compact `Radio` (deprecated in the source) has no separate Keel element. The host writes the native item and its `<label>`, which is the same thing.

### 2.2 Markup and plain-JavaScript initialisation

The brief's anatomy, with an explicit surface:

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

Without a fieldset (the root becomes a `radiogroup`):

```html
<ui-radio-group>
  <span data-ui-part="label">Delivery</span>
  <label><input data-ui-part="radio" type="radio" name="delivery" value="standard"> Standard</label>
  <label><input data-ui-part="radio" type="radio" name="delivery" value="express"> Express</label>
</ui-radio-group>
```

```js
import '@keel/design-system/elements/radio-group';   // registers ui-radio-group once

const group = document.querySelector('ui-radio-group');

// Uncontrolled (default): the element owns the accepted value. A cancelled request reverts the activation.
group.options = { defaultValue: 'standard', required: true, orientation: 'vertical' };
group.addEventListener('ui-value-request', (event) => {
  if (event.detail.value === 'pickup' && !pickupAvailable) event.preventDefault();
});
group.addEventListener('ui-value-change', (event) => save(event.detail.value));  // 'express'

// Controlled: any value other than undefined. null is a controlled empty value.
group.options = { value: 'standard' };
group.addEventListener('ui-value-request', (event) => {
  group.options = { ...group.options, value: event.detail.value };   // a synchronous update is the acceptance
});

group.options = { ...group.options, readOnly: false, disabled: false,
  validate: (value) => (value === 'pickup' ? 'Pickup needs a branch.' : true) };
group.value;           // the accepted string, or null
group.items;           // the owned radio inputs in tree order (a new array)
group.validation();    // {isInvalid, validationErrors, validationDetails}
group.focus();         // focuses the checked enabled item, else the first enabled item
```

Direct attachment (no custom element):

```js
import { attachRadioGroup } from '@keel/design-system/behaviours/radio-group';

const handle = attachRadioGroup(document.getElementById('delivery'), {
  defaultValue: 'standard',
  required: true,
  onValueRequest: ({ value }) => value !== 'pickup',   // return false to refuse (uncontrolled only)
  onValueChange: ({ value }) => save(value),
});
handle.update({ defaultValue: 'standard', disabled: true });   // complete snapshot
handle.refresh();                                              // re-scan items and native state
handle.destroy();                                              // idempotent
```

Native-only use needs no module: the fieldset markup above is level 1, and the description and error parts are level 2. Enhancement is opt-in per group.

Package `exports` entries (`./behaviours/radio-group`, `./elements/radio-group`) are added by the orchestrator (conventions section 2). The behaviour module imports no element and touches no DOM at import time. The element module registers `ui-radio-group` and imports neither `elements/form` nor `elements/checkbox`.

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| `attachRadioGroup` on a disconnected root, or on a root that already has a `radio-group` attachment | throws `Error` (shared lifetime rule) |
| zero owned `radio` parts | **valid**: ready, `value` is the accepted value (`null` unless controlled or defaulted); items inserted later are picked up by `refresh()` |
| a `radio` part that is not an `<input>`, or an `<input>` whose normalised `type` is not `radio` | direct: throws; element: `reportError`, stays `data-ui-ready="false"`, retries on subtree mutation, `.options` assignment or attribute change (D-025). The message names the element or type and the owning family (`checkbox` → checkbox-group, `text` → text-field) |
| a `radio` part without a `value` attribute, or with `value=""` | same handling; the message names the item |
| two items with the same `value` | same handling; the message names the value |
| a `radio` part with an empty `name`, or owned items whose `name`s differ | same handling. The message says that one radio group needs one shared name (RG-05). Without it the browser would not group the items, so arrow keys and exclusivity would not work |
| two or more owned `<fieldset>` elements and no `group` part, or two `group` parts | same handling |
| more than one `label`, `description` or `error` part | `attachField` throws; same handling |
| items inside a nested instance root | excluded from this group's queries; a nested group or other `ui-*` keeps its own radios |
| the `type` of an item changes, a value or name becomes invalid, or a surface changes after attach | the structure identity changes; the controller is destroyed and attachment fails (reported once). Fixing the markup reattaches, and the uncontrolled value survives (RG-08) |
| inserting, removing or reordering items, or replacing label, description or error parts | `refresh()`: items rescanned, the field rediscovers its parts, generated IDs of removed parts are removed (matrix 005, 009) |

The element's structure identity is `[surface, structureValid]`. `partsComplete()` is always true, because an empty group is valid. `attachRadioGroup` validates the whole structure first and raises the problem before any state changes.

### 2.4 Composition with `ui-form`

- A `ui-radio-group` inside a `ui-form` is a nested instance root. `ui-form` does not bind it. The group's field joins the form's per-form context itself, through `formOf(items[0])`: server errors are looked up by the item names (the unique non-empty names, in tree order), validation behaviour follows the form, a form reset clears the group's server errors, the form-level `invalid` token counts the group, and first-invalid focus can reach the carrier.
- `FormHandle.validation(name)` returns `null` for a group. Use the group's own `validation()`.
- An item associated with another form through `form="…"` works natively. The field's form is the first item's form (`formOf`), as checkbox-group D-5 records.

## 3. API

### 3.1 Options

Options are camelCase. `update(options)` replaces the complete snapshot: omitted fields revert to defaults. The control mode (controlled when `value !== undefined`) is fixed for an attachment. Strings and `null` for the value are options only, never JSON attributes (conventions section 4).

```ts
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type RadioGroupReason = 'input' | 'reset';

export interface RadioGroupValueRequest {
  readonly value: string | null;       // the proposed accepted value (a fresh primitive)
  readonly reason: RadioGroupReason;
  readonly originalEvent?: Event;      // the native `input` event ('input') or the form `reset` event ('reset')
}
export interface RadioGroupValueChange {
  readonly value: string | null;       // the accepted value
  readonly reason: RadioGroupReason;
}
export type RadioGroupOrientation = 'vertical' | 'horizontal';

export interface RadioGroupOptions {
  value?: string | null;               // controlled when not undefined; null is a controlled empty value
  defaultValue?: string | null;        // uncontrolled initial value and reset baseline; omitted: the markup's checked attribute, else null
  orientation?: RadioGroupOrientation; // default 'vertical'; affects the read-only arrow mapping only (5.4) and the surface's aria-orientation
  disabled?: boolean;                  // native disabled on every owned item (RG-05 / 5.3)
  readOnly?: boolean;                  // refuses changes; focus and inspection remain
  required?: boolean;                  // at least one enabled item must match the accepted value (RG-04)
  invalid?: boolean;                   // controlled isInvalid (form FieldSettings.invalid); undefined is not controlled
  validate?: (value: string | null) => ValidateResult;  // synchronous; form field semantics; receives the accepted value (RG-11)
  validationBehavior?: ValidationBehavior;              // field override of the form's behaviour
  restoredValue?: string | null;       // RG-08: element-internal; `undefined` means absent; never an attribute
  onValueRequest?: (request: RadioGroupValueRequest) => boolean | void;   // direct attachment; the element replaces it with ui-value-request
  onValueChange?: (change: RadioGroupValueChange) => void;                // direct attachment; the element replaces it with ui-value-change
  onFocusChange?: (change: { focused: boolean }) => void;                 // direct attachment; the element replaces it with ui-focus-change (RG-06)
  onPressPhase?: (detail: PressDetail, item: HTMLInputElement) => void;   // direct attachment; the element replaces it with ui-press
}

export interface RadioGroupHandle extends Controller<RadioGroupOptions> {
  refresh: () => void;
  /** Focus the checked enabled item, else the first enabled item. No-op when there is none. */
  focus: (options?: FocusOptions) => void;
  /** The accepted value (a primitive, so it is always a fresh value). */
  readonly value: string | null;
  /** The owned radio inputs in tree order (a new array). */
  readonly items: HTMLInputElement[];
  /** The displayed validation (the form family's `FieldHandle.validation()`). */
  validation: () => ValidationResult;
}
export function attachRadioGroup(root: HTMLElement, options?: RadioGroupOptions): RadioGroupHandle;
export function radioGroupStructure(root: HTMLElement): readonly unknown[];
```

Types for `ValidateResult`, `ValidationBehavior` and `ValidationResult` are re-exported from `form`. Invalid option types throw `TypeError` before anything changes (matrix 102): a value that is neither `null` nor a string (including arrays and numbers), a `defaultValue` or `restoredValue` of the wrong type, an unknown `orientation`, a non-boolean flag, a non-function `validate` or callback, or an unknown `validationBehavior`. Unknown keys are ignored. An empty-string value is allowed (it matches no item, and it counts as empty for `required` and `empty`).

The element exposes `options` (the complete snapshot without the callbacks), `value` and `items` (read-only; `null` and `[]` while not attached), `validation()`, `focus(options?)` and `refresh()`, with these scalar attributes:

| Attribute | Option field | Type |
| --- | --- | --- |
| `disabled` | `disabled` | boolean (presence) |
| `readonly` | `readOnly` | boolean (presence) |
| `required` | `required` | boolean (presence) |
| `orientation` | `orientation` | enum `vertical` \| `horizontal` (absent or invalid means `vertical`) |
| `validation-behavior` | `validationBehavior` | enum `native` \| `aria` (absent or invalid means not set) |

There is no `value` or `default-value` attribute, because `null` cannot be written as a scalar attribute without inventing a sentinel. The markup's `checked` attribute on one item is the native default (the baseline, RG-07). Controlled `value`, `defaultValue`, `invalid`, `validate` and the callbacks are property-only, as for checkbox-group. `focus()` on the host overrides `HTMLElement.focus`. Watched subtree attributes beyond the base set: `value`, `name`, `checked`, `type`, `form`, `data-ui-part`, `data-ui-validation-behavior`, `data-ui-content`.

### 3.2 Handle semantics

- `update(options)`: validates the complete snapshot (types, control-mode switch) synchronously and throws `TypeError` without changing state. Otherwise it rescans the items and queues `OPTIONS`. It emits no request and no notification, including when it changes the accepted value.
- `refresh()`: rescans parts and items and reads native state (6.4). A structure that is no longer valid throws from the direct handle and leaves the previous state unchanged; through the element it is the structure identity change of 2.3.
- `destroy()`: idempotent. A destroyed handle cannot affect a later attachment on the same root. After destroy `update`, `refresh` and `focus` are no-ops that do not throw; `value` and `items` return what they last held.
- `value`: the accepted value. Controlled: the last snapshot's value. Uncontrolled: the last committed value.

### 3.3 Events

| Event | Dispatched on | Cancelable | Detail | When |
| --- | --- | --- | --- | --- |
| `ui-value-request` | the `ui-radio-group` host (bubbles, composed) | yes | `RadioGroupValueRequest` | once per eligible user selection of an enabled item whose value differs from the accepted value (a native `input` event on an owned item, from a pointer on the input or its label, Space, assistive technology, or `click()` from script, and from an arrow key in the enabled native path), or once per form reset that would change the accepted value in a controlled group (`reason: 'reset'`) |
| `ui-value-change` | the host (bubbles, composed) | no | `RadioGroupValueChange` | uncontrolled only: after a request was not cancelled and the DOM write is done, or after a form reset changed the accepted value. Never for `update()`, `refresh()` or silent adoption. Never in controlled mode |
| `ui-focus-change` (RG-06, new) | the group host (bubbles, composed) | no | `{focused: boolean}` | when focus enters the group from outside its surface (`focused: true`) and when it leaves to outside (`focused: false`). Never for movement between items. Not dispatched after destroy |
| `ui-press` | the item (bubbles, composed) | no | `PressDetail` from `press.ts` (phase `start`, `end`, `up` or `change`, pointer type, modifiers, key) | press phases of an enabled item (RG-10). Not dispatched for a disabled item |

`ui-value-request`, `ui-value-change` and `ui-press` already exist in `UI_EVENTS`. `ui-focus-change` needs registration (RG-06). No new state extension or token is needed.

Rules:

1. **One request per selection.** The request is raised inside the group's delegated `input` listener on the root (the target must be an owned item), not on `click` or `change`. The order for one pointer selection is: native `click` (the item is already checked), the `click` listeners that are not the group's own, the native `input` event, the group's `input` listener (request, and restoration when refused), the field's own delegated `input` listener, later `input` listeners, the native `input` event bubbles, native `change`, then the field's `change` listener (validation commit). Clause EF-1 records whether an arrow-key selection produces a `click` first.
2. **Cancellation.** Uncontrolled: `preventDefault()` (element) or a callback returning `false` (direct) refuses: the group reverts to the accepted value and nothing is notified. Controlled: `preventDefault()` has no special effect. The items always end equal to the accepted value, and the host accepts by assigning the next snapshot. A throwing callback is reported with `reportError` and never counts as a refusal.
3. **Native events are untouched** (EF-2 checks the change event after a refused input). `click`, `input`, `change`, `invalid`, `focusin`, `focusout` and key events keep their names, order and counts, with one exception: the group calls `preventDefault()` on the `click` of a read-only or disabled item (5.4), and on the `keydown` of an arrow key while read-only (5.4). Nothing else is cancelled.
4. Direct attachments dispatch no DOM `ui-*` event; they call the callbacks instead.
5. `update()` never emits a request or a notification.

### 3.4 Part attributes (host-authored, read by the form field)

Inherited unchanged: `data-ui-validation-behavior` on the root (`native` or `aria`) and `data-ui-content="host"` on the error part. Effective behaviour: `options.validationBehavior`, then `data-ui-validation-behavior`, then the form's behaviour, then `native` (the source's `props.validationBehavior ?? formContext ?? 'native'`).

## 4. API mapping

Source rows come from the slice and the source files above. Disposition vocabulary: **implement**, **native equivalent**, **integration deferred**, **appearance deferred**, **compatibility difference**, **not applicable**. Rows carrying **RG-n** or **SD-n** are not approved until the orchestrator accepts them. Members that only spread onto a DOM element are grouped (4.2). Every behavioural member has its own row.

### 4.1 Source members that carry behaviour

| Source member | Keel surface | Type and allowed values | Default | Initial / update / reset semantics | Owner and reflection | Requirement IDs | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `RadioGroup` (value) | `ui-radio-group` / `attachRadioGroup` plus parts (2.1) | see anatomy | n/a | one attachment per root; the element attaches when the structure is valid | items are native; the group owns only what 5.1 lists | 008, 009, 011, 012, 101 | implement |
| `value` (`RadioGroupProps`, `ValueBase<string \| null>`) | option `value` (property only) | `string \| null`; `undefined` uncontrolled; anything else throws `TypeError` | `undefined` | at attach the accepted value is `options.value`; `update` replaces it and the matching item is checked. No request for an update | host (items); each item's `checked` mirrors it | 001, 010, 102 | implement |
| `defaultValue` | option `defaultValue` (property only) | `string \| null` | omitted: markup `checked` attribute, else `null` | initial value for an uncontrolled attachment and the reset baseline (RG-07). An explicit `defaultValue` takes precedence over markup `checked`. A changed `defaultValue` moves the accepted value only while it still equals the old baseline | host (items) | 001, 006 | implement (RG-07) |
| `onChange(string)` | `ui-value-request` (cancelable) then, uncontrolled only, `ui-value-change`; direct `onValueRequest`/`onValueChange` | `{value, reason, originalEvent?}` | n/a | see 3.3 | controller emits; host consumes | 001, 003, 010, 103 | implement. RG-09, D-044 |
| `orientation` | option `orientation`; attribute `orientation`; `data-ui-orientation` on the root (registered extension, D-015) | `'vertical' \| 'horizontal'` | `'vertical'` | changes the read-only arrow mapping (5.4) and the `aria-orientation` of a `radiogroup` surface. Native arrow behaviour follows the engine | controller writes `data-ui-orientation` and the surface attribute | 002, 009 | implement |
| `name` | native `name` attribute on each item (RG-05) | non-empty string, the same on every owned item | none | native grouping key, FormData key and server-error key (the field reads each item's `name`) | host (items) | 001, 101, 108 | native equivalent (SD-3). RG-05 |
| `form` | native `form` attribute on each item | form id | absent | external association; the field's form follows `formOf(items[0])` | host (items) | 004, 107 | native equivalent (SD-3) |
| `isDisabled` | option `disabled`; attribute `disabled` | `boolean` | `false` | writes native `disabled` on every owned item (restored conditionally; a host's own `disabled` untouched) and `aria-disabled="true"` on the surface. The accepted value is retained (the source keeps it) | host (items); controller writes; token `disabled` on the root | 004 | implement |
| `isReadOnly` | option `readOnly`; attribute `readonly` | `boolean` | `false` | refuses selection: a read-only click is cancelled, read-only arrows move focus only, reset changes nothing. Items remain focusable and checked items remain submitted. `aria-readonly="true"` on a `radiogroup` surface. Token `readonly` on the root | host; controller | 003, 004 | implement (5.4) |
| `isRequired` | option `required`; attribute `required` | `boolean` | `false` | while required and no enabled owned item matches the accepted value: native `required` on every enabled owned item (RG-04) and `aria-required="true"` on a `radiogroup` surface. No `required` token (SD-7) | host (items); controller writes | 002, 004, 106 | implement (RG-04) |
| `isInvalid` | option `invalid` | `boolean` | `undefined` (not controlled) | controlled invalid (form `FieldSettings.invalid`): `true` displays invalid with no message; `false` suppresses native and client results | field projects `aria-invalid` on the surface and the `invalid` token | 106 | implement |
| `validate(value)` | option `validate` | synchronous; string, string[], boolean, null or undefined; a returned promise is reported and ignored (form behaviour) | none | called with the **accepted** value (`null` when empty), never a refused proposal (RG-11). Native mode: custom validity on the carrier (blocks submission); aria mode: live display | field | 106, 108 | implement |
| `validationBehavior` | option; attribute `validation-behavior` | `'native' \| 'aria'` | unset: then `data-ui-validation-behavior`, then the form, then `native` | see the form contract. The source's `RadioGroup` default is `native` at the component level, which this matches | field | 106, 109 | implement |
| `validationState` (deprecated) | none | n/a | n/a | deprecated in favour of `isInvalid` | n/a | none | not applicable |
| `label` (`AriaRadioGroupProps`), `Label` slot | the `label` part | host text element or `<legend>` | absent | a fieldset: native legend naming; otherwise `aria-labelledby` written by the field | field | 008 | implement (form behaviour) |
| `description`, `Text slot="description"` | the `description` part | host text element | absent | referenced from the surface's `aria-describedby`, host tokens preserved | field | 008 | implement (form behaviour) |
| `errorMessage`, `Text slot="errorMessage"`, `FieldErrorContext` | the `error` part | host text container | absent | the field writes `hidden`, the message (or the host-content view protocol) and the `aria-describedby` token while displayed | field | 106 | implement (form behaviour) |
| `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-errormessage` (group) | native attributes on the surface | strings | absent | host-owned; the field merges its own `aria-labelledby`/`aria-describedby` tokens after the host's; `aria-errormessage` is never written (form D-044) | native | 008 | native equivalent |
| `role="radiogroup"`, `aria-invalid`, `aria-readonly`, `aria-required`, `aria-disabled`, `aria-orientation` (`useRadioGroup`) | surface: role per RG-02; `aria-invalid` (field); the others on a `radiogroup` surface only, `aria-disabled` on every surface while disabled | tokens | absent | restored conditionally | controller and field | 008, 009 | implement (RG-02) |
| item `aria-describedby` (`useRadio`) | host-owned on the item; the group's description and error are referenced from the surface only | n/a | n/a | the source adds group ids to every item; Keel does not (SD-4) | host | 008, 106 | compatibility difference (SD-4) |
| `onFocus`, `onBlur`, `onFocusChange` (group, `useFocusWithin`) | `ui-focus-change` (RG-06) plus native `focusin`/`focusout` | `{focused}` | n/a | boundary only, as the source's group-level `useFocusWithin` | controller | 007, 011 | implement (RG-06) |
| `onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp` (item, `useRadio`) | native events on the item | DOM events | n/a | host listeners; native `focus`, `blur`, `keydown` and `keyup` on the item. The source's per-item focus callbacks are not added | native | 002, 007 | native equivalent |
| `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp`, `onClick` (item) | `ui-press` on the item (phases); activation is native `click` (D-006); `onClick` is host `click` | phases | n/a | see 3.3 | controller (press) | 104 | implement (RG-10), compatibility difference (D-006: Enter/Space activate on native click, not on release) |
| `isDisabled`, `autoFocus`, `inputRef`, `value` (item props) | native `disabled`, `autofocus` (host), `ref` (host), `value` attribute | see 2.1 | n/a | a disabled item is skipped by arrows and Tab natively | native | 002, 004 | native equivalent |
| `RadioGroupState.selectedValue` | `group.value` / handle `value` | `string \| null` | n/a | a new primitive on every read | controller | 001, 010 | implement |
| `RadioGroupState.defaultSelectedValue` | none (the host knows its own default); the baseline of 3.1 | n/a | n/a | controlled reset requests the Keel baseline, not the mount value (SD-8) | n/a | 006 | compatibility difference (SD-8) |
| `RadioGroupState.lastFocusedValue`, `setLastFocusedValue` | none; the native tab stop replaces the roving rule (EF-4) | n/a | n/a | the tab stop is the browser's (5.1) | native | 002 | native equivalent (EF-4) |
| `RadioGroupState.setSelectedValue` | none; a user selection or a controlled snapshot is the only way in | n/a | n/a | a programmatic change is an uncontrolled script assignment of `checked` plus `refresh()` (silent adoption, 6.1), or a controlled update | n/a | 010 | SD-7 compatibility difference |
| `RadioGroupState.name` | native `name` (RG-05) | string | n/a | the source generates a name when none is given | host | 101 | SD-3 |
| `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` (state and `RadioGroupRenderProps`) | tokens `disabled`, `readonly`, `invalid` on the root; `required` as the `required` state of the native items and the `aria-required` on a `radiogroup`; `empty` (the accepted value is `null` or `''`) | tokens | absent | derived projections (section 7) | read-only | 004, 105 | implement |
| `RadioRenderProps` and `RadioFieldRenderProps` state flags (`isSelected`, `isHovered`, `isPressed`, `isFocused`, `isFocusVisible`) | `checked` token on the item, `pressed` token on the item during a press, `:hover`, `:focus`, `:focus-visible` pseudo-classes | tokens | absent | derived | read-only | 104, 105 | implement (pseudo-classes for hover and focus, as the common-state rule requires) |
| `ValidationResult` (`isInvalid`, `validationErrors`, `validationDetails`) | `validation()` on the handle and element | `{isInvalid, validationErrors, validationDetails}` | valid | the displayed validation. `validationDetails` is a plain snapshot of the carrier's `ValidityState` | field | 106 | implement |
| `className`, `style`, `render`, `children` (function or node), `slot`, `suppressHydrationWarning`, `RenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderFunction`, `DOMRenderProps`, `StyleRenderProps`, `SlotProps`, `ContextValue`, `RadioGroupContext`, `RadioGroupStateContext`, `RadioContext`, `RadioFieldContext`, `RadioButton*` context | host markup and CSS keyed to the projections | n/a | n/a | n/a | n/a | none | integration deferred / appearance deferred |
| `Radio` (deprecated compact part) | the native item and its `<label>` (2.1) | n/a | n/a | no separate element | n/a | none | not applicable (deprecated; the source recommends the separate parts) |
| `RadioGroupState` (public mutable object) | none | n/a | n/a | the source exposes it through render props and context; Keel's readouts are section 4.1 rows above | n/a | none | not applicable (audit: no equivalent public object is required) |
| `Key`, `Node`, `Orientation`, `SelectionMode`, `ValidationState`, `ChangeValueType`, `Filter`, `useFilter`, `MenuTrigger*`, `ComboBox*`, `NumberField*` and the other closure records | type-only closure of other families or helpers with no radio behaviour | n/a | n/a | n/a | n/a | none | not applicable (D-4) |

### 4.2 Native attribute groups (host-owned, never written by the controller unless 5.1 says so)

| Group | Members | Disposition |
| --- | --- | --- |
| Form participation of items | `name`, `value`, `form`, `checked` (as the baseline), `required` (written only as 4.1 says), `disabled` (written only as 4.1 says) | native equivalent (RG-05) |
| Identity and naming | `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `title`, label content on items and on the surface | native equivalent (SD-4) |
| Item focus | `autofocus`, `tabindex`, `accesskey` | native equivalent. The controller never writes `tabindex` (5.6) |
| Global attributes (`DOMProps`, `GlobalDOMAttributes<HTMLDivElement>`) | `dir`, `lang`, `hidden`, `inert`, `translate`, `draggable`, `class`, `slot`, `data-*` | native equivalent. The controller never writes `class` |
| DOM event handler props | `onClickCapture`, `onAuxClick(Capture)`, `onContextMenu(Capture)`, `onDoubleClick(Capture)`, `onMouseDown/Enter/Leave/Move/Out/Over/Up` (+`Capture`), `onTouchCancel/End/Move/Start` (+`Capture`), `onPointerDown/Move/Up/Cancel/Enter/Leave/Over/Out` (+`Capture`), `onGotPointerCapture(Capture)`, `onLostPointerCapture(Capture)`, `onScroll(Capture)`, `onWheel(Capture)`, `onAnimation*(Capture)`, `onTransition*(Capture)` | native equivalent: `addEventListener` on the group host or an item. The group stops no pointer or key event except the cases in 3.3 rule 3 |

### 4.3 Value channel and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| `value` (`string \| null`) | option `value` (`null` allowed; a string matching no item is kept) | `defaultValue` if given; else the value of the item whose `checked` property is true at attach (markup `checked` attribute); else `null`. `restoredValue` wins on reconnect (RG-08) | `ui-value-request` `{value, reason: 'input' \| 'reset', originalEvent?}`, cancelable | controlled: the host assigns the next snapshot (synchronous inside the handler is the acceptance; later is a late acceptance, 6.1); uncontrolled: the request is not cancelled, then `ui-value-change` | native reset restores each item's `checked` attribute baseline; the Keel baseline is `defaultValue` if given, else the item with the `checked` attribute (RG-07). Uncontrolled: adopt, `ui-value-change` with `reason: 'reset'` if it changed. Controlled: a request with `reason: 'reset'` when it would change the value. Disabled or read-only: nothing | native: for each owned item in tree order, `[item.name, item.value]` iff `item.checked && item.name !== '' && !item.disabled`, including disabled by the group option, by a host attribute, or by an ancestor `fieldset` outside its first `legend`. At most one entry per group. Empty or unmatched value: no entry. No hidden input, no ElementInternals value |
| validation (`invalid`, `validate`, server errors, required) | options `invalid`, `validate`, `required`; the form's `validationErrors` keyed by the items' names | valid | none | form family semantics | form reset clears the displayed result and the server errors of this group's names | none (validation never alters `FormData`; a native-mode custom or `required` failure on the carrier or an enabled item blocks submission) |

The API value is always `string | null`. Each item's checkedness is the boolean `item.value === accepted`. Exact `FormData` for the fixtures: `new FormData(form)` for F-RG with items standard, express and pickup all named `delivery`, and accepted `express`, is `[['delivery', 'express']]`. With `express` disabled the entry is absent, and the accepted value is still `express`. A submitter button contributes its own entry last. During a controlled `ui-value-request` dispatch the item the user selected shows the proposal (it is the edit buffer for one synchronous step); after the event the items always equal the accepted value, so `FormData` read at any later time is the accepted state.

### 4.4 Source records handled elsewhere

`Checkbox*`, `Switch*`, `ToggleButton*`, `ComboBox*`, `NumberField*`, `Menu*`, `Key`, `Node`, `FocusableElement`, `FocusableOptions`, `FocusableProps`, `FocusEvents`, `HoverEvent(s)`, `PressEvent`, `KeyboardEvent`, `Filter` and `ValidationState` in the slice belong to other families or are type-only closure with no runtime counterpart here (D-4).

## 5. DOM ownership and semantics

### 5.1 Ownership table

| Element / part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| each item `<input type="radio">` | `id`, `name`, `value`, `form`, `type`, `class`, `autofocus`, `title`, `hidden`, `inert`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `checked` and `disabled` **attributes** as authored, `required` as authored, `tabindex` | attributes: `disabled` (only while option `disabled` is true), `required` (only while 4.1 says: required, no enabled item matches, native behaviour, item enabled). Property: `checked`, written only when it differs from `item.value === accepted` | checkedness, exclusivity within the name, the tab stop, arrow movement, activation, constraint validation, focus, label association, form owner, submission, `:checked`, `:disabled`, `:required` | attributes through `lifetime`: restored on destroy only if they still equal the last write (a host-disabled item stays disabled). The `checked` property is never restored on destroy |
| group surface | tag, `id`, `aria-label`, `aria-labelledby` and `aria-describedby` host tokens, `role` when host-authored, content | `role="radiogroup"` (only when the surface is not a fieldset, has no host `role` and is the resolved surface, RG-02). On a `radiogroup` only: `aria-readonly`, `aria-required`, `aria-orientation`. On any surface: `aria-disabled="true"` while `disabled`. Via the field: `aria-invalid`, owned `aria-labelledby` and `aria-describedby` tokens | native fieldset role and legend naming | restored conditionally; tokens removed if unchanged |
| label part | element, content, `id` | generated `id` and, for a non-legend label, the surface's `aria-labelledby` token (field) | native legend naming | removed on destroy if unchanged |
| description part | element, content, `id` | generated `id` when absent (field, prefix `ui-form-`) | none | removed on destroy if unchanged |
| error part | element, `id`, `class`; content only in host-content mode (`data-ui-content="host"`) | `hidden`; text content in non-host mode; generated `id` | none | `hidden` and text restored only if unchanged |
| root (`ui-radio-group` or direct root) | tag, the attributes of 3.1, children, `data-ui-validation-behavior` | `data-ui-ready` (base, element only), `data-ui-root="radio-group"` (5.5 rule 4), `data-ui-state` tokens (section 7), `data-ui-orientation` | none | `data-ui-root` and `data-ui-state` restored by the lifetime and `projectTokens`; `data-ui-orientation` removed on destroy |
| wrapping label of an item (host) | content, `for`, `class` | `data-ui-state` tokens `pressed` (press service, when the label is the pointer target) | label activation (native) | tokens removed by the press service |

Roles, names and relationships: each item keeps native role `radio`. Its accessible name is host content (the wrapping label or `for`), `aria-label` or `aria-labelledby`. The group is a `group` named by its legend, label or `aria-label` (a fieldset), or a `radiogroup` named the same way (other surfaces), described by its description part and, while invalid and displayed, its error part. The controller writes no `aria-checked`, no `aria-errormessage`, no item `aria-describedby` or `aria-labelledby`, and no item `aria-required` or `aria-readonly` (the radio role does not support them; RG-02, SD-4).

Focus model: native. A same-name radio group is a single tab stop: `Tab` enters at the checked enabled item, or at the first enabled item when nothing is checked (`Shift+Tab` enters at the last), and `Tab` leaves the group from any item. Arrow keys move focus and check the target (5.4). Space checks the focused item on key release (native click). Enter does not check. A read-only item stays focusable, a disabled one does not. Nothing moves focus at attach, update, refresh, reset or destroy. `focus()` focuses the checked enabled item, else the first enabled item. After the focused item is removed, focus goes where the browser puts it; the group does not move it (RG-05 and 6.3). A pointer press focuses the input in Chromium and Firefox (and the label press may focus it, EF-8); WebKit differs (D-017, D-043), and the group does not compensate.

Owned functional style properties: **none.** The controller never calls `life.style`. The spec's `styleOwnership` is `[]`.

### 5.2 Value ownership and controlled refusal

The native items are the edit buffer **for one synchronous step only**. After the browser checks an item, the group's `input` listener asks the machine; the machine decides; before the listener returns, every item equals the accepted value. Hosts that need an accepted change to be visible without a flicker accept synchronously inside the `ui-value-request` handler. A host that accepts later sees the refusal first (the group reverts at once) and the accepted value when it arrives. The arrival also triggers one validation commit (late acceptance, as checkbox-group CG-03 and the form family's late acceptance).

| Situation | Items after the event | Accepted | `ui-value-change` |
| --- | --- | --- | --- |
| controlled, accepted synchronously inside the handler | the proposed item checked | the proposed value (or whatever the host supplied) | never in controlled mode |
| controlled, not accepted | the accepted item checked (the previous one restored) | unchanged | never |
| controlled, accepted later (next `update`) | the accepted item checked, then the new value | the new value | never |
| uncontrolled, not cancelled | the proposed item checked | the proposed value | once |
| uncontrolled, cancelled | the accepted item checked | unchanged | never |
| read-only or disabled | restored by the cancelled click or the arrow path (nothing checked) | unchanged | never; no request either |

Script writes: in uncontrolled mode a script assignment `item.checked = true` is silent and is adopted at the next `refresh()` (EF-6; the contract does not observe property writes). In controlled mode it is overwritten with the accepted value at the next reconcile (any native event, update, refresh or reset). Inserted and removed items follow 6.1 (`REFRESH`).

### 5.3 Owned native writes

`disabled` writes the native attribute on every owned item while the option is `true`, and `aria-disabled="true"` on the surface. `required` (RG-04) writes native `required` on every **enabled** owned item while the option is `true` and no enabled owned item matches the accepted value, and only in native behaviour. In aria behaviour nothing native is written and nothing blocks (form A-8, source parity). When the condition changes, the attribute is written or restored at the next commit. Each write is restored conditionally (only if it still equals the last write) when the option becomes `false`, when the effective behaviour changes, when the item leaves the group (its next `refresh`), and on destroy. A host-authored attribute is never removed by an omitted or `false` option. Items inserted later receive the current owned writes at the next `refresh`.

### 5.4 Keyboard and read-only behaviour

**Enabled group: native arrows.** The browser moves focus to the next or previous enabled item, wraps at the ends, and checks the target. The controller does not handle `keydown` for arrows while the group is enabled and not read-only. The change is one native `input` event, and the group's rule 1 (3.3) turns it into one request. This is the behaviour the native-first rule asks for, and it keeps `input` and `change` events for consumers.

**Read-only group: controller arrows.** The root's `keydown` listener handles `ArrowUp`, `ArrowDown`, `ArrowLeft` and `ArrowRight` without `Alt`, `Ctrl` or `Meta`, only while `readOnly` and not `disabled`. It calls `preventDefault()` on the event (so the browser neither moves nor checks), computes the target, and moves focus to it. Nothing is checked, no request is raised, and no `input` or `change` event occurs. The target is chosen by a pure mapping in the behaviour module, using `moveIndex` from `navigation.ts` with `wrap: true` and an availability test for enabled items. The mapping is the source's (`useRadioGroup`):

- `ArrowDown` moves to the next item, and `ArrowUp` to the previous one, in both orientations and both directions.
- `ArrowRight` moves to the next item, except that in a right-to-left context in a horizontal group it moves to the previous one.
- `ArrowLeft` moves to the previous item, except that in a right-to-left context in a horizontal group it moves to the next one.

The direction is read with `directionOf(root)` by the listener, and sent to the machine as part of the observation. The shared `moveForKey` is not used, because for `orientation: 'vertical'` it returns no move for `ArrowLeft` or `ArrowRight` (the source moves on them), and for `orientation` omitted it flips the horizontal keys in a right-to-left context even when the group is vertical (the source does not). That is the difference recorded as SD-K2. This is a family rule, not a change to the shared service.

Note: the native mapping in each engine may differ from this mapping in right-to-left and vertical layouts. EF-3 measures it. Where it differs, this family keeps native arrows while enabled and records a difference (SD-K1), and the read-only path keeps the source mapping, so the two paths can disagree in that case. Option RG-03 records the alternative.

Read-only keeps focus, submission of the checked item and validation. A read-only pointer selection on a label or input is refused by the `click` guard (5.4 below and 6.1), and Space is refused the same way.

**The `click` guard.** A delegated `click` listener on the root whose target is an owned item sends `CLICK`. While `options.readOnly` or `options.disabled` the machine returns `preventClick`, which calls `event.preventDefault()`. The browser restores the previous checked radio and fires neither `input` nor `change`. A label press, Space and `click()` from script all pass through this. An `input`-time fallback restores the accepted state and raises no request when the click guard was bypassed.

### 5.5 The field, the form context and the root attribute

The group attaches the form family's `attachField` to its own root with `events: 'native'` and the group mode from form contract revision 2:

```ts
// Form contract revision 2 (already in src/behaviours/form/types.ts). Absent => unchanged.
export interface FieldGroup {
  readonly surface: HTMLElement;
  items(): readonly (HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)[];
}
```

Behaviour of `attachField` with `group`, as the form contract defines it (no change is requested):

1. `discoverParts` does not require an `input` part; label, description and error are optional parts.
2. The **carrier** is the first item in `items()` that is not `:disabled`, re-read at every observation. Custom validity (`validate`, server-side on the carrier only) is set there. `null` when there is no enabled item.
3. Native events are taken by delegation on the root: `input`, `change` and `focusout` (bubbling) and `invalid` (capture), each only when the target is in `items()`. `focusout` counts for `touched` only when `relatedTarget` is outside the surface.
4. `aria-invalid`, `aria-labelledby` and `aria-describedby` are written on the surface. `focusControl` focuses the carrier.
5. The form is `formOf(items()[0])`, rebound on `refresh()`. Default `names` are the unique non-empty names of `items()`, passed explicitly after every scan.

The group passes `source: {value: () => accepted, baseline: () => baseline, equals: Object.is, isEmpty: (v) => v === null || v === ''}` so `dirty`, `empty`, `validate` input and the displayed validation follow the accepted value. `validate` is never called with a refused proposal. Ordering rules:

1. The group registers its own delegated `click`, `keydown`, `input` and `focusin`/`focusout` listeners on the root, and its form `reset` observation, **before** calling `attachField`. The `input` listener resolves the request and restores the items before the field's `input` listener observes them.
2. `events: 'manual'` is not used.
3. After a reset the machine always calls `field.refresh()`. For late acceptance it calls `field.commit()`. Host-driven changes call `field.update()` and `field.refresh()`.
4. `lifetime(root, 'radio-group')` and `attachField`'s `lifetime(root, 'form-field')` both write `data-ui-root`. After `attachField` returns, the group writes `data-ui-root="radio-group"` again through `life.attr`, so conditional restoration works in either destroy order and `ui-form` skips the root.
5. The field's generated IDs use the prefix `ui-form-` and are removed on destroy.

### 5.6 Everything the controller never does

It never writes `name`, `value`, `form`, `type` or `id` of an item; `tabindex` on any element (the tab stop is native); `aria-checked`, `aria-errormessage`, item `aria-describedby` or `aria-labelledby`, item `aria-required` or `aria-readonly`, `title`, `class`, or any style; never installs a `keyup` or `change` canceller; never calls `preventDefault()` on a native event except the read-only or disabled `click` (5.4) and the read-only arrow `keydown` (5.4) and the field's `invalid` handling; never replaces, clones, wraps or reorders host nodes; never creates a hidden input or an ElementInternals value; never submits or resets the form; never moves focus except the explicit `focus()` command and the read-only arrow path; never sets `checked` or `indeterminate` attributes.

### 5.7 Engine facts to measure before implementation

The checkbox family measured its engine facts in Phase A too; I have not run a probe in this phase, because the rules for this phase do not allow test code. The facts below are therefore **unmeasured**. Each one is a required measurement in Phase B, and the implementation may not depend on any of them until it is measured in Chromium, Firefox and WebKit (Playwright 1.65.1, the version checkbox-group recorded). A result that differs from what this contract assumes is reported as a contract issue, not patched around.

| ID | Fact | Why the design depends on it |
| --- | --- | --- |
| EF-1 | Which events an arrow-key selection dispatches, and in which order: `click` before `input`, or `input` alone. | Decides whether the request is in `input` (as drafted) or must also consider `click`. |
| EF-2 | Whether `change` follows an `input` whose checked change the group restored inside its own `input` listener. | Decides the recorded native-event difference of 3.3 rule 3. |
| EF-3 | The native mapping of `ArrowLeft` and `ArrowRight` in a right-to-left context, horizontal and vertical, and whether arrows move at all in a vertical group for left and right. Also whether arrows wrap. | Decides SD-K1 and whether the read-only mapping of 5.4 must be documented as differing. |
| EF-4 | Tab entry into a same-name group with nothing checked (first and last), and Tab exit, including with a disabled first item. | Confirms that native behaviour gives the source's single effective tab stop, so `lastFocusedValue` is not needed. |
| EF-5 | Native `required` on every enabled item of a same-name group with nothing checked: the `validity.valueMissing` of each item, `validationMessage`, which items fire `invalid` on a submit, and the result when the only enabled item is removed or disabled. | Decides RG-04 (every item) or the carrier-only fallback, and the first-invalid focus. |
| EF-6 | A script assignment `item.checked = true` on a radio in a group: whether it unchecks the other radios in the group synchronously, and whether it fires any event. | Silent adoption (6.1 `REFRESH`) depends on it. |
| EF-7 | Form reset of a same-name group with a `checked` attribute on one item: which radio is checked after the reset, and whether the reset task (`observeFormReset`) sees the restored state. | Confirms the baseline rule (RG-07). |
| EF-8 | Whether a pointer press on a `<label>` focuses its input (Chromium, Firefox, WebKit), and whether a pointer press on the input does. | Decides the focus expectations of the pointer cases. Source label `mousedown` calls `preventDefault()`. |
| EF-9 | The accessibility tree (ARIA snapshot) of a fieldset-and-legend group, and of a `role="radiogroup"` surface with `aria-required`, `aria-readonly` and `aria-orientation`; and whether a native `required` radio exposes the required state. | Decides RG-02 and which ARIA facts the surface can carry. |
| EF-10 | A host `checked` attribute on several items of one group: which one the browser checks at parse time. | Confirms that the `checked` attribute baseline is one item. |

## 6. State machines

Two independent flat owners plus the element lifecycle. They never share state; they exchange explicit messages.

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per `ui-radio-group` | until garbage collected; not counted (D-004) |
| group (this family) | `radio-group` | one per `attachRadioGroup` | attach to destroy |
| field validation | `field` (form family; unchanged, group mode of form revision 2) | one per attachment (through `attachField`) | attach to destroy or the end of the form's context |

The group owner drives the field owner only through the field's public handle (`refresh()`, `update()`, `commit()`), and the field reads this owner only through `source.value()`, `source.baseline()` and `items()`.

### 6.1 Owner `radio-group`

States: `resting`, `proposing`, `detached`.

- `resting`: the items equal the accepted value; no request in flight.
- `proposing`: a request is being dispatched. This state exists only inside one synchronous step; every reentrant host call queues behind it, so an `OPTIONS` made inside the request handler is processed before `REQUESTED`.
- `detached`: terminal.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated complete snapshot |
| `controlled` | fixed at `START`; `options.value !== undefined` |
| `accepted` | `string \| null`: controlled, the last snapshot's value; uncontrolled, the last committed value. Replaced, never mutated |
| `scan` | `{values, checked, defaults, enabled, names, carrier}`: item values in tree order; the value of the item whose `checked` property is true (or `null`); the value of the item carrying the `checked` attribute (or `null`); the values of enabled items; the unique non-empty names; the carrier's value or `null`. Read at `START`, `OPTIONS` and `REFRESH` |
| `late` | `{value}` of the last controlled proposal that was not accepted synchronously, or `null` |
| `proposal` | `{id, value, reason, originalEvent?}` or `null` |
| `nextId` | proposal identity, monotonic |
| `within` | whether focus is inside the group surface (for `ui-focus-change`) |
| `attr`, `form` | `data-ui-validation-behavior` and the form's validation behaviour; with `options.validationBehavior` they decide the effective behaviour, which decides native `required` |

Pure helpers used by guards: `baseline(options, scan) = options.defaultValue !== undefined ? options.defaultValue : scan.defaults`; `requiredActive(options, scan, accepted) = options.required === true && !(accepted !== null && accepted !== '' && scan.enabled.includes(accepted))`; `arrowTarget(...)` (5.4).

Events:

| Event | Sent by |
| --- | --- |
| `START {options, scan, attr, form}` | `attachRadioGroup`, once, after the group's listeners exist and before `attachField` |
| `OPTIONS {options, scan}` | `handle.update` |
| `CLICK {event, item}` | the delegated `click` listener, only when the target is an owned item |
| `INPUT {item, checked, event}` | the delegated `input` listener, only when the target is an owned item; `checked` is `item.checked` as the browser left it |
| `ARROW {key, from, direction, event}` | the delegated `keydown` listener, only when the key is an arrow key with no `Alt`, `Ctrl` or `Meta`, and `from` is the owned item that has focus |
| `REQUESTED {id, cancelled}` | the `request` effect after the host callback returned |
| `RESET {restored, cancelled, event}` | `observeFormReset`, one task after the form's `reset` event; `restored` is the value of the item whose `checked` property is true after the browser restored the form, or `null` |
| `REFRESH {scan, attr}` | `handle.refresh()` and the base's reconciliation |
| `FOCUS {within}` | the delegated `focusin` and `focusout` listeners, after reading `relatedTarget` (an observation: inside the surface or not) |
| `FORM_CONFIG {behaviour}` | `observeFormValidation` |
| `DESTROY` | `handle.destroy` |

Effects (executed after `commit`, in the order listed per row): `request {proposal}`, `syncNative` (write each item's `checked` only when it differs from `item.value === accepted`), `preventClick {event}`, `preventKey {event}` and `focusItem {value}`, `notifyChange {value, reason}`, `notifyFocus {focused}`, `fieldUpdate`, `fieldRefresh`, `fieldCommit`, `rebindForm`, `release`.

`commit` is the projection. For every accepted step except into `detached` it writes through `life.attr` and `projectTokens` the owned attributes of 5.3 and 5.1 (item `disabled`, surface `aria-disabled`, `aria-required`, `aria-readonly`, `aria-orientation`, the surface `role`, the native `required` on enabled items) and the root tokens (`disabled`, `readonly`) and `data-ui-orientation`. Because it runs on every accepted step, a host edit to a controller-owned field is overwritten at the next accepted step.

| State | Event | Guard | Next state | Context change | Effect / cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| any | START | | same | `options`; `controlled`; `scan`; `accepted = controlled ? options.value : (options.restoredValue !== undefined ? options.restoredValue : (options.defaultValue !== undefined ? options.defaultValue : scan.checked))`; `attr`, `form`; `within = false` | `syncNative` | accepted |
| resting | CLICK | `options.readOnly` or `options.disabled` | resting | | `preventClick(event)` | accepted |
| resting | CLICK | not read-only, not disabled | resting | | | ignored ("selection is handled by input") |
| proposing | CLICK | | proposing | | | ignored ("request in flight") |
| resting | INPUT | `options.readOnly` or `options.disabled` | resting | | `syncNative` | accepted (restores the items; no request) |
| resting | INPUT | `item === accepted` | resting | | | ignored ("no change") |
| resting | INPUT | otherwise | proposing | `proposal = {id: nextId + 1, value: item, reason: 'input', originalEvent}`; `nextId + 1`; `late = null` | `request(proposal)` | accepted |
| proposing | INPUT | | proposing | | | ignored ("request in flight") |
| resting | ARROW | `options.readOnly` and not `options.disabled` | resting | | `preventKey(event)`, `focusItem(arrowTarget(from, key, direction))` when a target exists | accepted (focus only; no checked change) |
| resting | ARROW | not read-only | resting | | | ignored ("native arrow movement") |
| proposing | ARROW | | proposing | | | ignored ("request in flight") |
| proposing | REQUESTED | stale `id` | proposing | | | ignored ("stale request result") |
| proposing | REQUESTED | controlled, `proposal.value === accepted` | resting | `proposal = null`, `late = null` | `syncNative` | accepted (accepted synchronously) |
| proposing | REQUESTED | controlled, not equal | resting | `proposal = null`, `late = {value: proposal.value}` | `syncNative` | accepted (refused, or accepted differently or later; the items show the accepted value) |
| proposing | REQUESTED | uncontrolled, `cancelled` | resting | `proposal = null` | `syncNative` | accepted (reverted) |
| proposing | REQUESTED | uncontrolled, not cancelled | resting | `accepted = proposal.value`, `proposal = null` | `syncNative`, `notifyChange(value, reason)` | accepted |
| any | OPTIONS | `(options.value !== undefined) !== controlled` | same | | | rejected ("control mode cannot change") |
| any | OPTIONS | identical snapshot and identical scan | same | | | ignored ("identical options") |
| proposing | OPTIONS | | proposing | `options`, `scan`; controlled: `accepted = options.value` | `fieldUpdate` | accepted (a host update inside the request handler; resolved by `REQUESTED`) |
| resting | OPTIONS | controlled, `late !== null && options.value === late.value` | resting | `options`, `scan`, `accepted`, `late = null` | `syncNative`, `fieldUpdate`, `fieldCommit` | accepted (late acceptance) |
| resting | OPTIONS | controlled otherwise | resting | `options`, `scan`, `accepted = options.value`, `late = null` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted (external replacement; no request, no commit) |
| resting | OPTIONS | uncontrolled, baseline changed and `accepted === oldBaseline` | resting | `options`, `scan`, `accepted = newBaseline` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted (the unchanged default follows) |
| resting | OPTIONS | uncontrolled otherwise | resting | `options`, `scan` | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted |
| resting | REFRESH | controlled | resting | `scan`, `attr` | `syncNative`, `rebindForm`, `fieldUpdate`, `fieldRefresh` | accepted (the DOM never changes the value) |
| resting | REFRESH | uncontrolled, `scan.checked !== previous scan.checked` | resting | `scan`, `attr`; `accepted = scan.checked` (silent adoption of a host-assigned or newly inserted checked item; `null` adopts an unchecked group) | `syncNative`, `rebindForm`, `fieldUpdate`, `fieldRefresh` | accepted (silent adoption, EF-6) |
| resting | REFRESH | uncontrolled, unchanged checked state | resting | `scan`, `attr` | `syncNative`, `rebindForm`, `fieldUpdate`, `fieldRefresh` | accepted (a removed accepted item keeps the value) |
| proposing | REFRESH | | proposing | `attr` | `fieldRefresh` | accepted |
| resting | RESET | `cancelled` | resting | | | ignored ("reset cancelled") |
| resting | RESET | `options.readOnly` or `options.disabled` | resting | | `syncNative` | ignored ("source parity: selection is a no-op"; no request, no notification) |
| resting | RESET | `baseline === accepted` | resting | | `syncNative`, `fieldRefresh` | accepted |
| resting | RESET | uncontrolled, differs | resting | `accepted = baseline` | `notifyChange(baseline, 'reset')`, `syncNative`, `fieldRefresh` | accepted |
| resting | RESET | controlled, differs | proposing | `proposal = {id, value: baseline, reason: 'reset', originalEvent: event}`; `late = null` | `request(proposal)`; the field is refreshed after `REQUESTED` | accepted |
| proposing | RESET | | proposing | | | ignored ("request in flight") |
| any | FOCUS | `within` unchanged | same | | | ignored ("internal movement") |
| any | FOCUS | `within` changed | same | `within` | `notifyFocus({focused: within})` | accepted (RG-06) |
| any | FORM_CONFIG | behaviour unchanged | same | | | ignored ("unchanged") |
| any | FORM_CONFIG | behaviour changed | same | `form = behaviour` | (the commit rewrites the native `required`) | accepted |
| any | DESTROY | | detached | | `release` | accepted |
| detached | START, OPTIONS, CLICK, INPUT, ARROW, REQUESTED, RESET, REFRESH, FOCUS, FORM_CONFIG, DESTROY | | detached | | | ignored ("detached"; a late callback that reaches a stopped owner is counted by the ledger) |

Invariants:

1. When `resting` and the last event has been processed: for every owned item `item.checked === (item.value === accepted)`, except an uncontrolled script write awaiting `refresh`. Consequently at most one item is checked.
2. A request is raised only from `INPUT` or a controlled `RESET`. `OPTIONS`, `REFRESH`, `CLICK`, `ARROW` and `FORM_CONFIG` never raise one. At most one request is in flight.
3. `late` is set only after a controlled proposal that was not accepted synchronously, and cleared by the next proposal or by the `OPTIONS` that consumes it.
4. `accepted` is a primitive and always replaced, never mutated.
5. The read-only and disabled guards have two authorities that agree: `CLICK`, `INPUT`, `ARROW` and `RESET` each consult `options` in the machine. No listener decides by itself.
6. A `ui-focus-change` is dispatched only when `within` changes, and never after `detached`.

Effect ordering and reentrancy:

- One serial queue per owner. A host callback invoked by `request` or `notifyChange` may call `handle.update(…)`, `handle.focus()`, `handle.refresh()` or `handle.destroy()` synchronously. Those sends are queued while the owner drains and run after the current effect returns; the outermost call drains the queue before it returns.
- `release` runs in this order: destroy the field handle (it clears custom validity and generated IDs), restore the owned attributes conditionally (`life.destroy()`; item `checked` properties are never touched), then `owner.stop()`. Destroy is idempotent.
- Disconnecting an element leaves no document listener behind, raises no request and dispatches no `ui-focus-change`. A host promise that resolves after destroy reaches a stopped owner, is counted and dropped.

### 6.2 Field owner (reused)

`field` is the form family's machine (`contracts/form.md` 6.2). This family supplies `source`, `events: 'native'`, `group` (form revision 2) and the settings `validate`, `invalid`, `validationBehavior`, `names`. The form family's rows apply as written: a native `input` on any owned item is an edit (`dirty`, then `touched` on `focusout` leaving the group); the native `change` event is the validation commit.

### 6.3 Lifecycle table

| Situation | Behaviour |
| --- | --- |
| initial attach | (1) validate options; (2) `lifetime(root, 'radio-group')`; (3) validate the structure (2.3) and resolve the surface and items; (4) read the `scan`, apply owned writes (5.3), write the accepted value to the items; (5) register the delegated `click`, `keydown`, `input`, `focusin` and `focusout` listeners and the form `reset` observation (5.5 rule 1); (6) send `START`; (7) `attachField(root, {group, source, …})`; a failure destroys the lifetime and rethrows; (8) rewrite `data-ui-root`. No request is raised at attach |
| complete options replacement | `update()` validates synchronously, rescans, then `OPTIONS`. Omitted fields revert to defaults. Owned attributes restore. `validate`, `invalid`, `validationBehavior` and the callbacks disappear; the field is updated and re-observes |
| `refresh()` | rescans items and parts; `REFRESH`; the field rediscovers label, description and error parts. A replaced surface or a structure that becomes invalid is not a refresh: the element's structure identity changes and the controller reattaches or fails |
| removal of the checked item | the accepted value is kept (`REFRESH`, unchanged checked state). Nothing is checked. No request. `required` applies again (RG-04) |
| removal of the focused item | the browser decides where focus goes. The group does not move focus and does not dispatch `ui-focus-change` for a removal it did not cause (the removed item left the surface; if focus lands inside the surface the next `focusin` reports it) |
| mutation of a watched attribute or subtree | the base schedules `refresh` (watched extras in 3.1). `aria-*`, `hidden` and the controller's own writes are not observed |
| disconnect | the element lifecycle destroys the handle: owned writes restore (checked state kept), listeners and the pending reset task release, the field is destroyed. A pending late acceptance is dropped. `preserve()` returns `{restoredValue: handle.value}` for an uncontrolled group (RG-08) |
| reconnect | a new attachment: new owners and generation. Uncontrolled starts from `restoredValue`; controlled from the options' value. Nothing from the previous attachment (`late`, `proposal`, `within`) survives |
| structural reattach | as disconnect plus attach, with `restoredValue` carried (D-051) |
| adoption into another document | `disconnectedCallback`, then `connectedCallback` in the new document; old-document resources are released before new ones are acquired |
| idempotent `destroy()` | a second call has no effect; an old handle cannot mutate a later attachment on the same root |
| `update` with a control-mode switch | rejected (6.1); `TypeError` for a direct handle; the element restores its last accepted snapshot and the assignment throws (D-038) |

### 6.4 Native observations (what is read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| each item's `checked` property | `INPUT`, `RESET`, `REFRESH`, `START` | the proposal; whether `syncNative` writes anything; uncontrolled adoption |
| each item's `checked` attribute presence (`defaultChecked`), the form `reset` event and its `defaultPrevented` | scans; the reset observation (next task) | the baseline; reset policy |
| `item.matches(':disabled')`, `item.form`, `item.name` | scans and the field | the carrier, form binding, names, tokens |
| `relatedTarget` of `focusin` and `focusout` | the listeners | the `within` observation (`FOCUS`) |
| `event.key`, `altKey`, `ctrlKey`, `metaKey`, the focused item | the `keydown` listener | `ARROW` |
| `item.validity`, `validationMessage` on the carrier | the field | validation display |

### 6.5 Resources

One attachment (`radio-group`) plus the field's (`form-field`). Delegated listeners on the root (`click`, `keydown`, `input`, `focusin`, `focusout`) plus the field's (`input`, `change`, `focusout`, `invalid`), and the form `reset` listener, all through the lifetime or a child scope. One task while a reset sample is pending (`scope.task`). One owner for this family and one for the form's. Each press uses one scope (`press`) per item. No timer, frame, observer, capture or operation is owned. All are released on destroy, which the suite's `expectReleased` checks.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic / native counterpart |
| --- | --- | --- | --- | --- |
| `ui-radio-group` | `data-ui-ready="true\|false"` | attached and reconciled, or waiting or failed | element lifecycle machine | none |
| root | `data-ui-root="radio-group"` | instance boundary | the lifetime (5.5 rule 4) | none |
| root | `data-ui-orientation="vertical\|horizontal"` | the orientation option (always written while attached) | this owner | `aria-orientation` on a `radiogroup` surface |
| root | `data-ui-state` tokens `disabled`, `readonly` | `disabled`: `options.disabled`; `readonly`: `options.readOnly` | this owner | `aria-disabled` and `aria-readonly` on the surface (`radiogroup` only for the latter) |
| root | tokens `invalid`, `empty`, `dirty`, `touched` | the form family's definitions: `invalid` (the **displayed** validation), `empty` (the accepted value is `null` or `''`), `dirty` (the accepted value differs from the baseline), `touched` (a live edit, even a refused one, then focus leaving the group; reset clears) | the field | `aria-invalid` on the surface |
| root | tokens in canonical order from `disabled readonly invalid empty dirty touched`, merged by `projectTokens` (two contributors: this owner and the field) | | `projectTokens` | |
| group surface | `aria-invalid="true"` | the displayed validation is invalid | the field | the ARIA attribute |
| group surface | `aria-labelledby`, `aria-describedby` | owned relationship tokens merged after host tokens | the field | ARIA |
| group surface | `aria-disabled="true"`, `role="radiogroup"` (non-fieldset only), `aria-required`, `aria-readonly`, `aria-orientation` (`radiogroup` only) | the matching option | this owner | ARIA |
| each item | native `checked` property | `item.value === accepted` | this owner | the exposed `checked` state |
| each item | `data-ui-state` token `checked` | the same fact as the native property, for CSS (a mirror, not an owner) | this owner | native `:checked` |
| each item | `data-ui-state` token `pressed` | a live press gesture on the item or its label (press service) | the press service | none |
| each item | `disabled`, native `required` (enabled items only) | the matching option, and the RG-04 condition | options | native / ARIA |
| error part | `hidden` | not displaying an error (host mode: or awaiting acknowledgement) | the field | native `hidden` |

Not projected: `data-ui-activity` and `data-ui-result` (the family performs no operation; an invalid value is not an operation error), `selected` (the checked radio carries `checked`), `mixed` (radios have no indeterminate state), `required` as a token (`:required` and `aria-required` say it; SD-7), `open`, `expanded`, `current`, `stale`, `highlighted`, hover and focus (browser pseudo-classes). Existing CSS aliases: none are required. `data-ui-orientation` is the existing registered extension `data-ui-orientation` (D-015), not a new one.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform. `hidden` and the other attributes above are semantic. `styleOwnership: []` in the spec.

## 9. Acceptance matrix

Notation. Cases keep a log on `window.__log`. Host listeners on the `ui-radio-group` push `request:<value or null>:<reason>`, `change:<value or null>:<reason>`, `focus:<true|false>`, and listeners on each item push `click`, `input`, `change` and `press:<phase>` with the item value and `checked`. A host `submit` listener inside the form fixture calls `preventDefault()` and records `[...new FormData(form)]`; it disappears with the fixture.

- **F-RG** is the compact element fixture of 2.2 (fieldset, legend label, items standard, express and pickup, all `name="delivery"`, a description and a hidden error). **F-FORM** is a `<form>` holding F-RG, a text input `note=n`, a submit button and a reset button. **F-DIR** is a plain wrapper with the same children attached through `attachRadioGroup` in the case. **F-ROOT** is the no-fieldset root fixture and **F-MARK** the explicit `data-ui-part="group"` fixture of 2.2.
- Pointer cases use the shared `pointerPress` and `pointerPressAt` helpers (D-047). Keyboard is used wherever a requirement is not about the pointer.
- The spec uses `componentFile` with `entry: '/build/elements/radio-group.js'`, `tags: ['ui-radio-group']`, `controlledClock: false` (the family owns no timer; late acceptance uses host deferred promises), `styleOwnership: []`, `verifyReleased: expectReleased`. Direct cases import `/build/behaviours/radio-group.js`; the `ui-form` cases (107) import `/build/elements/form.js` in the page.
- "3" in the projects column means chromium, firefox and webkit. The "Cases" column counts individually named cases; a row with more than one is a generated set.
- Where the WebKit tab order excludes radios on macOS (D-043 analogue, to be confirmed by EF-4), sequential-navigation cases use `Alt+Tab` there, name this in a comment, and still assert in every engine.
- Firefox native validation bubbles swallow mouse input until the invalid control blurs (D-043): native-validation cases move on with keyboard input after a blocked submit.

### RADIO-GROUP-001 value and selection

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 001 | brief 001 | select each item, uncontrolled and controlled | F-FORM; click standard, express, pickup in order; controlled mode accepts each synchronously | after each click exactly one item is checked; `value` readout equals the accepted value; FormData has one entry for the selection; uncontrolled: one `change` per click; controlled: none beyond the request | 3 | 2 | `RADIO-GROUP-001 selecting each item leaves exactly one checked input (<mode>)` (generated) |
| 001 | brief 001 | required alone does not select | `required` on F-RG, no values | nothing checked; `value` is `null`; FormData has no entry; `empty` token present | 3 | 1 | `RADIO-GROUP-001 required alone selects nothing` |
| 001 | 3.1 | `defaultValue` overrides markup `checked` | `checked` on standard, `defaultValue: 'express'` | express checked only; FormData `express` | 3 | 1 | `RADIO-GROUP-001 defaultValue overrides the checked attribute` |
| 001 | RG-07, 4.3 | markup `checked` is adopted silently | `checked` on pickup, no options | `value` is `pickup` at attach; no request; no change | 3 | 1 | `RADIO-GROUP-001 the checked attribute is adopted silently at attach` |
| 001 | 4.3, RG-12 | controlled values null, a matching value, and a value naming no item | attach with each in turn; no interaction | matching item checked; `null` and unmatched values leave nothing checked; FormData follows; no request at attach | 3 | 1 | `RADIO-GROUP-001 controlled values null, matching and unmatched are shown exactly` |

### RADIO-GROUP-002 keyboard

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 002 | brief 002 | Tab enters at the first item and Shift+Tab at the last when nothing is checked; Tab leaves the group | F-FORM with nothing checked; Tab, Tab, Shift+Tab | focus lands on standard, then leaves the group; Shift+Tab from outside lands on pickup. WebKit: Alt+Tab, commented (EF-4) | 3 | 1 | `RADIO-GROUP-002 nothing checked: Tab enters first, Shift+Tab enters last` |
| 002 | brief 002 | Tab enters at the checked item | express checked; Tab from outside | focus lands on express | 3 | 1 | `RADIO-GROUP-002 Tab enters at the checked item` |
| 002 | brief 002 | ArrowDown and ArrowRight select and focus the next item, wrapping at the end | enabled; keyboard only | each press checks and focuses the next item; from pickup the next is standard; one request and one `change` per move | 3 | 1 | `RADIO-GROUP-002 ArrowDown and ArrowRight move and check the next item, wrapping` |
| 002 | brief 002 | ArrowUp and ArrowLeft select and focus the previous item, wrapping at the start | enabled; keyboard only | mirror of the row above | 3 | 1 | `RADIO-GROUP-002 ArrowUp and ArrowLeft move and check the previous item, wrapping` |
| 002 | brief 002, orientation | horizontal and vertical groups in left-to-right text | `orientation` each value; the same key sequence | the same checked result in both orientations; vertical `ArrowLeft` and `ArrowRight` are asserted as the engine reports them and compared with the source (SD-K1) | 3 | 2 | `RADIO-GROUP-002 <orientation> group moves with the arrow keys (LTR)` (generated) |
| 002 | brief 002, SD-K1, EF-3 | right-to-left | `dir="rtl"` on the group, horizontal and vertical; ArrowLeft and ArrowRight | the engine's observed mapping is asserted; where it differs from the source mapping in 5.4 the case records SD-K1 in a comment and asserts the native result | 3 | 2 | `RADIO-GROUP-002 right-to-left <orientation> arrows follow the engine (SD-K1)` (generated) |
| 002 | brief 002 | disabled items are skipped by Tab and by arrows | middle item disabled; arrow from first | the arrow goes from first to last, skipping the disabled middle item; Tab never lands on it | 3 | 1 | `RADIO-GROUP-002 disabled items are skipped by arrows and Tab` |
| 002 | brief 002 | a held arrow key repeats the moves | ArrowDown held (repeat events) | selection advances once per repeat | 3 | 1 | `RADIO-GROUP-002 a repeated arrow key moves on each repeat` |
| 002 | brief 002 | Space checks the focused item | focus standard, press Space | standard checked, one request, one change | 3 | 1 | `RADIO-GROUP-002 Space checks the focused item` |

### RADIO-GROUP-003 controlled refusal and read-only

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 003 | brief 003 | controlled pointer refusal on a label | `value: 'standard'`; host refuses; click the express label | one request `express`; the accepted item (standard) is checked and nothing else; no `ui-value-change` | 3 | 1 | `RADIO-GROUP-003 a refused label click restores the accepted item` |
| 003 | brief 003, EF-1 | controlled arrow refusal | `value: 'standard'`; host refuses; ArrowDown | focus moves to express, standard stays checked, one request, no `change` on the group | 3 | 1 | `RADIO-GROUP-003 a refused arrow move keeps the accepted item checked and moves focus` |
| 003 | brief 010 | controlled synchronous acceptance inside the handler | host assigns the requested value inside the handler | the new item is checked; one request; no duplicate notification | 3 | 1 | `RADIO-GROUP-003 a synchronous acceptance shows the new item` |
| 003 | 6.1 late acceptance | refusal first, accepted later | host defers the decision; then `update({value})` | the item reverts at once; the accepted value shows when the host updates; the update adds no request; one validation commit | 3 | 1 | `RADIO-GROUP-003 a late acceptance follows the refusal without a second request` |
| 003 | brief 003 | uncontrolled cancel | `preventDefault()` in the handler | the previous item is checked again; no `ui-value-change`; `value` unchanged | 3 | 1 | `RADIO-GROUP-003 a cancelled uncontrolled request reverts the selection` |
| 003 | 3.3 rule 3, EF-2 | refused native `change` | as the row above, with a `change` listener on the items | a native `change` may follow the refused `input` (EF-2 recorded); the group's `ui-value-change` count is zero | 3 | 1 | `RADIO-GROUP-003 a refused input records the engine's change sequence` |
| 003 | brief 004, 5.4 | read-only pointer selection | `readOnly`; click the express label; click the express input | no request; no `input` or `change`; accepted item unchanged and checked | 3 | 1 | `RADIO-GROUP-003 a read-only pointer selection is refused without events` |
| 003 | 5.4 | read-only arrow keys move focus only | `readOnly`; focus standard; ArrowDown, ArrowDown, ArrowUp | focus moves to express, pickup, express; nothing is checked; no request or `input`/`change` | 3 | 1 | `RADIO-GROUP-003 read-only arrows move focus without checking` |
| 003 | 5.4 | read-only Space | `readOnly`; focus express; Space | nothing changes; no request | 3 | 1 | `RADIO-GROUP-003 read-only Space changes nothing` |

### RADIO-GROUP-004 disabled, read-only, required and form association

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 004 | brief 004 | group disabled: no focus, no selection | `disabled`; Tab from outside; click a label | no item receives focus; no request; `aria-disabled="true"` on the surface; `disabled` token on the root | 3 | 1 | `RADIO-GROUP-004 a disabled group takes no focus or selection` |
| 004 | brief 004 | group disabled keeps the value and its submission | `disabled`, `value: 'express'` | `value` is `express`; FormData has no `delivery` entry (disabled items do not submit) | 3 | 1 | `RADIO-GROUP-004 a disabled group keeps its value but submits nothing` |
| 004 | brief 004 | read-only is focusable, submits and validates unchanged | `readOnly`, `value: 'express'`, required | Tab reaches the checked item; FormData has `delivery=express`; validity unchanged | 3 | 1 | `RADIO-GROUP-004 a read-only group is focusable and submits its value` |
| 004 | brief 004, RG-04, EF-5 | required blocks submission and focuses the first enabled item | F-FORM with `required`, submit | the browser reports the missing value; every enabled item reports `valueMissing`; focus moves to standard; no `submit` event | 3 | 1 | `RADIO-GROUP-004 required blocks submission and focuses the first enabled item` |
| 004 | RG-04 | required with the last item disabled | source case: pickup disabled, required; submit | validity still applies to the enabled items; the submit is blocked | 3 | 1 | `RADIO-GROUP-004 required still applies when the last item is disabled` |
| 004 | RG-04 | required is satisfied by selection and cleared | select express; check validity | `required` removed from enabled items; `validity.valid` true for each; `aria-required` on a radiogroup stays while `required` is set | 3 | 1 | `RADIO-GROUP-004 selecting an item satisfies required` |
| 004 | RG-12 | a checked item that is disabled does not satisfy required | express checked and then disabled by the host; submit | FormData has no entry; required applies to the enabled items; the submit is blocked | 3 | 1 | `RADIO-GROUP-004 a checked but disabled item does not satisfy required` |
| 004 | brief 004, 2.4 | external association through `form` | items with `form="ext"`, a form outside the group | FormData of the external form holds the checked entry; the field's form is that form | 3 | 1 | `RADIO-GROUP-004 items associated by form attribute submit with that form` |

### RADIO-GROUP-005 dynamic items

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 005 | brief 005, RG-05 | remove the checked item | uncontrolled, express accepted; remove express; `refresh()` | `value` stays `express`; no item checked; FormData empty; no request or change | 3 | 1 | `RADIO-GROUP-005 removing the accepted item keeps the value and checks nothing` |
| 005 | brief 005 | disable the accepted item, then the last enabled item | express accepted; host sets `disabled` on express, then on the others; `refresh()` | the carrier moves; the value is kept; required applies when no enabled item matches | 3 | 1 | `RADIO-GROUP-005 disabling the accepted item keeps the value and moves the carrier` |
| 005 | 6.1 REFRESH | insert the accepted value later | `value: 'pickup'` with no item; insert pickup; `refresh()` | pickup is checked silently; no request | 3 | 1 | `RADIO-GROUP-005 an inserted item matching the accepted value is checked` |
| 005 | 6.1 REFRESH, EF-6 | host script assigns a checked item | uncontrolled: `item.checked = true` on pickup, `refresh()`; controlled: the same | uncontrolled: pickup becomes the accepted value silently; controlled: the accepted value is restored at the next reconcile; no request in either | 3 | 2 | `RADIO-GROUP-005 a script-assigned checked item is adopted (<mode>)` (generated) |
| 005 | 2.3 | reorder items | move pickup before standard; `refresh()` | tab order follows the new DOM order; accepted value unchanged | 3 | 1 | `RADIO-GROUP-005 reordering keeps the value and follows DOM order` |

### RADIO-GROUP-006 reset

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 006 | brief 006 | uncontrolled reset to `null` | express selected; reset | nothing checked; one `change` with `reason: 'reset'` and `value: null`; FormData empty | 3 | 1 | `RADIO-GROUP-006 uncontrolled reset to null clears the selection` |
| 006 | brief 006 | uncontrolled reset to a non-null default | `defaultValue: 'standard'`, express selected; reset | standard checked; one `change` with `reason: 'reset'` | 3 | 1 | `RADIO-GROUP-006 uncontrolled reset restores a non-null defaultValue` |
| 006 | RG-07, EF-7 | reset to the markup `checked` baseline when `defaultValue` is omitted | `checked` on pickup, express selected; reset | pickup checked; one `change` with `reason: 'reset'` | 3 | 1 | `RADIO-GROUP-006 reset restores the checked attribute when no defaultValue is given` |
| 006 | brief 006 | controlled reset requests the baseline, auto-commits nothing | controlled `value: 'express'`, baseline standard; reset; host refuses | one request with `reason: 'reset'` and `value: 'standard'`; the accepted value stays express | 3 | 1 | `RADIO-GROUP-006 a controlled reset requests the baseline and commits nothing` |
| 006 | RG-07, source parity | reset while disabled or read-only changes nothing | `disabled` (and, separately, `readOnly`) with express selected; reset | selection unchanged; no request; no notification | 3 | 2 | `RADIO-GROUP-006 a reset while <disabled\|read-only> changes nothing` (generated) |

### RADIO-GROUP-007 focus boundary

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 007 | brief 007, RG-06 | focus enters and leaves the group once | Tab in; ArrowDown to express; ArrowDown to pickup; Tab out | `ui-focus-change` `{focused: true}` once on entry and `{focused: false}` once on leaving; none for the two arrow moves. WebKit pointer focus is recorded separately (D-017) | 3 | 1 | `RADIO-GROUP-007 focus changes only at the group boundary` |
| 007 | brief 007 | native per-item focus events still fire | the same sequence, listeners on the items | `focusin` and `focusout` fire for each item, with `relatedTarget` set for internal moves | 3 | 1 | `RADIO-GROUP-007 native focus events still fire for each item` |
| 007 | 6.1 | the handle `focus()` | no selection then express checked, `focus()` each time | focuses the first enabled item with nothing checked, else the checked item | 3 | 1 | `RADIO-GROUP-007 focus() goes to the checked item, else the first enabled item` |

### RADIO-GROUP-008 initialisation, naming and upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 008 | brief 008 | fieldset surface | F-RG | the legend names the group; each item is named by its wrapping label; the description is the group's `aria-describedby` (ARIA snapshot); no generated IDs on items; no `role` written on the fieldset | 3 | 1 | `RADIO-GROUP-008 a fieldset group is named by its legend and described by its description` |
| 008 | brief 008, RG-02, EF-9 | root surface without a fieldset | F-ROOT | the root has `role="radiogroup"`, `aria-labelledby` from the label part, and `aria-required` while `required`; ARIA snapshot matches | 3 | 1 | `RADIO-GROUP-008 a root surface becomes a radiogroup named by its label` |
| 008 | brief 008, RG-02 | marked surface | F-MARK | the marked `div` gets `role="radiogroup"`; the root gets no role; restored on destroy | 3 | 1 | `RADIO-GROUP-008 a marked surface is the radiogroup` |
| 008 | brief 008 | a property set before upgrade | unregistered test tag subclass of the production element; `options` set before registration | the options are recovered and the group attaches once ready | 3 | 1 | `RADIO-GROUP-008 options assigned before upgrade are recovered` |

### RADIO-GROUP-009 options replacement and refresh

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 009 | brief 009 | complete replacement removes stale options | `validate`, `invalid`, `orientation: 'horizontal'`, `readOnly`; then `update({})` | `validate` and `invalid` disappear; orientation returns to vertical; read-only attributes and tokens are restored; the field is re-observed | 3 | 1 | `RADIO-GROUP-009 a complete options snapshot replaces the previous one` |
| 009 | brief 009, 2.3 | replace label, description and error parts, then refresh | new parts; `refresh()` | the old generated IDs are removed; the new parts are attached; nested boundaries are untouched | 3 | 1 | `RADIO-GROUP-009 replaced parts are rediscovered after refresh` |
| 009 | brief 009 | `update()` emits nothing | change `value` and `defaultValue` through `update` | no `ui-value-request`, no `ui-value-change`, no `ui-focus-change` | 3 | 1 | `RADIO-GROUP-009 update emits no request or notification` |
| 009 | 4.1 orientation | orientation reflects on the root and the surface | `orientation: 'horizontal'` on a `radiogroup` surface | `data-ui-orientation="horizontal"`; `aria-orientation="horizontal"` on the surface | 3 | 1 | `RADIO-GROUP-009 orientation is projected on the root and the radiogroup` |

### RADIO-GROUP-010 controlled channel

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 010 | brief 010 | reject one, accept another synchronously, then an external replacement | controlled; host refuses standard, accepts express inside the handler; then `update({value: 'pickup'})` | committed value, checked item and FormData agree at each step; the update emits no request | 3 | 1 | `RADIO-GROUP-010 reject, accept and replace keep committed value, DOM and FormData in agreement` |
| 010 | brief 010 | value null both ways | controlled `null` to express to `null` through updates | nothing checked at each `null`; express checked when set; no request for any update | 3 | 1 | `RADIO-GROUP-010 a controlled null value is an empty selection both ways` |

### RADIO-GROUP-011 lifecycle and races

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 011 | brief 011, 6.1 | disconnect while a controlled request is pending | host holds its decision in a deferred promise; remove the fixture; resolve the promise with a value | the late resolution is ignored; no request after destroy; no `ui-focus-change` at removal; `expectReleased` passes | 3 | 1 | `RADIO-GROUP-011 a late decision after removal is ignored` |
| 011 | brief 011, RG-08 | disconnect and reconnect | uncontrolled, express selected; move the element to a new fixture | the new attachment starts from express (restored); controlled starts from its options | 3 | 1 | `RADIO-GROUP-011 reconnect keeps an uncontrolled selection and takes a controlled one from options` |
| 011 | 6.1 | an update inside the request handler | host calls `update({value: 'pickup'})` synchronously during `ui-value-request` for express | the OPTIONS is queued until REQUESTED; the final accepted value is pickup; one request | 3 | 1 | `RADIO-GROUP-011 an update inside the request handler is ordered after the request` |
| 011 | brief 011 | removed element raises no focus change | focus inside the group; remove the fixture | no `ui-focus-change` dispatched after removal | 3 | 1 | `RADIO-GROUP-011 removal while focused raises no focus change` |

### RADIO-GROUP-012 independence and ownership

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 012 | brief 012 | two instances with different names | two groups on one page, names `a` and `b`; arrows in the first | the second group is unaffected; values and FormData are independent | 3 | 1 | `RADIO-GROUP-012 two groups with different names do not interact` |
| 012 | brief 012, 2.3 | nested radio group | an outer group containing an inner `ui-radio-group` | the inner items are not owned by the outer group; each group reports its own value | 3 | 1 | `RADIO-GROUP-012 items inside a nested group are not owned by the outer group` |
| 012 | brief 012, 5.1 | destroy restores only unchanged owned attributes | host sets `aria-describedby` on the surface and disables one item; destroy | owned `disabled` and `aria-disabled` are restored only where unchanged; the host's `aria-describedby` and its own `disabled` survive | 3 | 1 | `RADIO-GROUP-012 destroy keeps later host writes` |

### RADIO-GROUP-013 repeatability

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 013 | brief 013 | the representative sequence runs twice | select, reset, required submit, dynamic insert, destroy; run twice on the page | leak and reset assertions return to the recorded baseline each time | 3 | 1 | `RADIO-GROUP-013 the sequence is repeatable on one page` |
| 013 | brief 013 | the reversed order | the same cases in reverse | same baseline | 3 | 1 | `RADIO-GROUP-013 the reversed order leaves the same baseline` |

### New requirements (101 onward)

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 101 | 2.3 | zero items | a group with only a label | ready; `value` is `null`; no error | 3 | 1 | `RADIO-GROUP-101 a group without items is valid` |
| 101 | 2.3 | item is not a radio | `checkbox`, `text`, and a `div` with `data-ui-part="radio"` | reported with the type or tag named (consumed with `suite.consumeBrowserErrors`); unready | 3 | 3 | `RADIO-GROUP-101 a <checkbox\|text\|div> radio part is reported` (generated) |
| 101 | 2.3 | missing or empty value | `value` absent; `value=""` | reported; unready; fixing it attaches | 3 | 2 | `RADIO-GROUP-101 an item with no usable value is reported (<case>)` (generated) |
| 101 | 2.3 | duplicate value | two items with `value="express"` | reported with the value named; unready; fixing attaches | 3 | 1 | `RADIO-GROUP-101 duplicate item values are reported` |
| 101 | RG-05 | missing or differing name | one item without `name`; two items with `name` `a` and `b` | reported with the rule named; unready; fixing attaches | 3 | 2 | `RADIO-GROUP-101 a radio group needs one shared name (<case>)` (generated) |
| 101 | 2.3 | ambiguous surface | two owned fieldsets and no marker; two `group` parts | reported; unready; adding one marker resolves the first | 3 | 2 | `RADIO-GROUP-101 an ambiguous group surface is reported (<case>)` (generated) |
| 101 | 2.3 | duplicate label, description or error parts | two of each | reported with the part named; unready; fixing attaches | 3 | 3 | `RADIO-GROUP-101 duplicate <label\|description\|error> parts are reported` (generated) |
| 101 | 2.3 | structure becomes invalid, then recovers | after attach, change an item's `type` to `text`, then back | fails and is reported; restoring the type reattaches; the uncontrolled value survives | 3 | 1 | `RADIO-GROUP-101 switching an item type fails and recovers` |
| 101 | shared 5 | direct attachment errors | `attachRadioGroup` on a disconnected root, and twice on one root | throws both times | 3 | 2 | `RADIO-GROUP-101 direct attachment <disconnected\|twice> throws` (generated) |

### RADIO-GROUP-102 option validation

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 102 | 3.1 | invalid option values | `value: 1`, `value: ['a']`, `defaultValue: 1`, `defaultValue: ['a']`, `restoredValue: 1`, `orientation: 'diagonal'`, `disabled: 'no'`, `readOnly: 1`, `required: 'x'`, `invalid: 'y'`, `validate: true`, `validationBehavior: 'x'`, `onValueRequest: 1`, to `attachRadioGroup` and `update` | `TypeError` before anything changes; state, DOM and handle unchanged | 3 | 13 | `RADIO-GROUP-102 option <name> with a bad type throws TypeError` (generated) |
| 102 | D-038 | element refusal | `.options = {value: 1}` on a ready element | the setter throws; the last accepted snapshot stays; still ready | 3 | 1 | `RADIO-GROUP-102 a refused element snapshot is rolled back` |
| 102 | 6.1 | control-mode switch | controlled attachment, `update` without `value` | `TypeError`; the attachment is unchanged | 3 | 1 | `RADIO-GROUP-102 a controlled group cannot become uncontrolled` |

### RADIO-GROUP-103 event details and bubbling

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 103 | 3.3, RG-09 | request detail | a pointer selection and a reset | the request detail is exactly `{value, reason, originalEvent}` with `reason` `input` then `reset` | 3 | 1 | `RADIO-GROUP-103 the request carries value, reason and the native event` |
| 103 | 3.3 | events bubble and are composed | listeners on an ancestor of the group | `ui-value-request`, `ui-value-change` and `ui-focus-change` reach the ancestor; `event.target` is the host | 3 | 1 | `RADIO-GROUP-103 group events bubble and are composed` |
| 103 | 3.3 | exactly one `ui-value-change` per accepted selection | uncontrolled; several selections, one refused | one change per accepted selection; none for the refused one | 3 | 1 | `RADIO-GROUP-103 one change per accepted selection` |

### RADIO-GROUP-104 press projection

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 104 | RG-10 | keyboard press phases on the item | focus express; Space down and up | `ui-press` on express with `start`, `end`, `up`, `change` in the press service's order; every event bubbles and is composed and not cancelable | 3 | 1 | `RADIO-GROUP-104 ui-press is dispatched on the item for keyboard presses` |
| 104 | RG-10 | pointer press on the label | press the label of express | `pressed` token on the item during the press, removed on release; `ui-press` targets the item | 3 | 1 | `RADIO-GROUP-104 a pointer press on the label marks the item pressed` |
| 104 | RG-10 | disabled item | disabled express; press | no `ui-press`; no `pressed` token | 3 | 1 | `RADIO-GROUP-104 a disabled item emits no press` |

### RADIO-GROUP-105 state projection

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 105 | 7 | root tokens follow the options | disabled, readonly, invalid, empty, dirty, touched in turn | each token on the root only while true; canonical order; no `required` token | 3 | 1 | `RADIO-GROUP-105 root state tokens follow the group state` |
| 105 | 7 | the checked token mirrors the accepted item | select, reset, script adoption | the `checked` token is on the item whose value equals the accepted value and matches the native property | 3 | 1 | `RADIO-GROUP-105 the checked token mirrors the accepted item` |

### RADIO-GROUP-106 validation display and behaviour

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 106 | brief 106, form 4.2 | native invalid display | F-FORM with `required`; submit; then select | on submit `aria-invalid="true"`, the `invalid` token and the error text are shown; selecting clears them | 3 | 1 | `RADIO-GROUP-106 a blocked submit shows the group's error and selecting clears it` |
| 106 | RG-04 | aria mode | `validationBehavior: 'aria'`, `required` | no native `required` on items; the form submits; `aria-invalid` and the error are shown while empty | 3 | 1 | `RADIO-GROUP-106 aria validation does not block submission` |
| 106 | 3.1 | controlled `invalid` | `invalid: true` with no message; then `invalid: false` with native invalid | displayed invalid without text; `false` suppresses the native result | 3 | 1 | `RADIO-GROUP-106 controlled invalid displays and suppresses` |

### RADIO-GROUP-107 ui-form integration

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 107 | brief 107, 2.4 | server errors keyed by item names | `ui-form` with `validationErrors: {delivery: 'Choose a delivery.'}` | the group displays the server error on its surface, with the error text | 3 | 1 | `RADIO-GROUP-107 a server error for the item name is shown on the group` |
| 107 | 2.4 | a form reset clears server errors | after the case above, reset | the group's server error is cleared and the form's `remainingServerErrors` excludes it | 3 | 1 | `RADIO-GROUP-107 a form reset clears the group's server error` |
| 107 | 2.4 | `ui-form` does not bind the group | `ui-form` with the group inside | `FormHandle.validation('delivery')` returns `null`; the group's own `validation()` is the result | 3 | 1 | `RADIO-GROUP-107 ui-form does not bind a radio group` |
| 107 | 2.4 | form-level invalid token | the group invalid inside a form | the form root carries the `invalid` token while the group is invalid | 3 | 1 | `RADIO-GROUP-107 a group's invalid state counts toward the form` |

### RADIO-GROUP-108 validation argument and carrier

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 108 | RG-11 | `validate` receives the accepted value | `validate` records its argument; select, then refuse a second selection | the recorded values are the accepted values (`null` first); the refused value is never passed | 3 | 1 | `RADIO-GROUP-108 validate sees only accepted values, null when empty` |
| 108 | 5.5 | the custom message follows the carrier | `validate` fails for express; disable the first item; submit | the message is on the first enabled item's validity; the surface shows the error; focus goes to the carrier | 3 | 1 | `RADIO-GROUP-108 a custom error sits on the first enabled item` |

### Counts

Computed from the matrix above (one row per line, "Cases" column summed):

| Requirement | Cases |
| --- | --- |
| 001 | 6 |
| 002 | 11 |
| 003 | 9 |
| 004 | 8 |
| 005 | 6 |
| 006 | 6 |
| 007 | 3 |
| 008 | 4 |
| 009 | 4 |
| 010 | 2 |
| 011 | 4 |
| 012 | 3 |
| 013 | 2 |
| 101 | 17 |
| 102 | 15 |
| 103 | 3 |
| 104 | 3 |
| 105 | 2 |
| 106 | 3 |
| 107 | 4 |
| 108 | 2 |
| **Total** | **117** |

The total is about three fifths of checkbox-group's 188. Every finite variant (the two orientations, the three surfaces, the two behaviours, the two control modes, the enabled, disabled and read-only states), every legal transition in the owner table, every documented ignored or rejected input that a user can reach, and every structural error in 2.3 has at least one case. Machine coverage supplements, and never replaces, these observable cases.

Requirement 010 is one controlled channel, so one row per controlled behaviour is enough; the other channels of the brief do not exist in this family. Requirement 013 is the shared repeatability evidence the harness already gives (the same accepted position as checkbox-group A-R2-5).

## 10. Assignment boundary

- Allowed paths: `packages/design-system/src/behaviours/radio-group/`, `packages/design-system/src/elements/radio-group.ts`, `packages/design-system/tests/browser/radio-group.spec.js`, `packages/design-system/docs/components/radio-group.md`, `packages/design-system/docs/implementation/contracts/radio-group.md`, `packages/design-system/docs/implementation/reports/radio-group.json`.
- Forbidden shared paths: as listed in `assignments-radio-group.json` (`internal/`, `elements/base.ts`, `tests/browser/support/`, package and config files, `src/index.ts`, other files under `docs/implementation/`). RG-06 needs `ui-focus-change` registered in `src/internal/events.ts`, which is orchestrator-owned. The form family is used as it is at revision 2; this contract requests no change to it.
- One browser test file: `tests/browser/radio-group.spec.js`, with the `componentFile` options in section 9. Browser projects: `chromium`, `firefox`, `webkit`.
- Commands (from the worktree, after the `node_modules` symlink): from `packages/design-system`, `npm run build:browser`, then `KEEL_TEST_PORT=43234 KEEL_TEST_OUTPUT=test-results/radio-group npx playwright test -c playwright.config.js tests/browser/radio-group.spec.js --workers=1 --project=chromium`, then the same without `--project`; plus `npx tsc -p tsconfig.json --noEmit` and `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/radio-group src/elements/radio-group.ts tests/browser/radio-group.spec.js`.
- Documentation output: `packages/design-system/docs/components/radio-group.md` (the public contract in prose, with the markup of 2.2) and the worker report JSON.
- Blocked dependencies: **RG-06** (registering `ui-focus-change`). Everything else needs an orchestrator answer to RG-01 to RG-14, and the measurements of section 5.7. Those measurements are Phase B work for this worker, and none of them changes a shared file.

## 11. Differences, proposals and issues

### 11.1 Source differences

Nothing below is approved. The authority for every row is "pending orchestrator".

| ID | Source behaviour | Keel behaviour | Reason | Affected requirements |
| --- | --- | --- | --- | --- |
| SD-1 | the group renders a `div` with `role="radiogroup"`, and its items are React `Radio` components that read state through context | one root `ui-radio-group`; items are native inputs owned by the group (RG-01); the surface is a fieldset (group role), a marked element or the root (`radiogroup`) (RG-02) | native-first and shared rule 3; nested `ui-*` elements are excluded from part queries | 008, 101 |
| SD-2 | each item can override the group (`isDisabled`, `isReadOnly`, `isRequired`, `isInvalid`, its own press callbacks) | an item's own native `disabled` is respected. Group constraints apply to every item. There is no per-item `required` or validation override | the host owns bare inputs; per-item overrides would need a second validation channel per item | 004, 106 |
| SD-3 | the group name is generated when none is given, and applied to every radio | the host writes the native `name` on each item and the structure is invalid when names are empty or differ (RG-05). No generated name | no second writer for a host-owned field; the native grouping key must be visible in the markup | 001, 101, 108 |
| SD-4 | each item's `aria-describedby` also lists the group's description and (when invalid) error | the group's description and error are referenced from the surface only; item `aria-describedby` stays host-owned | one writer per field; no repeated announcements | 008, 106 |
| SD-5 | `onChange(string)` is both the request and the notification | request (`ui-value-request`) and, uncontrolled only, `ui-value-change` | shared request and acceptance protocol (D-044) | 001, 003, 103 |
| SD-6 | `isRequired` is satisfied by any non-null value, including one that names no enabled item | required applies while no enabled owned item matches the accepted value (RG-04, RG-12), so a value naming only a disabled item fails `required` | the browser's `valueMissing` follows the checked enabled radio, so the two must agree for the submission to match the validity | 004 |
| SD-7 | no `required` token; `required` is an attribute on the native items and `aria-required` on a `radiogroup` surface | the same, recorded because the audit's token list has no `required` token | native `required` already carries the fact | 004, 105 |
| SD-8 | a controlled reset requests the value the group had at mount (`defaultSelectedValue`) | a controlled reset requests the Keel baseline (`defaultValue`, else the markup's `checked` item) (RG-07) | the browser's reset restores the attribute baseline, and dirty compares against that baseline (as checkbox-group SD-10) | 006 |
| SD-9 | group-level `onFocus`, `onBlur` and `onFocusChange` are `useFocusWithin` callbacks | `ui-focus-change` (RG-06), which the orchestrator must register. Native `focusin` and `focusout` remain for each item | the brief requires boundary-only notifications; the source's callbacks are boundary-only too | 007, 011 |
| SD-10 | `setSelectedValue` ignores calls while read-only or disabled, and reset goes through it | implemented as source behaviour (5.4, 6.1 `RESET`): a reset while read-only or disabled changes nothing | source parity; recorded here so the orchestrator sees it, not as a difference | 006 |
| SD-K1 | arrow keys are handled by the group: the mapping of `useRadioGroup` is the source's rule (5.4), and movement is focus plus `setSelectedValue` | while enabled, arrows are native (EF-3 decides how the engine maps right-to-left and vertical keys); read-only uses the source mapping | the native-first rule (RG-03). If EF-3 shows an engine that differs from the source in right-to-left horizontal, native behaviour is kept while enabled and the two paths disagree there. Recorded, not silently accepted | 002, 003 |
| SD-K2 | the source's mapping: vertical groups still move on Left and Right, and right-to-left flips horizontal keys only | the read-only path uses a pure mapping that has the same rule. The shared `moveForKey` is not used, because it returns no move for vertical Left and Right, and flips the horizontal keys in vertical right-to-left groups | the shared helper is not source parity; the family does not change it | 003 |
| SD-11 | `validationDetails` is the `ValidityState` of a native control it does not own | a snapshot of the carrier's `ValidityState`. A group `required` radio's `valueMissing` is group-wide natively, so the snapshot is the group's real state | native validity lives on the items | 106 |
| SD-12 | `validate(value)` is typed `(value: string)` and is called only for a value | `validate(value: string \| null)`, called with the accepted value, `null` when empty (RG-11) | the form family's field semantics; `validate` must see the empty state to report it | 108 |

### 11.2 Smaller points recorded

- D-1. A missing or empty `value` attribute would submit an empty entry or collide with another item; the group rejects it as invalid input.
- D-2. `validationState` (deprecated) has no Keel counterpart.
- D-3. `RadioGroupContext`, `RadioGroupStateContext`, `RadioContext`, `RadioFieldContext`, `ContextValue`, `SlotProps`/`slot`, `RenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `StyleRenderProps`, `DOMRenderFunction`, `DOMRenderProps`/`render`, `className`, `style`, `children` functions and `suppressHydrationWarning` are React integration or appearance (**integration deferred / appearance deferred**).
- D-4. Type-only declarations of the closure have no runtime counterpart beyond the rows of 4.1.
- D-5. The React exports `Radio` and `RadioGroup` in `src/native/controls.tsx` (re-exported by `src/index.ts`) are untouched by this family. Their `RadioGroup` renders a `fieldset` with a `legend` prop and is a different API; migrating consumers is a separate orchestrator decision (RG-14).
- D-6. The source's `RadioGroup` default `validationBehavior` is `native` at component level; the hook's default is `aria`. Keel follows the component (`native`).
- D-7. Item identity is the native `value`, not `data-ui-key`, as for checkbox-group D-7.
- D-8. A hover state is `:hover` only. The source's `isHovered` is a pointer-enter projection that Keel does not add.
- D-9. A group `name` shared with a radio outside the group (in the same form) would be grouped natively with it. The controller cannot prevent that and does not scan for it. It is a host rule, documented in the consumer doc.

### 11.3 Evidence boundary

Touch is not required by any row. ARIA snapshots establish what each engine's accessibility tree exposes for role, name, checked state, `required` and description (EF-9). They do not establish screen-reader behaviour. Real input is used for pointer, Space, Tab, Shift+Tab and arrow keys. `input.click()` and `label.click()` are programmatic activations and are named as such. No visual or appearance evidence is claimed (nothing is styled). The WebKit pointer-input loss under load (D-039, D-043) is mitigated by the shared helpers and keyboard paths; final verification runs without concurrent workers. The browser's own `required` message differs by engine and locale; case 106 compares it only with the same engine's own message.

### 11.4 Contract issues for the orchestrator

Decisions RG-01 to RG-14 in section 0. The ones that change the shape of the implementation are **RG-06** (blocking: the `ui-focus-change` registration), **RG-03** (keyboard ownership and the read-only path), **RG-04** (required on every enabled item, with the carrier fallback), **RG-08** (`restoredValue` with `null`), and **RG-05** (names are host-authored and validated). RG-14 records that the legacy React exports are untouched. No other shared service change is requested. The shared `moveForKey` is documented here as not source-parity for vertical right-to-left, and no change to it is requested.

### 11.5 Approval

Not approved. Proposed freeze: the orchestrator answers RG-01 to RG-14, registers `ui-focus-change` (RG-06), amends this document, increments the revision, and sets `sha256` and state `contract-ready` in `assignments-radio-group.json`. Phase B then runs the measurements of section 5.7 before any implementation code is written.

## Orchestrator freeze (revision 1)

Pending. Nothing in this section has been decided.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit c1183e2. These amendments override anything above that conflicts with them.

- **A-1.** RG-01, RG-02, RG-05, RG-07 to RG-11, RG-13 and RG-14 are approved as recommended. RG-14: the React `Radio` and `RadioGroup` in `src/native/controls.tsx` are untouched by this family; migrating them is recorded as a later decision, not this family's work.
- **A-2 (RG-06 rejected; consistency with checkbox-group SD-9).** No `ui-focus-change` event is registered. Group-boundary focus is observed with the native `focusin` and `focusout` events on the group host, with `relatedTarget` telling a boundary crossing from an internal move, exactly as checkbox-group decided. Record it as a compatibility difference. RADIO-GROUP-007 cases prove the observable guarantee: an arrow move between items gives `focusout`/`focusin` whose `relatedTarget` is inside the group; entering and leaving give a `relatedTarget` outside it, once each; and `:focus-within` on the host matches. If a later family needs an aggregate focus-within event, it is added centrally for all group families together.
- **A-3 (RG-03, keyboard).** Native arrow keys are the default while the group is enabled, because they keep the native `input` and `change` events and checkedness. The controller owns arrows only (a) while `readOnly`, moving focus without checking, and (b) for any key, direction or orientation where the section 5.7 measurement shows an engine's native behaviour differs from the source (`useRadioGroup`: ArrowRight/ArrowDown next and ArrowLeft/ArrowUp previous in both orientations, Left and Right swapped in RTL horizontal, disabled items skipped, wrapping at the ends). Where the controller takes over an enabled key, it prevents the default and calls `target.focus()` then `target.click()`, so the browser still produces the native `input` and `change` events and the ordinary request path runs. Measure EF-1 to EF-10 first; list in the report each engine/key combination taken over and the case that proves it.
- **A-4 (RG-04, required).** Native `required` goes on every enabled item (source parity: `useRadio` sets it on each input in native mode). Use the form family's group mode (D-065) for the single validity target and message, as checkbox-group does. Measure EF-5 (how many `invalid` events one `checkValidity()`/submit produces per group in each engine); if the form family's group mode cannot report once per group with that, return a contract issue with the measured facts before coding a workaround.
- **A-5 (RG-12 rejected; source parity).** `required` is satisfied by any non-null accepted value, as in the source. Write native `required` on the enabled items only while `required` is true and the accepted value is `null`. A controlled value naming no owned item, or only a disabled item, is valid for `required`. Remove SD-6 and adjust the affected rows.
- **A-6.** `moveForKey` in `src/internal/navigation.ts` is not changed. The family's own pure arrow mapping over `moveIndex` is accepted; record the RTL vertical difference as SD-K2.
- **A-7.** All other SD items are recorded compatibility differences, not user-approved deviations. Use `pointerPress`/`pointerPressAt` (D-047). Run engines one at a time with one worker (D-048) on port 43234.
- **A-8.** Before implementing: delete your untracked draft of this contract, merge `components/implementation` into `comp/radio-group`, and confirm the frozen hash.

## Orchestrator correction (revision 2)

Recorded at integration of `6ee3b96`, after reviewing the measured engine facts and contract issues CI-1 to CI-4.

- **A-R2-1 (CI-1, backward Tab entry).** Accepted as engine behaviour, not a takeover. The source renders native same-name radios and leaves sequential focus to the browser, so in each engine the source behaves exactly as the native group does: forward Tab enters the first radio everywhere; backward Tab into a group with nothing checked enters the last-focused radio in Chromium, the first in Firefox and the last in WebKit. RADIO-GROUP-002 asserts each engine's result.
- **A-R2-2 (A-3 takeovers, measured).** The controller owns: every arrow at an end of the group (WebKit does not wrap); Left and Right in a right-to-left group in both orientations (no engine matches the source in both); and every arrow while read-only (focus only). Takeover is `focus()` then `click()`, so the native `input` and `change` still fire. Right-to-left is the group's computed direction (`directionOf`), as every Keel family uses; the source reads the locale. Recorded as a difference.
- **A-R2-3 (CI-3, refresh).** Acknowledged: on refresh a newly checked item is adopted; a removed checked item keeps the value; a script unchecking a still-present checked item makes the value `null`. This satisfies both 6.1 and the removal row in 6.3.
- **A-R2-4 (CI-4, EF-5).** One `invalid` event per enabled radio is native in all three engines; the form family's group mode handles it idempotently and reports once.
- **A-R2-5 (CI-2, evidence gap).** The DOM attributes `aria-required`, `aria-readonly` and `aria-orientation` are asserted; their exposure in each engine's accessibility tree is not, because Playwright's ARIA snapshot does not report them. Recorded as an assistive-technology evidence gap.
- **A-R2-6.** The `pressed` token is written on the item when its label is pressed (section 7); read-only arrows are always prevented.
