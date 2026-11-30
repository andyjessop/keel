# SearchField family contract

Status: **DRAFT, revision 1, not frozen.** Drafted by the `search-field` worker (attempt `search-field-1`) in Phase A. The orchestrator resolves the decisions in section 0, hashes the final text and freezes it before any implementation starts. Anything marked **Proposal (P-n)**, **Source difference (SD-n)** or **Issue (SF-n)** is not approved until the orchestrator says so. The worker cannot approve its own omissions.

## 0. Decisions needed from the orchestrator

Each row states what I will do if the orchestrator answers "go with the recommendation". The reasoning sits in the section named.

| ID | Question | Recommendation | Section |
| --- | --- | --- | --- |
| SF-01 | **How does Enter submission reach the host?** `UI_EVENTS` has no submit name. The source's `onSubmit` either handles Enter (and the browser's implicit form submission is suppressed) or leaves Enter to the form. The element cannot detect whether a host listener exists. | Register one new cancelable event, `ui-submit-request`, with `{value, reason: 'enter', originalEvent}`. Cancelling it means the host took Enter: the controller calls `preventDefault()` on the keydown, which suppresses the native form submission. Not cancelled (including when nobody listens) means the native submission runs. This keeps "no handler, normal form submission" as the default with no option needed. Section 3.3 and 5.2. | 3.3, 5.2 |
| SF-02 | **What reason does a clear carry?** `TextFieldReason` is closed (`input`, `composition`, `reset`, `command`). The brief requires a clear to be a value request with its own reason. | Extend the text-field contract additively: `TextFieldReason` gains `'clear'`, and `propose(value, reason?)` accepts `'command' \| 'clear'` (default `'command'`). The search-field request and change notice then carry `reason: 'clear'` naturally. The fallback, if the orchestrator rejects a change to the frozen text-field contract, is a flag set by the search-field owner immediately before `propose`. It works only while `propose` runs synchronously, so it is weaker. Section 4.5 and 11.2 (P-2). | 4.5, 11.2 |
| SF-03 | **Who owns Escape and Enter when the field sits inside an autocomplete or a dialog?** The source orders its keyboard handlers so that an autocomplete's Escape runs first. | The field clears on Escape only when no earlier owner has already called `preventDefault()` on that keydown, and it submits on Enter under the same rule. A consumed key also calls `stopPropagation()`, so an ancestor dialog never sees it. A host owner that must run first registers a keydown listener on an ancestor in the **capture** phase, which runs before the field's target listener. Section 5.2 and 9 (004). | 5.2 |
| SF-04 | **The browser's native cancel button** (Chromium and WebKit draw the `x` inside `type="search"`) clears the value outside our control. Keel cannot hide it without authored CSS, which is out of scope. | Keep it. A native cancel click is an ordinary native edit: the text-field protocol reports it as a request with reason `input`, not `clear`. Hosts that want a single affordance hide it with a stylesheet later (keel-styling, not in this phase). Section 5.3 and 9 (101). | 5.3 |
| SF-05 | **The clear part and its accessible name.** The source always renders a clear button named by a localised string. | The clear part is optional, a native `<button data-ui-part="clear">`. The host supplies its accessible name through text content or `aria-label`. The controller never writes a name and has no string bundle. A missing clear part means no clear affordance, but Escape still clears. Section 2.3. | 2.3 |
| SF-06 | **A clear press on an already empty field.** The source's clear button always calls `onClear`, even when nothing changes. | No request and no change notice when the accepted value is already empty, because the shared rule is that a request follows a real change. Recorded as SD-2. Section 4.1 and 9 (104). | 4.1 |
| SF-07 | **Touch focus** (keeping the software keyboard open when the clear button is tapped) needs a touch-enabled context, which none of the three required projects provides. | Record it as an evidence gap unless the orchestrator adds one touch project for every family. Section 9 (005d). | 9 |
| SF-08 | **Build and package entries.** `vite.browser.config.ts` and the package `exports` are shared files the worker may not edit. The browser build needs `src/elements/search-field.ts` and `src/behaviours/search-field/index.ts` as entries. | Orchestrator adds the entries before implementation, as for the other families. Section 10. | 10 |
| SF-09 | **Modal ordering.** Section 5.2 assumes a Keel dialog's Escape handling happens at or after the bubble phase on an ancestor. The modal family (D-037) uses a document-level stack. | Orchestrator confirms with the modal contract which phase it uses. If it uses document capture, the search field cannot stop Escape before the dialog, and case 004a must change. | 5.2, 9 |

