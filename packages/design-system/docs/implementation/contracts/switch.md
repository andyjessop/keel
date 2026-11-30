# Switch implementation contract

Status: **draft for orchestrator review, revision 0, not frozen.** Drafted by the `switch` worker (attempt `switch-1`). The worker cannot approve its own omissions or differences. Every item that needs a decision is labelled **SW-n** (section 0), **SD-n** (a source difference, section 11.1) or **OQ-n** (an open question, section 11.2). Nothing here is implemented yet, and nothing is approved until the orchestrator says so.

## 0. Decisions needed from the orchestrator

Each row says what I will do if you go with the recommendation, and what changes if you reject it.

| ID | Question | Recommendation | If rejected | Section |
| --- | --- | --- | --- | --- |
| SW-01 | **One element for the three owned parts.** `Switch`, `SwitchField` and `SwitchButton` all map to `ui-switch`. The field composition is the only shape: the root is the field wrapper, the wrapping `<label>` is the button, and `input`, `description` and `error` are its parts. The deprecated compact source shape (the root *is* the label) is not reproduced. | Approve. This is the same decision as checkbox CK-01. Three tags would add wrappers with no behaviour of their own. | A `ui-switch-button` tag would need its own part contract and press owner, and the matrix would gain a second family of cases. | 2.1, SD-1 |
| SW-02 | **Events.** `ui-value-request` (cancelable) carries `{value: boolean, reason: 'input' \| 'reset', originalEvent?}`. `ui-value-change` (non-cancelable, uncontrolled only, after a real accepted change) carries `{value, reason}`. `ui-press` carries the shared press detail. All three already exist in `UI_EVENTS`. No new event name, state token or extension attribute is needed. | Approve. Same as checkbox CK-02 and D-044. | Rename in sections 3.3 and 9 only. | 3.3 |
| SW-03 | **Request timing.** The request is raised on the native `input` event, never on `click` or `change`. A controlled refusal restores the native state inside that same event. A read-only switch is prevented at `click`, with an `input`-time restoration as a fallback. | Approve. Same as checkbox CK-03. `input` fires once per activation, after the browser has toggled checkedness, and before the form field's own listeners observe the control. | Using `change` lets the field see an unrestored control for one event. | 5.2, 5.4, 6.1 |
| SW-04 | **Press phases and the `pressed` token.** The assignment lists capabilities K01, K07, K12, K13 and K29 but not K02. The source still exposes `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp` and `isPressed`. I implement them with the shared press service, as checkbox does (CK-04). The wrapping label uses pointer presses and the input uses keyboard presses. Enter is filtered out (OQ-2). | Approve. | Delete section 6.3, the `pressed` projection, option `onPressPhase`, the `ui-press` row and requirement 102. The `onPress*` members become compatibility differences. | 3.3, 6.3, 7 |
| SW-05 | **`readOnly` writes `aria-readonly="true"` on the input and nothing else.** No native `readonly` attribute is written, because it has no meaning for a checkbox-type input. The `readonly` token is projected by this family. | Approve. Same as checkbox CK-05. Source parity: `useSwitch` sets `aria-readonly` on the input. | Writing native `readonly` changes nothing for checkboxes except the field's own `readonly` token. | 5.3 |
| SW-06 | **The controller owns `role="switch"` on the input.** The source's `useSwitch` always sets `role: 'switch'`, so the component guarantees switch semantics even when the host markup omits the attribute. The controller writes it at attach and restores it on destroy only if it still equals the last write. | Approve. This is an owned write that the checkbox family does not have. | Host-authored role only: a plain `<input type="checkbox">` would be exposed as a checkbox with no component correction. | 5.3, 5.6 |
| SW-07 | **`aria-checked` is never written.** The native `checked` state is the authority. ARIA in HTML forbids `aria-checked` on a native checkbox input. | Approve. | none | 5.6 |
| SW-08 | **Validation options on the one composition.** `required`, `invalid`, `validate` and `validationBehavior` are supported on the element, because it is the field composition. The compact source type omits them (see SD-1). A `ui-switch` that never sets those options behaves exactly like the compact source: no required constraint, no `aria-invalid`, no validation token. | Approve (superset, recorded as SD-1). | The strict alternative rejects the four options unless the root has an `error` part. That is a contrived rule, and it helps nobody. | 3.1, 4.1, SD-1 |
| SW-09 | **No pending gate and no operation owner.** The source `Switch` has no `isPending`. A host network operation tied to a switch is host-owned work. The host gates interaction with the native `disabled` option. The switch never projects `data-ui-activity` or `data-ui-result`, and never sets `invalid` by itself. | Approve. This resolves the brief's "explicitly chosen component policy" in the way that adds no new option. | A pending option would add a second disabling channel. | 4.1, 5.2, 7 |
| SW-10 | **`name`, `value` and `form` are host-owned native attributes**, not options. The submitted string is the input's `value` attribute, defaulting to `on`. The controller never reads or writes them. The boolean `checked` and the submitted string never mix. | Approve. Same as checkbox CK-10. | Options that forward to the input add a writer and a restore rule for each. | 4.2, 4.3 |
| SW-11 | **Controlled reset proposes the native default**, the `checked` attribute baseline (the `defaultChecked` option, else the host's own `checked` attribute). It does not propose the first controlled value. This is the rule for text fields (D-044) and checkbox (CK-11). | Approve as SD-6. | A "first controlled value" baseline disagrees with what the browser restores and with `dirty`. | 4.3, SD-6 |
| SW-12 | **No group mode.** The form family's `grouped` option (D-065) does not apply to a switch, which has no mixed state and no group. The `FieldOptions.group` extension is not used. | Confirm. | none | 3.1 |

The orchestrator's brief also asks for flat-machine names. I use the brief's names for the three channel events where they help: `USER_CHANGE` for a native edit, `HOST_VALUE` for a controlled `OPTIONS` update, and `RESET` for the form reset. I keep checkbox's `INPUT` and `OPTIONS` names in the implementation so that the two families read alike. Section 6.1 gives the mapping.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID | `switch` |
| Public name | Switch (`Switch`, `SwitchField`, `SwitchButton`) |
| Tag | `ui-switch` |
| Owned parts | `Switch`, `SwitchField`, `SwitchButton` (the assignment's owned parts) |
| Contract revision | 0 (draft). Hash: `null` until frozen |
| Shared rules hash | `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (checked against the file) |
| Conventions hash | `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (checked against the file) |
| Browser contract hash | `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (checked against the file) |
| Brief hash | `6eb33c44ea65239d9cd522fcddfbef8098c84d68b217c77b731da2c117d8917d` (checked against the file and the manifest) |
| Target base commit | `c4135de05d148d8707222a35cfc3c20995cd1c8a` |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `Switch`, `SwitchField`, `SwitchButton`, `SwitchProps`, `SwitchFieldProps`, `SwitchButtonProps`, plus the render-prop types and `ToggleState` (see section 4) |
| Source files | [Switch.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Switch.tsx), [useSwitch.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/switch/useSwitch.ts), [useToggle.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/toggle/useToggle.ts), [useToggleState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/toggle/useToggleState.ts) |
| Audit sections | `docs/component-kit/reference/react-aria-audit.md`, "Switch" (value ownership, exposed state, Keel counterpart) and the shared "Value ownership" section |
| Slice | `packages/design-system/docs/implementation/slices/switch.json` (13 seed and dependent records; 6 seed symbols; owned parts as above) |
| Dependencies | `form` (frozen revision 2, `docs/implementation/contracts/form.md`), used through `attachField`, `observeFormValidation` and `observeFormReset`. Integrated dependency commit: the `form` family's integration commit on this branch |
| Implementation level | Level 1 (native input) for the native checked state and form participation. Level 2 (field) for the label, description, error and validation. Level 3 (enhanced ownership) for controlled changes, the request protocol, read-only prevention and the lifecycle |

The source's compact `Switch` export is deprecated (audit, "Switch"). Keel implements the field composition only. The compact shape is recorded as SD-1, and SW-08 gives the rule that makes the compact usage behave like the source.

### Source symbols and links (all at the pinned commit)

- `Switch` (`SwitchProps`) is a labelled boolean control with `isSelected`, `defaultSelected` and `onChange(isSelected)`. It has no mixed value and no validation props.
- `SwitchField` (`SwitchFieldProps`) adds `isRequired`, `isInvalid`, `validate` and `validationBehavior`, plus `name`, `value`, `form`, `isReadOnly`, `isDisabled` and `inputRef`.
- `SwitchButton` (`SwitchButtonProps`) is the interactive part: a `<label>` that handles hover and reports the input's interaction state.
- `useSwitch` sets `role: 'switch'` and `checked: isSelected` on the input (fetched from the pinned file). `useToggle` supplies `type`, the `onChange` path (`state.setSelected(target.checked)`), the label press path and `disabled`. Keyboard toggling comes from the input's native change path; `useSwitch` itself has no key handling.

## 2. Public anatomy

### 2.1 What exists

| Surface | Keel form | Selector | Cardinality |
| --- | --- | --- | --- |
| Switch (enhanced) | element `ui-switch` wrapping a light-DOM field composition | `ui-switch`, `[data-ui-root="switch"]` once attached | one per wrapper |
| Input (the switch itself) | native `<input type="checkbox" role="switch">` | `[data-ui-part="input"]` | exactly one per `ui-switch` |
| Button (interactive part) | the wrapping native `<label>` that contains the input (no tag of its own; the controller finds it with `closest('label')` inside the root) | `label[data-ui-part="label"]` (recommended, see SW-01) | zero or one; without it the input is the interactive part |
| Description | any text element | `[data-ui-part="description"]` | zero or one |
| Error | any text container | `[data-ui-part="error"]` | zero or one |

The root is the field wrapper. It does not need a `data-ui-part="field"` marker, because `attachField` treats the root itself as the field (the same arrangement as `ui-checkbox`, form CK-12(3)).

### 2.2 Enhanced markup and plain-JavaScript initialisation

Native markup that works before any script runs, with the switch's own semantics added by the markup itself:

```html
<ui-switch>
  <label data-ui-part="label">
    <input data-ui-part="input" type="checkbox" role="switch" name="alerts" value="enabled"> Alerts
  </label>
  <span data-ui-part="description" id="alerts-help">Receive notifications.</span>
  <span data-ui-part="error" hidden></span>
</ui-switch>
```

Note that this differs from the brief's illustrative markup in one way: the brief's `<label>` has no `data-ui-part="label"`. I add the marker so the field and the button agree on the same element. A bare label still works, because the controller finds the wrapping label anyway. SW-01 asks the orchestrator to accept the marker as part of the contract.

Plain-JavaScript initialisation, with the element module imported once (the element registers the tag and is safe to import twice):

```html
<script type="module">
  import '/build/elements/switch.js';
  const sw = document.querySelector('ui-switch');
  sw.options = { defaultChecked: true, onValueRequest: undefined };
</script>
```

Direct attachment, for a consumer that has its own root and no custom element:

```js
import { attachSwitch } from '/build/behaviours/switch.js';
const handle = attachSwitch(root, { checked: false, onValueRequest: ({ value }) => value !== undefined });
// later
handle.update({ checked: true });
handle.destroy();
```

`attachSwitch` is safe to import without a browser (no top-level `window`, `document` or `HTMLElement`), and the element module is the only one that registers the tag.

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| the root is not connected, or already has a switch attachment | `attachSwitch` throws `Error` (shared lifetime rule) |
| no `input` part, or the input part is not an element | the element waits: `data-ui-ready="false"`, no error. A direct attachment throws. Adding the part reconciles |
| an `input` part that is not an `<input>`, or is an `<input>` whose `type` is not `checkbox` | the element reports the problem with `reportError` and stays `data-ui-ready="false"` until fixed. A direct attachment throws. Text, radio and other types belong to other families |
| two or more `input` parts | direct attachment throws a descriptive error; the element reports it and stays unready (the same rule as checkbox) |
| a `role` attribute that is not `switch` on the input | the controller overwrites it with `switch` while attached and restores the host's value on destroy only if the controller's own write is still present (SW-06, section 5.3). A host that changes `role` after attach keeps its value at destroy |
| a nested `ui-*` element or `[data-ui-root]` inside the root | its parts are excluded from this switch's queries (the shared instance-boundary rule). The nested component owns them |
| a wrapping `label` that contains another control or the input's wrapper is not a label | the wrapping label is used only if it is a `<label>` that contains the input and sits inside the root; otherwise the input is the button |

### 2.4 Composition with `ui-form`, and consumption by dependants

A `ui-switch` inside a `ui-form` joins the form for reset (through its own `form` reset observation) but is not bound by `ui-form` as a field. The form family does not bind checkbox-type inputs (form contract 2.3), so the switch attaches its own field with `attachField` and the form contributes nothing to it. A `fields` entry in `ui-form` for the switch's name does not reach the switch. Its `validate`, `invalid` and `validationBehavior` come from its own options (checkbox CK-12). Do not wrap a switch in a `data-ui-part="field"` element: `ui-form` would report that wrapper as unmanaged.

No other family consumes the switch in this phase.

## 3. API

### 3.1 Options

`SwitchOptions`. The whole object is a complete snapshot (section 6.4 for `update`). Options are camelCase. Scalar attributes are listed in 3.4.

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `checked` | `boolean \| undefined` | `undefined` (uncontrolled) | Controlled when defined. `false` is a controlled unchecked value. `null` is invalid input (TypeError). |
| `defaultChecked` | `boolean \| undefined` | `undefined` | Uncontrolled initial value and reset baseline. Written to the input's `checked` attribute (5.3). |
| `disabled` | `boolean \| undefined` | `false` | Writes native `disabled` on the input. |
| `readOnly` | `boolean \| undefined` | `false` | Writes `aria-readonly="true"` and prevents mutation (5.4). |
| `required` | `boolean \| undefined` | `false` | Native `required` in native validation behaviour, `aria-required="true"` in aria behaviour (5.3). Field option. |
| `invalid` | `boolean \| undefined` | `undefined` (not controlled) | Controlled validity from the host. Projected through the field. |
| `validate` | `((checked: boolean) => ValidateResult) \| undefined` | `undefined` | Called with the **accepted** value only (5.5). |
| `validationBehavior` | `'native' \| 'aria' \| undefined` | `undefined` | Field override of the form's behaviour. Precedence: this option, then `data-ui-validation-behavior`, then the form, then `native`. |
| `onValueRequest` | `(request) => boolean \| void` | `undefined` | Direct attachment only. Return `false` to refuse an uncontrolled activation. The element replaces it with `ui-value-request` (3.3). |
| `onValueChange` | `(change) => void` | `undefined` | Direct attachment only. Replaced by `ui-value-change` (uncontrolled only). |
| `onPressPhase` | `(detail) => void` | `undefined` | Direct attachment only. Replaced by `ui-press`. |

Validation rules, applied synchronously by `attachSwitch` and `update` (checkbox's `assertCheckboxOptions` pattern): the boolean options must be boolean or `undefined`; `validationBehavior` must be `'native'`, `'aria'` or `undefined`; `validate` and the three callbacks must be functions or `undefined`. Anything else throws a `TypeError` naming the option.

Name, value and form are not options (SW-10). Structured values (functions, objects) are options only, never attributes.

### 3.2 Handle semantics

`attachSwitch(root, options)` returns a `SwitchHandle`:

| Member | Behaviour |
| --- | --- |
| `update(options)` | Validates the complete snapshot, then sends `OPTIONS`. Changing between controlled and uncontrolled throws `TypeError` and leaves state unchanged. Does not emit a user request (3.3). No-op once destroyed. |
| `refresh()` | Sends `REFRESH` with the DOM's checkedness and the host's `defaultChecked`. Reconciles ordinary DOM changes. It acknowledges nothing, because the switch owns no view. |
| `destroy()` | Idempotent. Releases every resource, restores owned writes (5.3) and the field, and stops the owner. An old handle cannot affect a later attachment on the same root. |
| `focus(options?)` | Focuses the input. |
| `checked` (readonly) | The accepted boolean. |
| `control` (readonly) | The input part. |
| `validation()` | The displayed validation from the field. Valid when no field is attached (cannot happen in this family, since the field is always attached). |

The element `UiSwitchElement` exposes `checked`, `control`, `validation()` and `focus()` by delegating to the handle. Its `options` property accepts the complete snapshot, and its attributes feed the same options (3.4). It has no `toggle()` or `setSelected()` command (SD-5).

### 3.3 Events

Only three registered events are used. No new names are added.

| Event | Cancelable | Detail | When it fires |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `{value: boolean, reason: 'input' \| 'reset', originalEvent?: Event}` | Once per user activation that would change the value (a native `input` event, after the browser has toggled checkedness), or once per form reset in controlled mode that would change it. `originalEvent` is the `input` event or the form's `reset` event. Fires even when the host later refuses it. |
| `ui-value-change` | no | `{value: boolean, reason: 'input' \| 'reset'}` | Only in **uncontrolled** mode, after a real accepted change. Never for `update()`, and never in controlled mode (the host performs the accept). |
| `ui-press` | no | the shared `PressDetail`: `{phase: 'start' \| 'change' \| 'end' \| 'up', pointerType, pressed?}` | Press phases from the shared press service, on the button (pointer) and the input (keyboard), suppressed when disabled and for Enter (SW-04, OQ-2). |

The request is cancelable. In uncontrolled mode, calling `preventDefault()` on it (or the element's listener returning `false` in direct attachment) refuses the commit. In controlled mode the event does not replace the host's accept protocol: the switch does not change until the host calls `update({checked})`.

The native `input`, `change`, `click`, `invalid`, `reset`, `focus`, `blur` and key events are never re-dispatched or cancelled by the family, except for the read-only `click` prevention in 5.4.

### 3.4 Element attributes and members

| Attribute on `ui-switch` | Option | Type |
| --- | --- | --- |
| `default-checked` | `defaultChecked` | boolean (presence) |
| `disabled` | `disabled` | boolean (presence) |
| `readonly` | `readOnly` | boolean (presence) |
| `required` | `required` | boolean (presence) |
| `validation-behavior` | `validationBehavior` | `native` \| `aria` |

Not attributes: `checked` (controlled, options only, because a presence attribute cannot express "controlled false" against "uncontrolled"), `invalid`, `validate` and the callbacks. A host's own `checked` attribute on the input is the native default, read as `hostDefault` (5.3). Precedence follows the shared rule: an explicitly supplied option, then the attribute, then the default. Subsequent attribute changes update their option through the same owner.

### 3.5 Part attributes (host-authored, read by the controller)

| Attribute | On | Values | Meaning |
| --- | --- | --- | --- |
| `data-ui-part` | input, label, description, error | `input`, `label`, `description`, `error` | the parts |
| `data-ui-validation-behavior` | `ui-switch` | `native` \| `aria` | declarative field override (below the option, above the form) |
| `data-ui-content` | error | `host` | the host renders the error text; the controller never writes it |

## 4. API mapping

Every relevant member of the exact source surface has a row below or is in a named native group. Classifications follow the component-contract template. Rows are numbered for reference only; a requirement ID is the authority for evidence.

### 4.1 Source members that carry behaviour

| Source member | Source behaviour and default | Classification | Keel surface and type | Ownership, update and reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `isSelected` (ToggleState, `ToggleStateOptions`) | Controlled boolean. `undefined` means uncontrolled. The input's `checked` follows it (`useSwitch`). | behaviour | `checked: boolean \| undefined` option; handle `checked` | Controlled: the host owns the value; `update` writes accepted state; the switch never changes it optimistically. Uncontrolled: the switch owns it after attach. Reflected on the native `checked` property and the `checked` token | 001, 002, 009 | implement |
| `defaultSelected` | Uncontrolled initial value. | behaviour | `defaultChecked: boolean \| undefined` option, attribute `default-checked` | Written to the input's `checked` attribute (native reset baseline), restored conditionally on destroy (5.3). Changes while not dirty move the accepted value | 006, 105 | implement |
| `onChange(isSelected)` | Fires on each committed change. Not for controlled updates. | behaviour | `ui-value-request` (cancelable, every activation) and `ui-value-change` (uncontrolled, after acceptance) | 3.3 | 001, 002, 006 | implement; SD-2 for the name change |
| `value` (`ToggleProps.value`, `SwitchFieldProps.value`) | The input's `value` attribute, submitted in forms. | native-platform | host-authored `value` attribute on the input | Host-owned; the controller never reads or writes it. Submitted as the string; default `on` | 003, 104 | native equivalent (SW-10) |
| `name` | The input's `name`. | native-platform | host-authored `name` attribute | Host-owned; submission only | 003 | native equivalent |
| `form` | Associates the input with a form by ID. | native-platform | host-authored `form` attribute | Host-owned. The external-association case proves it | 003 | native equivalent |
| `isDisabled` | Sets `disabled` on the input; blocks interaction (`useToggle`, `useSwitch`). | behaviour | `disabled` option, attribute `disabled` | Writes native `disabled` while true; restored conditionally when omitted; `disabled` token from the field (7) | 003, 008 | implement |
| `isReadOnly` | Sets `aria-readonly` on the input (`useSwitch`). The fetched slice shows no change guard in the change path; the guard is in `useToggleState` (OQ-1). | behaviour | `readOnly` option, attribute `readonly` | Writes `aria-readonly="true"` (SW-05). Prevents mutation at `click` with an `input` fallback (5.4). Keeps focus and inspection. Submission unchanged | 003, 107 | implement; OQ-1 |
| `isRequired` (`SwitchFieldProps`) | Required constraint on the field. | behaviour | `required` option, attribute `required` | Native `required` in native behaviour, `aria-required` in aria behaviour (5.3). Field-owned validity | 004 | implement |
| `isInvalid` (`SwitchFieldProps`) | Controlled validity. | behaviour | `invalid` option | Projected as `aria-invalid` and the `invalid` token, through the field only | 004, 005 | implement |
| `validate(value)` | Returns an error or `true`/`null`. | behaviour | `validate(checked)` option | Called with the accepted value only; the result sets custom validity in native behaviour or `aria-invalid` in aria behaviour | 004 | implement |
| `validationBehavior` (`SwitchFieldProps`) | `native` or `aria`. | behaviour | `validationBehavior` option, attribute `validation-behavior` | Field precedence (3.1) | 004 | implement |
| `inputRef` | A ref to the input element. | framework-integration | `control` getter on the handle and the element | Read-only reference. No React ref | 011 | implement as a getter |
| `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp` | Press lifecycle, from `usePress`. | behaviour | `ui-press` with the press phase (3.3) | Dispatched from the shared press service; Enter filtered (OQ-2) | 102, 101 | implement (SW-04); SD-2 |
| `isPressed` (render state) | True during a press. | behaviour | `pressed` token on the button | Projected through the owner (7) | 102 | implement |
| `onClick` | Deprecated alias for `onPress` in the source. | framework-integration | native `click` on the input is untouched; no Keel `onClick` | The native event is not re-dispatched | 110 | framework-only (use `onPress`) |
| `isHovered`, `onHoverStart`, `onHoverEnd`, `onHoverChange` (`HoverEvents`) | Hover state, for styling and callbacks. | native-platform | none. The browser's `:hover` pseudo-class is the state | Not projected (shared-rules section 10: use pseudo-classes when they suffice) | none | SD-3 |
| `isFocused`, `isFocusVisible`, `onFocus`, `onBlur`, `onFocusChange` | Focus state and callbacks. | native-platform | native `focus`, `blur` and `:focus-visible`. No focus callback is added | Not projected; native events untouched | 110 | SD-4 |
| `onKeyDown`, `onKeyUp` | Keyboard callbacks. | native-platform | native `keydown`, `keyup` on the input | Not re-dispatched | 110 | SD-4 |
| `autoFocus` | Focus on render. | native-platform | host-authored native `autofocus` attribute | Controller never writes it | 110 | native equivalent |
| `excludeFromTabOrder` | Removes the element from the tab order. | native-platform | host-authored `tabindex="-1"` on the input | Controller never writes `tabindex` | none | native equivalent |
| `aria-controls`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-errormessage` | Relationships on the input. | native-platform | host-authored ARIA attributes on the input | The field merges its owned `aria-labelledby` and `aria-describedby` tokens with the host's (form 5.1). The controller writes no `aria-errormessage` and no `aria-details` | 007, 011 | native equivalent (`aria-controls` is typed in the source but not forwarded by `useSwitch`; the host's value passes through unchanged) |
| `id` | Element ID. | native-platform | host-authored `id` on the input | The field generates an ID for the description or error only when it has none. The controller never writes the input's `id` | 007 | native equivalent |
| `ToggleState.setSelected`, `ToggleState.toggle` | Imperative commands on the state object. | framework-integration | none | No imperative toggle command. Change the value with `update({checked})` (controlled) or the native `click()` (uncontrolled), which both follow the normal path | 002, 011 | SD-5 |
| `ToggleState.isSelected` (render) | The accepted value. | behaviour | `checked` token and handle `checked` | 7 | 001 | implement |
| `isPending` | Not a source option. | none | none | SW-09 | 005 | not applicable |
| `isIndeterminate` | Not a source option on switches. | none | none | No mixed state (SW-12) | 106 | not applicable |
| `className`, `style`, `render`, `children`, `slot`, `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` | Rendering and React props. | appearance or framework-integration | none | Host markup and CSS own these. The controller writes no style (8) | none | appearance deferred or framework-only |
| React mouse, pointer, touch, animation, transition and wheel callbacks (`GlobalDOMAttributes`) | Forwarded to the DOM element. | framework-integration | native events | Not re-dispatched | 110 | framework-only |
| `SwitchRenderProps` and `SwitchFieldRenderProps` (`isSelected`, `isDisabled`, `isReadOnly`, `isInvalid`, `isRequired`, `state`) | Render-prop state. | behaviour | tokens `checked`, `disabled`, `readonly`, `invalid` and, for required, the `required` attribute and aria state | Projected from owners (7). `required` is not a common token and is not projected as one | 003, 004 | implement |
| `SwitchButtonRenderProps` (`isInvalid`, `isRequired`) | Button state. | behaviour | same as the field's projection on the root and the input | 7 | 004 | implement |
| `SwitchContext`, `SwitchFieldContext` | React context. | framework-integration | none | No React API (shared rules section 1) | none | framework-only |

### 4.2 Native attribute groups (host-owned, never written by the controller unless 5.3 says so)

- **On the input** (authored by the host, the field or the controller as stated): `type="checkbox"` (required, never written), `role="switch"` (written and restored by the controller, SW-06), `name`, `value`, `form`, `id`, `checked` (the default, written by `defaultChecked`), `disabled`, `required`, `autofocus`, `tabindex`, `aria-*` relationships (the field merges its own tokens), `aria-readonly` (written by `readOnly`), `aria-required` (written by `required` in aria behaviour), `aria-invalid` (written by the field).
- **On the root** (host-authored): `id`, `class`, `style`, `hidden`, `data-*` other than the owned attributes, and the scalar attributes in 3.4.
- **Never written** by the controller: `name`, `value`, `form`, `id` (of the input), `type`, `tabindex`, `autofocus`, `aria-checked`, `aria-errormessage`, `aria-details`, `title`, `class`, `style`, `indeterminate` (property).

### 4.3 Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| `checked` (boolean) | `options.checked` (`boolean`, `undefined` = uncontrolled) | `defaultChecked`, else the host's `checked` attribute | `ui-value-request` with reason `input` or `reset` | `update({checked})` (controlled); the native change (uncontrolled) | Uncontrolled: moves to the baseline with `ui-value-change` (reason `reset`). Controlled: the native default is proposed as a `reset` request (SW-11) | Contributes `name=value` only when checked and named and not disabled (table below) |
| Submitted string (`value` attribute) | not a channel: host-owned native attribute | `on` when absent | none | none | none (the attribute is not changed by reset) | the string in the FormData entry above |
| Field validity | `invalid` option (host) and `required`/`validate` (field) | none | none | host calls `update` | cleared only by the field's commit rules, not by reset of the value | not submitted |
| Server errors | not supported (the switch is not bound by `ui-form`) | none | none | none | none | none |

**Edit buffer versus committed value.** There is no edit buffer. The native input is the authority for the toggle, and the accepted value is committed only after the request is accepted (uncontrolled) or the host accepts it (controlled). **Query versus selection, draft versus committed, focus versus selection and open intent** do not apply to a switch.

**Submission encodings (real `FormData(form)`).** These are the rows the matrix asserts:

| Fixture | Entries |
| --- | --- |
| checked, `name="alerts"`, `value="enabled"` | `alerts=enabled` |
| checked, `name="alerts"`, no `value` attribute | `alerts=on` |
| checked, `name="alerts"`, `value=""` | `alerts=` (empty string, present) |
| unchecked | nothing (absent) |
| checked and `disabled` | nothing (absent) |
| checked and `readOnly` | `alerts=enabled` (read-only still submits; `aria-readonly` is not `readonly`) |
| checked, no `name` | nothing (native behaviour) |
| checked, `form="other"` where the form is outside the element's form | present in `new FormData(otherForm)`, absent from the element's own form |
| required and unchecked | the form is blocked only in native behaviour (`reportValidity` false); `FormData` is unchanged |

The family never adds a hidden input or an `ElementInternals` value. The native checkbox is the only form participant.

## 5. DOM ownership and semantics

### 5.1 Ownership table

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| `ui-switch` root | scalar attributes (3.4), classes, data attributes | `data-ui-root="switch"`, `data-ui-ready`, `data-ui-state` (projected tokens), `data-ui-validation-behavior` is host-owned | the accepted state (controller) for `checked`; the field for the validity tokens | `data-ui-root` restored only if unchanged. Tokens are projections and removed on destroy |
| `input` part | `name`, `value`, `form`, `id`, `tabindex`, `autofocus`, `checked` (default), `aria-*` relationships, `role` (host may author it, but the controller writes `switch`) | `role="switch"`, `checked` (baseline attribute while `defaultChecked` is set), `disabled`, `required`/`aria-required`, `aria-readonly`, `aria-invalid` and `aria-describedby`/`aria-labelledby` tokens (field), `checked` property (the accepted value), `indeterminate` is **not** written | the native `checked` and `disabled` for their native behaviour | Each owned write is restored only while it still equals the controller's last write (5.3) |
| button (label) | host-authored `for` and classes | `data-ui-state="pressed"` (press service) | the native label activation | `data-ui-state` removed on destroy |
| description | text, `id` | `id` generated only when absent (field) | none | generated `id` removed on destroy |
| error | text, `hidden`, `data-ui-content` | `hidden`, text only when the controller owns the text (not with `data-ui-content="host"`) | none | owned `hidden` restored; host text never removed |

### 5.2 Value ownership and controlled refusal

The `checked` channel is controlled when `options.checked` is defined at attachment. Control mode is fixed for the attachment: an `update` that changes it throws (3.2).

**Controlled.** A user activation changes the native checkedness first, because the browser does that before `click` and `input` listeners run. The `input` listener sends `USER_CHANGE`. The owner emits a request, and the host either calls `update({checked: value})` synchronously inside the request handler, or later, or never. The switch does not optimistically keep the new value. If the host does nothing, the control is restored to the accepted value inside the same `input` event, so the screen never shows a value the host refused.

**Uncontrolled.** The same request is raised, the host may refuse it by returning `false` (direct attachment) or calling `preventDefault()` (element), and an accepted value becomes the new accepted value before `ui-value-change` fires.

**Asynchronous host work.** A host that performs a network request after a toggle is in control of the timing. The switch has no pending state (SW-09). If the request fails, the host calls `update({checked: previous})` (controlled) or leaves the uncontrolled value alone and optionally sets `invalid` itself. The switch never sets `invalid` because of a failure it did not validate (SWITCH-005).

### 5.3 Owned native writes

Each write below is restored, conditionally (only if the attribute or property still equals the controller's last write), when its option becomes `false` or omitted, when the effective behaviour changes, and on destroy. A host-authored attribute is never removed by an omitted or `false` option.

- `disabled` writes native `disabled` on the input while the option is `true`.
- `required` writes native `required` in native behaviour, and `aria-required="true"` in aria behaviour, while the option is `true`. The effective behaviour decides which (3.1).
- `readOnly` writes `aria-readonly="true"` on the input while `true` (SW-05).
- `defaultChecked` writes `control.defaultChecked` (the `checked` content attribute) when the option is defined. The host's original presence is remembered. On restoration the controller first assigns the current checkedness to `control.checked`, so the visible state never flips (checkbox CK-07, SWITCH-105).
- `role` writes `role="switch"` on the input at attach, and restores the host's original value (or removes the attribute) on destroy, only if the value still equals `switch` (SW-06).
- `checked` property on the input is written from the accepted value (`syncNative`) on every reconcile, which is the native state the browser and form use.

The controller reads `control.checked` on `START` and `REFRESH` to learn the initial and DOM-driven value. It reads `control.defaultChecked` once as the host default.

### 5.4 Read-only prevention

HTML has no read-only checkbox. The family prevents mutation with two guards in the machine:

1. **`click` guard.** A `click` listener on the input sends `CLICK`. While `options.readOnly` is `true` the machine returns `preventClick`, which calls `event.preventDefault()`. The browser restores checkedness and fires neither `input` nor `change`. This covers pointer on the input, a label press, Space and `click()`.
2. **`input` fallback.** If a `click` never reached the family's listener, but an `input` event still follows, the machine restores the accepted state and raises no request (`USER_CHANGE` while read-only).

Read-only keeps focus and inspection, keeps `aria-readonly="true"`, keeps the switch in `FormData` when checked, and does not change validation. The label's own `click` is not cancelled by the family (only the input's click is), so a host listener on the label still sees the label's click. **Open question OQ-1:** the source's read-only guard lives in `useToggleState` (not fetched). The Keel guard above is the Keel decision; SWITCH-003 checks the observable behaviour, and the source read is recorded in section 11.2.

### 5.5 The field, form context and the root attribute

The family attaches the form family's `attachField` to its own root with `events: 'native'` and a source:

```ts
source: {
  value: () => accepted,                 // the accepted boolean, never an unaccepted proposal
  baseline: () => defaultChecked ?? hostDefault,
  isEmpty: () => false,                  // a boolean is never empty: no `empty` token
}
```

so `dirty`, `touched`, `validate` and the displayed validation follow the **accepted** value. `validate` is never called with a refused value. The ordering rules are the same as checkbox 5.5:

1. The family registers its own `click` and `input` listeners on the control, and its own form `reset` observation, **before** `attachField`. Its `input` listener resolves the request (and restores the control) before the field's `input` listener sees the control. Its post-reset task runs before the field's.
2. `events: 'manual'` is not used, because it would leave the control's `invalid` and `focusout` unhandled and would break native-mode first-invalid focus.
3. After a reset the machine always calls `field.refresh()`, so correctness does not depend on task order. When a late controlled acceptance arrives with no native `input` event, the machine calls `field.commit()` once (SW-03, checkbox CK-08). Host-driven changes call `field.refresh()` after `field.update()`.
4. Both `lifetime(root, 'switch')` and `attachField`'s `lifetime(root, 'form-field')` write `data-ui-root` on the root. After `attachField` returns, the family writes `data-ui-root="switch"` again. Restoration then works in either destroy order.
5. Generated field IDs use the `ui-form-` prefix (form A-4) and are removed on destroy.

### 5.6 Everything the controller never does

It never writes `name`, `value`, `form`, `type`, the input's `id`, `tabindex`, `autofocus`, `aria-checked`, `aria-errormessage`, `aria-details`, `title`, `class`, `style`, `indeterminate`; never installs a `keydown`, `keyup` or `beforeinput` listener (the press service listens for the keys it needs); never calls `preventDefault()` on a native event except the read-only `click`; never replaces, clones, wraps or reorders host nodes; never creates a hidden input or an `ElementInternals` value; never submits or resets the form; never moves focus on its own.

### 5.7 Engine and source facts

Two sets of facts shape the design. They are separated on purpose.

**Source facts (fetched from the pinned Adobe files, summaries; OQ-3 asks for a line check before freeze).**
- `useSwitch` sets `role: 'switch'` and `checked: isSelected` on the input. It does not set `type` or any `aria-*` attribute itself.
- `useToggle` supplies `type`, the input's change path (`state.setSelected(target.checked)`), and the label's press path, which ignores keyboard and virtual presses (`pointerType === 'keyboard' || 'virtual'`).
- Keyboard toggling therefore comes through the input's change path. The source files contain no Enter handling. Space is handled by the browser's native checkbox.
- The input gets `disabled` from `isDisabled`. `aria-readonly` is set from `isReadOnly`. The change path itself has no read-only check in the fetched slice (OQ-1).

**Engine facts from the checkbox family (measured with Playwright 1.65.1 in Chromium, Firefox and WebKit, checkbox contract 5.7).** The switch uses the same native input type, so the switch contract assumes them and the suite must re-measure them for the `role="switch"` input before relying on them. They are not yet measured for this family (OQ-4).

| Fact | Assumed for switch |
| --- | --- |
| Native activation toggles checkedness before `click` listeners run; `input` then `change` follow | yes |
| A cancelled `click` restores checkedness and fires no `input` or `change` | yes |
| Restoring in an `input` listener sticks, and `change` observes the restored value | yes |
| Form reset restores checkedness to the `checked` attribute baseline | yes |
| `FormData` is `[name, value]` for checked named inputs, with `value` defaulting to `on` | yes |
| Space toggles on key release; `:active` is not set by Space; Enter never toggles | yes (basis for SWITCH-101 and SW-04) |
| WebKit does not focus a checkbox on mouse press | yes (the case names this difference) |

The `role="switch"` exposure is not yet measured. The contract assumes that each engine's accessibility tree reports the input as a `switch` with a checked state from the native `checked` property, and that `aria-readonly` is accepted on a switch. The first run must confirm both (OQ-4). If one engine does not, the case records the difference and asserts that engine's actual behaviour.

## 6. State machines

### 6.1 Owner `switch`

States: `ready`, `proposing`, `detached`.

- `ready`: the control matches the accepted value; no request in flight.
- `proposing`: a request is being dispatched. It exists only inside one synchronous step. Any host call made from the request handler queues behind it and is processed before `REQUESTED`.
- `detached`: terminal.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated complete snapshot |
| `controlled` | fixed at `START`; `options.checked !== undefined` |
| `accepted` | the accepted boolean (controlled: the last `options.checked`; uncontrolled: the last committed value) |
| `hostDefault` | the input's `defaultChecked` before the family wrote anything (re-read on `REFRESH` only while the family has not written it) |
| `late` | the value of the last controlled proposal that was not accepted synchronously, or `null` (recognises a late acceptance) |
| `proposal` | `{id, value, reason, originalEvent?}` or `null` |
| `nextId` | proposal identity, monotonic |
| `pressed` | latest `pressed` from an accepted press `change` phase |
| `enter` | true while an Enter keyboard press is being filtered out (SW-04, OQ-2) |
| `attr`, `form` | `data-ui-validation-behavior` and the form's validation behaviour. With `options.validationBehavior` they decide the effective behaviour, which decides `required` versus `aria-required` |

Events. The brief's names appear in the Notes column.

| Event | Sent by | Brief name |
| --- | --- | --- |
| `START {options, dom, hostDefault, attr, form}` | `attachSwitch`, once, after the listeners exist and before `attachField` | (lifecycle) |
| `OPTIONS {options}` | `handle.update` | `HOST_VALUE` when `options.checked` is defined |
| `CLICK {event}` | the input's `click` listener | (guard) |
| `INPUT {checked, event}` | the input's `input` listener | `USER_CHANGE` |
| `REQUESTED {id, cancelled}` | the request effect, after the host handler returns | (protocol) |
| `RESET {checked, cancelled, event}` | the form's `reset` observation (next task) | `RESET` |
| `REFRESH {dom, hostDefault, attr}` | `handle.refresh` | (lifecycle) |
| `FORM_CONFIG {behaviour}` | the form's validation-behaviour observer | (lifecycle) |
| `PHASE {detail, disabled}` | the press service | (interaction) |
| `DESTROY` | `handle.destroy` | (lifecycle) |

Effects (run by the common runner after the snapshot commits): `request`, `syncNative`, `preventClick`, `notifyChange`, `notifyPhase`, `fieldUpdate`, `fieldRefresh`, `fieldCommit`, `rebindForm`, `rediscover`, `release`.

Transition table (the rows that matter; ignored and rejected events are listed in the last column):

| State | Event | Guard | Next | Context change | Effects in order | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| (none) | `START` | once | `ready` | options; `controlled`; `accepted` = `options.checked` (controlled) or `dom` (uncontrolled); `hostDefault`; `attr`; `form` | `syncNative` | accepted |
| `ready` | `CLICK` | `readOnly` | `ready` | none | `preventClick` | accepted |
| `ready` | `CLICK` | not `readOnly` | `ready` | none | none (the `INPUT` that follows does the work) | ignored |
| `ready` | `INPUT` (`USER_CHANGE`) | `readOnly` | `ready` | none | `syncNative` | accepted (restores the control; no request) |
| `ready` | `INPUT` | `checked === accepted` | `ready` | none | none | ignored (no change) |
| `ready` | `INPUT` | otherwise | `proposing` | `proposal = {id, value: checked, reason: 'input', event}`; `nextId` | `request` | accepted |
| `proposing` | `CLICK`, `INPUT`, `RESET` | none | `proposing` | none | none | ignored (request in flight) |
| `proposing` | `REQUESTED` (matching id), controlled | `accepted === proposal.value` (host accepted synchronously) | `ready` | `proposal = null`; `late = null` | `syncNative` | accepted |
| `proposing` | `REQUESTED`, controlled | host did not accept | `ready` | `proposal = null`; `late = proposal.value` if reason is `input`, else `null` | `syncNative`; plus `fieldRefresh` for a reset | accepted (control restored) |
| `proposing` | `REQUESTED`, uncontrolled | `cancelled` | `ready` | `proposal = null` | `syncNative` | accepted (refused) |
| `proposing` | `REQUESTED`, uncontrolled | not cancelled | `ready` | `proposal = null`; `accepted = proposal.value` | `syncNative`, `notifyChange` (`ui-value-change`) | accepted |
| `proposing` | `REQUESTED` with a stale id | none | `proposing` | none | none | ignored (stale request result) |
| `ready` | `OPTIONS` | control mode changes | `ready` | none | none | rejected (`TypeError` reaches the caller) |
| `ready` | `OPTIONS` | identical object | `ready` | none | none | ignored |
| `ready` | `OPTIONS` (`HOST_VALUE`, controlled) | defined `checked` | `ready` | `options`; `accepted = checked`; `late = null` | `syncNative`, `fieldUpdate`, `fieldRefresh`; `fieldCommit` when `late` matched | accepted |
| `ready` | `OPTIONS`, uncontrolled | none | `ready` | `options`; `accepted` moves to the new baseline only when it equalled the old baseline | `syncNative`, `fieldUpdate`, `fieldRefresh` | accepted |
| `proposing` | `OPTIONS` (host update inside the request handler) | controlled | `proposing` | `options`; `accepted = checked` | `fieldUpdate` | accepted (resolved by `REQUESTED`) |
| `ready` | `REFRESH` | none | `ready` | `attr`; `hostDefault` (only while not written); `accepted = dom` (uncontrolled) or unchanged (controlled) | `syncNative`, `rebindForm`, `rediscover`, `fieldRefresh` | accepted |
| `proposing` | `REFRESH` | none | `proposing` | `attr` | `fieldRefresh` | accepted |
| `ready` | `RESET` | `cancelled` | `ready` | none | none | ignored (reset cancelled; the native reset is kept) |
| `ready` | `RESET`, `checked === accepted` | none | `ready` | none | `syncNative`, `fieldRefresh` | accepted |
| `ready` | `RESET`, uncontrolled | differs | `ready` | `accepted = checked` | `notifyChange` (reason `reset`), `syncNative`, `fieldRefresh` | accepted |
| `ready` | `RESET`, controlled | differs | `proposing` | `proposal = {reason: 'reset', value: checked, event}` | `request` (`ui-value-request`, reason `reset`) | accepted |
| `ready` | `PHASE` | `Enter` key start | `ready` | `enter = true` | none | accepted (filter) |
| `ready` | `PHASE` | `enter` set | `ready` | `enter` cleared on the Enter key's change phase | none | ignored (Enter press) |
| `ready` | `PHASE` | `disabled` | `ready` | `pressed` cleared on the release | none | ignored (disabled) |
| `ready` | `PHASE` | otherwise | `ready` | `pressed` from a `change` phase | `notifyPhase` | accepted |
| `ready` | `FORM_CONFIG` | behaviour changed | `ready` | `form = behaviour` | none (the field observes its own form) | accepted |
| any live | `DESTROY` | none | `detached` | none | `release` (press, form, field and lifetime released; owner stopped) | accepted |
| `detached` | any | none | `detached` | none | none | ignored (detached) |

Ordering rules. The effects of one accepted step run in the listed order. Native observation happens inside the effect that needs it: `syncNative` reads nothing and writes only the accepted value, while `REFRESH` and `START` read `control.checked`. Every reentrant host call from the request or change handler queues behind the current step, so a synchronous `update` inside `ui-value-request` is applied after `REQUESTED` but before the next user event.

### 6.2 Field owner (reused unchanged)

`attachField` runs its own `field` machine (form 6.2). The switch supplies the source in 5.5, and calls `update`, `refresh`, `commit` and `destroy` on it. The switch does not duplicate any field rule.

### 6.3 Press handles

The press service (`attachPress`) is attached to the button when the button is a wrapping label, and only to pointer types there. The input carries a second handle for keyboard types. Without a wrapping label, one handle covers the input. Each handle owns its listeners and document-level listeners while pressed, in a child scope. Presses are forwarded to the owner as `PHASE`, which filters Enter and suppresses phases while disabled. A read-only switch still reports presses (inspection), but the value does not change.

### 6.4 Lifecycle table

| Situation | Behaviour |
| --- | --- |
| initial attach | (1) validate options; (2) `lifetime(root, 'switch')`; (3) discover and validate the `input` part and the button; (4) read `hostDefault`, apply owned writes (`role`, then the options' writes); controlled: write `control.checked`; (5) register the `click` and `input` listeners and the form `reset` observation; (6) send `START`; (7) `attachField(root, …)` (a failure destroys the lifetime and rethrows); (8) rewrite `data-ui-root="switch"`; (9) attach the press handles. No request is raised at attach |
| complete options replacement | `update()` validates synchronously, then `OPTIONS`. Omitted fields revert to their defaults. Owned attributes and `defaultChecked` restore. `validate`, `invalid`, `validationBehavior` and the callbacks disappear. The field is updated and re-observes |
| `refresh()` | `REFRESH`. The field rediscovers the label, description and error parts. The button is re-resolved. A replaced `input` part is not a refresh: the element's structure identity changes and the controller reattaches |
| mutation of a watched attribute or subtree | the element's base schedules a refresh. Watched extras: `required`, `checked`, `type`, `role`, `form`, `data-ui-validation-behavior`, `data-ui-content`. The base adds `id`, `disabled`, `data-ui-part`, `for`, `name`. Controller-written `aria-*`, `hidden`, `tabindex` are not observed |
| programmatic `control.checked = x` then `refresh()` | uncontrolled: the accepted value follows the DOM silently (not a user action, so no request and no change event). Controlled: the accepted value is re-applied to the control, so the DOM cannot diverge |
| disconnect | the element destroys the handle: owned writes restore (checkedness kept), listeners, press handles and the pending reset task release, the field is destroyed. A pending late acceptance is dropped. The retained control keeps its checkedness |
| reconnect | a new attachment with new owners and a new generation. `hostDefault` is read again. Uncontrolled starts from the control's checkedness. Controlled writes the options' value. Nothing from the previous attachment (`late`, `proposal`, `pressed`, `enter`) survives |
| adoption into another document | `disconnectedCallback`, then `connectedCallback` in the new document. Old-document resources are released before new ones are acquired |
| idempotent `destroy()` | a second call has no effect. An old handle cannot mutate a later attachment on the same root |
| `update` with a control-mode switch | rejected (6.1). The direct handle throws `TypeError`. The element restores its last accepted snapshot and the assignment throws |

### 6.5 Native observations (what is read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| `control.checked` | `INPUT`, `RESET`, `REFRESH`, `START` | the proposal, and the equality that decides whether `syncNative` writes anything |
| `control.defaultChecked`, the form `reset` event and its `defaultPrevented` | `START`, `REFRESH`, the reset observation | the baseline and the reset policy |
| `control.matches(':disabled')`, `label.control`, `control.validity` | the field, the `PHASE` event | tokens, validation, relationships, press suppression |
| `control.readOnly` | not read. The switch uses `aria-readonly` (SW-05) | none |

### 6.6 Resources

One attachment (`switch`) plus the field's (`form-field`). Two listeners on the control (`click`, `input`), one `reset` listener on the form, through the lifetime or a child scope. One task while a reset sample is pending (the shared `scope.task`). One or two press handles, each owning its listeners and document-level listeners only while pressed. One machine owner for this family. No timer, animation frame, observer, pointer capture or async operation is owned. Everything is released on destroy. The suite's `expectReleased` checks it.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-switch` | `data-ui-ready="true" \| "false"` | attached and reconciled, or waiting or failed | element lifecycle | none |
| root | `data-ui-root="switch"` | instance boundary | the lifetime (5.5 rule 4) | none |
| root | `data-ui-state` token `checked` | the **accepted** boolean is `true` | this owner | the input's `:checked` |
| root | `data-ui-state` token `readonly` | `options.readOnly` is `true` | this owner | `aria-readonly="true"` on the input |
| root | `data-ui-state` tokens `disabled`, `invalid`, `dirty`, `touched` | the form family's definitions, unchanged. `disabled`: the input is `:disabled`, including through a disabled ancestor fieldset. `invalid`: the **displayed** validation. `dirty`: the accepted value differs from `defaultChecked ?? host default`. `touched`: a live edit (even a refused one), then `focusout`; reset clears it | the field | `:disabled`, `[aria-invalid]` |
| root | tokens merged by `projectTokens` in canonical order, from two contributors (this owner and the field) | | `projectTokens` | |
| button (wrapping label, or the input) | `data-ui-state="pressed"` | a press is in progress on the part (pointer inside, or Space held) | the press service through the owner | `:active` (not set by Space, 5.7) |
| input | `role="switch"` | the switch role | the controller (SW-06) | the ARIA role |
| input | `aria-invalid="true"` | the displayed validation is invalid | the field | ARIA |
| input | `aria-describedby`, `aria-labelledby` | owned relationship tokens merged after the host's | the field | ARIA |
| input | `aria-readonly="true"` | `options.readOnly` | this owner | ARIA |
| input | `disabled`, `required`, `aria-required`, the `checked` attribute | the matching option (5.3) | options | native or ARIA |
| input | native `checked` property | the accepted value | this owner | the exposed checked state |
| error | `hidden` | not displaying an error | the field | native `hidden` |

Not projected, on purpose: `mixed` (no indeterminate state, SW-12), `selected` (persistent selection belongs to toggle buttons; a switch's value is `checked`), `empty` (a boolean is never empty, `isEmpty` is `false`), `open`, `expanded`, `current`, `stale`, `highlighted`, `focused` and `hovered` (browser pseudo-classes), and `required` as a token (the attribute carries it). `data-ui-activity` and `data-ui-result` are never set: the family performs no operation (SW-09), and a refused or failed host operation never sets a result. No new extension attribute is proposed. No CSS alias is required.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform. `hidden` and the other attributes above are semantic. The spec's `styleOwnership` is empty.

## 9. Acceptance matrix

Notation. The case keeps a log on `window.__log`. Host listeners on the `ui-switch` record `request:<value>:<reason>`, `change:<value>:<reason>` and `press:<phase>[:<pressed>]:<pointerType>`. Listeners on the input record `click`, `input` and `change`, with `checked`. A host `submit` listener in the fixture calls `preventDefault()` and records `[...new FormData(form)]`. The log and listeners disappear with the fixture.

- **F-EL** is the element in 2.2: a wrapping label, `name="alerts"`, `value="enabled"`, a description and an error. **F-FORM** is a `<form>` holding F-EL, a text input and a submit button. **F-DIR** is a plain wrapper with the same children, attached with `attachSwitch` in the case. **F-EXT** is an external control with `form="<id>"` outside the form.
- Pointer cases use the shared pointer helpers (D-047). Keyboard cases are used wherever the requirement is not about the pointer. Touch cases are emulation (OQ-5).
- The spec uses `componentFile` with `entry: '/build/elements/switch.js'`, `tags: ['ui-switch']`, `controlledClock: false` (the family owns no timer), `styleOwnership: []`, `verifyReleased: expectReleased`. Direct cases import `/build/behaviours/switch.js` in the page.
- "3" in the projects column means chromium, firefox and webkit. A cases figure above 1 is the number of generated, individually named cases.
- WebKit does not focus a checkbox on mouse press (checkbox 5.7). Cases that depend on focus after a pointer press name this in a comment and assert WebKit's actual behaviour. Where the WebKit tab order excludes checkboxes (D-043), the case uses `Alt+Tab` there, and names it.
- Firefox native validation bubbles swallow mouse input until the invalid control blurs (D-043). Native-validation cases move on with keyboard input after a blocked submit.

### SWITCH-001 toggle with label, input, Space and native click

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 001 | brief 001; `useToggle` label and input paths | label click | F-EL uncontrolled; click the label text | one `request:true:input` and one `change:true:input`; `input.checked` true; ARIA snapshot shows switch "Alerts" checked; no `aria-checked` attribute | 3 | 1 | `SWITCH-001 a label click toggles once and emits one request and one change` |
| 001 | brief 001 | Space on the input | focus the input; press and release Space | toggles on key release (checkbox engine fact); one request and one change | 3 | 1 | `SWITCH-001 Space on the focused input toggles once on release` |
| 001 | brief 001 | pointer click on the input | click the input directly | one request and one change | 3 | 1 | `SWITCH-001 a pointer click on the input toggles once` |
| 001 | brief 001 | programmatic activation | `input.click()` from the test | one request and one change, the same as a native activation | 3 | 1 | `SWITCH-001 input.click() toggles once like a native activation` |
| 001 | brief 001 | description is not the button | click the description text | no request, no change, no press | 3 | 1 | `SWITCH-001 clicking the description does not toggle the switch` |

### SWITCH-002 controlled refusal and later acceptance

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 002 | brief 002; `useToggleState` controlled | refused | `checked=false`; host `preventDefault()`s the request; activate | `input.checked` false after the event; no change; the request was seen once | 3 | 1 | `SWITCH-002 a refused controlled request leaves the switch unchecked` |
| 002 | brief 002 | synchronous accept during the request | `checked=false`; the request listener calls `update({checked: true})` before returning | `input.checked` true; one request; no change; no second request from the update | 3 | 1 | `SWITCH-002 a host accepting synchronously inside the request commits once` |
| 002 | brief 002 | later accept | `checked=false`; refuse; later `update({checked: true})` from a deferred promise | converges to checked; the update emits no request | 3 | 1 | `SWITCH-002 a later host acceptance converges without a second request` |
| 002 | brief 002; control mode fixed | mode switch rejected | attached controlled; `update({})` (uncontrolled) | throws `TypeError`; state unchanged | 3 | 1 | `SWITCH-002 switching control mode throws and leaves the state unchanged` |

### SWITCH-003 read-only and disabled, and form submission

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 003 | brief 003; `isDisabled` | disabled | F-EL with `disabled`; label click, input click, Space | no request, no change, no press phase; `disabled` token; absent from `FormData` | 3 | 1 | `SWITCH-003 disabled suppresses every gesture and submission` |
| 003 | brief 003; `isReadOnly` | read-only | F-EL with `readonly`; click, label click, Space | no request, no change; `input.checked` unchanged; `readonly` token; `aria-readonly="true"`; focusable | 3 | 1 | `SWITCH-003 read-only prevents change and keeps focus` |
| 003 | brief 003 | read-only submission | checked and read-only; submit | `alerts=enabled` in `FormData` | 3 | 1 | `SWITCH-003 a read-only checked switch still submits` |
| 003 | brief 003; `form` attribute | external association | F-EXT with `form="id"`; submit the outside form | the entry appears in the outside form's `FormData`, not in the element's own form | 3 | 1 | `SWITCH-003 a switch associated with an external form submits through it` |
| 003 | brief 003; SW-10 | submission encodings | the rows of 4.3, one fixture each (unchecked, `on` default, `value=""`, no name) | `FormData` entries exactly as the table | 3 | 1 | `SWITCH-003 submission encodings match real FormData` |

### SWITCH-004 validation on the field composition

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 004 | brief 004; `isRequired` | native required | `required`, native behaviour; unchecked; `form.reportValidity()` | `valueMissing` true; submit blocked; checked makes it valid | 3 | 1 | `SWITCH-004 native required blocks submission until checked` |
| 004 | brief 004; aria behaviour | aria required | `required`, `validation-behavior="aria"` | `aria-required="true"` on the input; no custom validity; submission not blocked | 3 | 1 | `SWITCH-004 aria required marks the input without blocking submission` |
| 004 | brief 004; `isInvalid` | controlled invalid | `invalid: true` then `false` | `aria-invalid` and the `invalid` token follow the option only; error text shown when host content is present | 3 | 1 | `SWITCH-004 controlled invalid follows the option only` |
| 004 | brief 004; `validate` | accepted value only | `validate` records its argument; refuse one activation, accept the next | `validate` is never called with the refused value; a returned message sets custom validity in native behaviour | 3 | 1 | `SWITCH-004 validate sees only accepted values` |
| 004 | brief 004; SD-1 | compact-source usage | no validation options at all | no required constraint, no `aria-invalid`, no `invalid` token, submission not blocked | 3 | 1 | `SWITCH-004 omitted validation options give the compact source behaviour` |

### SWITCH-005 host failure does not invent state

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 005 | brief 005; SW-09 | host failure after a toggle | controlled; host starts a deferred operation after the request and rejects it; host calls `update({checked: previous})` | never shows `mixed`, `data-ui-activity` or `data-ui-result`; never sets `invalid`; converges to the host's value | 3 | 1 | `SWITCH-005 a failed host operation leaves the switch free of mixed and result state` |
| 005 | brief 005 | invalid only by host option | the same operation; host then sets `invalid: true` itself | `invalid` appears only from the option | 3 | 1 | `SWITCH-005 invalid appears only when the host sets it` |

### SWITCH-006 reset of uncontrolled and controlled defaults

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 006 | brief 006; D-044 | uncontrolled reset | `defaultChecked`; toggle; form reset | restores the default; one `change:<default>:reset`; no request | 3 | 1 | `SWITCH-006 an uncontrolled reset restores defaultChecked with one change` |
| 006 | brief 006; SW-11 | controlled reset | controlled `checked=false`, `defaultChecked=true` (native baseline); reset | one `request:true:reset`; refused: stays false; accepted: converges | 3 | 1 | `SWITCH-006 a controlled reset proposes the native default` |
| 006 | brief 006 | cancelled reset | a reset listener calls `preventDefault()` | uncontrolled: no change; controlled: no request | 3 | 1 | `SWITCH-006 a cancelled reset keeps the switch unchanged` |
| 006 | brief 006 | independence | checked, `value="enabled"`; reset; submit | the string stays `enabled`; the boolean follows the reset only | 3 | 1 | `SWITCH-006 the submitted string is independent of the boolean` |

### SWITCH-007 initialisation and upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 007 | brief 007 | full markup by `innerHTML` | F-EL; no stylesheet | accessible name "Alerts" from the label; role switch; checked agrees; description referenced by `aria-describedby`; `data-ui-ready="true"` | 3 | 1 | `SWITCH-007 full markup gives the switch its name, role and relationships` |
| 007 | brief 007; `.options` before upgrade | property before upgrade | set `.options` on the element before its definition is registered; then register | recovered and attached; the option applies | 3 | 1 | `SWITCH-007 options assigned before upgrade are recovered` |
| 007 | base rules | missing input part | `ui-switch` without the input; add it | `data-ui-ready="false"` and no error while missing; `true` after | 3 | 1 | `SWITCH-007 readiness waits for the input part` |
| 007 | base rules, 2.3 | non-checkbox input | `type="text"` input part | error reported (consumed); `data-ui-ready="false"` | 3 | 1 | `SWITCH-007 a non-checkbox input is reported and stays unready` |

### SWITCH-008 snapshot replacement and parts

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 008 | brief 008 | complete snapshot | `update({})` after `disabled`, `readOnly`, `required`, `invalid`, `validate`, `defaultChecked` were set | each reverts to its default; owned attributes restored; host attributes kept | 3 | 1 | `SWITCH-008 a complete snapshot replaces every omitted option` |
| 008 | brief 008; refresh | parts replaced | replace the description and error, then `refresh()` | the stale description ID is removed from `aria-describedby`; host tokens kept; nested `ui-*` parts excluded | 3 | 1 | `SWITCH-008 replaced parts reconcile after refresh and nested parts stay excluded` |
| 008 | brief 008 | one action, one event | one activation; then an `update` that keeps the same value | exactly one request and one change; the update emits nothing | 3 | 1 | `SWITCH-008 one user action produces one request and one change` |

### SWITCH-009 controlled value channels

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 009 | brief 009 | the one controlled channel (`checked`) | refuse one request, accept another synchronously, replace externally | committed value, `checked`, submitted entry and the `checked` token agree; the update emits no request | 3 | 1 | `SWITCH-009 the checked channel commits, submits and projects the same value` |

`name`, `value` and `form` are not value channels (SW-10), so they are not applicable here. Recorded in this row, not as a skipped test.

### SWITCH-010 disconnect and reconnect

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 010 | brief 010 | disconnect while pressed | hold a pointer on the label; remove the element; reinsert it; release elsewhere | no request, no change, no `press:end`; no listener from the old attachment fires | 3 | 1 | `SWITCH-010 disconnecting during a press leaves no stale listener` |
| 010 | brief 010 | late acceptance after disconnect | refuse; disconnect; a deferred `update` resolves on the old handle | the reconnected instance does not change | 3 | 1 | `SWITCH-010 a late acceptance on a detached handle does not affect a new attachment` |
| 010 | brief 010 | reset pending during removal | start a reset; remove the form's element before its task runs | the task is dropped; no change is emitted | 3 | 1 | `SWITCH-010 a pending reset task is dropped when the switch is removed` |
| 010 | brief 010; 6.4 | reconnect | uncontrolled; toggle; remove; reinsert | starts from the control's checkedness; nothing from the old attachment survives | 3 | 1 | `SWITCH-010 reconnect starts from the control's checkedness` |

### SWITCH-011 independence, destroy and nested composition

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 011 | brief 011 | two instances | two switches with distinct names, IDs and descriptions | values, IDs, part queries and events stay independent | 3 | 1 | `SWITCH-011 two switches keep their values, parts and events separate` |
| 011 | brief 011 | destroy restores owned only | host changes `role` after attach; host adds an `aria-describedby` token; destroy | the host's role and token survive; `aria-readonly`, `disabled` and `required` owned by the controller are restored | 3 | 1 | `SWITCH-011 destroy restores only controller-owned attributes that still match` |
| 011 | brief 011; `ui-form` | switch inside a form | F-FORM with a switch and a `ui-form`; reset | the switch resets through its own observation; the `ui-form` does not bind it; the form's own fields are unaffected | 3 | 1 | `SWITCH-011 a switch inside a form resets with it and is not bound by ui-form` |

### SWITCH-012 repeatability and alternative order

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 012 | brief 012 | the sequence repeats | the whole file's case sequence twice on one page, with the shared leak baseline after each innerHTML replacement | each pass matches the first; leak baseline returns each time | 3 | 1 | `SWITCH-012 the case sequence repeats on one page with the same outcomes` |
| 012 | brief 012 | alternative order | cases 001 (Space), 002 (refusal), 010 (disconnect) and 011 (destroy) in reverse order on the same page | same results as the forward order | 3 | 1 | `SWITCH-012 a reversed order of the interaction cases gives the same outcomes` |

### New requirements (SWITCH-101 onward)

| ID | Source | Variant | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 101 | SW-04; checkbox engine facts; OQ-2 | Enter does not activate | focus the input; press Enter | no request, no change, no `ui-press` | 3 | 1 | `SWITCH-101 Enter never toggles the switch or emits a press` |
| 102 | SW-04; K02 | press phases | pointer press with a change and release; Space held and released; a disabled switch | pointer: `start`, `change` with `pressed`, `end`/`up` through the label; Space through the input; disabled emits nothing | 3 | 2 | `SWITCH-102 pointer and Space presses emit phases` (2 generated cases with the disabled one) |
| 103 | SW-06, SW-07; source `useSwitch` | role and ARIA ownership | attach; change the value through each path (click, reset, update) | `role="switch"` written and restored on destroy when unchanged; a host-changed role survives; `aria-checked` never appears on any path | 3 | 3 | `SWITCH-103 <case>` (generated: write and restore, host-changed survives, no aria-checked) |
| 104 | SW-10, 4.2 | owned writes by black-box diff | record `name`, `value`, `form`, `id`, `tabindex`, `autofocus`, `class`, `style` before and after attach, update and destroy | none changed by the controller | 3 | 1 | `SWITCH-104 the controller never changes host-owned attributes` |
| 105 | checkbox CK-07 analogue, 5.3 | `defaultChecked` ownership | destroy with the control unchecked; host edits the `checked` attribute after attach | destroy does not flip `checked`; the host's later attribute edit survives | 3 | 2 | `SWITCH-105 <case>` (generated: no flip on destroy, host edit survives) |
| 106 | SW-12 | no mixed state | host sets `input.indeterminate = true` | the controller never writes it; no `mixed` token | 3 | 1 | `SWITCH-106 mixed is never projected and indeterminate is untouched` |
| 107 | 5.4 fallback | read-only without the click guard | an earlier host `click` listener calls `stopImmediatePropagation` on a read-only switch, then an `input` event follows | the `input` fallback restores the accepted state; no request | 3 | 1 | `SWITCH-107 read-only restores through the input fallback when click is bypassed` |
| 108 | 7 | dirty and touched | toggle and toggle back; blur after an edit; reset | `dirty` follows the baseline; `touched` after the blur; reset clears `touched` | 3 | 2 | `SWITCH-108 <case>` (generated: dirty, touched) |
| 109 | SD-4, native events | native focus and keys | Tab in and out; arrow keys | no `ui-value-request` from focus or keys; the host's native listeners fire once each | 3 | 1 | `SWITCH-109 focus and arrow keys pass through as native events only` |
| 110 | 3.1, 110 invalid input | invalid option values | `checked: null`; `validationBehavior: 'x'` | `TypeError` on attach; the element reports it and stays unready | 3 | 2 | `SWITCH-110 <case>` (generated: invalid checked, invalid validation behaviour) |
| 111 | 2.3 | duplicate input part | two `input` parts | direct attachment throws; the element reports the error and stays unready | 3 | 1 | `SWITCH-111 two input parts are reported and stay unready` |
| 112 | 3.3 | host listener throws | a `ui-value-request` listener throws | the browser reports the error (consumed); the uncontrolled change still commits | 3 | 1 | `SWITCH-112 a throwing request listener is reported and the change still commits` |

### Counts

Named requirements: 12 from the brief, plus SWITCH-101 to 112 (12 new). Named cases, with generated cases counted individually: 001 (5), 002 (4), 003 (5), 004 (5), 005 (2), 006 (4), 007 (4), 008 (3), 009 (1), 010 (4), 011 (3), 012 (2), 101 (1), 102 (2), 103 (3), 104 (1), 105 (2), 106 (1), 107 (1), 108 (2), 109 (1), 110 (2), 111 (1), 112 (1). **Total 66 named cases**, each run in chromium, firefox and webkit, so 198 browser tests per engine set. This is deliberately small. Only the cases that exercise a real variant, state or transition are included, and the duplicates are removed.

## 10. Assignment boundary

- Allowed files: `packages/design-system/src/behaviours/switch/`, `packages/design-system/src/elements/switch.ts`, `packages/design-system/tests/browser/switch.spec.js`, `packages/design-system/docs/components/switch.md`, `packages/design-system/docs/implementation/contracts/switch.md` (this file), `packages/design-system/docs/implementation/reports/switch.json`.
- Forbidden shared files, unchanged: `package.json`, `package-lock.json`, `packages/design-system/package.json`, `src/internal/`, `src/elements/base.ts`, `tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, and the implementation docs other than this contract and the report.
- One browser spec: `packages/design-system/tests/browser/switch.spec.js`.
- Targeted commands, from `packages/design-system`, with the assignment's port `43241` (`KEEL_TEST_PORT=43241`, `KEEL_TEST_OUTPUT=test-results/switch`):
  - `npm run build:browser`
  - `npx playwright test -c playwright.config.js tests/browser/switch.spec.js --workers=1 --project=chromium`
  - `npx playwright test -c playwright.config.js tests/browser/switch.spec.js --workers=1` (all three engines, one worker, D-048)
  - `npx tsc -p tsconfig.json --noEmit`
  - `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/switch src/elements/switch.ts tests/browser/switch.spec.js`
- Required evidence: the report JSON with requirement results, the case list with titles, the engines run, the resource baseline result, and the source differences in section 11.1.
- Blocked dependencies: none that affect the assigned implementation, provided the `form` family's `attachField`, `observeFormValidation` and `observeFormReset` remain as they are at its integration commit. Open questions OQ-1 to OQ-5 are recorded below; none blocks the draft.

## 11. Differences, proposals and open questions

### 11.1 Source differences

| ID | Source | Keel | Why | Affected cases |
| --- | --- | --- | --- | --- |
| SD-1 | The compact `Switch` omits `isRequired`, `isInvalid`, `validate` and `validationBehavior`. `SwitchField` has them. | One `ui-switch` element supports all four, because it is the field composition (SW-08). A composition that never sets them behaves exactly like the compact source. The Keel type accepts a superset, but no part of the source's behaviour changes. | The field composition is the only composition the family implements (SW-01). | 004 |
| SD-2 | `onChange` and the `onPress*` callbacks. | Keel names them `ui-value-request`, `ui-value-change` and `ui-press` (SW-02), the shared event vocabulary. The behavioural guarantee is preserved: one request per activation, one change after acceptance. | The registry names each capability once (`UI_EVENTS`). | 001, 002, 006, 102 |
| SD-3 | `HoverEvents`, `isHovered`. | Not mapped. The browser's `:hover` pseudo-class is the state, and shared rules section 10 says to use pseudo-classes when they suffice. | No Keel hover event exists, and none is needed for styling. | none (no behaviour lost) |
| SD-4 | `onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp`, `autoFocus`, `excludeFromTabOrder`. | Not re-dispatched or re-implemented. The native `focus`, `blur`, `keydown`, `keyup`, `autofocus` and `tabindex` are the surface, and `:focus-visible` replaces `isFocusVisible`. | Re-dispatching native focus or key events would duplicate them and could not be cancelled meaningfully. | 109 |
| SD-5 | `ToggleState.setSelected` and `ToggleState.toggle`. | Not exposed. A host changes the value with `update({checked})`, or with a native `click()` (uncontrolled). Both go through the normal request path. | A second command path would bypass the request protocol. | 002, 008 |
| SD-6 | `ToggleState.defaultSelected` as the controlled reset baseline. | Controlled reset proposes the native default (SW-11), as checkbox does (CK-11). | The native default is what the browser restores and what `dirty` compares with. | 006 |
| SD-7 | `isPending`, activity and results (not in the source switch; mentioned in the brief). | Not implemented. A host gates interaction with `disabled` during its own operation (SW-09). | The source has no pending option on switches. | 005 |
| SD-8 | `aria-controls` (typed on the switch props). | Passes through as the host's native attribute. The fetched `useSwitch` does not forward it either. | Parity with the source's actual forwarding. | 007 (relationships) |

### 11.2 Open questions for the orchestrator

- **OQ-1 (read-only guard in source).** The fetched `useSwitch` sets `aria-readonly` and `disabled` but has no read-only check in the change path. The guard may be in `useToggleState` or in `ToggleState.setSelected` (not fetched). The Keel guard (5.4) follows checkbox and is a Keel decision either way. Before freeze, the orchestrator or I read `useToggleState.ts` at the pinned commit to confirm whether source read-only blocks the toggle or only marks it.
- **OQ-2 (Enter).** The fetched files do not handle Enter. Enter does not toggle a native checkbox (checkbox engine fact), and the switch follows that. Confirm this is acceptable for the switch's role. It also decides whether `ui-press` is emitted for Enter (not emitted, per 101).
- **OQ-3 (source line check).** My source reading comes from fetched summaries of `useSwitch.ts` and `useToggle.ts`, not line quotes. Before freeze, the exact lines for role, the change path and the read-only handling should be checked against the pinned files.
- **OQ-4 (engine facts for `role="switch"`).** The checkbox engine facts are assumed, not measured, for the switch input. The `role="switch"` accessibility exposure and `aria-readonly` on a switch are unmeasured. The first Playwright run measures them, and the case records any engine difference.
- **OQ-5 (touch).** Touch cases are Playwright emulation (`tap`). No assistive-technology, physical-device or visual evidence is claimed.

### 11.3 Evidence boundary

The suite asserts DOM, ARIA snapshot, native validity, `FormData` and events in real browsers. It does not prove assistive-technology behaviour, screen-reader announcements, appearance or physical-device behaviour. Those are separate evidence categories. They are not claimed.

### 11.4 Approval

Nothing in this document is approved. The orchestrator approves SW-01 to SW-12, resolves OQ-1 to OQ-5, and freezes the contract by recording its hash. The contract-ready status is `drafting` in the assignment until then. No implementation or test code has been written for this phase.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 48051fa. These amendments override anything above that conflicts with them.

- **A-1.** SW-01 to SW-12 are approved as recommended, including the `data-ui-part="label"` marker on the wrapping label (SW-01) and the owned `role="switch"` write with conditional restore (SW-06).
- **A-2 (OQ-1, read-only).** In the source the read-only guard lives in `useToggleState`: `setSelected` does nothing while `isReadOnly` is true, and the controlled input then re-renders with its unchanged `checked`. The click guard with an `input`-time restoration fallback (SW-03, 5.4) is the native equivalent and stands. Confirm it against the pinned `useToggleState.ts` (A-4).
- **A-3 (OQ-2, Enter).** Enter never toggles. The source has no Enter handling, and the native checkbox ignores Enter. SWITCH-101 asserts it in all three engines.
- **A-4 (OQ-3, source lines).** Before implementing, read the pinned `useSwitch.ts`, `useToggle.ts` and `useToggleState.ts` in full at commit aadf9e27 (raw files, not summaries) and correct the 5.7 source facts if they differ. If a correction changes behaviour or a matrix row, return a contract issue before writing code; otherwise record the corrected line references in the report.
- **A-5 (OQ-4, engine facts).** Do not assume the checkbox engine facts for a `role="switch"` input. Add cases under SWITCH-101 that measure, in each engine: that the input is exposed with role `switch` (Playwright `getByRole('switch', { checked })` both before and after a toggle), that `aria-readonly` is present while read-only, and each row of the 5.7 engine-fact table that a matrix row relies on. If an engine differs, return a contract issue before weakening a row.
- **A-6.** SD-1 to SD-8 are recorded compatibility differences, not user-approved deviations. Put migration notes, if any, in `docs/components/switch.md`.
- **A-7.** Use `pointerPress`/`pointerPressAt` for pointer input (D-047). Run engines one at a time with one worker (D-048) on port 43241.
- **A-8.** Before implementing: delete your untracked draft of this contract, merge `components/implementation` into `comp/switch`, and confirm the frozen hash.

## Orchestrator correction (revision 2)

Recorded at integration of `f959257`, after reviewing the worker's contract issues CI-1 to CI-7.

- **A-R2-1 (CI-1, SD-10).** Native label focus is kept, as checkbox SD-9: Chromium and Firefox focus the input on a label press, WebKit does not. SWITCH-102 asserts the engine difference.
- **A-R2-2 (CI-2, SD-11).** The default `validationBehavior` stays `native`. The pinned `react-aria-components/src/Switch.tsx` line 280 gives the field composition `props.validationBehavior ?? formValidationBehavior ?? 'native'`; `useToggle`'s `'aria'` default applies only to the compact Switch, which takes no validation props.
- **A-R2-3 (CI-5, SD-12, consistency with checkbox).** No press phases and no `pressed` token while read-only or disabled, for pointer and Space; a press in progress when the switch becomes suppressed ends without a notification.
- **A-R2-4 (CI-6).** Host-rendered error text is shown only after the host acknowledges the field's view (`ui-view-change`, then `refresh({ viewRevision })`), the form family's protocol. A standalone switch outside `ui-form` issues no view.
- **A-R2-5 (CI-4).** The `aria-describedby` restore defect is fixed centrally (D-068); nothing in this family changes for it.
- **A-R2-6 (matrix).** Matrix rows added: 004 gains the host-rendered acknowledgement row (+1); 101 gains the four A-5 measurement rows (+4); 102 gains read-only pointer, read-only Space and the label-focus engine difference (+3). The matrix is 68 rows, each with its named case.
