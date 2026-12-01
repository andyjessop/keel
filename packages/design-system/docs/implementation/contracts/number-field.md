# NumberField family contract

Status: **DRAFT, revision 1, drafted by the `number-field` worker (attempt `number-field-1`).** The orchestrator resolves the items in section 0 and freezes the text. Anything marked **Difference (D-n)**, **Proposal (P-n)** or **Issue (N-n)** is not approved until the orchestrator says so. The implementation in this worktree follows the recommendations in section 0 unless the orchestrator changes them.

## 0. Decisions for the orchestrator

| ID | Question | What I did | Section |
| --- | --- | --- | --- |
| N-01 | **Submitted value.** The source submits the parsed number from a hidden input (`NumberField.tsx` 193-201, value on line 198). The brief puts `name` on the visible input. | Follow the source (lesson 1, P-1 approved): the controller creates one `<input type="hidden">` carrying the host's `name` and `form`, whose value is the parsed number, or empty when NaN. The visible input loses its `name` while attached and gets it back on destroy. Combobox's hidden-input precedent. | 4, 5.3, 9 (008c, 008d) |
| N-02 | **Announcements.** The source calls a global `announce` (`useNumberField.ts` 142 on blur; `useSpinButton.ts` 153 on a focused change). Keel injects no live region (`internal/announce.ts`). | The host supplies an optional, persistent, empty `status` part. The controller passes it to the shared `createAnnouncer(life, status, 'assertive')` at the source's two points. Without the part nothing is announced and nothing is created, as calendar does (`calendar/index.ts` 208-211). No generated region. | 2.1, 2.3, 5.3 |
| N-03 | **`ui-value-commit`.** The brief asks for the slider's commit semantics (D-069). NumberField has no `onChangeEnd` in the source. | Not registered for this family. Every committed change already produces `ui-value-request` then `ui-value-change`. Please confirm. | 3.3 |
| N-04 | **Edit requests.** D-044 reserves `ui-input-request` for an edit buffer separate from the committed value. | Use `ui-input-request` for each proposed edit (reasons `input`, `composition`). A cancelled edit reverts the text, as the source's `onChange` does. | 3.3 |
| N-05 | **Edit prevention timing.** The source prevents invalid edits in `beforeinput` (`useFormattedTextField.ts` 44-106), so the caret stays put. Text-field reverts after the `input` event. | Accept the text-field protocol. Caret position after a refused edit can differ. Recorded as D-02. | 5.2 |
| N-06 | **Text-field lag (A-R2-2).** Not hit. Text-field updates its accepted text on a native reset and reports it through `onValueChange` with reason `reset`; this family reads that report in a later task, so it never reads a stale DOM value in the same task. | No change to text-field. If a later case hits the lag, I stop and report. | 5.4 |
| N-07 | **The group is not an `attachGroup` instance.** `attachGroup` writes `data-ui-root` on its element, so the input inside it is not owned (found 0 input parts). | The group element is a plain wrapper with owned `role="group"`, `aria-disabled` and `aria-invalid`, matching the source's `groupProps` (`useNumberField.ts` 416-422): `aria-disabled` is written as the host gave it (`true`, or `false` when explicitly false, absent when undefined); `aria-invalid="true"` only when invalid, absent otherwise. Focus-within and the group state tokens are not reproduced. Accepted by the orchestrator as a recorded difference. | 1, 2.1, 5.3 |
| N-08 | **Editor and repeat on machines.** Conventions §5 requires `defineMachine`/`createOwner`. | Done: `number-editor` and `stepper-repeat` are flat machines in `machine.ts` (section 6). Rejected deviation, now resolved. | 6 |