Inputs checked (this draft): base commit `c1183e2` (matches the assignment; the worktree was clean at that commit). SHA-256 values of the four inputs match the assignment: brief `13d2036bdcceb8e4…`, shared rules `4874624c65ca62a4…`, browser contract `f58627c7a064cddb…`, conventions `87e11f8ff61ab330…`.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `search-field`, SearchField |
| Owned parts | `SearchField` only. The root is the element or direct root. Its `input`, `label`, `description` and `error` parts are the `text-field` and `form` families' parts, and its `clear` part is a `button` family part attached here |
| Element tag | `ui-search-field` (new; the tag does not exist yet) |
| Contract revision and hash | revision 1, not hashed (`assignments-search-field.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/search-field.md`, sha256 `13d2036bdcceb8e455431194aca75b9fb9f2b1d7501bd14cc3b0f1d7b834e93d` |
| Repository base commit | `c1183e2707521331619c46e191e6ed6f1c54c0c8` (branch `comp/search-field`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/search-field.json` (32 records; seeds `SearchField`, `SearchFieldProps`, `SearchFieldRenderProps`) |
| Dependencies | `text-field`: frozen contract revision 1 with orchestrator amendments A-1 to A-7 (`contracts/text-field.md`, section "Orchestrator freeze"), code `src/behaviours/text-field/` (`attachTextField`, `textFieldStructure`), element `src/elements/text-field.ts`. `button`: frozen contract (`contracts/button.md`), code `src/behaviours/button/` (`attachButton`, which accepts the native `<button>` as its root), element `src/elements/button.ts`. `form` (through `text-field`): `attachField`, `observeFormValidation`, `formOf`, `observeFormReset` |
| Capabilities | K01 native input semantics (the input stays native), K02 press (through the button family), K07 value channel, K11 edit buffer and commit policy (inherited from text-field, 5.2 there), K12 naming and validation (inherited), K13 submission, reset and restoration (inherited, plus submit ownership in this family), K29 state projection |
| Shared services used | `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`), `machine.ts` (`createOwner`, `defineMachine`, `accept`, `ignore`, `reject`), `events.ts` (`emit`, plus the new `ui-submit-request` registration, SF-01), `state.ts` (`projectTokens` is not used directly; projections come from the text-field field), `scope.ts`, `elements/base.ts` (`UiElement`, `register`) |
| Implementation level | Level 3 native enhancement. The input stays a native `<input type="search">`, the clear part is a native `<button>` with the button family's behaviour, and this family adds one bounded controller for Escape, Enter and clear ownership. It does not reimplement editing, validation or submission. There is no level 4 or 5 variant |

### Source symbols and links (all at the pinned commit)

I read these files as text. Nothing was executed.

- [SearchField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/SearchField.tsx) (189 lines): the render component, its clear `Button` (always rendered), `data-empty`, and the render props `isEmpty`, `isDisabled`, `isInvalid`, `isReadOnly`, `isRequired`, `state`.
- [useSearchField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/searchfield/useSearchField.ts) (140 lines): the keyboard shortcuts `Enter` and `Escape`, the clear-button props, `onPressStart` focusing the input, and the default `type = 'search'`.
- [useSearchFieldState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/searchfield/useSearchFieldState.ts) (73 lines): the value state, `onSubmit`, `onClear`, and the `setValue` path.
- [useKeyboard.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useKeyboard.ts) and [createKeyboardShortcutHandler.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/createKeyboardShortcutHandler.ts): a shortcut that returns nothing calls `preventDefault()` and stops propagation. A shortcut that returns `false` does neither. Disabled or read-only keyboard handling removes the handlers altogether. Repeat and composing keys are ignored by default.
- [useControlledState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/utils/useControlledState.ts): `onChange` fires only when the new value differs from the current one (`Object.is`).
- [SearchField.test.js](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/test/SearchField.test.js): only validation, readonly and form-prop cases. The keyboard and clear behaviour is covered in the react-aria hook tests, which I did not read. The behaviour in section 5.2 comes from the hook source instead.
- Audit: [react-aria-audit.md](../../../../../docs/component-kit/reference/react-aria-audit.md) SearchField section, claim C14.

## 2. Public anatomy

### 2.1 What exists

| Public part | Representation | Selector | Count |
| --- | --- | --- | --- |
| SearchField (enhanced) | element `ui-search-field`, the instance root | `ui-search-field` | root |
| SearchField (direct) | any connected element that owns the parts below, with `attachSearchField(root)` | the root argument | root |
| Input | native `<input type="search">` (or another supported text type, 2.3) | `[data-ui-part="input"]` | exactly one |
| Clear | native `<button type="button">` with the button family's behaviour | `[data-ui-part="clear"]` | zero or one |
| Label | native `<label for>` | `[data-ui-part="label"]` | zero or one (form family) |
| Description | any text element | `[data-ui-part="description"]` | zero or one (form family) |
| Error | any text container | `[data-ui-part="error"]` | zero or one (form family) |

The root is the form field wrapper, so it needs no `data-ui-part="field"` marker, exactly as for `ui-text-field`. There is no `Search` role or `searchbox` element of its own. The input's ARIA role comes from `type="search"` (`searchbox`), which is the native semantics.

### 2.2 Markup and plain-JavaScript initialisation

```html
<ui-search-field default-value="">
  <label for="search-query" data-ui-part="label">Search</label>
  <input id="search-query" data-ui-part="input" type="search" name="query"
         autocomplete="off" spellcheck="false" maxlength="120" placeholder="Search products">
  <button type="button" data-ui-part="clear">Clear search</button>
  <span data-ui-part="error" hidden></span>
</ui-search-field>
```

```js
import '@keel/design-system/elements/search-field';   // registers ui-search-field once

const field = document.querySelector('ui-search-field');

// Enter. Cancelling takes over submission. Leaving it alone lets the form submit natively.
field.addEventListener('ui-submit-request', (event) => {
  event.preventDefault();
  runSearch(event.detail.value);            // the accepted query
});

// Escape and the clear button both arrive as reason 'clear'. Cancelling keeps the query.
field.addEventListener('ui-value-request', (event) => {
  if (event.detail.reason === 'clear' && hasUnsavedQuery()) event.preventDefault();
});

// Uncontrolled: the accepted change, once, after a clear or an edit was not cancelled.
field.addEventListener('ui-value-change', (event) => console.log(event.detail.value, event.detail.reason));

// Controlled: any defined value makes the host the owner of the query.
field.options = { value: 'shoes' };
```

Direct attachment (no custom element), for hosts that want callbacks rather than events:

```js
import { attachSearchField } from '@keel/design-system/behaviours/search-field';

const handle = attachSearchField(document.getElementById('search-root'), {
  defaultValue: '',
  onValueRequest: ({ value, reason }) => reason !== 'clear' || value === '' || hasDraftSaved(),   // false refuses
  onValueChange: ({ value, reason }) => console.log(value, reason),
  onSubmitRequest: ({ value }) => { runSearch(value); return false; },   // false consumes Enter
});
handle.update({ defaultValue: '', disabled: false });   // complete snapshot; callbacks above are gone
handle.refresh();
handle.destroy();                                       // idempotent
```

Native-only use needs no module. The label, the `type="search"` input and the clear button work as ordinary HTML, but Escape clearing, Enter ownership and the clear-focus rule are behaviour this family adds, so a page that wants them enhances the root.

### 2.3 Structure rules and invalid input

| Input | Result |
| --- | --- |
| `attachSearchField` on a disconnected root, or on a root that already carries a `search-field` attachment | throws `Error` (shared lifetime rule) |
| zero or more than one owned `input` part, or an unsupported input type | handled by `attachTextField` exactly as in the text-field contract (2.3 there): reported, unready, recoverable. The message names the problem |
| zero owned `clear` parts | attachment succeeds with no clear affordance. Escape and Enter still work. Not an error (SF-05) |
| more than one owned `clear` part | `optionalPart` throws; reported with `reportError`; unready; recoverable (fix the markup) |
| an owned `clear` part that is not a native `<button>` (for example `<span data-ui-part="clear">`) | the button family's attachment throws `TypeError`; the whole attachment fails, is reported and is unready. The text field attachment created first is destroyed |
| `clear` parts or `input` parts inside a nested instance root (`[data-ui-root]` or any `ui-*`) | not counted, the shared boundary rule |
| a `clear` button that is itself a `ui-button` element's inner button | counted only if the element is not a nested root. Inside the search field's own root, a `ui-button` wrapper is a nested root and its inner button is not the search field's `clear` part. Use the native button directly (SF-05) |
| replacing the `clear` part element | structure identity changes: the element reattaches (the clear button attachment is destroyed and restores its own attributes, then a new one attaches) |
| replacing the `input` part element | structure identity changes: reattach, as in the text field |
| supported input types | the text-field set (`text`, `search`, `url`, `tel`, `email`, `password`) and `<textarea>` is not a search field. Default `type` is `search` |

The element's structure identity is `[input, supportedType, duplicatedOptionalParts, clear, clearCount]`. `partsComplete()` is true when at least one owned input exists, so a missing input waits, while a malformed structure is reported by the failed attachment.

### 2.4 Composition with `ui-form` and dependants

- A `ui-search-field` inside a `ui-form` is a nested instance root. Its field joins the form's per-form context through the text-field family, so reset, server errors, validation behaviour and first-invalid focus behave as for `ui-text-field` (text-field 2.4).
- The clear part is a button, not a form control. It has no `name` and never submits. A native click on it does not submit the form, because it is `type="button"`. The clear part is not a submit button and the controller never writes a `type` other than `button`.
- A search field inside a form that uses implicit submission submits through the browser's default action whenever Enter is not cancelled (3.3, 5.2).
- Dependants of this family: none in the current manifest. Autocomplete families would use the same capture-phase rule (SF-03).

## 3. API

### 3.1 Options

Options are camelCase. `update(options)` replaces the complete snapshot. Omitted fields revert to defaults. The control mode (controlled when `value !== undefined`) is fixed for an attachment.

```ts
import type { TextFieldOptions, TextFieldValueRequest, TextFieldValueChange, ValidateResult, ValidationBehavior, ValidationResult } from '../text-field';

export type SearchFieldReason = 'input' | 'composition' | 'reset' | 'command' | 'clear';   // 'clear' needs SF-02

export interface SearchFieldSubmitRequest {
  readonly value: string;                  // the accepted query at the moment of Enter
  readonly reason: 'enter';
  readonly originalEvent?: KeyboardEvent;  // absent only if a host calls the handle directly, which it cannot in this contract
}

export interface SearchFieldOptions extends Omit<TextFieldOptions, 'onValueRequest' | 'onValueChange'> {
  type?: string;                           // host-owned native attribute; default 'search'; the text-field set only
  onValueRequest?: (request: TextFieldValueRequest & { reason: SearchFieldReason }) => boolean | void;  // direct attachment; false refuses an uncontrolled change
  onValueChange?: (change: TextFieldValueChange & { reason: SearchFieldReason }) => void;             // direct attachment; uncontrolled accepted changes only
  onSubmitRequest?: (request: SearchFieldSubmitRequest) => boolean | void;  // direct attachment; false consumes Enter (native submission does not run)
}

export interface SearchFieldHandle extends Controller<SearchFieldOptions> {
  refresh: () => void;
  focus: (options?: FocusOptions) => void;
  readonly value: string;                  // the accepted query
  readonly composing: boolean;
  validation: () => ValidationResult;
}
export function attachSearchField(root: HTMLElement, options?: SearchFieldOptions): SearchFieldHandle;
```

The element exposes the same options as `ui-text-field` (`options` as a complete snapshot without the callbacks, and the same readouts), plus `focus()` and `refresh()`. It has these scalar attributes, identical to text-field's:

| Attribute | Option field | Type |
| --- | --- | --- |
| `default-value` | `defaultValue` | string |
| `disabled` | `disabled` | boolean (presence) |
| `readonly` | `readOnly` | boolean (presence) |
| `required` | `required` | boolean (presence) |
| `validation-behavior` | `validationBehavior` | enum `native` or `aria` (absent or invalid means not set) |

There is **no `value` attribute** (text-field SD-9). `type`, `placeholder`, `name`, `form`, `enterkeyhint`, `inputmode`, `autocomplete` and the other native attributes stay on the input part and are host-owned.

Invalid option types throw `TypeError` before anything changes, as in text-field 3.1. `update()` with a control-mode switch throws in the same way.

### 3.2 Handle semantics

- `update(options)`: validates the complete snapshot, then queues an options event. It emits no request and no notification, including when the accepted value changes.
- `refresh()`: re-reads parts and native state, through the text-field and button refresh.
- `destroy()`: idempotent. A destroyed handle cannot affect a later attachment on the same root.
- `value`: the accepted query, read from the text-field handle. `composing`: the text-field readout (the search owner never keeps its own composing flag).
- `focus(options)`: focuses the input part. It does not focus the clear part.

### 3.3 Events

| Event | Dispatched on | Cancelable | Detail | When |
| --- | --- | --- | --- | --- |
| `ui-value-request` | the `ui-search-field` host (bubbles, composed) | yes | `{value, reason, inputType?, originalEvent?}`, with `reason` one of the five values in 3.1 | once for each eligible proposal whose string differs from the accepted query: a native edit (`input`), one resolved composition (`composition`), a form reset that changes a controlled value (`reset`), a clear (`clear`, from Escape or the clear button), or a native cancel-button clear (reason `input`, 5.3) |
| `ui-value-change` | the host (bubbles, composed) | no | `{value, reason}` | uncontrolled mode only, after an uncancelled request was committed, or after a reset that changed the query. Never for `update()`. Never in controlled mode |
| `ui-submit-request` | the host (bubbles, composed) | yes (**new name, SF-01**) | `{value, reason: 'enter', originalEvent}` | once for each eligible Enter (3.1 rules, 5.2). Cancelling consumes the key and suppresses the native form submission. Not cancelled means the browser submits the form natively, if it would otherwise |

Rules:

1. **Clear is a value request.** A clear by Escape and a clear by the clear button both produce one `ui-value-request` with `reason: 'clear'`. Only the `originalEvent` differs (a `KeyboardEvent` for Escape, a click for the button).
2. **Cancelling a clear refuses it.** In uncontrolled mode `preventDefault()` keeps the query. In controlled mode a refused clear leaves the query as the host last accepted it. In both modes the Escape key is still consumed, as explained in 5.2.
3. **Submit is not a value change.** Enter never changes the query. It reports the accepted query and lets the host decide.
4. **Native events are untouched.** `input`, `change`, `search`, `keydown` and `keyup` keep their names, order and counts. The controller adds no event except the three names above, and it calls `preventDefault()` or `stopPropagation()` only for a key it consumes (5.2).
5. Direct attachment dispatches no DOM event. It calls the three callbacks and uses their return values as in text-field 3.3.

### 3.4 Part attributes

The button family's part and state projections are unchanged on the clear part (7). The input and the form field's parts keep the text-field and form conventions. No new attribute is introduced.

## 4. API mapping

Source rows come from the slice and the Adobe source above. Members that exist only to be spread onto a DOM element are grouped into enumerated native groups. Every behavioural member has its own row.

### 4.1 `SearchField`, `SearchFieldProps` (react-aria-components)

| Source member | Source behaviour and default | Class | Keel surface | Type, default, update semantics, owner | Req | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `SearchField` | a `div` root with label, input, clear button, description and error | behaviour | `ui-search-field` or `attachSearchField` | host owns markup; the controller owns what 5 lists | 008, 009 | implement |
| `SearchFieldContext` | slotted context | framework-integration | none; composition is DOM nesting | n/a | n/a | framework-only |
| `value` | controlled string | behaviour | `options.value` (text-field) | `string \| undefined`, default `undefined`. Property only, mode fixed per attachment | 006, 010 | implement (text-field SD-9: no attribute) |
| `defaultValue` | uncontrolled initial; reset target | behaviour | `options.defaultValue`, attribute `default-value` | text-field TF-04 | 011, 012 | implement |
| `onChange` | `(value) => void` on each change, called only on a real change (`useControlledState`) | behaviour | `ui-value-request` (cancelable) and `ui-value-change` (uncontrolled) | 3.3 | 001, 006, 010 | implement (SD-1: request and acceptance protocol) |
| `onSubmit` | `(value) => void` on Enter, when supplied; without it the native submission runs | behaviour | `ui-submit-request` (cancelable; cancel consumes Enter) and `onSubmitRequest` | 3.3, 5.2. The source preserves native submission when no callback exists, and so does Keel | 003 | implement (SD-3) |
| `onClear` | `() => void` after a clear by the button, or by Escape on a non-empty value | behaviour | no separate callback. A clear is `ui-value-request` and `ui-value-change` with reason `clear` (uncontrolled) | 3.3. The source also calls `onClear` for a clear press on an empty field; Keel does not (SF-06) | 001, 104 | implement (SD-2) |
| `isDisabled` | disables input, clear and keyboard handling | behaviour | `options.disabled`, attribute `disabled`. The input gets the native attribute (text-field TF-05). The clear part gets native `disabled` | `boolean \| undefined`; `true` writes both; restore rules 5.1 | 002, 009 | implement |
| `isReadOnly` | input stays inspectable; keyboard handling and clear are off | behaviour | `options.readOnly`, attribute `readonly`. The clear part gets native `disabled` | same as `isDisabled` | 002, 107 | implement (the source disables the clear button for read-only too) |
| `isRequired` | native `required` in native validation, `aria-required` in aria mode | behaviour | `options.required`, attribute `required` | text-field A-3 rules (native or aria by behaviour) | 008 | implement (text-field A-3) |
| `isInvalid` | controlled invalid | behaviour | `options.invalid` | passed to the form field | 009 | implement |
| `validate` | synchronous validator | behaviour | `options.validate` | as text-field | 009 | implement |
| `validationBehavior` | `native` or `aria` | behaviour | `options.validationBehavior`, attribute `validation-behavior` | as text-field | 009 | implement |
| `validationState` | deprecated alias of `isInvalid` | compatibility | none | n/a | n/a | not adopted (form D-1) |
| `label` | label content | host-rendering | the `label` part | form family | 008 | native equivalent |
| `description` | help text | host-rendering | the `description` part | form family | 008 | native equivalent |
| `errorMessage` | text or function of `ValidationResult` | host-rendering | the `error` part (form family's `ui-view-change` protocol for host content) | form family | 009 | implemented by the form family |
| `placeholder` | native placeholder | native-platform | native `placeholder` on the input | host-owned | 008 | native equivalent |
| `type` | `'search'` default; the source accepts any string | native-platform | native `type` on the input | host-owned, never written. Supported set: text-field's six types (008f) | 008 | native equivalent (SD-6) |
| `enterKeyHint` | native attribute | native-platform | native `enterkeyhint` on the input | host-owned | 008 | native attribute group |
| `inputMode`, `autoComplete`, `autoCorrect`, `spellCheck` | native attributes | native-platform | same-named native attributes on the input | host-owned | 008 | native attribute group |
| `minLength`, `maxLength`, `pattern` | constraints | native-platform | native attributes on the input | host-owned; they drive native validity | 008 | native attribute group |
| `name`, `form` | submission | native-platform | native `name`, `form` on the input | host-owned. `name` keys the submitted entry and server errors | 003, 008 | native equivalent |
| `autoFocus` | focus on mount | native-platform | native `autofocus` on the input | host-owned | 008 | native equivalent |
| `excludeFromTabOrder` | skip in sequential focus | native-platform | native `tabindex="-1"` on the input | host-owned | 008 | native equivalent |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-errormessage`, `aria-controls`, `aria-autocomplete`, `aria-activedescendant`, `aria-haspopup` | ARIA | native-platform | the same attributes on the input | host-owned. The form family merges its own tokens into `aria-labelledby` and `aria-describedby`. `aria-errormessage` is never written (text-field SD-7) | 008 | native attribute group |
| `id`, `dir`, `lang`, `hidden`, `inert`, `translate` | global attributes | native-platform | the same attributes on the root | host-owned | 008 | native attribute group |
| `onFocus`, `onBlur`, `onFocusChange` | focus callbacks | native-platform | native `focus`, `blur` on the input | untouched. `onFocusChange(boolean)` has no counterpart | 103 | native equivalent (SD-3) |
| `onKeyDown`, `onKeyUp` | key callbacks with `continuePropagation` | native-platform | native `keydown` and `keyup` on the input | the controller adds one `keydown` listener on the input for Escape and Enter. It never calls `preventDefault()` for any other key and never adds a `keyup` listener. `continuePropagation` has no counterpart | 106 | native equivalent (SD-3) |
| `onCopy`, `onCut`, `onPaste`, `onBeforeInput`, `onInput`, `onSelect`, `onCompositionStart`, `onCompositionUpdate`, `onCompositionEnd` | forwarded DOM handlers | native-platform | native events on the input | untouched; edit events are the text-field family's | 005, 106 | native equivalent |
| `className`, `style`, `render`, `children`, `slot`, `suppressHydrationWarning` | React composition and styling | framework-integration / appearance | none | none | n/a | framework-only / appearance deferred |
| 64 handler props typed on `HTMLDivElement` (`onClick` … `onTransitionStartCapture`) | React DOM handlers | framework-integration | none; native listeners on the root | none | n/a | framework-only |

### 4.2 `AriaSearchFieldProps` (react-aria), members not in 4.1

| Source member | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- |
| `description`, `errorMessage` | host-rendering | the form family's parts | 008, 009 | native equivalent (form 4.4) |
| `label` | host-rendering | the `label` part | 008 | native equivalent |
| `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` | behaviour | options (4.1) | 002, 009 | implement |
| `onSubmit`, `onClear` | behaviour | as 4.1 | 001, 003 | implement |
| `validationBehavior`, `validate` | behaviour | as 4.1 | 009 | implement |
| `autoFocus`, `onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp` | native-platform | as 4.1 | 103, 106 | native equivalent |
| `inputElementType`, `autoCapitalize` (hook only) | native-platform | input element type and native `autocapitalize` | 008 | native equivalent |
| `aria-*`, `spellCheck`, `autoCorrect`, `autoComplete`, `enterKeyHint`, `id`, `inputMode`, `minLength`, `maxLength`, `pattern`, `form`, `name` | native-platform | native attributes on the input (4.1) | 008 | native attribute groups |
| `FocusableOptions`, `FocusableProps`, `FocusableElement`, `KeyboardEvent`, `Key`, `Node`, `ValidationState` | framework-integration / compatibility | none (hook-level and collection types) | n/a | framework-only / not applicable |

### 4.3 `SearchFieldRenderProps`, `SearchFieldState`, clear-button props

| Source member | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- |
| `isEmpty` (`data-empty`) | behaviour | token `empty` on the root, from the accepted query being `''` (the shared definition in the form family; a placeholder or whitespace is not empty) | 006 | implement through the field |
| `isDisabled`, `isInvalid`, `isReadOnly`, `isRequired` | behaviour / native | tokens `disabled`, `invalid`, `readonly` on the root (form family); `required` is native `:required` only (text-field SD-8) | 002, 009 | implement / native equivalent |
| `state` (`SearchFieldState`) | framework-integration | none; the readouts `value` and `composing` on the handle | 006 | readouts only |
| `SearchFieldState.value` | behaviour | `handle.value` (the accepted query) | 006 | implement |
| `SearchFieldState.setValue(value)` | behaviour | `propose(value)` through text-field, reason `clear` for a clear. A host that wants to set the query writes `options.value` (controlled) or `defaultValue`. `setValue` as a public method is not adopted (no command beyond the controlled channel). The source's setter is a React state update, which has no Keel counterpart | 006 | implement as internal request; framework-only as a public setter |
| clear-button `aria-label` (localised "Clear search") | native-platform | the host's accessible name (text content or `aria-label`) | 008 | native equivalent (SF-05) |
| clear-button `excludeFromTabOrder` | behaviour | `excludeFromTabOrder: true` on the button attachment (`tabindex="-1"`) | 102 | implement through the button family |
| clear-button `preventFocusOnPress` | behaviour | `preventFocusOnPress: true` on the button attachment | 103 | implement through the button family |
| clear-button `isDisabled` | behaviour | native `disabled` on the clear part while `disabled` or `readOnly` | 002, 107 | implement |
| clear-button `onPress` | behaviour | the button's `onAction` (native click authority, button D-006) | 001 | implement |
| clear-button `onPressStart` | behaviour | the button's `onPressPhase` with phase `start` focuses the input (SD-7) | 103 | implement |

### 4.4 Keel additions with no source member

| Keel surface | Purpose |
| --- | --- |
| `ui-submit-request` | Enter handled by the host (SF-01) |
| `reason: 'clear'` and `propose(value, reason)` in text-field | a clear as its own request reason (SF-02) |
| `focus()`, `value`, `composing`, `validation()`, `refresh()` | readouts and the one focus command (React `ref` capability) |
| `onSubmitRequest` direct callback | the direct-attachment equivalent of `ui-submit-request` |

### 4.5 Value channels and form contract

One value channel: the string query. It is the same channel as text-field, with one more request reason.

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Query (string of the input) | `options.value` (not `undefined`; `''` is a controlled empty query) | `options.defaultValue`, else the host's `value` attribute or text, else `''` | `ui-value-request`, reasons `input`, `composition`, `reset`, `clear`, `command` (`command` is text-field's `propose`, used by nothing in this family) | controlled: the host assigns the next snapshot; uncontrolled: the request was not cancelled. Notice `ui-value-change` (uncontrolled only) | native reset restores `control.defaultValue`, then the text-field `RESET` rule | the input's own `name` and value through `FormData(form, submitter)`. The clear part has no name and submits nothing. The family adds no hidden input and no `ElementInternals` value |

Submission is decided by the browser, not by this family. Enter is the only key this family can turn into a submission: when the host cancels `ui-submit-request`, the native submission is suppressed, and when it does not, the browser submits as usual. A clear never submits.

Exact `FormData` for the fixtures: an empty query contributes `[name, ""]`; a disabled input is absent; a read-only input is present; the clear button contributes nothing; a submitter button in the same form contributes its own `name` and `value` last.

## 5. DOM ownership and semantics

### 5.1 Ownership table

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| `ui-search-field` host, direct root | children, `id`, `class`, `dir`, `lang`, `hidden`, `inert`, `default-value`, `disabled`, `readonly`, `required`, `validation-behavior` attributes, `data-ui-validation-behavior` | `data-ui-ready` (element base), `data-ui-root="search-field"` written last (5.5), the tokens the form field writes | n/a | `data-ui-root` restored only if still equal to the last write (shared rule) |
| Input | everything text-field lists as host-owned, plus `type` (default `search` when absent) | the string value (text-field), `defaultValue` (text-field), `disabled`, `readonly`, `required` / `aria-required` (text-field, while the option is `true`), `aria-invalid` and owned relationship tokens (form) | value, editing, caret, selection, IME, events, validity, focus, form association | text-field's rules, unchanged |
| Clear part (native `<button>`) | `type` (must stay `button`), `name` (should be absent), text content, `aria-label`, `id`, class, `hidden` | native `disabled` while options `disabled` or `readOnly` is `true`; `tabindex="-1"` and `data-ui-root="button"` (button family) | activation (click), focus rules as in 5.4 | `disabled`: restored to the original presence if it still equals the last write (conditional). A host-authored `disabled` is never removed by an omitted or `false` option. Button attributes restored by the button family |
| Label, description, error | as in the form family | as in the form family | label activation focuses the input | as in the form family |

Owned functional style properties: **none** (section 8).

### 5.2 Escape, Enter and clear: the protocol

The keyboard and clear behaviour is the one part of this family that is new behaviour. Each key is decided once, by one owner, and the decision is made from observed native facts.

1. **Who sees the key first.** A `keydown` listener on the input (added by this family during attachment) runs after any listener the host or a descendant already registered on the same input, and after any capture listener on an ancestor. Each of them can call `preventDefault()` on the event before this family decides. A key that is already `defaultPrevented` belongs to an earlier owner, and this family ignores it. This is the rule behind SF-03.
2. **Facts read at the moment of the key.** `event.isComposing` (composition), `event.repeat` (repeats are not used by Escape or Enter here, because the source ignores them too; a repeated Enter is not a second submit), `event.key`, `event.defaultPrevented`, whether the input is editable (`!control.matches(':disabled') && !control.readOnly`, observed natively, so a fieldset's disabled state counts), and whether there is any text (`handle.value !== '' || control.value !== ''`).
3. **Escape.** Handled only when the input is editable, not composing, not already prevented, and there is text. Then the controller calls `preventDefault()` and `stopPropagation()` on the keydown, and requests a clear (reason `clear`, `originalEvent` is the keydown). The key is consumed even if the host refuses the request, because the source does the same: its shortcut returns `undefined` for any non-empty query. Otherwise Escape is left alone: the ancestor, for example a dialog, receives it, and the browser's own behaviour applies.
4. **Enter.** Handled only when the input is editable and not composing. Then the controller dispatches `ui-submit-request`. If the host cancels it, the controller calls `preventDefault()` and `stopPropagation()` on the keydown, which suppresses the native implicit submission. Otherwise nothing is prevented, so the browser submits as it normally would.
5. **Clear button.** The button's activation (click, keyboard activation while focused, or an assistive technology click) is the single authority, as the button family's D-006 requires. A clear sends the same request as Escape, with reason `clear` and the click as `originalEvent`.
6. **Refused and late results.** A refused clear (a cancelled request, or a controlled host that did not accept) leaves the query alone and does not retry. A late host acceptance after the dispatch returns is the text-field protocol's late acceptance, nothing new here.

Native behaviour that the controller relies on, and the engine facts that decide it (measured in section 5.3), are these. In Chromium and Firefox a native Escape clears a non-empty `type="search"` input, and `preventDefault()` on the keydown suppresses that clear. WebKit does not clear on Escape at all. So the controller's clear is the only clear on Escape in every engine, and nothing happens twice.

### 5.3 Engine facts measured for this draft

These are the browser's own behaviours that the source also has, or that Keel must not duplicate. I measured them with throwaway Playwright 1.65.1 scripts kept in the scratchpad (not in the repository), using three engines, a plain form with a `type="search"` input and listeners that only log. The Phase B worker must re-measure them inside the harness before relying on them.

| ID | Fact | Chromium | Firefox | WebKit |
| --- | --- | --- | --- | --- |
| S-1 | Escape with a non-empty value and no keydown `preventDefault()`: value cleared natively; events | yes: `input` (no `inputType`) then `search` | yes: `input` (`insertReplacementText`), no `search` | no clear; no event |
| S-2 | Escape with `preventDefault()` on the keydown (the controller's path): native clear suppressed; value kept | yes | yes | no clear anyway |
| S-3 | Escape propagates to an ancestor listener even after `preventDefault()` (in all three) | yes | yes | yes. So `stopPropagation()` is needed for the dialog case |
| S-4 | Escape on an empty value: no clear; keydown reaches the ancestor | yes | yes | yes |
| S-5 | Enter with no keydown `preventDefault()`: the form's `submit` fires once; a native `search` event | submit once; `search` event fires | submit once; no `search` event | submit once; no `search` event |
| S-6 | Enter with `preventDefault()` on the keydown: no submit and no `search` event | yes | yes (no submit) | yes (no submit) |
| S-7 | Native cancel button click (the `x` drawn inside the input) on a non-empty value | clears; `input` (no `inputType`) then `search` | no cancel button; click has no effect | clears; `input` (no `inputType`); no `search` |
| S-8 | Escape on a read-only non-empty input: no native clear; keydown reaches the ancestor; Enter still submits the form natively | yes (and `search` on Enter) | yes | yes |

Consequences that the design depends on. The `search` event is not portable (S-5 and S-7), so the family never uses it, and it never treats a `search` event as a clear or a submit. Because Chromium and WebKit draw a native cancel button and Firefox does not, a click on that button is a native edit. It is not a clear, and the text-field protocol reports it as a request with reason `input` (SF-04). A read-only field's Enter still submits natively (S-8), which matches the source: its keyboard handling is off, so the native submission is the only submission.

### 5.4 Focus

- The input keeps native focus, tab order, editing and IME. The family adds no focus trap and no roving tabindex.
- The clear part has `tabindex="-1"` (button family, `excludeFromTabOrder`). It is skipped by Tab and is reachable only by pointer, by an assistive technology click, or by script focus.
- A pointer press on the clear part must not move focus away from the input, so that the software keyboard stays open on touch. Two mechanisms do this, as the source does: `preventFocusOnPress: true` on the button attachment, and a `start` press phase that focuses the input when it is not already focused (SD-7). In WebKit a mouse press does not focus a button in any case (decision D-017), so the same assertion holds there without the mechanism.
- After a clear the input keeps focus. A clear that arrives through Escape leaves focus where it was, which is already the input.
- Focus moves elsewhere only through `focus()`, native `autofocus`, or the form family's first-invalid focus after a blocked submission.

### 5.5 The root attribute, lifetimes and attachment order

This family attaches three things to the same root: its own lifetime (`search-field`), the text-field attachment (`text-field`, which attaches the form field as `form-field` and then writes `text-field` again), and the clear button attachment on the clear part (not on the root). The rules are:

1. Attach order: (a) validate options; (b) `lifetime(root, 'search-field')`; (c) `attachTextField(root, textFieldOptions)`; (d) if a clear part exists, `attachButton(clear, buttonOptions)`; (e) register the `keydown` listener on the input and the owned writes for the clear part; (f) `life.attr(root, 'data-ui-root', 'search-field')` last. Any failure at (c) or (d) destroys what was created before it, then rethrows.
2. The family writes `data-ui-root` last. Conditional restoration then works in either destroy order (text-field 5.5 rule 4).
3. Destroy order: the keydown listener and owned clear writes are released first, then the button attachment, then the text-field attachment, then the lifetime. Each restores only its own writes.

### 5.6 Everything this family never does

It never calls `preventDefault()` on a key other than Escape or Enter, and never on Enter unless the submit request was cancelled. It never listens to `keyup`, `search`, `beforeinput` or `input` itself (text-field owns those). It never replaces, clones or wraps host nodes, never writes `title`, `aria-errormessage`, `name` or `type`, never writes a style, never submits or resets the form, and never fetches or filters results (the host does that, as the brief requires).

## 6. State machines

Three owners exist per attachment. They never share state.

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per element | until garbage collected; not counted |
| text field | `text-field` (text-field contract, amended by SF-02) | one per attachment | attach to destroy |
| clear button | `button` (button contract, unchanged) | one, only when a clear part exists | attach to destroy |
| search field (this family) | `search-field` | one per attachment | attach to destroy |

The search owner's states are `resting` and `detached`. Composition is not a search state: the text field owns `composing`, and the search owner reads it through the native `isComposing` flag on each key (single authority, SF-10). The brief's `empty` mode is derived: `empty` means the accepted query is `''`, which the owner reads from the text-field readout. An `editing` mode would duplicate the text field's `resting` state, so it is not separate here.

### 6.1 Owner `search-field`

Events and their payloads (every payload is observed by a DOM listener, never inferred by the machine):

| Event | Payload |
| --- | --- |
| `OPTIONS` | the validated complete options snapshot (no state change beyond the clear button's disabled state) |
| `ESCAPE` | `{originalEvent, composing, editable, hasText, prevented}` |
| `ENTER` | `{originalEvent, composing, editable, prevented}` |
| `CLEAR` | `{originalEvent?, editable, hasText}`; `originalEvent` absent for a call from script (not a public command in this revision) |
| `PRESS_START` | `{editable, focused}` |
| `REFRESH` | none |
| `DESTROY` | none |

Effects: `consume {event}` (`preventDefault()` and `stopPropagation()` on the keydown), `submit {event, value}` (dispatch `ui-submit-request` or `onSubmitRequest`; if cancelled, the effect consumes the event), `clear {originalEvent?}` (text-field `propose('', 'clear')`, SF-02), `focusInput` (focus the input when not focused), `syncClear {disabled}` (write or restore the clear part's native `disabled` through `life.attr`), `release`.

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| resting | `ESCAPE` | `prevented` | resting | none | none | ignored (an earlier owner has the key) |
| resting | `ESCAPE` | `composing` | resting | none | none | ignored (composition owns the key) |
| resting | `ESCAPE` | `!editable` | resting | none | none | ignored (disabled or read-only: the key propagates) |
| resting | `ESCAPE` | `!hasText` | resting | none | none | ignored (empty: the key propagates) |
| resting | `ESCAPE` | otherwise | resting | none | `consume`, `clear {originalEvent}` | accepted |
| resting | `ENTER` | `prevented` or `composing` | resting | none | none | ignored |
| resting | `ENTER` | `!editable` | resting | none | none | ignored (native submission only, S-8) |
| resting | `ENTER` | otherwise | resting | none | `submit {event, value: accepted}` | accepted (consumed only when the host cancels) |
| resting | `CLEAR` | `!editable` | resting | none | none | ignored (the clear part is disabled natively) |
| resting | `CLEAR` | `!hasText` | resting | none | none | ignored (no change, so no request; SF-06) |
| resting | `CLEAR` | otherwise | resting | none | `clear {originalEvent}`, `focusInput` | accepted |
| resting | `PRESS_START` | `editable` and not focused | resting | none | `focusInput` | accepted |
| resting | `PRESS_START` | `editable` and focused | resting | none | none | accepted (nothing to do) |
| resting | `PRESS_START` | `!editable` | resting | none | none | ignored |
| resting | `OPTIONS` | valid | resting | options replaced | `syncClear {disabled: options.disabled \|\| options.readOnly}` | accepted |
| resting | `REFRESH` | none | resting | none | `syncClear` | accepted |
| resting, detached | `DESTROY` | none (first time) | detached | none | `release` | accepted |
| detached | any | none | detached | none | none | ignored (destroyed; late keys and presses do nothing) |

Effect ordering and reentrancy:

1. A keydown runs the search listener, which sends `ESCAPE` or `ENTER`. The owner accepts it, runs `consume` first (so the browser's default action is prevented before any host code runs again), then `clear`, which raises the text-field request synchronously.
2. A host call made inside a request or submit handler (`update`, `refresh`, `destroy`) enqueues behind the current step, as for text-field. A host that answers a clear by assigning `options` inside the handler has its update processed before the clear resolves.
3. The clear's focus step runs after the text field's sync, so the text field's caret rules (text-field 5.4) apply before focus is moved.
4. `submit` runs the host callback or event synchronously inside the keydown. A host that calls `destroy()` while handling it stops the owner after the consume decision, and the consume still applies.
5. Nothing is asynchronous. No timer, frame, observer or pending request is owned by this family.

### 6.2 Reused owners

`text-field` (amended by SF-02) and `button` are used unchanged apart from the proposed `clear` reason. The text-field owner supplies `value`, `composing`, the request protocol and the form field. The button owner supplies activation (`onAction`), the press phase (`onPressPhase`), `excludeFromTabOrder`, `preventFocusOnPress`, native `:disabled` observation and its own projections. This family drives both through their public handles (`propose`, `update`, `refresh`, `destroy`) and never reads their internal state.

### 6.3 Lifecycle table

| Situation | Behaviour |
| --- | --- |
| initial attach | the attach order in 5.5. Controlled: the text field writes the accepted query to the input before the field's first observation. No request at attach |
| complete options replacement | `update()` validates and throws `TypeError` before any change; then `OPTIONS` (6.1). Omitted options revert. `onSubmitRequest` and the three callbacks disappear. The clear part's `disabled` is re-synced, restoring its previous value if it was controller-written |
| `refresh()` | `REFRESH` (6.1) and the text-field and button refreshes. The clear part is rediscovered by structure (2.3) |
| replacing the clear part, or the input | a structure change: the element reattaches (2.3) |
| disconnect | the element destroys the handle: the keydown listener, the clear attachment and the text-field attachment release, and owned writes restore conditionally. A pending clear or submit cannot complete afterwards |
| reconnect | a new attachment with a new owner and generation. An uncontrolled query survives (the input keeps its own string, text-field D-3). Nothing from the previous attachment survives |
| adoption into another document | disconnect in the old document, then connect in the new one |
| idempotent `destroy()` | a second call has no effect. An old handle cannot affect a later attachment |
| control-mode switch through `update()` | rejected with `TypeError` before anything changes |

### 6.4 Native observations (read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| `event.isComposing`, `event.key`, `event.defaultPrevented`, `event.repeat` | the keydown listener | composition guard, key identity, earlier ownership |
| `control.matches(':disabled')`, `control.readOnly` | the keydown listener and clear presses | editability, including fieldset disabling |
| `control.value`, `handle.value` | the keydown listener | `hasText` |
| `document.activeElement` | `focusInput` | whether focus needs to move |
| `button` activation (click) | the button's `onAction` | the clear authority |

### 6.5 Resources

One keydown listener on the input, plus the three owners' listeners through their lifetimes. No timer, frame, observer, capture or pending operation is owned by this family. All are released on destroy, and the suite's `expectReleased` is the check.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-search-field` | `data-ui-ready="true\|false"` | attached and reconciled, or waiting or failed | element lifecycle | none |
| root | `data-ui-root="search-field"` | instance boundary | the lifetime | none |
| root | `data-ui-state`: `disabled`, `readonly`, `invalid`, `empty`, `dirty`, `touched` | from the form field's definitions (text-field 7): `empty` means the accepted query is `''` | the field and the accepted query | `:disabled`, `:read-only`, `[aria-invalid]` |
| input | `aria-invalid`, `aria-describedby`, `aria-labelledby`, native `disabled`, `readonly`, `required`/`aria-required` | as text-field 7 | the field and options | ARIA and native |
| clear part | native `disabled` | the search field is disabled or read-only | options (owned write) | native |
| clear part | `data-ui-root="button"`, `tabindex="-1"` | the button family's boundary and tab exclusion | the button attachment | native attribute |
| clear part | `data-ui-state` tokens from the button family (`pressed` during a press) | transient press on the clear part | the button owner | `:active` and ARIA where applicable |

Not projected: `data-ui-activity` and `data-ui-result` (the family performs no operation; a request result is not an operation result), a `search` token, `open`, `selected`, `checked`, `mixed`, `current`, `stale`. No new extension attribute is proposed. Existing CSS aliases: `aria-invalid` on the input.

## 8. Style ownership

None. The controller writes no inline style property. `styleOwnership: []` in the spec. The clear part's appearance and whether it is visible when the query is empty are host and styling concerns, not this family's.

## 9. Acceptance matrix

Projects: **3** means Chromium, Firefox and WebKit with the same assertions. An engine-specific row names its engine and why. Every case is a named test in `packages/design-system/tests/browser/search-field.spec.js`, and its title starts with its requirement ID. The spec uses `componentFile` with `entry: '/build/elements/search-field.js'`, `tags: ['ui-search-field']`, `verifyReleased: expectReleased`, `styleOwnership: []` and `controlledClock: false` (no timer is owned). Direct-attachment cases import `/build/behaviours/search-field.js`.

Fixtures used below. **F-EL**: `ui-search-field` with a label, an uncontrolled `type="search"` input named `q`, a clear button named by its text, and an error part. **F-CTL**: F-EL with `.options = {value}` and a host listener on `ui-value-request`, driven by a named policy logged to `window.__log` (`accept`, `refuse`, `ignore`, `transform`, `late`). **F-ANC**: F-EL inside an ancestor `div` with a bubble `keydown` listener that logs `ancestor:Escape` or `ancestor:Enter`. **F-SUB**: F-EL inside a `form` whose `submit` listener logs and calls `preventDefault()`, so no page navigation happens. **F-FORM**: F-EL inside a `ui-form` with a reset button. **F-DIR**: a plain `div` root with the same parts and `attachSearchField`.

Real keyboard input (`press`, `pressSequentially`) and pointer clicks are used wherever a requirement concerns the user's action. `dispatchEvent` is used only for the labelled adapter-input rows.

| Requirement | Case | Setup and input | Observable result | Projects |
| --- | --- | --- | --- | --- |
| 001 | a Escape clears a non-empty uncontrolled query | F-EL with `default-value="abc"`, focus the input, press Escape | exactly one `ui-value-request` (`reason: 'clear'`, `originalEvent` a `KeyboardEvent`) and one `ui-value-change` (`reason: 'clear'`), value `''`, focus stays in the input, no native `input` from the key (S-2) | 3 |
| 001 | b clear button click clears | F-EL with `abc`, press the clear button with the mouse | input focused at press start, one request (`reason: 'clear'`, click original), one change, value `''`, focus on the input | 3 |
| 001 | c clear button activated from script focus with Space and Enter | F-EL with `abc`, `clear.focus()` then Space, then Enter | one clear per activation, and each clear returns focus to the input after a click | 3 |
| 002 | a Escape on an empty query propagates | F-ANC with empty value, press Escape | no request, no change, `ancestor:Escape` logged, keydown `defaultPrevented` false | 3 |
| 002 | b Escape on a non-empty read-only query propagates | F-ANC read-only with `abc`, press Escape | value `abc`, no request, `ancestor:Escape` logged, no native clear (S-8) | 3 |
| 002 | c disabled field cannot be focused or cleared | F-EL disabled, `focus()` on the input and on the clear button, press Escape | focus stays outside, no request, Escape not delivered to the field | 3 |
| 002 | d clear button disabled while read-only | F-EL read-only with the clear part, press the clear part | native `disabled` on the clear part, no request, press does nothing | 3 |
| 003 | a Enter with no submit listener submits natively once | F-SUB with no `ui-submit-request` listener, value `abc`, press Enter | one `ui-submit-request` (not cancelled), one native `submit` in the form, value `abc` | 3 |
| 003 | b Enter with a cancelling listener consumes the key | F-SUB, listener calls `preventDefault()` on `ui-submit-request`, press Enter | one `ui-submit-request`, no native `submit`, `ancestor:Enter` not logged | 3 |
| 003 | c Enter with a listener that does not cancel submits natively | F-SUB, listener records the value and does not cancel, press Enter | one request, one native `submit`, the request detail value equals the accepted query | 3 |
| 003 | d Enter in a read-only field | F-SUB read-only, press Enter | no `ui-submit-request`, one native `submit` (S-8) | 3 |
| 003 | e Enter with an empty query | F-SUB with `''`, press Enter, with and without a cancelling listener | request detail value `''`; cancelled means no submit; not cancelled means one native submit | 3 |
| 003 | f native `search` event is not a trigger | F-SUB with `abc`, press Enter in Chromium (native `search`) and in Firefox and WebKit (no `search`) | the number of `ui-value-request` and `ui-submit-request` events is the same in all engines; `search` is never turned into a clear or submit. Engine difference recorded in a comment (S-5) | 3 |
| 004 | a dialog-like ancestor only sees an unconsumed Escape | F-ANC with `abc`, press Escape, then press Escape again on the empty field | first Escape: clear, ancestor not logged; second Escape: ancestor logged | 3 |
| 004 | b an earlier owner that prevented Escape keeps it | F-ANC plus a host listener on the **root in capture phase** that calls `preventDefault()` on Escape, press Escape | the query stays `abc`, no request, the ancestor logs `ancestor:Escape` only if the host lets it through (the host does not) | 3 |
| 004 | c an earlier owner that prevented Enter keeps it | as 004b for Enter, with a capture listener that calls `preventDefault()` | no `ui-submit-request`, no native `submit` | 3 |
| 005 | a Escape during IME composition is ignored | F-EL, start a real composition (Chromium CDP; Firefox native `insertText`; WebKit synthetic `compositionstart`, `input`, `compositionend`), press Escape while composing | no clear and no consume during composition; the composition resolves once with one `ui-value-request` (reason `composition`). WebKit is protocol evidence only | 3 (engine-specific) |
| 005 | b Enter during IME composition is ignored | as 005a, press Enter while composing | no `ui-submit-request`, no native `submit` from the composing key | 3 (engine-specific, as 005a) |
| 005 | c clear press while a composition is in progress | F-EL composing with a real or synthetic composition, pointer press on the clear part | the blur forces the composition to end once (text-field `forced`), then at most one clear; the clear does not run during composition | 3 (engine-specific, as 005a) |
| 005 | d tap on the clear part keeps the software keyboard open | touch context | **Evidence gap** (SF-07): needs a touch-enabled project. Not counted as passing | 0 |
| 006 | a controlled Escape refused by the host | F-CTL with `value: 'abc'`, the host does nothing, press Escape | the request is raised with `reason: 'clear'`, the value stays `abc`, the key is consumed (ancestor not logged), no change notice | 3 |
| 006 | b controlled Escape accepted by the host in its handler | F-CTL, the host sets `options.value = ''` inside the request handler, press Escape | value `''`, the field's `empty` token is present, no `ui-value-change` (controlled) | 3 |
| 006 | c controlled clear transformed by the host | F-CTL, the host accepts a clear as `'default'`, press the clear part | value and submitted `FormData` are `'default'`, the control equals the accepted query | 3 |
| 006 | d controlled Enter uses the accepted query | F-CTL with a refused clear and then Enter | `ui-submit-request` carries the accepted query (`abc`), not the refused `''` | 3 |
| 007 | a clear does not cancel a pending host query | F-EL, the host starts a deferred request for `abc`, the user clears, then the host's promise resolves | no request or event for cancellation, the value stays `''` after the late resolution, nothing re-applied | 3 |
| 007 | b a stale host snapshot after a clear is the host's own acceptance | F-CTL, clear, then the host sets `options.value = 'old'` from a stale response | the field shows `old` (host acceptance), no user request is emitted by the options update | 3 |
| 008 | a complete native markup initialised by innerHTML | F-EL with no script beyond the module | `searchbox` role named by its label, description linked, clear named `Clear search`, `data-ui-ready="true"`, no stylesheet | 3 |
| 008 | b properties assigned before upgrade are recovered | an unregistered reserved tag subclass of the element class, with `defaultValue` and `disabled` set before registration | the default and the disabled state are applied after registration | 3 |
| 008 | c a missing clear part leaves Escape working | F-EL without `[data-ui-part="clear"]` | ready, no clear button, Escape clears a non-empty query | 3 |
| 008 | d a clear part that is not a native button is reported | `<span data-ui-part="clear">` | reported through `suite.consumeBrowserErrors`, unready; replacing it with a button attaches | 3 |
| 008 | e two clear parts are reported | two owned `clear` parts | reported, unready; removing one attaches | 3 |
| 008 | f the default type is search; an unsupported type is reported | F-EL without `type`, then `type="number"` | `type` is `search` by default and the query clears; `number` is reported and unready (text-field 101, inherited) | 3 |
| 009 | a complete snapshot replacement restores owned writes | F-EL disabled, then `update({})` | the input's and clear's native `disabled` are removed (owned), a host-authored `disabled` attribute on the clear part survives; `validate` is gone | 3 |
| 009 | b replacing the clear part reattaches | F-EL, replace the clear part with a new button | old button's attributes restored, new button clears, one request per activation | 3 |
| 009 | c a nested component's clear part is not counted | F-EL with a nested `ui-button` (wrapper) containing a `data-ui-part="clear"` native button inside the search root | the search field's clear is absent (no part), ready, no double binding | 3 |
| 009 | d a refresh rediscovers the label | F-EL, replace the label, `refresh()` | the new label names the input, the old label's generated ID is removed | 3 |
| 010 | a the single string channel converges | F-CTL, refuse one clear, accept one, then an external `options` replacement | committed value, DOM value, `FormData` and the field's `empty` token agree after each step; an options update emits no `ui-value-request` | 3 |
| 011 | a removal inside a pending controlled clear request | F-CTL, the host removes the element inside the request listener, then assigns a value | the completion is ignored, no focus is moved after removal, a reconnected element is unaffected | 3 |
| 011 | b removal inside a submit listener | F-SUB, the listener removes the element without cancelling | exactly one native `submit`, no second request, no stale focus | 3 |
| 011 | c reconnect the same element | F-EL with `abc`, disconnect, reconnect, press Escape | one request per Escape (no duplicate listeners), the query is cleared once | 3 |
| 011 | d clear press cancelled by removal | F-EL, press down on the clear part, remove the element, release | no clear, no request, no late focus move | 3 |
| 012 | a two instances are independent | two F-EL roots in one fixture, Escape in one | the other query, its clear part and its requests are unchanged; IDs are distinct | 3 |
| 012 | b destroy restores only controller-owned writes | F-EL, the host sets `disabled` on the clear part after attach, then `destroy()` | the host's later attribute survives; owned `tabindex` and `data-ui-root` are restored | 3 |
| 012 | c inside a form, reset and Escape both behave | F-FORM, change the query, reset, then press Escape with a non-empty query | reset restores the default (text-field 106); Escape still clears once; the clear part is not submitted | 3 |
| 013 | a fixed sequence run twice on one page | a fixed-seed sequence of 40 actions (Escape, clear, Enter, `update`, disconnect, reconnect), run twice on one page with the model | the query matches the model after each step, one request per clearing action, and the leak baseline returns after each `innerHTML` replacement | 3 |
| 013 | b the same actions in reversed order | as 013a, reversed | the same invariants; a failure names its requirement ID | 3 |
| 101 | native cancel button is an ordinary edit (S-7) | F-EL with `abc`, click the native cancel affordance at the right edge of the input | Chromium and WebKit: one `ui-value-request` with `reason: 'input'` (not `clear`), one change, value `''`. Firefox: the click has no effect and the value stays `abc` (no native affordance). Engine-specific rows, one assertion each | 3 (engine-specific) |
| 102 | the clear part is outside the tab order | F-EL, press Tab from the input | focus leaves the input to the next focusable element, not the clear part; `tabindex="-1"`; script focus still reaches the clear part | 3 |
| 103 | a pointer press on the clear part moves focus to the input | F-EL, focus an outside button, press the clear part | the input receives focus on press start (SD-7), one clear | 3 |
| 104 | a clear press on an empty query is silent | F-EL with `''`, press the clear part | no request, no change, focus on the input | 3 |
| 105 | direct attachment parity | F-DIR with callbacks, a clear, a cancelled submit, `update()`, `destroy()` | one callback per request and notice (reason `clear`), `onSubmitRequest` returning `false` consumes Enter, `update()` emits no callback, a second `destroy()` is a no-op | 3 |
| 106 | native events and keys are untouched | F-SUB and F-EL, keys other than Escape and Enter (for example `a`, Tab, arrows), and Enter without a listener | the controller calls no `preventDefault()` on those keys; `input`, `change`, `keydown`, `keyup` keep their counts and order | 3 |
| 107 | resources are released; late events are ignored | F-EL, clear, submit, options updates, then `destroy()` and a late keydown dispatched to the detached element | `expectReleased` at baseline; a late keydown produces no request and no submit | 3 |
| 108 | Escape clears any supported text type | F-EL with `type="text"`, then `type="email"` with a non-empty value, press Escape | the controller clears in every supported type, not only `search` (native clear differs by type, but the controller's clear does not depend on it) | 3 |
| 109 | element surface and attribute precedence | F-EL, read `value`, `composing`, `validation()`, call `focus()`, set `default-value` attribute and `.options` | readouts match the accepted query; `focus()` focuses the input; an explicit `.options` field overrides the attribute on first attach | 3 |

Counts: the matrix has **55 rows**. Requirements 001 to 013 contribute 46 rows, and 101 to 109 contribute 9 new rows. Row 005d is an evidence gap (SF-07) with no run, so there are **54 runnable named cases**, each run in three projects (162 engine runs in total). Requirement IDs 101 to 109 are new and are listed here with their source basis: 101 (S-7, SF-04), 102 (source `excludeFromTabOrder`), 103 (source `onPressStart`, SD-7), 104 (SF-06, SD-2), 105 (direct parity of the source callbacks), 106 (source handlers untouched, SD-3), 107 (resource release, shared rule), 108 (source `Escape` ignores type, a finite variant of the text types), 109 (element surface and precedence, text-field SD-9).

## 10. Assignment boundary

- Allowed paths (assignment): `packages/design-system/src/behaviours/search-field/`, `packages/design-system/src/elements/search-field.ts`, `packages/design-system/tests/browser/search-field.spec.js`, `packages/design-system/docs/components/search-field.md`, this contract, and `packages/design-system/docs/implementation/reports/search-field.json`.
- Planned files: `src/behaviours/search-field/index.ts` (`attachSearchField`, the public types and `searchFieldStructure`), `machine.ts` (the pure `search-field` machine in 6.1), `types.ts`; `src/elements/search-field.ts` (the `ui-search-field` adapter: `family`, `partsComplete()`, `structure()`, `attachController()`, `eventOptions()` returning `onValueRequest`, `onValueChange` and `onSubmitRequest` as `emit` calls, `focus()`, `value`, `composing`, `validation()`, `refresh()`, `static attributeOptions` (the five attributes in 3.1) and `static observedSubtreeAttributes` (the text-field list, plus nothing for the clear part beyond `disabled` which the base already observes).
- Shared changes requested, none made by this draft: `UI_EVENTS` gains `ui-submit-request` (cancelable, SF-01); the text-field contract gains `'clear'` in `TextFieldReason` and the optional `reason` parameter of `propose` (SF-02, P-2). No `package.json`, `vite.browser.config.ts` or `internal/` edit is requested here (SF-08 is the orchestrator's build-entry task).
- Test file: `packages/design-system/tests/browser/search-field.spec.js`. Port **43236**. Entry `/build/elements/search-field.js`; tags `['ui-search-field']`; `styleOwnership: []`; `controlledClock: false`.
- Commands (from `packages/design-system`, conventions section 10): `npm run build:browser`; `KEEL_TEST_PORT=43236 KEEL_TEST_OUTPUT=test-results/search-field npx playwright test -c playwright.config.js tests/browser/search-field.spec.js --workers=1 --project=chromium`; the same without `--project` for all three engines with one worker; `npx tsc -p tsconfig.json --noEmit`; `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/search-field src/elements/search-field.ts tests/browser/search-field.spec.js`.
- Browser projects: chromium, firefox, webkit (one at a time, D-048). The engine-specific rows say which engine each assertion applies to.
- Documentation output: `docs/components/search-field.md` (anatomy, options, the Escape, Enter and clear protocol, engine differences, focus rules, limits).
- Blocked dependencies: none that stop implementation once SF-01, SF-02 and SF-08 are answered. Defaults if the orchestrator does not answer: SF-01 recommendation (`ui-submit-request`), SF-02 recommendation (reason `clear`, `propose` parameter), SF-03 to SF-06 as recommended, SF-07 as an evidence gap.

## 11. Differences, proposals and issues

### 11.1 Source differences

| ID | Difference | Reason | Affected |
| --- | --- | --- | --- |
| SD-1 | `onChange` becomes the cancelable request protocol (`ui-value-request`) plus the accepted-change notice for uncontrolled fields, as text-field SD-1 | shared rules section 7; the request can be refused without a React state update | 001, 006, 010 |
| SD-2 | `onClear` is not a separate callback. A clear is `ui-value-request` and `ui-value-change` with reason `clear`. A clear press on an already empty query produces nothing (the source still calls `onClear`) | a request follows a real change only (shared rule); one notification per change | 001, 104 |
| SD-3 | `onSubmit(value)` becomes `ui-submit-request`, cancelable. Cancelling consumes Enter; not cancelling lets the native submission run. The source's `onFocusChange`, `continuePropagation` and key-callback forms have no counterpart | the source's void callback cannot express "the host did not handle it" without a presence check, which the element cannot make | 003, 106 |
| SD-4 | The source disables keyboard handling for disabled or read-only fields. Keel does the same (no Escape clear, no Enter ownership), and read-only Enter still submits the form natively (S-8), as the source does | parity | 002, 003 |
| SD-5 | A clear button is optional and host-authored. The source always renders one, and the styling of its visibility is appearance | the markup belongs to the host | 008c |
| SD-6 | The input type set is the text-field set. The source accepts any string | the other types have their own families | 008f |
| SD-7 | `onPressStart` focuses the input through the button's `start` press phase and `preventFocusOnPress`, rather than a press-start callback | the button family's public phases; behaviour is the same | 103 |
| SD-8 | Escape consumes its key with `stopPropagation()` in addition to `preventDefault()`. The source's shortcut does both | S-3 shows that `preventDefault()` alone does not stop an ancestor dialog from seeing the key | 004a |
| SD-9 | The localised `Clear search` name is not generated. The host supplies the name | no string bundle in this phase; SF-05 | 008a |
| SD-10 | Escape and Enter are decided by the first owner that prevents them, a rule expressed through `defaultPrevented` and capture-phase ancestors. The source orders its shortcut handlers inside one hook instead | the browser event model has no hook-level arbitration; the capture rule gives the same outcome (SF-03) | 004 |

### 11.2 Proposals (not approved until the orchestrator decides)

| ID | Proposal | Why | Cases |
| --- | --- | --- | --- |
| P-1 | Register `ui-submit-request` (cancelable, `{value, reason: 'enter', originalEvent}`) in `UI_EVENTS` | no existing name carries "submit"; `ui-action` is for activations, not text submission (SF-01) | 003, 105 |
| P-2 | Add `'clear'` to `TextFieldReason` and an optional reason to `propose` (default `'command'`) in the text-field contract | a clear is a value request with its own reason (SF-02) | 001, 006, 101 |
| P-3 | No `clear()` command on the element or handle | the source has none; a host clears by a controlled value or by the button. Adding one is a later decision | none |

### 11.3 Recorded smaller points

- D-1: `ui-form`'s `FormHandle.validation(name)` does not see the search field (text-field D-1). Use `validation()` on the handle.
- D-2: `touched` follows the form family (text-field D-2). A refused clear or an Escape that was consumed is an edit attempt only if the user typed; a clear is not an edit for `touched`.
- D-3: a disconnect destroys the attachment. The input keeps its string, so an uncontrolled query survives reconnection (text-field D-3).
- D-4: the native cancel button is a browser affordance in Chromium and WebKit. It remains visible (SF-04).
- D-5: the three measured engines differ on the `search` event and on whether Firefox and WebKit draw a cancel button. Keel never depends on the `search` event.
- D-6: IME evidence is the text-field boundary (TF-11): Chromium real CDP, Firefox native `insertText`, WebKit synthetic composition events only (protocol evidence, not platform IME conformance). Touch and assistive technology are not covered by this suite.

### 11.4 Contract issues for the orchestrator

SF-01 to SF-09 are in section 0. Two items need no decision but should be visible.

1. **Event order inside a keydown.** A host that wants to run first must register on an ancestor in the capture phase (SF-03). A host listener on the input registered before attachment runs before this family's listener, but a listener registered after attachment runs after it, and `stopPropagation()` does not stop other listeners on the same node. Consumers should be told this in the autocomplete family's contract.
2. **Two writers of `data-ui-root` on one root.** This family's lifetime, the text field's lifetime and the form field's lifetime all write it, plus the clear button on the clear part. Section 5.5 gives the ordering rule. The same rule applies to any future family that composes on `ui-search-field`.

### 11.5 Approval

Set `contract-ready` only after the orchestrator has resolved SF-01 to SF-09, decided P-1 and P-2, and hashed the final text. Until then no implementation or test code exists for this family.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 5529d77, after reading the pinned `useSearchField.ts` (lines 60 to 140). These amendments override anything above that conflicts with them.

- **A-1 (SF-01, submit).** Accepted, with the source's rule. Register `ui-submit-request` (cancelable, bubbling, composed; detail `{value: string, originalEvent: KeyboardEvent}`), with the direct callback `onSubmitRequest`. Source: Enter is a `useKeyboard` shortcut that, when the host supplied `onSubmit`, calls it with the value and consumes the key (default prevented, propagation stopped), so the native form submit does not happen; with no `onSubmit` it returns `false` and the browser submits natively. In Keel the host's cancelling of `ui-submit-request` (or the callback returning `false`) is the equivalent of supplying `onSubmit`: if cancelled, the controller calls `preventDefault()` and `stopPropagation()` on the keydown; if not, the key continues and the browser does what it does. It is raised for Enter only while the field is enabled, not read-only and not composing. The orchestrator registers the name in `src/internal/events.ts` before Phase B (decision D-067).
- **A-2 (SF-02, clear reason).** Accepted as an additive amendment to the frozen text-field contract (text-field revision 2): `TextFieldReason` gains `'clear'`, and the text-field handle's `propose` takes an optional reason. Implement it as your first, separate commit, with every existing text-field case passing unmodified in all three engines, and add one TEXT-FIELD case proving the reason reaches `ui-value-request` and `ui-value-change`.
- **A-3 (SF-03, source parity).** A key already default-prevented by an earlier owner is left alone. A key the search field consumes (Escape that clears; Enter whose submit request was cancelled) gets `preventDefault()` and `stopPropagation()`, as the source's `useKeyboard` does. Escape on an empty field (state value and input value both empty) is not handled and propagates.
- **A-4 (SF-04).** Accepted: the native cancel button stays; its edit is an ordinary `input` with reason `input`.
- **A-5 (SF-05 amended, source parity).** The clear part is optional. When present, it follows the source's `clearButtonProps`: excluded from the tab order (`tabindex="-1"`, owned and restored), focus is not moved to it on press, a press start focuses the input, it is disabled while the field is disabled or read-only (owned native `disabled`, restored), and its accessible name is the source's localised "Clear search" when the host gave none (no `aria-label`, `aria-labelledby` or text content). Port the source's searchfield messages for every locale into `src/behaviours/search-field/strings.ts` with an Apache-2.0 attribution header, as combobox did, and own `aria-label` with a conditional restore. Your allowed paths include that file.
- **A-6 (SF-06).** Accepted as recorded difference SD-11: the source calls `onClear` even when a clear press finds the field empty; Keel has no separate clear notification, so an empty clear produces nothing.
- **A-7 (SF-07).** Touch rows use emulated touch (a `hasTouch` context), labelled in their titles, as other families do; physical touch stays an evidence gap.
- **A-8 (SF-08).** Build entries are automatic; the orchestrator adds package exports at integration.
- **A-9 (SF-09).** The dialog family listens for Escape on the document in the bubble phase and ignores a default-prevented Escape (`escapeOwned` in `src/behaviours/dialog/index.ts`). Case 004a uses a real modal `ui-dialog` and asserts both halves: Escape in a non-empty field clears it and the dialog stays open; Escape in an empty field closes the dialog.
- **A-10.** The engine facts in your report are re-measured inside the harness as cases (Chromium and Firefox native Escape clear, WebKit none; the `search` event only in Chromium, never used). All SD items are recorded compatibility differences. Every assertion must be able to fail. Use `pointerPress`/`pointerPressAt` (D-047); run engines one at a time with one worker (D-048) on port 43236.
- **A-11.** Before implementing: delete your untracked draft of this contract, merge `components/implementation` into `comp/search-field` after D-067 is committed, and confirm the frozen hash.

## Orchestrator correction (revision 2)

Recorded at integration of `f75d04f` (text-field revision 2 `b7f6130`).

- **A-R2-1 (CI-1).** `propose`'s default reason is `'command'`, the existing behaviour TEXT-FIELD-108 asserts; the freeze note saying `'input'` was wrong and is corrected in text-field revision 2. A reason other than `command` or `clear` throws `TypeError`.
- **A-R2-2 (CI-2, known text-field lag).** Text-field observes a native form reset in the next task, so for that one task its accepted value is stale. Search-field, the only caller of `propose`, refreshes an uncontrolled field from the DOM before proposing a clear. A text-field fix (adopt the DOM value in `PROPOSE` when uncontrolled and different) is recorded as a follow-up, not made now. SEARCH-FIELD-012 c, which raced this, passed 60 of 60 repeats across the three engines at integration.
- **A-R2-3 (SD-7 refined).** A clear-button press start focuses the input only for pointer presses; a keyboard or virtual activation does not, so the activating Space never types into the query.
- **A-R2-4 (CI-3, CI-5).** The modal family's spec is `modal.spec.js`. The Chromium-only `search` event (and only for a non-empty query) is measured, never relied on. SD-8 and SD-9 are as reported.
- **A-R2-5 (evidence).** IME is real only in Chromium (CDP); Firefox and WebKit use labelled synthetic composition. Touch is emulated. 011b asserts at most one native submit, because the browser decides whether a removed field still submits.