Inputs checked: assignment `assignments-number-field.json` (base `a76006c`, source `aadf9e2`), conventions, brief, audit chapter C15, slice (type inventory only; its member lookup did not resolve, so the source files were read directly), `decisions.json` D-006, D-007, D-014, D-022, D-027, D-044, D-049, D-056, D-065, D-067, D-068, D-069, D-070, and the search-field contract (sections 1-2, freeze, corrections).

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family, public name | `number-field`, NumberField |
| Owned parts | `NumberField` only (the root). Its `input`, `label`, `description`, `error` parts belong to the text-field and form families. Its `increment`, `decrement` parts belong to the button family. Its `group` part belongs to the group family |
| Element tag | `ui-number-field` (new) |
| Closest integrated family | `search-field`. It composes text-field, button and group the same way: `attachTextField` on the input, `attachButton` on the stepper parts, and one bounded owner for its own keys. Followed for D-065 (field group mode), validation defaults, label focus, and the `refresh` acknowledgement. The value-commit rule follows slider only where the source has one (N-03) |
| Dependencies | `text-field` (`attachTextField`, revision 2, uncontrolled edit buffer), `button` (`attachButton` with `excludeFromTabOrder`, `preventFocusOnPress`, `onPressPhase`, `onAction`), `group` (not used as an instance, N-07: the group element is written directly), `form` (through text-field) |
| Source | React Aria at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`: `NumberField.tsx` (RAC), `useNumberFieldState.ts` (stately), `useNumberField.ts`, `useSpinButton.ts`, `useFormattedTextField.ts`, `useScrollWheel.ts`, `utils/number.ts`, `createKeyboardShortcutHandler.ts`, `useKeyboard.ts`, `useButton.ts`, `intl/numberfield/*.json`, `intl/spinbutton/*.json` |
| Number library | `@internationalized/number` 3.6.9, already a dependency (D-007), used through `src/internal/locale.ts` (`numberFormatter`, `numberParser`, `localeOf`). No new npm dependency |
| Shared services | `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`, `unmodified`, `generateId`), `machine.ts` (`defineMachine`, `createOwner`, `accept`, `ignore`), `announce.ts` (`createAnnouncer`), `locale.ts` (`localeOf`, `numberFormatter`, `numberParser`), `form` (through text-field) |
| Implementation level | Level 3 enhancement. The visible input stays native `<input type="text">`. The two native stepper buttons and a hidden input (N-01) are used. Two flat machines own the committed number and the stepper repeat. Text-field keeps editing and validation |

## 2. Public anatomy

### 2.1 Parts

| Part | Element | Selector | Count |
| --- | --- | --- | --- |
| Root | `ui-number-field` (or a direct root) | `ui-number-field` | root |
| Input | native `<input>`, `type="text"` (written by the controller when absent), `inputmode` written by the controller | `[data-ui-part="input"]` | exactly one |
| Increment | native `<button type="button">` | `[data-ui-part="increment"]` | zero or one |
| Decrement | native `<button type="button">` | `[data-ui-part="decrement"]` | zero or one |
| Group | a plain element wrapping the input and buttons (not an `attachGroup` instance, N-07) | `[data-ui-part="group"]` | zero or one |
| Status | any element, host-supplied, empty and persistent | `[data-ui-part="status"]` | zero or one (N-02) |
| Label | native `<label for>` (form family) | `[data-ui-part="label"]` | zero or one |
| Description, error | text containers (form family) | `[data-ui-part="description"]`, `[data-ui-part="error"]` | zero or one each |

### 2.2 Markup and initialisation

```html
<ui-number-field default-value="2" min-value="1" max-value="10" step="1">
  <label for="quantity" data-ui-part="label">Quantity</label>
  <div data-ui-part="group">
    <button type="button" data-ui-part="decrement">−</button>
    <input id="quantity" data-ui-part="input" name="quantity" inputmode="decimal">
    <button type="button" data-ui-part="increment">+</button>
  </div>
  <span data-ui-part="status"></span>
  <span data-ui-part="error" hidden></span>
</ui-number-field>
```

```js
import '@keel/design-system/elements/number-field';

const field = document.querySelector('ui-number-field');
field.addEventListener('ui-value-request', (event) => {
  if (event.detail.reason === 'commit' && Number.isNaN(event.detail.value)) event.preventDefault();
});
field.options = { minValue: 1, maxValue: 10, step: 1, formatOptions: { style: 'decimal' } };
```

Direct attachment (no custom element):

```js
import { attachNumberField } from '@keel/design-system/behaviours/number-field';
const handle = attachNumberField(root, {
  defaultValue: 2, minValue: 1, maxValue: 10, step: 1,
  onValueRequest: ({ value, reason }) => true,
  onValueChange: ({ value, reason }) => {},
  onInputRequest: ({ value }) => true,
});
handle.update({ ... });   // complete snapshot
handle.refresh();
handle.destroy();          // idempotent
```

The `locale` is not an option. It comes from K19 (`localeOf(root)`: the nearest `lang`, then the document's, then the browser's).

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| zero or more than one `input` part | reported; unready; recoverable (text-field rule) |
| zero `increment` or `decrement` | no stepper; keys and wheel still step (source: the hook still handles them) |
| more than one `increment` (or `decrement`) | reported by `optionalPart`; unready |
| a stepper that is not a native `<button>` | attachment fails with `TypeError`; the text field attachment is destroyed |
| `status` absent | no announcement and nothing created (N-02) |
| a replaced input or stepper part | structure identity changes; the element reattaches |
| `minValue` greater than `maxValue` | reported as invalid configuration in the element; the attachment still runs (the source does not check) |

## 3. API

### 3.1 Options

| Option | Type | Default | Source |
| --- | --- | --- | --- |
| `value` | `number \| null` | undefined (uncontrolled). `null` or `NaN` is the controlled empty value | `value`, `useNumberFieldState.ts` 125, 134-136 |
| `defaultValue` | `number` | `NaN` (empty) | 126 |
| `minValue`, `maxValue`, `step` | `number` | undefined | 121-123 |
| `formatOptions` | `Intl.NumberFormatOptions` | undefined | 124 |
| `commitBehavior` | `'snap' \| 'validate'` | `'snap'` | 131 |
| `disabled`, `readOnly`, `required` | boolean | false | `isDisabled`, `isReadOnly`, `isRequired` |
| `invalid` | boolean | undefined | `Validation`, via text-field |
| `validate`, `validationBehavior` | text-field options | | `validationBehavior` |
| `wheelDisabled` | boolean | false | `isWheelDisabled`, `useNumberField.ts` 118 |
| `incrementLabel`, `decrementLabel` | string | undefined (localised) | `incrementAriaLabel`, `decrementAriaLabel` |
| `onValueRequest(request)`, `onValueChange(change)`, `onInputRequest(request)` | functions (direct attachment) | | the element replaces them with events (3.3) |

`update(options)` replaces the complete snapshot. Switching controlled and uncontrolled is rejected (text-field rule). Value and default are scalars for the element attributes: `default-value`, `min-value`, `max-value`, `step`, `format` is options-only (an object). Booleans use presence.

### 3.2 Handle

`update`, `refresh` (re-reads the DOM and the locale and re-formats the text, as the source's `useEffect` on format change, 193-208), `destroy` (idempotent), `focus`, `value` (the committed number, NaN for empty), `text` (the edit buffer), `validation()`.

### 3.3 Events

| Event | Detail | Cancelable | Notes |
| --- | --- | --- | --- |
| `ui-input-request` | `{value, reason: 'input' \| 'composition', originalEvent}` | yes | An edit buffer change. Cancelling reverts the text (N-04). Already registered in `UI_EVENTS` |
| `ui-value-request` | `{value: number, reason: 'commit' \| 'increment' \| 'decrement' \| 'increment-to-max' \| 'decrement-to-min' \| 'reset', originalEvent?}` | yes | A committed number that would change. Cancelling keeps the accepted number. Not emitted when the value would not change (source `useControlledState`, `Object.is`) |
| `ui-value-change` | `{value: number, reason}` | no | Only after an accepted uncontrolled change, never from `update()` |
| `ui-value-commit` | not registered | | N-03 |

All four names are already registered in `src/internal/events.ts`: `ui-input-request`, `ui-value-request`, `ui-value-change` and `ui-value-commit`. No registration is needed, and this family adds no new name.

## 4. API mapping

| Source member | Keel | Notes |
| --- | --- | --- |
| `NumberFieldProps.value`, `defaultValue`, `onChange` | `value`, `defaultValue`, `ui-value-request`, `ui-value-change` | `onChange` is the request protocol (`useNumberFieldState.ts` 155-159) |
| `minValue`, `maxValue`, `step` | options | 138-149 snap; validation in 3.1 |
| `formatOptions` | `formatOptions` | also governs parsing (4.1) |
| `commitBehavior` | `commitBehavior` | 147-153, 231 |
| `isWheelDisabled` | `wheelDisabled` | 203 |
| `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` | `disabled`, `readOnly`, `required`, `invalid` | text-field and group |
| `incrementAriaLabel`, `decrementAriaLabel` | `incrementLabel`, `decrementLabel` | 389-414 |
| `NumberFieldRenderProps` | `data-ui-state` tokens (`disabled`, `readonly`, `invalid`, `empty`) | `NumberField.tsx` 188-191; `required` is native |
| `NumberFieldState.inputValue` | the text-field's accepted text (`text`) | |
| `NumberFieldState.numberValue` (the parsed buffer, line 345) | not exposed; used internally for stepping | The source returns the parsed buffer, not the committed value. Kept internal |
| `NumberFieldState.increment`, `decrement`, `incrementToMax`, `decrementToMin` | the stepper parts and keys (5.1) | |
| `NumberFieldState.commit` | blur, Enter, paste (5.2) | |
| `NumberFieldState.validate` | the edit-buffer request (`isValidPartialNumber`) | |
| `NumberFieldState.canIncrement`, `canDecrement` | native `disabled` on the steppers | `useNumberField.ts` 398, 412 |
| `labelProps`, `inputProps`, `descriptionProps`, `errorMessageProps` | text-field and form families | |
| `groupProps` | owned `role=group`, `aria-disabled`, `aria-invalid` on the group part (N-07) | `useNumberField.ts` 416-422 |
| `FormReset` (`useFormReset`, 318) | text-field `reset` request, accepted as the committed `reset` reason | |
| `inputMode` (206-230) | written on the input from `formatOptions` and `min` (iOS and Android rules as in source) | |
| `NumberField` root `data-disabled` etc. | `data-ui-state` | |
| `FocusableProps`, `DOMProps` | inherited from text-field (native) | |

## 5. DOM ownership and semantics

### 5.1 Keys, steppers and wheel (source behaviour, one numeric scale)

- ArrowUp increments, ArrowDown decrements, PageUp increments, PageDown decrements, Home goes to `minValue` (or does nothing without one) and End goes to `maxValue`. Each handler calls `preventDefault` and `stopPropagation`, as the exact-match shortcut handler does (`createKeyboardShortcutHandler.ts`). Keys with `Alt`, `Control`, `Meta` or `Shift` do not match and fall through (`createKeyboardShortcutHandler.ts`, `useKeyboard.ts`). Repeats are allowed (`useSpinButton.ts` 129), composing keys are ignored (`useKeyboard.ts`). Keys are not handled when disabled or read-only (`useSpinButton.ts` 76).
- A stepper press: a mouse press steps at once (`useSpinButton.ts` 256-261). A touch press steps on release if the press did not spin (262-267, 280-283). Pointer repeat: 400 ms after a mouse press, then every 60 ms while the value can still move (179-205); 600 ms for touch. Release, pointer cancel, disable, reaching the limit and disconnect each stop it.
- Wheel: only on the input, only while focus is within the root, and only when not disabled, read-only or `wheelDisabled` (`useNumberField.ts` 185-204; `useScrollWheel.ts` 22-43). `ctrlKey` wheel is ignored. A horizontal-dominant wheel does not step but is still prevented. `deltaY > 0` increments (source parity, 194-197).
- A step starts from the parsed edit buffer, not the committed number (`safeNextStep`, `useNumberFieldState.ts` 243-266), snaps to the step, and moves in the requested direction. A decimal sum uses integer arithmetic (`handleDecimalOperation`, 378-400).

### 5.2 Edit buffer and commit

- Each proposed edit is checked with the partial-number validator (`isValidPartialNumber`), so `-`, `1.`, `1,` and the empty string are valid partial text, and a letter is not (`useNumberField.ts` 232-236). Invalid edits are refused (N-05).
- Commit (blur, Enter, paste of a whole field) parses the buffer. Empty text commits `NaN` (`useNumberFieldState.ts` 218-222). Unparseable text reverts to the formatted accepted value (225-228). Otherwise the value is snapped (commit behaviour `snap`), then formatted and re-parsed (231-232). A changed value produces `ui-value-request`.
- Enter commits and does not prevent the native form submission (`useNumberField.ts` 258-271).
- Paste that replaces the whole input is taken over: the pasted text, trimmed, is committed directly (238-255).
- When the accepted value changes, the buffer is re-formatted. For a controlled field that the host does not update, the buffer keeps the last displayed text (`useNumberFieldState.ts` 233-237).

### 5.3 Owned writes

The controller writes `data-ui-root="number-field"` last, the `type="text"` default on the input (when absent), `inputmode`, `aria-roledescription` (`numberField`, except iOS, `useNumberField.ts` 338), `aria-invalid` on the group, the stepper `aria-label`, `aria-labelledby` and `tabindex="-1"`, native `disabled` on the steppers, and `id` on a stepper only when a label reference needs one. Every write is restored on destroy only if unchanged (`lifetime`).

Also owned: one hidden `<input type="hidden" data-ui-generated="number-field">` appended to the root when the host gave a `name` (it carries `name`, `form` and the parsed number, and is disabled with the field). The visible input's `name` is removed while attached and restored on destroy. The host's status part gets the role and live attributes that `createAnnouncer` writes; they are restored on destroy and no element is created. The group part gets `role="group"`, `aria-disabled` and `aria-invalid` as in source `groupProps` (`useNumberField.ts` 416-422, N-07).

### 5.4 Form

Reset: the text-field observes the native reset (`reset` reason). The committed value becomes the default (`useFormReset`, 318). Validation: `required` is native (empty is `valueMissing`, never a zero). `commitBehavior: 'validate'` makes an out-of-range or off-step value invalid without changing it (source `useNativeValidation` 437-503), reported through the form's validation.

### 5.5 Everything this family never does

- It never parses with `parseFloat` (`useNumberFieldState` relies on the locale parser).
- It never substitutes zero for empty.
- It never prevents Enter's native submission.
- It never writes `role=spinbutton`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax` or `aria-valuetext` on the input (`useNumberField.ts` 330-345). The input is a textbox.
- It never reads `window.location` or the global `announce`.

## 6. State machines

Both machines live in `src/behaviours/number-field/machine.ts` and run on `defineMachine`/`createOwner` (conventions §5). Transitions are pure. The controller computes the facts a transition needs (the parsed text, the next step, whether a bound is reached) and passes them on the event. Effects do the DOM and host work, and report back by sending events.

### 6.1 `number-editor` (states `resting`, `detached`)

Context: `controlled`, `committed` (the accepted number, or the host's value when controlled), `pending` (one request awaiting the host) and `nextId`.

| Event | Effects | Guard or note | Next |
| --- | --- | --- | --- |
| COMMIT(reason, target) | `text` when target is null (revert) or equal to committed; otherwise `request` | target null means the text did not parse (source 225-228) | resting |
| STEP(reason, next) | `text` when equal to committed (source 273-276); otherwise `request` | next is snapped by the controller | resting |
| REQUESTED(id, cancelled) | cancelled or controlled: `text`; accepted: `text`, `accepted`, `hidden` | a stale id is ignored | resting |
| OPTIONS(controlled, committed, formatChanged) | controlled and changed: `text`, `hidden`; format changed: `text` | never a request | resting |
| INPUT | `hidden` | | resting |
| DESTROY | | | detached |

Every `text` effect also syncs the hidden input (N-01), so a native form reset, which fires no input event, still leaves the submitted value right.

### 6.2 `stepper-repeat` (states `idle`, `pressed`, `repeating`, `detached`)

Context: `direction`, `spinning` (a timer is scheduled, source `isSpinning`), `touchUp` and `generation`.

| From | Event | Effects | Next |
| --- | --- | --- | --- |
| idle | PRESS(direction, touch) | mouse or keyboard: `step`, `schedule` 400 ms (source 220-228); touch: `schedule` 600 ms, no step | pressed |
| pressed, repeating | TICK(generation, movable) | a stale generation is ignored; not movable: stop; movable: `step`, `schedule` 60 ms | repeating, or idle |
| pressed, repeating | RELEASE(touch) | `cancel`; touch remembers the release | idle |
| pressed, repeating | END(touch) | `cancel`; a touch that never spun steps once (source 278-287) | idle |
| pressed, repeating | CANCEL | `cancel` (pointer cancel, source 157-160) | idle |
| any | DESTROY | `cancel` | detached |

The controller sends CANCEL when the field becomes disabled or read-only, and destroy stops both timers.

## 7. Public projections

| Node | Tokens and attributes |
| --- | --- |
| root | `data-ui-state` tokens: `disabled`, `readonly`, `invalid`, `empty` (empty when the edit buffer is empty and the accepted value is NaN, the shared `empty` token) |
| input | native `disabled`, `readonly`, `required`, `aria-invalid` through text-field |
| stepper | native `disabled` (when the step is impossible or the field is disabled or read-only) |
| group | `readonly`, `invalid` (group family) |

## 8. Style ownership

No style is written. Functional geometry only, if a later family needs it.

## 9. Acceptance matrix

Every requirement has one to three cases. Variants (for example each stepper, each locale, each key) are a parameterised loop, not hand-written rows. The total is stated at the end. Each title starts with the requirement ID.

| ID | Cases | What must fail if the requirement breaks |
| --- | --- | --- |
| NUMBER-FIELD-001 | 001a: typing `-`, `1.`, `1,`, spaces and the empty string keeps the buffer (loop over locales). 001b: a letter is refused and the buffer reverts. 001c: a valid number is accepted and is not reformatted until commit | A partial edit is destroyed, or invalid text is accepted |
| NUMBER-FIELD-002 | 002a: `snap` clamps to min and max on commit (loop over a negative and a nonzero minimum). 002b: `validate` keeps the out-of-range value and reports it invalid. 002c: a value exactly on a bound is kept unchanged | A bound is wrong, or `validate` silently corrects |
| NUMBER-FIELD-003 | 003a: step aligns from `minValue` when given. 003b: without a minimum the step base is zero. 003c: a fractional step (0.1 from 0.05) rounds to the expected value | Steps drift, or the step base is wrong |
| NUMBER-FIELD-004 | 004a: `de-DE` parses `1.234,5` as 1234.5 and formats it back. 004b: percent and currency format and parse. 004c: Arabic-Indic digits parse. 004d: a whole-field paste commits | Parsing uses `parseFloat`, or formatting drops the locale |
| NUMBER-FIELD-005 | 005a: each stepper and ArrowUp, ArrowDown, PageUp, PageDown, Home, End (loop) move the same numeric scale. 005b: a wheel with `deltaY > 0` increments and the page does not scroll. 005c: a horizontal-dominant wheel does not step | A key or wheel step uses a different scale, or the page scrolls |
| NUMBER-FIELD-006 | 006a: `wheelDisabled` and an unfocused field do not step on wheel. 006b: a held pointer repeats (400 ms, then 60 ms) and stops on release. 006c: disable and disconnect stop the repeat | A timer keeps running after release, disable or disconnect |
| NUMBER-FIELD-007 | 007a: a host value change during an edit makes a stale blur commit ignored. 007b: a controlled rejection keeps the accepted number and shows its formatted text | A controlled value is overwritten by a stale edit |
| NUMBER-FIELD-008 | 008a: empty commits `NaN` and never zero. 008b: `required` gives native `valueMissing`. 008c: the submitted text is the edit text, not zero | Empty becomes zero |
| NUMBER-FIELD-009 | 009a: form reset restores the default. 009b: the stepper names are `Increase Quantity` and `Decrease Quantity` (localised). 009c: one accepted operation gives one `ui-value-request` and one `ui-value-change` | Reset does not restore, names are wrong, or a notification repeats |
| NUMBER-FIELD-010 | 010a: markup initialisation is ready with the stepper names and the owned state. 010b: properties set before upgrade are applied | A part is not ready or a property is lost |
| NUMBER-FIELD-011 | 011a: a complete `options` replacement removes stale options. 011b: one user action gives one request | A stale option survives or a request repeats |
| NUMBER-FIELD-012 | 012a: a controlled channel rejects one request, accepts another, then takes an external value. 012b: `options` emits no request | A controlled value diverges from the DOM or from the submitted text |
| NUMBER-FIELD-013 | 013a: disconnect during a held repeat stops it. 013b: a reconnected fresh fixture behaves normally | A stale timer or listener affects the new instance |
| NUMBER-FIELD-014 | 014a: two instances keep their values and events independent. 014b: destroy restores only owned attributes | An attribute or value leaks between instances |
| NUMBER-FIELD-015 | 015a: the case sequence runs twice on one page with the same results. 015b: the alternative order (reverse) passes | State carries over between cases |

Total: 48 cases in the file, run in Chromium, Firefox and WebKit with one worker (48 passing in each engine). Added at review: 001d (IME composition), 008d (hidden input and its disabled state), 009d (announced text, with the host status part), 009e (no status part: nothing announced, nothing created), 010c (group attributes). Each case title starts with its requirement ID. The parameterised loops (001a, 002a, 004a) are counted inside the 47. Variants of 005a and 009b are inside their cases.

## 10. Assignment boundary

Allowed paths: `src/behaviours/number-field/`, `src/elements/number-field.ts`, `tests/browser/number-field.spec.js`, `docs/components/number-field.md`, this contract, `docs/implementation/reports/number-field.json`. No shared file is edited: `ui-input-request` is already registered.

## 11. Differences, proposals and issues

### 11.1 Source differences

- **D-01** Built: the hidden submission input (`NumberField.tsx` 193-201) is created by the controller (N-01, P-1).
- **D-02** Invalid edits are reverted after the `input` event by text-field, not prevented in `beforeinput` (N-05).
- **D-04** The global `announce` is replaced by the shared `createAnnouncer` on the host's optional status part (N-02).
- **D-05** No `ui-value-commit` (N-03).
- **D-06** A cancelled committed-value request keeps the accepted number and reverts the text (source: the controlled number is never changed by the component itself, equivalent).
- **D-07** The group is a plain wrapper with owned attributes, not an `attachGroup` instance (N-07).
- **D-08** The host `validate` callback is not exposed. Native min, max and step validity (the `commitBehavior: validate` case) is the only validation this family adds; `validationBehavior` is passed through (contract 3.1 lists `validate`, which is therefore not provided).

### 11.2 Proposals

- **P-1** Approved and implemented: the controller-owned numeric hidden input (N-01).
- None. The earlier draft listed P-2 for registering `ui-input-request`; that name is already registered.

### 11.3 Evidence gaps

- Announcements are asserted for steps (009d) only; blur announcements are not asserted.
- The locale strings are ported for every locale in the source's `intl/numberfield` and `intl/spinbutton` directories; a locale without a file uses `en-US`.
- The source's `Empty` announcement word is ported with the spin-button strings.
- Touch-only behaviour (touch repeat timing) is covered by emulated touch.
- Native `beforeinput` prevention in Firefox and WebKit is not measured; the spec asserts the accepted value only.

## Orchestrator review (revision 2)

- N-08 rejected: the editor and stepper repeat run on `defineMachine`/`createOwner` (conventions, machines).
- N-01 rejected and P-1 approved: the numeric form value comes from a controller-owned `<input type="hidden">`, following the source (NumberField.tsx 193-201) and the combobox precedent.
- N-02: announcements go through `createAnnouncer` on an optional host `status` part (announce.ts: Keel never injects a live region); with no part, nothing is announced, as in calendar.
- N-03, N-04, N-05 and N-07 accepted as recorded differences.
