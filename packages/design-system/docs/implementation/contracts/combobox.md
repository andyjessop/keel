# ComboBox family contract

Status: **DRAFT, revision 0, not frozen.** Drafted by the `combobox` worker (attempt `combobox-1`) from the brief, the exact source slice, the pinned Adobe source, the conventions, the shared rules and the integrated `listbox`, `popover`, `form` and `text-field` families, under decision D-021. It follows the frozen `select` contract wherever the two solve the same problem. The orchestrator reviews, amends, hashes and freezes it before any implementation starts. Anything marked **Proposal (P-n)**, **Source difference (SD-n)**, **Simulation** or **Issue (CB-n)** is not approved until the orchestrator says so; the worker cannot approve its own omissions.

Reading order: section 0 lists the decisions I need. Sections 1 and 2 say what ComboBox is and what the markup looks like. Section 3 gives options, commands and events, section 4 maps every source member, section 5 defines the value channels and exact form encodings. Sections 6 and 7 cover DOM ownership, interaction and the state machines, section 8 the projections and styles, section 9 the acceptance matrix, section 10 the assignment boundary and section 11 the differences, proposals, gaps and the changes to existing Keel code.

## 0. Decisions needed from the orchestrator

Each row says what I will do if the orchestrator answers "go with the recommendation". Detail is in the section named.

| ID | Question | Recommendation | Section |
| --- | --- | --- | --- |
| CB-01 | **A button-less combobox has no popover `trigger` part.** `attachPopover` calls `part(root, 'trigger')` and throws when there is none, but the source `Button` is optional and a search-style combobox usually has none. The popover also derives anchor, `aria-expanded` and `aria-controls` from that part, and `triggerAttributes: false` (D-050) already lets the owner write them. | Shared change to the popover (orchestrator-owned): a new option `trigger?: HTMLElement \| null` (not an attribute). When given, the `trigger` part is not looked up and may be any element (the combobox passes the `input`) provided `triggerAction` is `'none'`; the "must be a native button" check applies only to `triggerAction: 'toggle'`. Fixed per attachment (an `update` that changes it throws `TypeError`). Fallback if declined: the `trigger` part is **required**, and a host without a visible button supplies `<button type="button" data-ui-part="trigger" hidden></button>`. The body of this draft assumes the recommendation and says where the fallback differs. | 2.1, 2.2, 6.1 |
| CB-02 | **Trigger reason on `ui-open-change`.** The source reports `onOpenChange(isOpen, menuTrigger)` and a host that filters its own items needs to know that a `manual` open (button, arrow key, `show()`) wants the full list. The registered event is `{open}`. | `ui-open-change` from this family carries `{open: boolean, trigger?: 'input' \| 'focus' \| 'manual'}`; `trigger` is present only when `open` is `true`. An additive field the family declares (conventions section 4); no new event name. This family dispatches **no** `ui-open-request` (the pinned ComboBox has no controlled open state; D-018 does not apply). | 3.4, 5.3 |
| CB-03 | **How `formValue: 'key'` reaches `FormData`.** The visible text input must not submit its text, so something else has to carry the key or keys. The source renders one `<input type="hidden">` per key (one empty one when nothing is selected). | The controller creates and owns `<input type="hidden">` elements as the last children of the root, one per submitted entry, marked `data-ui-generated="combobox"`, and removes them on destroy (the same kind of exception as select's P-2). Alternative: a host-supplied hidden `<select multiple data-ui-part="form-value">` whose `<option>` children the controller owns (select P-1 to P-4: visually hidden style properties, focus redirect, blank option). I recommend hidden inputs: source parity, no style ownership, no focus redirect, and `FormData` order is DOM order. | 2.5, 5.5, 6.1 |
| CB-04 | **Removal controls, `clear` and `custom` reasons, `label`.** Brief COMBOBOX-012 needs removal of selected values with focus recovery; the source has no removal API of its own (hosts build it over `ComboBoxValue`). The legacy API had `clear()` and a `label` field on value requests. | (a) Controls: an element marked `data-ui-part="remove"` with `data-ui-key` inside the `value` part, plus a `remove(key)` command; both raise one `ui-value-request` with reason `remove` and an extra `key` field. (b) Extra reasons on `ui-value-request`: `clear` (single mode, the query was emptied by the user, or the `clear()` command), `custom` (single mode, a custom text replaced the selection), `remove`, `reset`. (c) The request detail also carries `label` (single mode: the label of the proposed key, `''` for null or unknown) so a controlled host can set its `inputValue`. All additive fields of this family's event detail. | 3.4, 5.3 |
| CB-05 | **Tab.** The source commits the highlighted option on Tab. The brief says "Tab closes without inventing selection", and the legacy combobox closed without selecting. | Follow the brief and the legacy behaviour: Tab (and Shift+Tab) is never prevented, selects nothing, and the resulting blur applies the revert-or-custom rule (6.3). Recorded as SD-2. | 6.3 |
| CB-06 | **Enter and form submission.** The source calls `preventDefault()` on Enter whenever the popup is open. The brief: "Enter only consumes form submission when committing an active option or an explicitly defined custom value." | Follow the brief. Enter is prevented only when it selects the highlighted option, or when `allowsCustomValue` is set and the text differs from the committed label (the custom commit). Otherwise Enter closes the popup (open case), applies the revert rule, and is left alone so native implicit submission proceeds. Recorded as SD-1. | 6.3 |
| CB-07 | **Escape propagation.** The source calls `continuePropagation()` for Escape in some cases so an enclosing dialog also closes; the DOM has no selective equivalent (an enclosing native dialog or popover reads the key's default action). | Escape is handled (and `preventDefault()`ed) while the popup is open or while the query differs from the committed text; otherwise it is not handled, so an enclosing dialog or popover receives it (shared rules 8: the innermost surface owns the key). Recorded as SD-3. | 6.3 |
| CB-08 | **Source strings.** `react-aria/intl/combobox/*.json` (34 locales) holds `buttonLabel` ("Show suggestions"), `listboxLabel` ("Suggestions"), `countAnnouncement`, `selectedAnnouncement` and `focusAnnouncement`. The placeholder-like defaults are user-visible, so English only would be a gap. | Port the five messages for every source locale into `src/behaviours/combobox/strings.ts` with an Apache-2.0 attribution header (as select A-4, drop-zone and colour). Host `aria-label` or `messages` override. If declined: English only plus `messages`, recorded as a gap. | 3.1, 6.1, 6.5 |
| CB-09 | **Loader state.** The audit asks for `data-ui-activity="loading"`, `stale` and `data-ui-result="error"` from "a host or shared loader". No shared loader exists and the listbox cannot see failures (listbox 6.11). | Three host-owned options project verbatim and never infer anything: `loading` (root `data-ui-activity`, and passed to the listbox), `stale` (root token `stale`), `result` (`none`, `success`, `error`, `cancelled`; root `data-ui-result`). Confirm there is no shared loader contract I should consume instead. | 3.1, 8.1 |
| CB-10 | **Empty submission.** The source submits one empty entry (`name=`) for an empty selection in both modes (it maps an empty value to `[null]`). Select's multiple mode submits nothing. | Source parity for this family: `name=` once when nothing is selected, in both modes, in key mode. Text mode submits the text (possibly `''`). If you prefer "no entry" for multiple, the change is one line in 5.5 and two cases. | 5.5 |
| CB-11 | **Built-in filtering writes `hidden` on host items.** Filtering "by default" belongs to the host (it renders only matching items). The source's uncontrolled mode filters with `defaultFilter` (default: locale-sensitive contains). A DOM collection can only be filtered by hiding. | Default `filter: 'host'` (the controller never touches item visibility). `filter: 'contains'` (attribute `filter="contains"`) or a `defaultFilter` function turns built-in filtering on: the controller writes `hidden` on non-matching items and on sections with no matching item, through `life.attr` (restored on destroy only if unchanged; a host `hidden` is never removed). Frozen while the popup is closed (source `lastCollection`). | 5.7, 6.1 |
| CB-12 | **When an accepted query opens the popup.** The source opens from a React effect, so items that arrive later (async) do not open it unless it had been closed because the collection emptied. | Keel arms an open intent on an accepted user edit (`menuTrigger` `input` or `focus`) and on focus (`focus`). The popup opens at once if the collection has an enabled-or-disabled item (or `allowsEmptyCollection`), and otherwise as soon as the first item appears while still armed. Dismissal (Escape, Tab, blur, outside press, a pick), a further query change that empties the list while closed, `disabled` and `readonly` disarm it. Closing because the open collection became empty re-arms it (source `closedDueToEmpty`). Recorded as SD-5; it is also what makes COMBOBOX-014 testable. | 5.3, 7.3 |
| CB-13 | **Isolation while open.** The source calls `ariaHideOutside([input, popover])` while the popup is open but keeps the non-modal popover. | Mirror it with `hideOutside(life, keep)` from `overlay.ts` (reference-counted, stack-aware), keeping the input, the popup, the trigger and group, and the label, description, error, `value` and `status` parts it references. The popover is attached non-modal (`nonModal` left `undefined`, managed dismissal through `shouldCloseOnInteractOutside`), not with `nonModal: false`. | 6.4 |
| CB-14 | **Link and action items.** The source passes `linkBehavior: 'selection'` and `UNSTABLE_itemBehavior: 'action'`, so an item with `href` or `onAction` acts and closes. | Not supported (as select): an `<a href>` item or `data-ui-action` is invalid input (a `ComboBoxStructureError`, reported by the element, thrown by direct attachment). Named gap G-2. | 2.7, 11.3 |
| CB-15 | **Both channels controlled.** The source does nothing after a pick when `value` and `inputValue` are both controlled (the host must update both). | Keel raises the independent `ui-input-request` (reason `select`) in all four ownership combinations, so a host that answers it needs no special case. Recorded as SD-6. | 5.3 |

Inputs checked: worktree `HEAD` is `6d25bcf39d113571f3dfa987e83f8f805e1b2acd`, branch `comp/combobox`. The SHA-256 values in `assignments-combobox.json` match the files I read (section 1).

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `combobox`, ComboBox |
| Owned parts | `ComboBox` (the root and its `input`, `trigger`, `group`, `popup`, `listbox`, `label`, `status` parts and the optional `description` and `error`) and `ComboBoxValue` (the `value` part) |
| Element tag | `ui-combobox` (the existing tag; this contract replaces the narrow implementation) |
| Direct attachment | `attachCombobox(root, options)` from `src/behaviours/combobox/index.ts` |
| Contract revision / hash | revision 0 / not hashed (`assignments-combobox.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/combobox.md`, sha256 `f1eb128cbf4b88145678bc157f5581e0a333b7b20b4bb9127b094a202b86a1c7` |
| Repository base commit | `6d25bcf39d113571f3dfa987e83f8f805e1b2acd` (branch `comp/combobox`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/combobox.json` (53 records, 739 field rows) |
| Dependencies | `listbox` (revision 1; `attachListBox`, `virtualFocus: {owner}`, `highlight`, `activateHighlighted`, controlled `selectedKeys`, `loading`, `ui-load-more`), `popover` (revision 1; `attachPopover`, `triggerType: 'combobox'`, `popupType: 'listbox'`, `triggerAction: 'none'`, `triggerAttributes: false`, `shouldCloseOnInteractOutside`, `anchor`; CB-01), `form` (revision 1; `attachField`, `observeFormValidation`) and the `text-field` patterns (composition, caret). All are contained in the base commit; `select` is a frozen contract only and not integrated, so it is a model, not a dependency |
| Capabilities | K04 modality (through popover and listbox), K05 active descendants (listbox virtual focus), K06 keyboard and composition policy, K07 value channels (selection and query, independently), K08 stable collection identity, K09 selection policy (single and multiple, through listbox), K11 text buffer and commit policy (the query), K12 naming, description, validation, K13 submission, reset, restoration, K14 popup visibility and dismissal, K17 announcements, K18 async loading (host-owned, projected), K19 locale (filter collator, list formatting, strings), K28 attachment lifecycle, K29 state projection |
| Shared services used | `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`, `generateId`, `setText`, `setValue`), `machine.ts`, `scope.ts`, `events.ts` (`emit`), `collection.ts` (`scanCollection`, `CollectionError`), `navigation.ts` (`isTypeaheadKey`, `isEditingShortcut`, `directionOf`, `textLabel`), `field.ts` (`mergeTokens`, `formOf`, `observeFormReset`, `disabledByForm`), `locale.ts` (`localeOf`), `state.ts` (`projectTokens`, `projectActivity`), `announce.ts` (`createAnnouncer`), `overlay.ts` (`hideOutside`), `press.ts` (`attachPress`), `modality.ts`, `elements/base.ts`; `behaviours/listbox` (`attachListBox`), `behaviours/popover` (`attachPopover`), `behaviours/form` (`attachField`, `observeFormValidation`) |
| Implementation level | Level 1: native `<input list>` with `<datalist>` for the native subset in 2.4 (no JavaScript from this family). Level 4: the **rich variant** (`ui-combobox`, `attachCombobox`) in single and multiple selection modes, composing a native input, an optional native button, a native popover, a listbox with virtual focus, controller-owned hidden inputs and the form field. No level 5 renderer: ComboBox creates no node except its own hidden inputs (CB-03) |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files, not inferred from declarations:

- [ComboBox.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ComboBox.tsx): the root is a `div` with `data-focused`, `data-open`, `data-disabled`, `data-readonly`, `data-invalid`, `data-required`; validation behaviour is `props.validationBehavior ?? FormContext.validationBehavior ?? 'native'`; `formValue` defaults to `'key'` and is forced to `'text'` by `allowsCustomValue`; the input gets `name` only in text mode; key mode renders one hidden input per key (one empty hidden input when the value is empty, in both modes) with `name` and `form`; the default filter is `useFilter({sensitivity: 'base'}).contains`; the popover is `bottom start`, non-modal, positioned against the group (else the input) with `--trigger-width` matching input plus button; `ComboBoxValue` renders the selected `textValue`s joined by a list formatter, or its `placeholder`, with `data-placeholder` when nothing is selected.
- [useComboBoxState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/combobox/useComboBoxState.ts): single and multiple selection with `disallowEmptySelection` in single mode and `allowDuplicateSelectionEvents`; `open()` and `toggle()` are no-ops for an empty collection unless `allowsEmptyCollection` or controlled `items`; showing all items on a manual open (and on a focus open when `menuTrigger === 'focus'`) until the query changes; the effect that opens on input, closes when the filtered collection empties (`closedDueToEmpty`) and reopens when it refills; closing on a changed single value; single-mode clearing (`value` becomes `null` when the query becomes `''`, unless both channels are controlled); `resetInputValue`; the late-label follow of an unfocused uncontrolled input; `commitValue`, `commitSelection`, `commitCustomValue` and `revert` (blur, Enter, Escape); validation commits on blur when the query or value changed since focus.
- [useComboBox.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/combobox/useComboBox.ts): the keyboard shortcuts (Enter, Tab, Escape; ArrowDown and ArrowUp open with `first` and `last`, trigger `manual`; ArrowLeft and ArrowRight clear the focused key); collection keys only while open and the input is not read-only; blur is ignored when focus moves to the button or into the popover; the button is out of the tab order and does not take focus on press (`preventFocusOnPress`), mouse and pen act on press start, touch on press end, keyboard and virtual toggle with `first`; the input gets `role="combobox"`, `aria-expanded`, `aria-controls` only while open, `aria-autocomplete="list"`, `aria-activedescendant`, `autoComplete="off"`, `autoCorrect="off"`, `spellCheck="false"`, and `aria-describedby` including the value part id; `required` for multiple selection only while the selection is empty; the listbox uses virtual focus, `shouldSelectOnPressUp`, `shouldFocusOnHover`; the listbox and the button are named by the label (button also `buttonLabel`, listbox `listboxLabel` when there is no label); announcements (`countAnnouncement` when the popup opens with no focused item or the count changes; the group and selection announcements only on Apple platforms); `ariaHideOutside` while open; a label click focuses the input; form reset restores `defaultValue`.
- [useFilter.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/i18n/useFilter.ts): `startsWith`, `endsWith`, `contains` over an `Intl.Collator` (`usage: 'search'`, options such as `sensitivity: 'base'`), NFC-normalised, an empty substring always matches.
- [useFormReset.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/useFormReset.ts) and the form validation state: the validation model is the `form` family's, already mapped in `contracts/form.md` section 4.2.
- Audit sections: "Shared collection contract", "ComboBox", "Forms and validation", "Shared contracts" and "Parts outside the family navigation". Claim C13.

I read these files as text. I did not execute any downloaded code.

### 1.1 What is being built, in one paragraph

ComboBox is a text input that owns a query, a popup holding a listbox that the host fills with matching items, and a committed selection that is separate from the query. DOM focus stays in the input while the user moves a highlight through the options with the arrow keys (virtual focus, `aria-activedescendant`). The host writes all of the markup and owns the item data; it filters the list itself unless it asks the combobox to filter (CB-11). The listbox shows the items and reports which one the user picked, the popover owns visibility and dismissal, the form family owns validation display, and ComboBox decides what each gesture means: a value request, a query request, an open or a close, a displayed label, a form entry and a validity state. It adds the text-input behaviour (composition, editing keys, blur commit and revert rules, custom values), the open triggers, the value display, the form representation and the glue between the three dependencies.

## 2. Public anatomy

### 2.1 Element form (rich variant)

```html
<form id="trip">
  <ui-combobox name="country" menu-trigger="input" required>
    <label id="country-label" for="country-input" data-ui-part="label">Country</label>
    <div data-ui-part="group">
      <input id="country-input" type="text" data-ui-part="input" placeholder="Start typing">
      <button type="button" data-ui-part="trigger">Show suggestions</button>
    </div>
    <span id="country-help" data-ui-part="description">Where are you travelling?</span>
    <span data-ui-part="error" hidden></span>
    <div data-ui-part="value" hidden></div>
    <div id="country-popup" data-ui-part="popup">
      <div data-ui-part="listbox">
        <div data-ui-part="item" data-ui-key="ca">Canada</div>
        <div data-ui-part="item" data-ui-key="us" data-ui-text="United States">United States <small>(US)</small></div>
        <section data-ui-part="section" data-ui-key="south" aria-label="South America">
          <div data-ui-part="header">South America</div>
          <div data-ui-part="item" data-ui-key="br" data-ui-disabled>Brazil</div>
        </section>
        <div data-ui-part="empty" hidden>No countries match.</div>
        <div data-ui-part="load-more" hidden>Loading more countries</div>
        <div data-ui-part="status"></div>
      </div>
    </div>
    <div data-ui-part="status"></div>
  </ui-combobox>
  <button type="submit">Save</button>
</form>
```

Two `status` parts appear on purpose: the one inside the listbox belongs to the listbox family (its loading and no-results messages, only heard while the popup is open) and the one outside the popup belongs to ComboBox (option counts and selection, heard while the popup is closed too). Both are optional; without one nothing is announced and nothing is injected into the page (D-005).

```js
import '/build/elements/combobox.js';

const combobox = document.querySelector('ui-combobox');
combobox.options = {
  selectionMode: 'single',
  defaultValue: 'ca',                      // uncontrolled; use `value` for controlled (null is a controlled empty value)
  defaultInputValue: undefined,            // default: the label of the default key
  disabledKeys: ['br'],
  filter: 'contains',                      // built-in filtering (CB-11); the default 'host' leaves the items to the host
  validate: ({ value, inputValue }) => (value === 'us' ? 'Not available.' : true),
};
combobox.addEventListener('ui-input-request', (event) => {
  // event.detail: { value: string, reason, inputType?, originalEvent? }; the query channel, independent of the selection
});
combobox.addEventListener('ui-value-request', (event) => {
  // event.detail: { value: string | null (single) or string[] (multiple), reason, label?, key?, originalEvent? }
  // preventDefault() refuses an UNCONTROLLED request; a controlled combobox waits for the host
});
combobox.addEventListener('ui-open-change', (event) => console.log(event.detail.open, event.detail.trigger));
```

The element has no required attribute. Every scalar in 3.1 is also an attribute. The `ui-combobox` element is not focusable, not form-associated and contributes to a form only through its `input` part and its hidden inputs.

### 2.2 Parts and selectors (instance scoped)

All selectors are instance scoped (`owned`, `part`, `optionalPart`): a part inside a nested instance root (`[data-ui-root]` or any `ui-*` descendant) belongs to that nested instance. The listbox part becomes a nested root (`data-ui-root="listbox"`) as soon as ComboBox attaches it, so the items' own `label`, `description`, `header`, `empty`, `load-more` and `status` parts never collide with ComboBox's. **Attachment order matters for that reason** (7.6).

| Part | Selector | Required | Repeated | Rules |
| --- | --- | --- | --- | --- |
| Root | the `ui-combobox` element, or the connected element passed to `attachCombobox` | yes | no | Receives the lifetimes `combobox`, `popover` and `form-field`, the root projections and the label click handler. It must not carry `data-ui-part="field"`. |
| `input` | `input[data-ui-part="input"]` | yes | no | A native `<input>` of type `text`, `search`, `url`, `tel`, `email` or `password` (as text-field); `email` has no selection API, so caret handling is skipped there. The form family's own part name, so `attachField` finds it. ComboBox owns its `name`, `form`, `role`, `aria-*` relationships, `readonly`, `required`, `disabled`, `autocomplete`, `autocorrect` and `spellcheck`; the host does not author them (a host value is overwritten and restored on destroy). The host owns `type`, `placeholder`, `inputmode`, `enterkeyhint`, `maxlength`, `dir` and the rest. |
| `trigger` | `[data-ui-part="trigger"]` | no (CB-01; required under the fallback) | at most one | A native `<button type="button">`. Out of the tab order and never focused by a press (source `excludeFromTabOrder`, `preventFocusOnPress`). ComboBox writes `tabindex="-1"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` (while open), `aria-label` and `aria-labelledby` (6.1), `id` (generated when needed) and `disabled`. The popover is told `triggerAttributes: false`, so it writes nothing on it. |
| `group` | `[data-ui-part="group"]` | no | at most one | Any element wrapping the input and the trigger. The popup is placed against it when present (else the input), and `--ui-trigger-width` is its width (source `groupRef`). It receives no attribute from ComboBox. |
| `value` | `[data-ui-part="value"]` | no | at most one | `ComboBoxValue`: where the selected labels (or the value placeholder) are shown. Not inside the `input` or the popup; must not be an `<input>` (a legacy hidden `value` input is invalid input, 11.5). Text mode owns its text; host mode (`data-ui-content="host"`) is rendered by the host (2.3). |
| `popup` | `[data-ui-part="popup"]` | yes | no | Contains the listbox part. Needs a stable `id`; a missing one is generated (`ui-combobox-<n>`, controller-owned, removed on destroy). The popover writes `popover`, `data-ui-trigger="combobox"`, geometry and `data-ui-placement`. Outside the `group`. |
| `listbox` | `[data-ui-part="listbox"]` inside `popup` | yes | no | A **plain element** (a `div`); ComboBox attaches the listbox behaviour to it directly (`attachListBox`). A `ui-listbox` here would attach twice and is invalid input. It holds the listbox family's parts exactly as `docs/components/listbox.md` describes: `item`, `section`, `header`, `empty`, `load-more`, `status`. Items are options only (CB-14). Needs an `id` (generated when missing). |
| `label` | `[data-ui-part="label"]` | no | at most one | A native `<label for>` (preferred: the input is a native control) or any other element; the form family adds `aria-labelledby` for a non-native label. A click on a non-native label focuses the input without opening the popup. |
| `description`, `error` | `[data-ui-part="description"]`, `[data-ui-part="error"]` | no | at most one each | Form family parts, unchanged (generated ids, `hidden`, error text or `data-ui-content="host"`). |
| `status` | `[data-ui-part="status"]` outside the listbox | no | at most one | The persistent, initially empty announcement container (`role="status"`, `aria-live="polite"`, `aria-atomic="true"` written by `createAnnouncer`). Outside the popup, so it is heard while the popup is closed. |
| `remove` | `[data-ui-part="remove"]` with `data-ui-key` inside `value` | no | any | Host-rendered removal control (CB-04). Normally a native button. |
| generated | `input[type="hidden"][data-ui-generated="combobox"]` | n/a | any | Created and removed by ComboBox (2.5). Never authored. |

### 2.3 The selected value display (`ComboBoxValue`)

- **Text mode (default).** ComboBox writes the `value` part's text with `setText`: the labels of the selected keys that have a **known label** (below), joined by `Intl.ListFormat(locale, {type: 'conjunction', style: 'long'})` in value order (source `useListFormatter`), or the **value placeholder** (option `valuePlaceholder`, default `''`) when no selected key has a known label (source `isPlaceholder`: no selected items). The part carries `data-ui-state="empty"` while the placeholder is displayed (select SD-8; no new extension). The part is `hidden` while its text would be empty only if the host wrote `hidden` itself; ComboBox never writes `hidden` in text mode.
- **Known labels.** A selected key's label is its item's `data-ui-text`, else its normalised text content (`textLabel`). ComboBox remembers the last label it saw for each **currently selected** key (the *label memory*). When the item later disappears (filtered away by the host, removed, not yet loaded after a page change) the key stays selected and the remembered label keeps showing; a key whose item was never seen has no known label and contributes no text until its item appears (the unresolved-label policy, SD-7). Memory is dropped for a key that is no longer selected. This differs from the source for host-filtered lists (11.1, SD-7), where the full collection is always present.
- **Host mode (P-4).** With `data-ui-content="host"` on the value part, ComboBox writes nothing into it. It dispatches `ui-view-change` (non-cancelable, `{view, revision, reason}`) on the root whenever the displayed selection changes and withholds the part (`hidden`, written by ComboBox and restored on destroy) until `refresh({viewRevision})` acknowledges the newest revision, exactly as select 2.3 and the form family's error part. `view` is `{value: HTMLElement, selected: readonly {key, label, element: HTMLElement | null}[], selectedText, isPlaceholder}`; `element` is the item element when it exists, else `null`. Revisions are monotonic within one live owner and start at 1; a plain `refresh()` reconciles but does not acknowledge. The host renders chips and `remove` controls with plain DOM operations.
- The input's `aria-describedby` includes the value part's id (generated if missing), as the source does with its `valueId`, so the current selection is read after the label.

### 2.4 The native variant (level 1) and its capability subset

A plain `<input list="id">` with a `<datalist>` and a `<label>` is the right choice when the following is enough. It needs no import from this family and is tested natively (COMBOBOX-101).

| Capability | Native `<input list>` | `ui-combobox` |
| --- | --- | --- |
| Free text with suggestions, form submission of the text, `required`, reset | yes | yes |
| A committed key that differs from the displayed text | no (the text is the value) | yes (`formValue: 'key'`) |
| Selection and query requests, controlled values | no | yes |
| Multiple selection, removal, value display | no | yes |
| Rich option content, sections, disabled options, empty and loading parts | no | yes |
| Controlled filtering, announcements, highlight and `aria-activedescendant` under host control | no (platform UI) | yes |
| Validation display, server errors through `ui-form` | native bubble only | yes |

The native variant makes no claim beyond this table. The rich variant never wraps or replaces an authored `<datalist>`.

### 2.5 Form representation (hidden inputs)

The submitted entries are carried by exactly one kind of element at a time (the same channel is never submitted twice):

- **Key mode** (`formValue: 'key'`, `allowsCustomValue` false): the `input` part has **no `name`** (ComboBox removes a host-authored one and restores it on destroy). The controller keeps one `<input type="hidden" data-ui-generated="combobox">` per committed key, in value order, each with `name`, `form` (when set) and `disabled` (while the combobox is disabled), appended as the last children of the root. When the committed value is empty it keeps exactly one hidden input with value `''` (CB-10). The `value` of each is the key exactly.
- **Text mode** (`formValue: 'text'`, or `allowsCustomValue` true): the `input` part carries `name` and `form`, no hidden input exists, and the entry is the text currently in the input.
- No `name` (or an empty `name`): no `name` is written anywhere and nothing is submitted.

The generated inputs are rebuilt only when the key list differs from what they hold, so an accepted value that equals the previous one performs no DOM write. They are created inside the same reconcile step that changes the committed value, before any event that announces the new value, so a handler that reads `FormData` sees the new state.

### 2.6 Direct attachment

```js
import { attachCombobox } from '/build/behaviours/combobox.js';

const handle = attachCombobox(root, {
  selectionMode: 'multiple',
  defaultValue: ['ca'],
  name: 'countries',
  onValueRequest: (request) => request.value.length <= 3,       // false refuses (uncontrolled only)
  onInputRequest: (request) => request.value.length <= 40,      // false refuses (uncontrolled only)
  onValueChange: (change) => save(change.value),
  onOpenChange: (open, trigger) => track(open, trigger),
});
handle.update({ selectionMode: 'multiple', name: 'countries', menuTrigger: 'focus' }); // a complete snapshot
handle.show('first');  handle.hide();  handle.remove('ca');  handle.clear();
handle.refresh();      // reconcile DOM changes now
handle.destroy();      // idempotent
```

`attachCombobox` requires a connected root and rejects a second attachment on the same root (`Error: combobox is already attached`). The behaviour module has no top-level `window`, `document` or `HTMLElement` use and no registration. Direct attachment takes callbacks and dispatches no DOM event; the element replaces them with the events in 3.4.

### 2.7 Invalid structure and what happens

| Input | Direct attachment | Element |
| --- | --- | --- |
| A required part missing or duplicated (`input`, `popup`, `listbox`; `trigger` under the CB-01 fallback) | throws `Error` naming the part, leaves no lifetime behind | waits: `data-ui-ready="false"`, no error (the base's waiting state); attaches when the part arrives |
| `input` not a text-type `<input>`; `listbox` not inside `popup`; `popup` inside `group`; `value` an `<input>` or inside `input`/`popup`; `trigger` not a native button; `listbox` is or contains a `ui-*` listbox root; two `status` or two `group` parts outside the listbox | throws | reported with `reportError`, `data-ui-ready="false"`, retries on any subtree change, `.options` assignment or attribute change (D-025) |
| Missing, empty or duplicate `data-ui-key`, a key equal to a section key, nested section, interactive item content, an `<a href>` item or `data-ui-action` (CB-14) | throws (`CollectionError`, `ListBoxStructureError`, `ComboBoxStructureError`) | same as the row above |
| Dynamic invalidity after a successful attach | n/a | listbox's rule: reported once per distinct message, last valid snapshot kept, `data-ui-ready` stays `true` |
| More than one `label`, `description` or `error` part | throws (`attachField`) | reported, not ready |
| A legacy `data-ui-part="option"`, legacy `data-ui-value` item identity or a legacy hidden `value` input (11.5) | throws `ComboBoxStructureError` with a migration message | reported with the same message |

Required-part identity is `[input, popup, listbox]` plus `trigger` when present. Replacing one while connected reattaches the controller and carries the uncontrolled value and query across, as a reconnect does (7.6).

## 3. API

### 3.1 Options (`ComboBoxOptions`)

All options are optional. `update(options)` replaces the complete snapshot; an omitted field reverts to its default. Notification callbacks (`onValueRequest`, `onValueChange`, `onInputRequest`, `onOpenChange`, `onLoadMore`, `onViewChange`) exist only on direct attachment; the element replaces them with the events in 3.4. A key is a string; a number is accepted and coerced with `String(n)` (SD-8, select SD-1).

| Option | Attribute | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `selectionMode` | `selection-mode` | `'single' \| 'multiple'` | `'single'` | Source default. Invalid: `TypeError` (direct and options setter), ignored attribute. A change by `update` renormalises the committed value silently (5.2). |
| `value` | none | single: `string \| number \| null`; multiple: `readonly (string \| number)[]` | `undefined` | Controlled when not `undefined` at the first attachment, fixed for the attachment. `null` is a controlled empty value (multiple: read as `[]`). Normalisation in 5.2. |
| `defaultValue` | `default-value` (one key) | same types | none (`null` / `[]`) | Uncontrolled initial and reset value, applied once per attachment (not by `update`). Ignored when `value` is defined. |
| `selectedKey`, `defaultSelectedKey` | none | `string \| number \| null` | `undefined` | Deprecated source aliases (single mode only, lower precedence than `value`/`defaultValue`). Resolved before the machines see them: no second owner (COMBOBOX-112). |
| `inputValue` | none | `string` | `undefined` | Controlled query when not `undefined` at the first attachment, fixed for the attachment. `''` is a controlled empty query. There is **no attribute** (as text-field: an attribute would silently make it controlled). |
| `defaultInputValue` | `default-input-value` | `string` | the label of the default key, else `''` | Uncontrolled initial and reset query. Applied once per attachment. Ignored when `inputValue` is defined. |
| `disabledKeys` | none | `Iterable<string \| number>` | empty | Keys that cannot be highlighted or picked; Arrow navigation skips them. A selected key stays selected when disabled. Host disabled markup counts too. |
| `disabled` | `disabled` | boolean | `false` | Source `isDisabled`. Writes `disabled` on the input and the trigger, closes the popup, vetoes every open, disables the hidden inputs (no `FormData` entry). |
| `readOnly` | `readonly` | boolean | `false` | Source `isReadOnly`. Writes `readonly` on the input, disables the trigger, vetoes every open and every key handler of this family, skips the blur commit; reset and `update` still work. Entries are still submitted. |
| `required` | `required` | boolean | `false` | Source `isRequired`. Single mode: native `required` on the input (native validation) or `aria-required="true"` (aria validation) while true. Multiple mode: the same, but **only while the selection is empty** (source). Never written on hidden inputs. |
| `invalid` | `invalid` (presence) | boolean | `undefined` | Source `isInvalid`: controlled invalid state of the form field. `undefined` means not controlled. |
| `validate` | none | `(value: ComboBoxValidationValue) => string \| readonly string[] \| boolean \| null \| undefined` | none | Source `validate`. Synchronous. Called with `{value, inputValue, selectedKey}` (single: `value` is the key or `null`; multiple: the array; `selectedKey` the first key or `null`) and **not called for an empty multiple selection** (source passes `null` there). A string or array is the error; `true`, `null`, `undefined`, `false` are valid. |
| `validationBehavior` | `validation-behavior` | `'native' \| 'aria'` | the form's, else `'native'` | Source default `'native'` for the component. Order: option, attribute on the root `data-ui-validation-behavior`, owning form, `native`. |
| `name` | `name` | string | none | Carrier per 2.5. Also the key of server errors. |
| `form` | `form` | string (an id) | none | Written to whichever element carries the entries (2.5). |
| `formValue` | `form-value` | `'key' \| 'text'` | `'key'` | Source default. Forced to `'text'` while `allowsCustomValue` is true (source). |
| `allowsCustomValue` | `allows-custom-value` | boolean | `false` | Text that is not a label may be committed. Selection and query become independent; the text is what is submitted. |
| `allowsEmptyCollection` | `allows-empty-collection` | boolean | `false` | Allow the popup to be open (showing the listbox's `empty` part) with no options. |
| `menuTrigger` | `menu-trigger` | `'input' \| 'focus' \| 'manual'` | `'input'` | Source default. 5.3. |
| `filter` | `filter` | `'host' \| 'contains'` | `'host'` | CB-11. `'contains'` is the source's default filter, applied by hiding items. |
| `defaultFilter` | none | `(textValue: string, inputValue: string) => boolean` | none | Source `defaultFilter`. When a function is given it turns built-in filtering on with that function (it wins over `filter`). Pure and synchronous; a throw is reported and counts as a match. |
| `shouldFocusWrap` | `focus-wrap` | boolean | `false` | Source. Passed to the listbox. |
| `autoFocus` | `auto-focus` | boolean | `false` | Focuses the input once per attachment after the first reconciliation (does not open the popup unless `menuTrigger` is `focus`). |
| `valuePlaceholder` | `value-placeholder` | string | `''` | Source `ComboBoxValueProps.placeholder`: text shown in the `value` part while nothing is selected. Not the input's `placeholder`, which stays the host's. |
| `loading` | `loading` | boolean | `false` | Host-owned: a load is in flight (CB-09). Projected as `data-ui-activity`; passed to the listbox. |
| `stale` | `stale` | boolean | `false` | Host-owned: the displayed options belong to a previous query (CB-09). Root token `stale`. |
| `result` | `result` | `'none' \| 'success' \| 'error' \| 'cancelled'` | `'none'` | Host-owned outcome of the host's latest load (CB-09). Root `data-ui-result`. |
| `scrollOffset` | `scroll-offset` | number >= 0, finite | `1` | Passed to the listbox. |
| `popover` | none | `Pick<PopoverOptions, 'placement' \| 'offset' \| 'crossOffset' \| 'containerPadding' \| 'shouldFlip' \| 'maxHeight' \| 'boundaryElement' \| 'shouldUpdatePosition' \| 'skipAnimation'>` | `{}` | The popover's own geometry settings. ComboBox fixes the rest: `triggerType: 'combobox'`, `popupType: 'listbox'`, `triggerAction: 'none'`, `triggerAttributes: false`, `anchor` (the group, else the input), `shouldCloseOnInteractOutside` (predicate in 6.4), `closeOnFocusOut: false`, `restoreFocus: false`, `initialFocus: 'none'`, `keyboardDismissDisabled: false`, `disabled: false`, `open` and `defaultOpen` undefined. Default placement is the popover's `bottom start`, as the source. |
| `messages` | none | `Partial<{buttonLabel, listboxLabel, countAnnouncement, selectedAnnouncement, focusAnnouncement, loadingMore, noResults}>` | ported source strings (CB-08); English for the last two | Overrides. The last two pass to the listbox. Message functions receive the formatted arguments (6.5). |
| `onValueRequest(request)` | element: `ui-value-request` | `(request: ComboBoxValueRequest) => boolean \| void` | none | `false` refuses an uncontrolled request. |
| `onValueChange(change)` | element: `ui-value-change` | `(change: ComboBoxValueChange) => void` | none | After an accepted uncontrolled value change. |
| `onInputRequest(request)` | element: `ui-input-request` | `(request: ComboBoxInputRequest) => boolean \| void` | none | `false` refuses an uncontrolled query request. |
| `onOpenChange(open, trigger?)` | element: `ui-open-change` | `(open: boolean, trigger?: MenuTrigger) => void` | none | Actual visibility (CB-02). |
| `onLoadMore(detail)` | element: `ui-load-more` | `{reason: 'sentinel'}` | none | Forwarded from the listbox. |
| `onViewChange(change)` | element: `ui-view-change` | `{view, revision, reason}` | none | Host mode of the value part only. |

`restoredValue` and `restoredInputValue` are internal options the element's `preserve()` sets so that an uncontrolled selection and query survive disconnect, reconnect and structural reattachment without changing the reset baseline (7.6). They are not documented API and are ignored when the matching channel is controlled.

Validation (identical for `attachCombobox`, `update` and the `.options` setter): an unknown `selectionMode`, `formValue`, `menuTrigger`, `filter`, `validationBehavior` or `result`; a `value`, `defaultValue` or `disabledKeys` element that is neither a string nor a finite number (or, for the first two, not an iterable of those); a non-string `inputValue` or `defaultInputValue`; a non-boolean flag; a non-function callback, `validate` or `defaultFilter`; a negative or non-finite `scrollOffset`; a `popover` entry outside the allowed list or rejected by the popover family's validation; or a switch of control mode for **either** channel (`value` or `inputValue` changing between `undefined` and defined) throws `TypeError` and leaves state unchanged (disposition `rejected`; D-038: the element restores the last accepted snapshot and the error reaches the `.options` setter).

### 3.2 Attributes and precedence

Scalar attributes map to one option field each. Precedence as the base implements it: explicit `.options` field, then attribute, then default; a later attribute change updates that one field; a later `.options` assignment is a new complete snapshot. Booleans use presence (`disabled="false"` is still present). An attribute with an invalid enum value is ignored. `default-value` is a single key; in multiple mode it is read as a one-element array. `observedSubtreeAttributes` is `['data-ui-text', 'data-ui-disabled', 'aria-disabled', 'hidden', 'data-ui-content', 'data-ui-key']`: a host changing an item's label or disabled state, hiding an item, changing a key or switching the value part to host mode is reconciled. The element does not observe attributes ComboBox or its dependencies write (`aria-*` on the input, `data-ui-state`, `popover`, `tabindex`, `hidden` on items **when filtering is built in**, ...), with the one exception of `aria-disabled` documented in 6.2.

### 3.3 Commands and readouts

| Name | Where | Meaning |
| --- | --- | --- |
| `update(options)`, `refresh(argument?)`, `destroy()` | handle; `refresh` also on the element | Standard shape. `refresh()` reconciles the DOM now (collection, labels, hidden inputs, filter). `refresh({viewRevision})` acknowledges a host-mode value render; a plain `refresh()` does not. |
| `show(focus?)` | handle and element | Opens the popup with trigger `manual`. `focus` is `'first'`, `'last'` or `null` (default `null`) and picks the highlight strategy (7.3). Does nothing and emits nothing when disabled, read-only or the collection is empty without `allowsEmptyCollection`. Shows all items under built-in filtering (5.7). |
| `hide()` | handle and element | Closes the popup; does not change the query or the value. |
| `toggle(focus?)` | handle and element | `hide()` when open (or opening), else `show(focus)`. |
| `focus(options?)` | handle and element | Focuses the input (`HTMLElement.focus` options); the element overrides its inert native `focus`. Does nothing when disabled or detached. Does not open the popup unless `menuTrigger` is `focus`. |
| `clear()` | handle and element | Legacy command kept: raises one `ui-value-request` `{value: null or [], reason: 'clear'}` when the value is not empty, then one `ui-input-request` `{value: '', reason: 'clear'}` when the query is not empty. Ignored when disabled or read-only. |
| `remove(key)` | handle and element | One `ui-value-request` with the key removed, reason `remove`, field `key` (CB-04). Ignored when the key is not selected, disabled or read-only. |
| `value` | readout | The accepted value: `string \| null` (single), a fresh `string[]` (multiple). Controlled: the last accepted host snapshot; never a pending request. |
| `inputValue` | readout | The accepted query. While an unaccepted edit sits in the control it is not shown here. |
| `isOpen` | readout | Actual visibility of the popup (`:popover-open`), not intent. |
| `isEmpty` | readout | `true` when the accepted value is empty (single `null`, multiple `[]`). |
| `selectedText` | readout | Labels of the selected keys that have a known label, list-formatted as displayed; `''` when none. |
| `composing` | readout | `true` while an IME composition is in progress. |
| `validation()` | handle | The displayed validation result `{isInvalid, validationErrors, validationDetails}` of the form family. |

```ts
type MenuTrigger = 'input' | 'focus' | 'manual';
interface ComboBoxHandle extends Controller<ComboBoxOptions> {      // Controller: update, refresh, destroy
  refresh(argument?: { viewRevision?: number }): void;
  show(focus?: 'first' | 'last' | null): void;
  hide(): void;
  toggle(focus?: 'first' | 'last' | null): void;
  focus(options?: FocusOptions): void;
  clear(): void;
  remove(key: string): void;
  readonly value: string | null | string[];
  readonly inputValue: string;
  readonly isOpen: boolean;
  readonly isEmpty: boolean;
  readonly selectedText: string;
  readonly composing: boolean;
  validation(): ValidationResult;
}
```

A command on a destroyed handle does nothing; a readout keeps its last value (COMBOBOX-116). The legacy `getState()` is not kept (11.5).

### 3.4 Events (exact)

All events bubble, are composed, use only names registered in `UI_EVENTS`, and are dispatched on the root. No new event name is needed. **No `ui-open-request` is dispatched** (CB-02).

```ts
type ValueReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'clear' | 'custom' | 'remove' | 'reset';
type InputReason = 'input' | 'composition' | 'select' | 'blur' | 'commit' | 'escape' | 'clear' | 'reset';

interface ComboBoxValueRequest {
  value: string | null | string[];     // single: the key or null; multiple: keys in collection order, then keys without an item in their previous order
  reason: ValueReason;
  label: string;                       // single: the label of the proposed key, '' for null or unknown; multiple: ''
  key?: string;                        // reason 'remove': the removed key
  originalEvent?: Event;
}
interface ComboBoxValueChange { value: string | null | string[]; reason: ValueReason }
interface ComboBoxInputRequest {
  value: string;
  reason: InputReason;
  inputType?: string;                  // reasons 'input' and 'composition': the native inputType
  originalEvent?: Event;
}
interface ComboBoxViewChange {         // host mode of the value part only
  view: { value: HTMLElement; selected: readonly { key: string; label: string; element: HTMLElement | null }[]; selectedText: string; isPlaceholder: boolean };
  revision: number;                    // monotonic, starts at 1
  reason: 'attach' | 'value' | 'collection' | 'options' | 'refresh';
}
```

| Event | Cancelable | Detail | When |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `ComboBoxValueRequest` | one per eligible user gesture that would change the value: a pick (pointer, touch, pen, keyboard Enter), single-mode emptying of the query, a custom-value commit that replaces a selection, a removal, a form reset that would change a controlled value, the `clear()` and `remove()` commands |
| `ui-value-change` | no | `ComboBoxValueChange` | after an uncontrolled request was not cancelled, and after an uncontrolled form reset changed the value. Never for a controlled value (select SEL-04) and never for `update()` |
| `ui-input-request` | yes | `ComboBoxInputRequest` | one per user edit of the query (outside composition), one per resolved composition, one per selection-driven or revert-driven change of the displayed text, one per form reset that would change a controlled query. There is no committed-change notification for the query (D-044): the uncontrolled outcome is observable as the request not being cancelled and the native `input` event |
| `ui-open-change` | no | `{open: boolean, trigger?: MenuTrigger}` | actual visibility, delivered on the platform `toggle` task (popover); `trigger` only when `open` is `true` |
| `ui-load-more` | no | `{reason: 'sentinel'}` | forwarded from the listbox; single flight is the listbox's rule |
| `ui-view-change` | no | `ComboBoxViewChange` | host mode of the value part |

**Ordering and counts.** Typing `a`, uncontrolled: native `beforeinput`, native `input`, then `ui-input-request {value: 'a', reason: 'input'}`; the popup opens later in the same task through the platform's `toggle` task: `ui-open-change {open: true, trigger: 'input'}`. A pick in the popup (single, uncontrolled, not cancelled): `ui-value-request`, `ui-value-change`, `ui-input-request {reason: 'select', value: label}`, then one task later `ui-open-change {open: false}`. A re-pick of the selected item sends no value request or change, only the `ui-input-request` (when the text differs) and the close. A refused or cancelled value request leaves the value and the text alone and keeps the popup open. A form reset emits requests in the order value, query. `update()`, `refresh()`, option changes, reconnect and a first attach emit no request, no change and no open notification. Neither notification is duplicated by overlapping native and synthetic paths: a native `input` event produced by a ComboBox write to the control is never observed as an edit (7.4 rule 1).

## 4. API mapping (source member to Keel)

Dispositions: **implement**, **native equivalent** (the platform does it), **integration deferred** (React only, no DOM counterpart), **appearance deferred**, **difference** (implemented with a recorded difference), **gap** (named evidence or capability gap). Requirement IDs refer to section 9. Every behavioural member has its own row; inherited DOM and global members are in explicitly enumerated native groups.

### 4.1 `ComboBox`, `ComboBoxProps` (react-aria-components) and the contexts

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `ComboBox` | A `div` root providing label, button, input, group, popover, listbox, text, field error and value contexts; hidden inputs inside | behaviour | `ui-combobox`, `attachCombobox(root, options)`; anatomy 2.1 | 001, 015, 101 | implement |
| `ComboBoxContext`, `ComboBoxStateContext`, `ComboBoxValueContext` | React contexts for slots and state | framework-integration | none: explicit parts and the composed controllers (1.1) | none | integration deferred |
| `className`, `style`, `render`, `children`, `slot`, `ComboBoxRenderProps` as render-function input | CSS class or style function of render state; render override; children function; slot name | appearance / framework-integration | markup, CSS and the projections of section 8 | 110 | appearance deferred / integration deferred |
| `value` | Controlled value; `Key \| null` single, `readonly Key[]` multiple | behaviour | option `value` (not an attribute), string keys (SD-8) | 001, 002, 010 | implement |
| `defaultValue` | Uncontrolled initial value; single falls back to `defaultSelectedKey ?? null`, multiple `[]` | behaviour | option `defaultValue`, attribute `default-value` | 001, 002 | implement |
| `onChange` | Called with the new value (`Key \| null`, `Key[]`) | behaviour | `ui-value-request` (cancelable) and, uncontrolled only, `ui-value-change` | 002, 005, 113 | implement; difference SD-4 (request protocol) |
| `selectedKey`, `defaultSelectedKey`, `onSelectionChange` | Deprecated single-value aliases; `onSelectionChange` fires when the key changes | compatibility | options `selectedKey`, `defaultSelectedKey` resolved into `value`/`defaultValue` (single mode, lower precedence). `onSelectionChange` is covered by `ui-value-change` and `ui-value-request`; no separate callback | 112 | implement (aliases); difference for the callback |
| `inputValue`, `defaultInputValue`, `onInputChange` | Query channel, independent of the value; default input value is the selected item's text | behaviour | options `inputValue`, `defaultInputValue` (attribute `default-input-value`; no `inputValue` attribute); `ui-input-request`. The query has no committed-change event (D-044) | 002, 004, 005, 112 | implement; difference SD-4 |
| `items`, `defaultItems`, `defaultFilter` | Controlled items are host-filtered; otherwise a locale-sensitive contains filter, or `defaultFilter` | behaviour | the DOM collection is the items. Option `filter` (`host` default, `contains`) and option `defaultFilter` (5.7); exported pure `createFilter` | 009, 107 | implement; difference SD-9 (hidden attribute, CB-11) |
| `children`, `Collection`, `CollectionProps` (`items`, `children`, `dependencies`, `idScope`, `addIdAndValue`), `Collection` (react-stately, 12 members) | Static or dynamic items, cached rendering | host-rendering | host markup of `item` and `section` parts with stable `data-ui-key` (listbox 2.3). There is no dependency invalidation: the DOM is the collection | 009, 010, 015 | native equivalent (host rendering) |
| `disabledKeys` | Items that cannot be selected, focused or interacted with | behaviour | option `disabledKeys`, plus host disabled markup; passed to the listbox | 009, 104 | implement |
| `isDisabled` | Disables the input and button | behaviour | option and attribute `disabled` (Keel spelling); token `disabled` | 114 | implement |
| `isReadOnly` | The input can be selected but not changed; the button is disabled; keys, blur commit and opening are off | behaviour | option and attribute `readonly` | 114 | implement |
| `isRequired` | Required before submission; multiple only while the selection is empty | behaviour | option and attribute `required` (3.1) | 008, 114 | implement |
| `isInvalid`, `validate`, `validationBehavior` | Controlled invalid; sync validator of `{selectedKey, value, inputValue}`; native default | behaviour | options `invalid`, `validate`, `validationBehavior`, handed to `attachField` (5.8) | 008 | implement |
| `validationState` | Deprecated alias of `isInvalid` | compatibility | not provided; use `invalid` | none | not adopted (11.4) |
| `name`, `form` | `name` only on the input in text mode; hidden inputs carry `name` and `form` in key mode | behaviour | options and attributes `name`, `form` (2.5) | 007, 114 | implement |
| `formValue` | `'key'` default; forced `'text'` by `allowsCustomValue` | behaviour | option and attribute `form-value` | 007 | implement |
| `allowsCustomValue` | Non-item text may be set; selection and text independent | behaviour | option and attribute `allows-custom-value` | 007, 111 | implement |
| `allowsEmptyCollection` | Open with no items | behaviour | option and attribute `allows-empty-collection` | 009, 108 | implement |
| `menuTrigger` | `input` default, `focus`, `manual` | behaviour | option and attribute `menu-trigger` | 003 | implement |
| `onOpenChange` | `(isOpen, menuTrigger?)`; no controlled `isOpen` in the pinned ComboBox | behaviour | `ui-open-change {open, trigger?}` (CB-02). No `open`, `defaultOpen` or `ui-open-request` | 003, 013, 014, 113 | implement; difference SD-10 |
| `shouldFocusWrap` | Circular keyboard navigation | behaviour | option and attribute `focus-wrap`, passed to the listbox | 104 | implement |
| `autoFocus` | Focus the input on render | behaviour | option and attribute `auto-focus` | 106 | implement |
| `onFocus`, `onBlur`, `onFocusChange` | Reported for the input; blur not reported when focus moves to the button or into the popover | native-platform | native `focusin` and `focusout` bubbling from the input; the root's `:focus-within` is the "focused" state because the popup is a DOM descendant. No custom event | 006, 106 | native equivalent; difference SD-11 |
| `onKeyDown`, `onKeyUp` | Input key handlers (the combobox shortcuts run in the same chain) | native-platform | native `keydown` and `keyup` bubbling from the input. ComboBox's handlers call `preventDefault()` only where 6.3 says so and never `stopPropagation()` | 004 | native equivalent |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | Forwarded to the input | native-platform | host-authored on the **input**; ComboBox merges its tokens into `aria-labelledby` (non-native label) and `aria-describedby` (description, error, value id) and restores only its own | 101, 103, 017 | native equivalent |
| `id` | The input's id (the root's id is deleted from DOM props) | native-platform | host-authored `id` on the input | 101 | native equivalent |
| `dir`, `lang`, `hidden`, `inert`, `translate` (GlobalDOMAttributes) | Forwarded to the root `div` | native-platform | host-authored attributes on the root. `lang` (nearest) gives the locale for the filter collator, list formatting and strings; computed direction gives popup alignment | 115 | native equivalent |
| `suppressHydrationWarning` | React hydration flag | framework-integration | none | none | integration deferred |
| 64 global event-handler members: `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture`, `onMouse*` (`Down`, `Enter`, `Leave`, `Move`, `Out`, `Over`, `Up` and capture forms), `onTouch*` (`Cancel`, `End`, `Move`, `Start` and capture forms), `onPointer*` (`Down`, `Move`, `Up`, `Cancel`, `Enter`, `Leave`, `Over`, `Out` and capture forms), `onGotPointerCapture`, `onLostPointerCapture` (and capture forms), `onScroll`, `onScrollCapture`, `onWheel`, `onWheelCapture`, `onAnimation*`, `onTransition*` (and capture forms) | React synthetic handlers on the root div | native-platform | the corresponding native DOM events, which bubble to the root from the input, the trigger and the popup (a DOM descendant). ComboBox neither adds nor removes any | none | native equivalent |

### 4.2 `AriaComboBoxProps`, react-stately `ComboBoxProps`, `FocusableProps`, `FocusableOptions`

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `label`, `description`, `errorMessage` (React nodes) | The field's label, description and error content | host-rendering | the `label`, `description` and `error` parts (2.2); an `errorMessage` function is `data-ui-content="host"` on the `error` part (form family) | 008 | native equivalent |
| `placeholder` (react-stately `TextInputBase`) | Input placeholder; omitted from the RAC `ComboBoxProps` | native-platform | the host's native `placeholder` on the input. The value display's placeholder is `valuePlaceholder` (4.3) | 102 | native equivalent |
| `shouldFocusWrap`, `defaultItems`, `items`, `onOpenChange`, `selectionMode`, `selectedKey`, `defaultSelectedKey`, `onSelectionChange`, `inputValue`, `defaultInputValue`, `onInputChange`, `allowsCustomValue`, `menuTrigger`, `children`, `disabledKeys`, `isDisabled`, `isReadOnly`, `value`, `defaultValue`, `onChange`, `isRequired`, `isInvalid`, `validationBehavior`, `validate`, `autoFocus`, `onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp`, `id`, `name`, `form`, `aria-*` (inherited shapes of the members mapped in 4.1) | as 4.1 | behaviour | as 4.1 | as 4.1 | as 4.1 |
| `FocusableOptions.isDisabled`, `autoFocus`, `onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp`, `excludeFromTabOrder`, `id`; `FocusableProps` (same plus `children`) | Focus plumbing of `useFocusable` | native-platform / framework-integration | native focus and key events; `tabindex` on the input is host-authored; the trigger's `tabindex="-1"` is written by ComboBox (source `excludeFromTabOrder`) | 105, 106 | native equivalent |
| `AriaComboBoxOptions.inputRef`, `popoverRef`, `listBoxRef`, `buttonRef`, `keyboardDelegate`, `layoutDelegate`, `labelElementType` | Refs and delegates handed to the hook | framework-integration | explicit parts; the listbox family owns the navigation delegate | 104 | integration deferred |
| `ComboBoxAria.labelProps`, `inputProps`, `listBoxProps`, `buttonProps`, `valueProps`, `descriptionProps`, `errorMessageProps` | Prop bags returned by the hook | framework-integration | the owned writes of 6.1 | 103, 105 | integration deferred (the attribute outcomes are implemented) |

### 4.3 Render props, `ComboBoxValue` and the filter

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `ComboBoxRenderProps.isOpen` (`data-open`) | Popup open | behaviour | root token `open` (actual visibility, popover) | 110 | implement |
| `ComboBoxRenderProps.isDisabled` (`data-disabled`) | Option | behaviour | root token `disabled` | 110, 114 | implement |
| `ComboBoxRenderProps.isInvalid` (`data-invalid`) | Displayed validation | behaviour | root token `invalid` | 008, 110 | implement |
| `ComboBoxRenderProps.isRequired` (`data-required`) | Option | behaviour | no token (the common vocabulary has none): native `required` or `aria-required` on the input; `:required` | 008, 110 | implement; difference SD-12 |
| `ComboBoxRenderProps.isReadOnly` (`data-readonly`) | Option | behaviour | root token `readonly` | 110, 114 | implement |
| root `data-focused` (written by the implementation though absent from the render props) | Input has focus | behaviour | native `:focus-within` on the root. No mutable duplicate (shared rules 10) | 106, 110 | native equivalent; difference SD-11 |
| `ComboBoxValue`, `ComboBoxValueProps` own members `className`, `placeholder`, `children`, `render` | Selected text list, or `placeholder`; render overrides | behaviour / appearance | the `value` part (2.3); option `valuePlaceholder`; host mode for custom content | 102 | implement / appearance deferred |
| `ComboBoxValueProps` inherited `HTMLAttributes<HTMLElement>` (280 members: every global and ARIA attribute and every React event handler) | Any global or ARIA attribute and handler for the value `div` | native-platform | host-authored attributes and native events of the value part. ComboBox owns only its `id` (generated if missing), its text (text mode), `hidden` (host mode, until acknowledged) and `data-ui-state` | 102 | native equivalent |
| `ComboBoxValueRenderProps.isPlaceholder` (`data-placeholder`) | No selected item | behaviour | value part `data-ui-state="empty"` | 102, 110 | implement; difference SD-12 |
| `ComboBoxValueRenderProps.selectedItems` | The `value` objects of the selected items | host-rendering | not provided: the DOM collection holds no objects. Host mode hands the item elements and labels; the host maps keys to its own objects | 102 | integration deferred; partial through host mode |
| `ComboBoxValueRenderProps.selectedText` | The `textValue`s, list formatted | behaviour | readout `selectedText`; displayed text in text mode | 102, 115 | implement |
| `ComboBoxValueRenderProps.state` | The `ComboBoxState` | framework-integration | the handle readouts | 116 | integration deferred |
| `Filter` (`startsWith`, `endsWith`, `contains`), `useFilter` | Collator-based string matching, NFC, empty substring matches | behaviour | exported pure `createFilter(locale, options?)` returning the three functions | 107, 115 | implement |
| `ValidationResult` (`isInvalid`, `validationErrors`, `validationDetails`) | Displayed validation | behaviour | `validation()` readout and the `error` part (form family) | 008 | implement |

### 4.4 `ComboBoxState`, `ListState`, `OverlayTriggerState`, `Node`, `Collection` and platform types

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `ComboBoxState.value`, `defaultValue`, `selectedKey`, `defaultSelectedKey` | Current and default value | behaviour | readouts `value`; default in 5.1 | 001 | implement |
| `ComboBoxState.setValue`, `setSelectedKey` | Set the value (calls `onChange`) | framework-integration | not exposed: a second setter would be a second owner. Controlled mode is the programmatic path (`update` with a new `value`); the user path is the request protocol | 002 | integration deferred; recorded in 11.4 |
| `ComboBoxState.selectedItem`, `selectedItems` | The selected nodes | behaviour | the value display and label memory (2.3) | 102 | implement |
| `ComboBoxState.inputValue`, `defaultInputValue`, `setInputValue` | Query | behaviour | readout `inputValue`; the user path is `ui-input-request`; the programmatic path is controlled mode | 002 | implement (setter integration deferred) |
| `ComboBoxState.commit`, `revert`, `close` | Commit the focused item or the text; revert the query and close | behaviour | the commit rules of 6.3 (Enter, Escape, blur) as the machine rows I4 to I8; not public commands | 004, 006, 013, 111 | implement |
| `ComboBoxState.focusStrategy`, `open(focusStrategy, trigger)`, `toggle(...)` | Which key is highlighted on open; opening is vetoed for an empty collection | behaviour | commands `show(focus)`, `toggle(focus)`; strategy rule 7.3 | 003, 104 | implement |
| `ComboBoxState.isOpen`, `setOpen` | Open flag and setter | behaviour | readout `isOpen`; `hide()`. No `setOpen` (no controlled open) | 003, 116 | implement; difference SD-10 |
| `ComboBoxState.isFocused`, `setFocused` | Focus flag; blur commit; `menuTrigger: 'focus'` opens | behaviour | native focus; the interaction owner I (7.5) | 003, 006 | native equivalent |
| `ComboBoxState.collection`, `disabledKeys`, `selectionManager`, `ListState` | The built collection (filtered while open, frozen while closed), the disabled set, the selection manager | behaviour | the DOM collection scanned with `scanCollection`; listbox owns selection mechanics | 009, 107 | native equivalent (host rendering) |
| `ComboBoxState.realtimeValidation`, `displayValidation`, `updateValidation`, `resetValidation`, `commitValidation` | Validation state machine | behaviour | the form family's field owner (`attachField`): `validation()` readout; `commit()` on blur and after an accepted selection | 008 | implement (through `form`) |
| `OverlayTriggerState.point`, `setPoint` and `Point` | Cursor position for menu triggers | internal-extension | none: not used by ComboBox | none | not applicable |
| `Node` (19 fields), `Collection` (12 members), `Key`, `SelectionMode`, `ValueType`, `ChangeValueType`, `ComboBoxValidationValue`, `MenuTriggerAction`, `ValidationState` | Collection and value types | behaviour | strings (SD-8); `'single' \| 'multiple'`; `ComboBoxValidationValue` (3.1); `MenuTrigger` (3.3) | 001, 002 | implement |
| `FocusableElement` (191 DOM members), `KeyboardEvent` (31 members) | Platform interfaces | native-platform | the DOM interfaces themselves | none | native equivalent |
| `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `RenderProps`, `StyleRenderProps`, `DOMRenderProps`, `DOMRenderFunction`, `ContextValue`, `SlotProps` | React rendering and slot types | framework-integration | none | none | integration deferred |

### 4.5 Keel additions with no source member

| Keel surface | Why | Reqs |
| --- | --- | --- |
| `popover` option (placement and geometry subset), `group` part | The source's `Popover` and `Group` carry them; ComboBox owns the popover internally | 103 |
| `loading`, `stale`, `result`, `scrollOffset`, `messages`; event `ui-load-more` | The source composes `ListBoxLoadMoreItem`; the host owns loading (CB-09) | 108, 110 |
| `restoredValue`, `restoredInputValue` (internal), element `preserve` | Uncontrolled selection and query across reconnect (K28) | 016 |
| `focus()`, `clear()`, `remove(key)` commands; `remove` part | Programmatic focus (source `ref`), the legacy clear, removal controls (CB-04) | 012, 106, 116 |
| `ui-view-change` for the value part | Host-rendered selected content (P-4) | 102 |
| Label memory | Known labels survive host filtering (2.3, SD-7) | 010 |

## 5. Value channels, requests and the form contract

### 5.1 Channels

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Selection (committed keys) | `value`, not `undefined` at the first attachment; fixed for the attachment | `defaultValue` (or the alias), applied once per attachment; across reconnect the element carries the committed value (`restoredValue`) | `ui-value-request` (cancelable) | Controlled: the host assigns `.options` or calls `update()` with a changed `value`; that is the only acceptance and it has no timeout. Uncontrolled: not cancelling the request commits it and `ui-value-change` follows | The form's `reset` returns to the default (uncontrolled: commit and `ui-value-change {reason: 'reset'}`; controlled: a request with reason `reset`, only when the default differs from the accepted value) | hidden inputs in key mode (2.5) |
| Query (the text in the input) | `inputValue`, not `undefined` at the first attachment; fixed for the attachment | `defaultInputValue`, else the label of the default key, else `''`; applied once per attachment; across reconnect `restoredInputValue` | `ui-input-request` (cancelable) | As above; the control holds an unaccepted string only during composition and the synchronous dispatch window (K11, 5.2) | Reset returns to `defaultInputValue ?? label(default key) ?? ''` (uncontrolled: written, no notification; controlled: a request with reason `reset` when it differs) | the input itself in text mode |
| Open (actual visibility) | none | none | none (no `ui-open-request`) | Native: observed on the popover's `toggle` task as `ui-open-change`; never written by ComboBox | Destroy and disconnect close the popup silently | none |
| Highlight (the active option) | none | none | none | Listbox-owned (virtual focus); ComboBox asks for a target on open and clears it on query change (7.3) | New attachment | none |
| Validation display | `invalid`, `validate`, server errors | none | none | Form family's field owner | form `reset` (field observes it itself) | none |
| Loader state (`loading`, `stale`, `result`) | host options | `false`, `false`, `'none'` | `ui-load-more` | the host sets the options | none | none |

The selection, the query, the popup visibility and the highlight are independent: a controlled value does not make the query controlled, and neither makes the popup controlled. A refused query request never blocks the highlight; a refused value request never blocks typing.

### 5.2 Representation and normalisation

- Keys are strings (SD-8). A supplied number is `String(n)`. The empty string, a non-finite number, and any other type are a `TypeError`. `'1'`, `'01'` and `'1.0'` are three keys. Keys of items that are absent from the DOM are kept as supplied.
- `normalise(mode, raw)` (pure, exported for tests of the model): single: `undefined` and `null` give the empty value; a string or number gives that key; an **array gives its first element** (source `displayValue`). Multiple: `undefined` and `null` give `[]`; an array gives its distinct keys in first-occurrence order; a scalar gives `[key]` (source `convertValue`).
- The committed selection is a `readonly string[]` internally (length at most one in single mode); the public shapes are `string | null` and `string[]`; a fresh array is returned each time.
- Changing `selectionMode` through `update()` renormalises the committed value silently; a controlled host passes the new `value` in the same snapshot. The query is not touched.
- Disabled keys are legal values. Equality for "no change" is ordered equality of the normalised arrays.
- **K11 for the query.** The native control is the edit buffer. It holds an unaccepted string only (a) during the synchronous request dispatch inside the native `input` event and (b) during an IME composition. At every other time the control's value equals the accepted query. The controller writes `control.value` only when it differs from the target (text-field 5.2, F-5): an accepted keystroke performs no write.

### 5.3 Requests, acceptance and opening

**Query requests.** A native `input` event outside composition whose control string differs from the accepted query raises one `ui-input-request` (reason `input`, with the native `inputType`); a resolved composition raises one (reason `composition`, whichever of `compositionend` and the trailing `input` the engine delivers first). Uncontrolled: not cancelling commits; a cancelled request reverts the control to the accepted string with the caret where it was (text-field 5.4). Controlled: the host answers by assigning `inputValue`; the control becomes equal to the accepted string when the handler returns (reverted, accepted or transformed); a late acceptance restores the text and the caret recorded for that proposal (text-field TF-02). Programmatic query changes raised by ComboBox itself (reasons `select`, `blur`, `escape`, `clear`, `reset`) use the same request path with no caret plan.

**What an accepted user edit does next.** (a) Under `menuTrigger` `input` or `focus` it arms the open intent (CB-12): the popup opens now when the collection has an item or `allowsEmptyCollection`, else on the first item that appears. (b) The highlight is cleared (source: `setFocusedKey(null)` when the query changes). (c) Single mode, query now `''`, and not both channels controlled: one `ui-value-request {value: null, reason: 'clear'}` when the committed value is not already null (source: `setValue(null)`). A change of the query that ComboBox itself caused (select, blur, escape, reset) neither arms nor clears.

**Selection requests.** A pick reaches ComboBox as a request from the controlled listbox (5.4, 7.2). In single mode it maps to one `ui-value-request` (reason `pointer`, `touch`, `pen`, `keyboard` or `virtual`), in multiple mode to one request with the toggled array. Then:

1. **Uncontrolled value.** If the request is not cancelled the value is committed, the hidden inputs and projections are written, the field is told (`edited()` then `commit()`), `ui-value-change` is emitted once, and one `ui-input-request {value: label, reason: 'select'}` follows (single mode: the picked label; multiple mode: `''`, the source clears the text after a pick). A cancelled request changes nothing and raises no query request; the popup stays open.
2. **Controlled value.** The committed value does not change. The request is remembered as pending with a serial number. An `update()` whose `value` equals the pending value commits it (the field is told) and clears pending, with no `ui-value-change`. An `update()` with any other changed `value` adopts it silently and clears pending. An `update()` with an unchanged `value` leaves pending in place. A second gesture replaces pending. The query request of item 1 is raised at the gesture, immediately after the value request, independently of acceptance (CB-15, SD-6): all four ownership combinations behave the same.
3. **Closing.** Single mode closes the popup when the value actually changes (uncontrolled: at the commit; controlled: at the acceptance) and for a re-pick (below). Multiple mode leaves the popup open. A refused request keeps it open.
4. A host that assigns synchronously inside the request listener is accepted before the original dispatch returns; the commit happens once and the stale settlement is recognised by its serial and ignored.
5. `update()` never emits a value request, a query request or a value change. A reset, a removal, a custom-value commit and `clear()` use the same request path with their own reasons.
6. **Re-pick.** In single mode a pick of the key that is already selected raises no value request. The listbox is attached controlled with `disallowEmptySelection: false`, so the gesture arrives as a request for the empty set; ComboBox reads an empty single-mode request as "the user picked the current item again" (as select SEL-02), refuses it to the listbox, raises the query request of item 1 when the text differs from the label, and closes the popup. Nothing else can produce an empty request in single mode (`escapeKeyBehavior: 'none'`, no select-all).
7. **Custom value commit (`allowsCustomValue`).** On blur and Enter, when the query differs from the label of the committed key: single mode raises one `ui-value-request {value: null, reason: 'custom', label: ''}` when a key is selected (nothing otherwise) and keeps the text; multiple mode keeps the selection and the text. When the query equals that label nothing is raised.
8. **Revert (not custom).** On blur, Enter without a highlighted option, Escape and Tab-out the query returns to the label of the committed key (single) or `''` (multiple, and single with no key): one `ui-input-request` (reason `blur`, `commit` for Enter, or `escape`) when the text differs. The label is the remembered label of the key (2.3), so a selected key whose item was filtered away still reverts to its text; with no known label the revert text is `''`.
9. **Both channels controlled.** The source then raises nothing after a pick or a revert and leaves the host to update both. This family raises the same requests as in every other combination; a host may ignore the ones it does not need (SD-6).

**Opening.** The popup opens, by trigger:

| Trigger (`trigger` in `ui-open-change`) | Cause | Allowed when | Strategy | Shows all items under built-in filtering |
| --- | --- | --- | --- | --- |
| `input` | accepted user edit of the query (armed intent, CB-12) | `menuTrigger` is `input` or `focus`; enabled; not read-only; focused | none (no highlight) | no |
| `focus` | `focusin` on the input | `menuTrigger` is `focus`; enabled; not read-only | none (selected key wins) | yes (source) |
| `manual` | ArrowDown, ArrowUp (strategies `first`, `last`), the trigger button, `show()`, `toggle()` | any `menuTrigger`; enabled; not read-only | `first`, `last` or none (selected key wins) | yes |

An open request is vetoed (nothing happens, nothing emitted) while disabled or read-only, and while the collection has no item and `allowsEmptyCollection` is false (an `input` or `focus` open is then armed instead). The popup is uncontrolled: there is no host open intent, `ui-open-change` is the actual visibility, and dismissals (Escape, outside press, Tab, blur) are not vetoable by the host.

### 5.4 The popup as a controlled listbox

ComboBox attaches the listbox once as a **controlled** listbox with virtual focus: `selectedKeys` is always ComboBox's committed value (an array, possibly with keys that have no item), and every request the listbox raises is answered by ComboBox, never committed by the listbox itself (it returns `false`). The options ComboBox fixes:

| Listbox option | Value |
| --- | --- |
| `selectionMode` | `single` or `multiple` |
| `selectedKeys` | the committed value (controlled) |
| `disallowEmptySelection` | `false` in both modes (re-pick, 5.3 item 6) |
| `selectionBehavior` | `toggle` |
| `disabledKeys`, `disabledBehavior` | the combobox's `disabledKeys`, `all` |
| `shouldFocusOnHover`, `shouldSelectOnPressUp` | `true`, `true` (source `listBoxProps`) |
| `shouldFocusWrap` | the combobox's |
| `escapeKeyBehavior` | `none` (Escape closes or reverts, it never clears the selection) |
| `virtualFocus` | `{owner: input}`: DOM focus never leaves the input; the listbox writes `aria-activedescendant` on it and `highlighted` on the item |
| `loading`, `scrollOffset`, `messages` | from the combobox |
| `actions`, `dragAndDrop`, `source`, `autoFocus` | not set (CB-14, G-1); the highlight is driven by commands |

The listbox attaches no keyboard listener for the owner; ComboBox maps its own keys to `highlight(...)` and `activateHighlighted(event)` (6.3). `Mod+A` makes the listbox request `'all'`; the source ignores it (`if (keys === 'all') return`) and so does ComboBox (row V4), and Ctrl or Cmd+A in the input stays native text selection because the listbox never sees the key.

### 5.5 Native form representation and exact FormData

| State | `new FormData(form)` entries for `name` | Carrier |
| --- | --- | --- |
| key mode, single, key `ca` selected | one entry `name=ca` | hidden input |
| key mode, single, empty | **one entry `name=`** (CB-10, source parity) | one hidden input with value `''` |
| key mode, single, selected key without an item (`zzz`) | one entry `name=zzz` | hidden input |
| key mode, multiple, `['a', 'c']` | two entries, `name=a` then `name=c`, in value order (collection order for keys with items, then keys without items in their previous order) | two hidden inputs |
| key mode, multiple, empty | **one entry `name=`** (CB-10) | one hidden input with value `''` |
| text mode (`formValue: 'text'` or `allowsCustomValue`), query `United St` | one entry `name=United St`, exactly the text in the input (no trimming), also while the selection is multiple (only the text is submitted: source) | the input |
| text mode, empty query | one entry `name=` | the input |
| `disabled`, or inside a disabled fieldset (native first-legend exception) | no entry | hidden inputs `disabled`; the input natively barred |
| `readonly` | entries as above (native read-only semantics) | unchanged |
| no `name` | no entry | none written |
| a key containing `&`, `=`, `+`, `%`, spaces or non-ASCII | the key exactly (FormData is read, not the encoded query string) | hidden input |
| `form="other"` option | submitted with `other`, not with an ancestor form; validates in `other` | `form` written on the carrier |

The input in key mode has no `name`, so its text is never submitted. Hidden inputs are barred from native constraint validation, so validity is always the visible input's (5.8). The hidden inputs are updated before any event that announces the new value.

### 5.6 Reset, restoration

- **Reset.** The form's `reset` event: ComboBox observes it with `observeFormReset` (next task). If it was default-prevented nothing changes. Otherwise the value returns to the default (`defaultValue` normalised, else the value at the first attachment) and the query returns to `defaultInputValue ?? label(default key) ?? ''`, where the label comes from the label memory or the current item (a default whose item is absent gives `''`). Uncontrolled: value committed with `ui-value-change {reason: 'reset'}` once if it changed; the query written (no notification); the field resets itself. Controlled: one `ui-value-request` (reason `reset`) if the default differs from the accepted value, then one `ui-input-request` (reason `reset`) if the default query differs from the accepted query; whatever the host answers, the hidden inputs and the control are converged to the accepted state afterwards. A reset also closes the popup silently through `hide()` and clears the highlight.
- **Restoration across reconnect.** An uncontrolled committed selection and query survive disconnect and reconnect through `preserve()`; the reset baseline stays the original default. Open state, highlight, armed intent and pending requests do not survive.
- **Browser form state restoration** (back and forward) is a platform feature that does not apply to a text input whose value ComboBox rewrites from a key; it is not claimed (named gap G-3).

### 5.7 Filtering (CB-11)

- **Host mode (default).** The controller never changes item visibility. The collection is what the host renders; the host reacts to `ui-input-request` and to `ui-open-change {trigger}` (a `manual` open usually wants the full list). A host that wants the source's "show all on manual open" does so itself.
- **Built-in mode** (`filter: 'contains'` or a `defaultFilter` function). Items are matched on their label (`data-ui-text` else text content) against the query with `defaultFilter(label, query)`; `contains` is `createFilter(localeOf(root), {sensitivity: 'base'}).contains`. A non-matching item gets `hidden`; a section with no matching item gets `hidden` (its header is inside it); items inside a matching section are matched individually. An empty query matches everything. The controller writes `hidden` through `life.attr` and removes only its own write; a host-authored `hidden` is never removed and such an item is never matched.
- **Show all.** A `manual` open, or a `focus` open when `menuTrigger` is `focus`, shows every item until the next change of the query (source `showAllItems`).
- **Frozen while closed.** The projection is recomputed on a query change, a collection change and just before the popup opens, and only while the popup is open or opening; a closed popup keeps its last projection so the list does not change during an exit transition (source `lastCollection`).
- The listbox observes `hidden` as removal from the collection (its `observedSubtreeAttributes` include it), so the highlight, `aria-activedescendant` and `empty` follow in the same reconcile.

### 5.8 Validation through the form family

ComboBox calls `attachField(root, {events: 'native', source, validate, invalid, validationBehavior})` after the popover attach, with these rules:

- The control is the visible `input` part; native validity and the custom message are on it. `required` is written as in 3.1 (native in native mode, `aria-required` in aria mode, multiple only while the selection is empty). Because the query is cleared or reverted whenever focus leaves the combobox (6.3), the native `valueMissing` of the text matches the committed state at every moment a submission can occur (a submit button press blurs the input first; Enter commits first).
- `source.value()` is `{value, inputValue, selectedKey}` of the **accepted** state; `source.baseline()` the same for the defaults; `equals` compares field-wise (arrays shallow); `isEmpty` is "no selected key and the accepted query is `''`" (the `empty` token). The `validate` wrapper passed to the field returns valid without calling the host for an empty multiple selection and otherwise calls the host's `validate` with the public shape.
- `events: 'native'` (as text-field TF-09; `manual` would leave `invalid` and `focusout` unhandled). ComboBox registers its own `beforeinput`, `input`, `compositionstart`, `compositionend`, `keydown`, `focusin`, `focusout` listeners before `attachField`, so its request resolves before the field observes. Because the field also listens for the native `change` (which the browser fires before `blur` after a text edit), ComboBox additionally calls `field.edited()` after every accepted query change that has no native `input` event, `field.commit()` after an accepted selection and after the blur commit when the query or the committed value differs from their values at focus (source `commitValidation`), and `field.refresh()` after host-driven changes. A refused or cancelled request calls neither. Note: a native `change` that precedes a blur revert can commit the display once for the text as typed; the blur commit that follows corrects it (SD-13).
- A blocked submission fires `invalid` on the input; in native mode the field prevents the browser's bubble and focuses the first invalid control, here the input itself.
- The root's `data-ui-state` tokens `invalid`, `empty`, `readonly`, `disabled`, `dirty`, `touched` are the field's projection; `open` is the popover's; `stale` is ComboBox's (merged by `projectTokens`, D-056).

## 6. DOM ownership and semantics

### 6.1 Ownership table

Every controller write goes through `life.attr` (restored on destroy only if the current value still equals the last write; a later host write is kept) or `life.style`. The three lifetimes (`combobox`, `popover`, `form-field`) write to the same root; each restores only its own writes. ComboBox creates no element except its hidden inputs (CB-03); it moves no element and replaces no host content.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root | `id`, `class`, `dir`, `lang`, `hidden`, `inert`, the option attributes, `data-ui-validation-behavior`, children | `data-ui-root` (written by each of the three lifetimes; ComboBox writes `combobox` last through `life.attr`), `data-ui-ready` (element only), `data-ui-state` (**merged** field tokens, popover `open` and ComboBox `stale`, D-056), `data-ui-activity` (`loading` or `idle`), `data-ui-result` | form owner resolution, focus-within | Conditional restore of each; destroy in any order leaves no stale `data-ui-root` |
| `input` | `id`, `class`, `type`, `placeholder`, `inputmode`, `enterkeyhint`, `maxlength`, `minlength`, `pattern`, `dir`, `tabindex`, listeners, `aria-label`, `aria-details`, host tokens of `aria-labelledby` and `aria-describedby` | the string **value** (property, only when it differs from the accepted query, never during composition), `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` (the listbox id, **only while open**), `aria-activedescendant` (written by the listbox, virtual focus), `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`, `disabled`, `readonly`, `required` (3.1), `aria-required`, `name` and `form` (text mode only; removed in key mode), owned tokens of `aria-describedby` (description, error and the `value` part id) and `aria-labelledby` (non-native label), `aria-invalid`, custom validity (the field), the selection (only to restore a caret) | value, editing, caret, selection, undo history, IME, events, validity flags, focus, form association | Attributes restored to original presence and value if unchanged since the last write; a later host write survives. The control keeps the last accepted string (never restored). Generated ids removed |
| `trigger` | `type`, `class`, `id`, content, host `aria-label` or `aria-labelledby` | `tabindex="-1"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` (while open), `aria-label` (the host's wins; else `messages.buttonLabel`), `aria-labelledby` (only when the host authored neither: the button's own id, then the label id, as the source's `useLabels`), `id` (generated only for that case), `disabled` (while `disabled` or `readOnly`) | focus (never taken by a press), click | Conditional restore; tokens ComboBox added are removed, host tokens stay |
| `group` | everything | nothing (the anchor and the source of `--ui-trigger-width`) | none | none |
| `value` | `id`, `class`, attributes, `data-ui-content`, host-mode content | `id` (generated if missing, referenced by the input's `aria-describedby`); text content in text mode; `hidden` and the revision handshake in host mode; `data-ui-state="empty"` while the placeholder is displayed | none | text restored to the original text only if unchanged since the last write; id removed; token removed |
| `remove` | everything (a native button) | nothing; ComboBox listens (6.3) | click, focus | listeners released |
| `popup` | `id`, `class`, content | popover: `popover` (`manual`: managed dismissal), `data-ui-trigger="combobox"`, `data-ui-placement`, `data-ui-transition`, geometry (8.2); ComboBox: `id` (generated if missing) | `:popover-open`, top layer | Conditional restore; popover writes geometry only while open |
| `listbox` | `aria-label`, `aria-labelledby`, `class`, content | listbox family (`role="listbox"`, `aria-multiselectable`, `data-ui-state`, `data-ui-layout`; **no** tab stop in virtual mode); ComboBox: `id` (generated if missing), and `aria-labelledby` (**only if the host gave neither `aria-label` nor `aria-labelledby`**: the label id, else `aria-label` = `messages.listboxLabel`, as the source `listBoxProps`) | scroll | Conditional restore |
| `item`, `section`, `header`, `empty`, `load-more`, `status` (listbox's) | as the listbox family | as the listbox family (`role`, `aria-selected`, `aria-disabled`, `id` for virtual focus, `data-ui-state` `selected` `disabled` `highlighted`, `data-ui-focus-visible`). **Built-in filtering only (CB-11):** ComboBox writes `hidden` on items and sections | as the listbox family | as the listbox family; ComboBox's `hidden` restored only if unchanged |
| `label` | text, `id`, `for` | form family: `id` (generated for a non-native label), `aria-labelledby` on the input; ComboBox: a `click` listener for a **non-native** label that prevents the default and focuses the input (does not open) | native label activation | generated id removed; listener released |
| `description`, `error` | text, `id` | form family | none | form family |
| `status` (ComboBox's) | the empty container | `role="status"`, `aria-live`, `aria-atomic`, text (the current announcement) | live-region behaviour | attributes restored, text cleared on destroy |
| generated hidden inputs | none (never authored) | the elements, `type="hidden"`, `name`, `form`, `value`, `disabled`, `data-ui-generated="combobox"` | submission | removed on destroy; rebuilt only when the key list differs |

**Accessible roles and names.** The input has role `combobox` with `aria-autocomplete="list"`; its name is the native label (or `aria-labelledby` to a non-native label); its description is the description part, the error part while an error is displayed, and the `value` part (so the current selection is read after the label, as the source). The trigger is a native `<button>` with role `button` (explicitly `aria-haspopup="listbox"` and `aria-expanded`, as the source's menu trigger); its name is `Show suggestions` followed by the label (source `buttonLabel` and `useLabels`), localised (CB-08). The listbox is named by the label (or `Suggestions` when there is no label). The popup `div` carries no role.

### 6.2 How ComboBox classifies disabled items

ComboBox needs the collection model for the open and empty tests, the label memory, built-in filtering and the value display. It scans with `scanCollection(listbox, '[data-ui-part="item"]', '[data-ui-part="section"]', {isDisabled})` where `isDisabled` is `el.matches(':disabled,[disabled],[data-ui-disabled]') || (el.matches('[aria-disabled="true"]') && !ownedByListbox(el)) || disabledKeys.has(key)`. The listbox writes `aria-disabled="true"` on items it makes inert, so ComboBox **always updates the listbox first and scans second** in every reconciliation (7.6): the only `aria-disabled` it can then see is the host's own or the listbox's write for a key already in `disabledKeys`, both of which count as disabled (select 6.2, listbox 7.2). An item that is `hidden` (host-authored or this family's own filter write) is outside the collection model, as in the listbox.

### 6.3 Interaction contract

**Keyboard, on the input.** Handlers run on the input in the bubbling phase. An event is ignored when it is composing (`isComposing`, `key === 'Process'`, `keyCode === 229`, a `key` of `Dead`), when its target is not the input (the popup and the value part are DOM descendants), when `readOnly` is set, or when Alt, Ctrl or Meta is down. Editing shortcuts (`isEditingShortcut`: Ctrl or Cmd with A, C, V, X, Z, Y), Home, End, Backspace, Delete, Space, ArrowLeft and ArrowRight (apart from the highlight rule) and every printable key keep their native meaning: this family adds no `beforeinput` or text-editing `keydown` canceller.

| Key | Popup closed | Popup open |
| --- | --- | --- |
| ArrowDown | opens, trigger `manual`, strategy `first`. **Not prevented** (source `shouldPreventDefault: false`) | prevented; `highlight('next')` (from no highlight: the first enabled item; at the end: wraps only with `shouldFocusWrap`) |
| ArrowUp | opens, trigger `manual`, strategy `last`. Not prevented | prevented; `highlight('previous')` (from no highlight: the last enabled item) |
| PageDown, PageUp | not handled | prevented; `highlight('pageNext')`, `highlight('pagePrevious')` |
| ArrowLeft, ArrowRight | not handled | not prevented; the highlight is cleared (`highlight(null)`), the caret moves natively |
| Home, End | never handled | never handled (native caret movement; the listbox's own Home and End are not driven) |
| Enter | the **commit text** rule below | with an enabled highlighted option: prevented, `activateHighlighted(event)` (one pick, 5.3); otherwise the **commit text** rule and the popup closes |
| Escape | if the query differs from the committed text (below): reverted, prevented. Otherwise **not handled** (CB-07) | prevented; the popup closes and the query is reverted (below) |
| Tab, Shift+Tab | not handled | **not prevented**, selects nothing (CB-05); the blur that follows applies the blur rule |
| Space, printable keys | native typing | native typing |

*Commit text rule (Enter).* Not custom: if the query differs from the label of the committed key (`''` when none or multiple), revert it (`ui-input-request`, reason `commit`) and do **not** prevent the key. Custom: if the query differs from that label, raise the custom commit (5.3 item 7) and prevent the key; if it equals, do nothing and do not prevent. Under both, an open popup closes (CB-06, SD-1).

*Escape and the committed text.* "Differs from the committed text" means: the query is not equal to the label of the committed key (`''` when none or multiple), except that with `allowsCustomValue` and no committed key the typed text is the value and is never reverted. Escape never clears or changes the committed selection (COMBOBOX-013); its revert uses reason `escape`.

*Blur rule.* When focus leaves the combobox (the `focusout` of the input whose `relatedTarget` is not the trigger, a `value` part control, or inside the popup; or the deferred blur at the end of a pointer hold, 7.5) and the combobox is not read-only: if `allowsCustomValue`, the query equals the label of the committed key → nothing, else the custom commit (5.3 item 7); not custom: revert to the label (or `''`) with reason `blur`. Then the popup closes, the armed intent and the highlight are cleared, and `field.commit()` is called when the query or the committed value differs from their values at focus (5.8). Read-only: nothing is committed.

**IME composition and dead keys.** During a composition nothing is written to the control, no request is raised, no key is handled, and the popup does not open (a composition is not yet an accepted edit). The resolved text raises exactly one `ui-input-request` (reason `composition`) and then arms the open intent as any accepted edit. A `keydown` with `key === 'Dead'` is never handled and never counted as a typed character. A host `inputValue` assigned during a composition is recorded and written when the composition ends. Blur during a composition resolves it first (`forced`) and then applies the blur rule.

**Pointer on the input.** Native only: no handler. A pointer press in the input never opens the popup by itself (a focus open under `menuTrigger: 'focus'` follows the focus the press causes).

**Pointer on options.** The listbox rules (listbox 6.3, virtual mode): `mousedown` on the popup and on items is default-prevented and no press moves DOM focus, so the input keeps focus and the blur rule never runs for a mouse or pen press; a press sets the highlight and a pick happens on release (`shouldSelectOnPressUp`); touch selects on tap; a scroll that cancels the touch selects nothing and the unprevented touch default stays native. A hover moves the highlight (`shouldFocusOnHover`, not while the modality is keyboard). A press on a disabled item does nothing and does not close the popup.

**Pointer hold.** A `pointerdown` inside the popup, on the trigger, or on a `remove` control starts a *hold* (state `held`, 7.5) that ends at the document `pointerup` or `pointercancel`. A blur of the input during a hold (a touch press on a non-focusable item, a script focusing elsewhere) is not committed immediately: when the hold ends, if a pick or removal happened the input is refocused and no blur commit runs; if not and the input is still not focused, the blur rule runs then. The old behaviour (a `pointer` flag and a 0 ms timer) becomes an owner state with a generation.

**The trigger button.** `attachPress` on the trigger with `preventFocusOnPress`: a mouse or pen press acts at press start, a touch press acts at activation (release), a keyboard or virtual activation (assistive technology, `button.click()`) acts at activation. Acting means: focus the input (`focus({preventScroll: true})`), then toggle with trigger `manual` and strategy `first` for keyboard and virtual activation, none for mouse, pen and touch (source `onPressStart` and `onPress`). The activation that follows a mouse or pen press start is ignored (one toggle per gesture). Disabled or read-only: no action. A press on the trigger while the popup is open closes it and keeps focus in the input.

**Removal controls.** A `pointerdown` on a `remove` control is a hold and its `mousedown` is default-prevented (mouse and pen keep focus in the input); the `click` (also Enter and Space on a focused native button) raises one `ui-value-request` (reason `remove`, 5.3), then focuses the input (`preventScroll`) whether or not the request was accepted, and **never changes the popup**: an open popup stays open, a closed one stays closed. Disabled or read-only: ignored.

**Label.** A native label focuses the input natively. A `click` on a non-native label is default-prevented and focuses the input when the combobox is enabled; it does not open the popup.

### 6.4 Focus, dismissal, isolation and the popover settings

ComboBox attaches the popover with: `triggerType: 'combobox'`, `popupType: 'listbox'`, `triggerAction: 'none'`, `triggerAttributes: false`, `anchor: group ?? input`, `nonModal: undefined`, `shouldCloseOnInteractOutside: (el) => !(input.contains(el) || group?.contains(el) || trigger?.contains(el))` (which selects managed dismissal and the `manual` native mode: no light dismiss, so a press in the input never closes the popup), `closeOnFocusOut: false`, `restoreFocus: false`, `keyboardDismissDisabled: false`, `initialFocus: 'none'`, `disabled: false`, and `trigger: input` or the `trigger` part (CB-01). Its `onOpenRequest` is answered `true` (accept) for Escape, outside press, command and native requests, except the vetoes of 5.3, and is never forwarded to the host. Because the popup is `manual`, the popover's document Escape listener acts only when `event.defaultPrevented` is false; ComboBox's own Escape handler (6.3) prevents the key first whenever it consumes it, so the revert and the close are one action.

| Event | Result |
| --- | --- |
| Open observed | `aria-expanded="true"` on the input and the trigger, `aria-controls` written, `hideOutside` applied (below), focus stays in the input, the highlight target is chosen (7.3), the count is announced (6.5) |
| Pick in single mode | popup closes at the accepted change; focus stays in the input (refocused if a hold lost it); text becomes the label |
| Pick in multiple mode | popup stays open, text becomes `''`, the highlight stays |
| Escape | popup closes (when open), query reverted, focus stays in the input |
| Tab, Shift+Tab | the input blurs natively to the next or previous tabbable; blur rule; popup closes; nothing restored |
| Outside press on a non-focusable area | the managed dismissal closes the popup; the input blurred at the press (focus on the body); blur rule applied once; focus is **not** restored to the input |
| Outside press on another focusable element | popup closes; that element keeps focus; blur rule applied |
| Press in the input, on the trigger or in the group while open | popup stays open (the predicate excludes them); the trigger toggles it by its own handler |
| `disabled` or `readOnly` set while open | popup closes; highlight cleared |
| Combobox removed while open | popup closed silently by the popover's destroy; no event after removal |
| Inside a modal dialog | Escape with the popup open closes only the popup (the key is prevented, so the dialog's own handler sees `defaultPrevented`); with the popup closed and nothing to revert the key is not handled and closes the dialog. An outside press on dialog content closes the popup only. Tab leaves the popup and continues inside the dialog's containment |

**Isolation while open (CB-13).** While the popup is open ComboBox calls `hideOutside(life, keep)` with `keep = [input, popup, trigger, group, label, description, error, value, status]` (those that exist). The call is stack-aware: an enclosing modal's isolation is recomputed when the popup closes (D-037). It is released on close and on destroy; a newer host `aria-hidden` write survives.

### 6.5 Announcements and strings (K17, K19)

Announcements go to the optional root-level `status` part through `createAnnouncer(life, status)`; without it nothing is announced (D-005). No live region is created.

| Announcement | When | Message (English; ported for every source locale, CB-08) |
| --- | --- | --- |
| Count | the popup opens with no highlighted item, or the number of visible items changes while open (source `countAnnouncement`) | `{n} option(s) available.` (ICU plural through `Intl.PluralRules(locale)`) |
| Selection (Apple platforms only, `isApplePlatform()`) | the committed single key changes while the input is focused | `{optionText}, selected` |
| Group (Apple platforms only) | the highlight moves into a different section | `Entered group {groupTitle}, with {groupCount} option(s). {optionText}[, selected]` |

The listbox's own `status` part (inside the popup) carries `messages.loadingMore` and `messages.noResults` (listbox 6.13). The locale for plural rules, list formatting and the filter collator is `localeOf(root)` (nearest `lang`, else the document's).

## 7. State machines

ComboBox has five flat owners of its own, each created with `createOwner` and stopped through `life.defer`: **V** (the selection channel), **Q** (the query channel and its edit buffer), **O** (the popup lifecycle as observed, with the open intent), **I** (focus and pointer holds, which decide when a blur commits) and **H** (the host-rendered value handshake, idle unless host mode is used). It reuses, unchanged, the owners of the dependencies: the element lifecycle (`UiElement`), the popover owner (actual visibility, dismissal, geometry), the listbox owners (selection mechanics, virtual focus, press, loading) and the field owner (`attachField`: validation display). Nothing here duplicates those. Pure functions, called by guards and effects and never holding state, are: `normalise`, the label memory update, the built-in filter projection, `commitDecision` (below), `focusTarget` (7.3), `createFilter`.

**Messages between owners.** Each is one event sent from an effect to one owner. Q to O: `ARM {trigger: 'input'}` (an accepted user edit). Q to V: `CLEAR` (single mode, the accepted query became `''`). V to Q: `SET {text, reason: 'select'}` (after a pick, 5.3 item 1) and `FOLLOW {text}` (a late label). V to O: `HIDE_INTENT {cause: 'select'}`. I to O: `ARM {trigger: 'focus'}`, `DISARM`, `HIDE_INTENT {cause: 'blur'}`. I to Q and V: the result of `commitDecision` on a blur or Enter: Q `SET {text, reason: 'blur' \| 'commit'}` (revert) or V `CUSTOM`. V and Q to the field: `edited()` and `commit()` (5.8). Dependencies report to ComboBox through the callbacks it gave them: popover `onOpenRequest` (answered synchronously, 6.4) and `onOpenChange` (to O), listbox `onSelectionChange` (to V) and `onLoadMore`.

`commitDecision(accepted value, label memory, accepted query, mode, allowsCustomValue)` is the pure function behind the blur rule and Enter: it returns `{kind: 'none'}`, `{kind: 'revert', text}` or `{kind: 'custom'}` exactly as 6.3 states.

### 7.1 Owner V: `combobox-value`

States: `settled` (no request in flight), `requesting` (a request was raised and its result has not been processed), `pending` (controlled: the host has not answered a raised request), `detached` (initial before `START`, terminal after `DESTROY`).

Context: `mode`, `controlled`, `value` (committed keys), `baseline`, `request` (`{serial, value, reason, key?}` or null), `serial`, `entries` (key, label, disabled, section), `labels` (the label memory, 2.3), `options`.

Events: `START {options, entries}`, `OPTIONS {options, entries}`, `COLLECTION {entries}`, `LIST_REQUEST {keys, reason, event}`, `CLEAR {explicit, event}`, `CUSTOM {event}`, `REMOVE {key, event}`, `RESET {cancelled}`, `REQUESTED {serial, cancelled}`, `DESTROY`.

Effects (in listed order after the snapshot is committed): `raise` (call `onValueRequest` or dispatch `ui-value-request`, then send `REQUESTED`), `commit` (write the accepted value everywhere in this order: hidden inputs, listbox `update`, value display and view descriptor, `field.edited()` then `field.commit()` for a user gesture), `change` (emit `ui-value-change`), `labelQuery` (send Q `SET {text, reason: 'select'}`), `hideIfSingle` (send O `HIDE_INTENT`), `converge` (rewrite the listbox and the hidden inputs to the committed value, undoing any refused edit), `sync` (project options and collection without a value change), `release`.

| # | State | Event | Guard | Next | Context | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| V1 | detached | START | | settled | mode, controlled (`value` defined), `value` = normalised `restoredValue` ?? `value` ?? `defaultValue`, `baseline` = normalised `defaultValue` ?? the initial value, `labels` seeded | `sync` (no request, no change) | accepted |
| V2 | settled, pending | LIST_REQUEST | single, `keys = [k]`, `k` differs from the committed key; or multiple and the keys differ | requesting | `request = {++serial, value, reason}` | `raise`, then `labelQuery` when controlled | accepted |
| V3 | settled, pending | LIST_REQUEST | single and `keys = []` (the re-pick) | same | none | `converge`, `labelQuery` (the committed label), `hideIfSingle` | accepted |
| V4 | any except detached | LIST_REQUEST | `keys` is `'all'`, or multiple and `keys` equal the committed keys | same | none | none | ignored (nothing changed; the source ignores `'all'`, SD-14) |
| V5 | requesting | REQUESTED | serial current, uncontrolled, not cancelled | settled | `value = request.value`, `request = null` | `commit`, `change`, `labelQuery`, `hideIfSingle` | accepted |
| V6 | requesting | REQUESTED | serial current, uncontrolled, cancelled | settled | `request = null` | `converge` | accepted (no query request, popup stays open) |
| V7 | requesting | REQUESTED | serial current, controlled (cancelled or not) | pending | none | `converge` | accepted |
| V8 | requesting, pending | REQUESTED | stale serial | same | none | none | ignored (stale) |
| V9 | requesting, pending | OPTIONS | controlled, new `value` equals `request.value` | settled | `value = request.value`, `request = null` | `commit` (field told, no change event), `hideIfSingle` | accepted |
| V10 | requesting, pending | OPTIONS | controlled, `value` changed and differs from `request.value` | settled | `value` adopted, `request = null` | `sync`, `hideIfSingle` | accepted (a host decision, not a gesture) |
| V11 | requesting, pending | OPTIONS | controlled, `value` unchanged | same | other options applied | `sync` | accepted (pending kept) |
| V12 | settled | OPTIONS | controlled, `value` changed | settled | `value` adopted | `sync`, `hideIfSingle` | accepted |
| V13 | settled | OPTIONS | uncontrolled | settled | options applied; a changed `selectionMode` renormalises `value` silently; `defaultValue` ignored | `sync` | accepted |
| V14 | settled, requesting, pending | OPTIONS | a switch of control mode (either channel) | unchanged | none | none (the call throws `TypeError` before the event) | rejected |
| V15 | settled, pending | COLLECTION | | same | `entries` replaced; `labels` updated for every selected key with an item, dropped for unselected keys | `sync` (display, listbox), `followLabel` (7.2) | accepted (no request; a selected key may gain or lose its item) |
| V16 | settled, pending | CLEAR | single, committed key not null, and (`explicit` or not both channels controlled) | requesting | as V2, reason `clear`, value `null` | `raise` | accepted |
| V17 | settled, pending | CLEAR | multiple (non-explicit), or the value is already empty | same | none | none | ignored |
| V17b | settled, pending | CLEAR | multiple, `explicit` (the `clear()` command), value not empty | requesting | as V2, reason `clear`, value `[]` | `raise` | accepted |
| V18 | settled, pending | CUSTOM | single, committed key not null | requesting | as V2, reason `custom`, value `null` | `raise` | accepted |
| V19 | settled, pending | CUSTOM | multiple, or no committed key | same | none | none | ignored (selection kept, 5.3 item 7) |
| V20 | settled, pending | REMOVE | `key` is committed (and enabled by the caller) | requesting | as V2, reason `remove`, the value without `key`, `request.key = key` | `raise` | accepted |
| V21 | settled, pending | REMOVE | `key` not committed | same | none | none | ignored |
| V22 | pending | LIST_REQUEST, CLEAR, CUSTOM, REMOVE | as V2, V16, V18, V20 | requesting | the new request replaces the pending one (`++serial`) | `raise` | accepted (the earlier request is obsolete) |
| V23 | requesting | LIST_REQUEST, CLEAR, CUSTOM, REMOVE, RESET | a gesture arriving inside the callback | requesting | none | none | queued by the owner, processed after `REQUESTED` |
| V24 | settled, pending | RESET | not cancelled, uncontrolled, `baseline` differs from `value` | settled | `value = baseline` | `commit` (the field resets itself), `change` with reason `reset` | accepted |
| V25 | settled, pending | RESET | not cancelled, controlled, `baseline` differs from `value` | requesting | as V2, reason `reset` | `raise`, then `converge` | accepted |
| V26 | settled, pending | RESET | cancelled (`defaultPrevented`), or `baseline` equals `value` | same | none | none | ignored |
| V27 | any except detached | DESTROY | | detached | none | `release` | accepted |
| V28 | detached | any event | | detached | none | none | ignored; a late callback is counted by the owner (`recordLateCallback`) |

### 7.2 Owner Q: `combobox-query`

States: `resting` (the control equals the accepted query), `composing` (an IME composition is in progress), `proposing` (a request is being dispatched: one synchronous step), `detached`.

Context: `options`, `controlled` (`inputValue` defined at `START`), `accepted`, `baseline` (`defaultInputValue ?? label(default key) ?? hostDefault`; `hostDefault` is the control's `defaultValue` at attach), `pre` (`{value, selection}` at the latest `beforeinput`), `proposal` (`{id, value, reason, inputType, event, selection, pre}`), `late` (the most recent unaccepted user proposal, controlled only), `nextId`, `deferred` (a host value arrived while composing).

Events: `START {options, dom, label}`, `OPTIONS {options}`, `BEFORE_INPUT {value, selection}`, `INPUT {value, selection, composing, inputType, event}`, `COMPOSITION_START`, `COMPOSITION_END {value, selection, event, forced}`, `SET {text, reason, event?}` (a request raised by ComboBox itself), `FOLLOW {text}`, `REQUESTED {id, cancelled}`, `REFRESH {dom}`, `RESET {cancelled, event}`, `FOCUS {focused}`, `DESTROY`.

Effects: `request {proposal}` (dispatch the cancelable request; report `REQUESTED {id, cancelled}`), `sync {plan}` (write the control only when it differs; apply the caret plan when focused and supported), `arm` (send O `ARM {trigger: 'input'}`), `emptied` (send V `CLEAR`), `fieldEdited`, `fieldRefresh`, `fieldUpdate`, `clearHighlight`, `release`.

The rows are those of text-field 6.1 with these substitutions: the request is `ui-input-request`; there is **no committed-change notification** (`notifyChange` is absent: D-044); `START` computes `accepted` from the channel and writes the control when it differs; reasons are `input`, `composition`, `select`, `blur`, `commit`, `escape`, `clear`, `reset`; and the user-edit proposals gain the follow-on effects `arm`, `emptied` and `clearHighlight` when they become the accepted query.

| # | State | Event | Guard | Next | Context | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | resting (initial) | START | options valid | resting | `controlled`; `accepted` = controlled ? `inputValue` : `restoredInputValue` ?? `defaultInputValue` ?? `label` ?? `dom`; `baseline` | `sync` when the control differs (no plan) | accepted (no request, no `arm`) |
| Q2 | resting | OPTIONS | control mode differs | resting | none | none | rejected (`update()` has already thrown) |
| Q3 | resting | OPTIONS | controlled | resting | `options`; `accepted := inputValue`; `late` cleared unless `inputValue === late.value` | `sync {plan: late acceptance or none}`, and, when `late` matched, `arm` and `emptied` as for the user edit; `fieldUpdate`, `fieldRefresh` | accepted |
| Q4 | resting | OPTIONS | uncontrolled, baseline changed and `accepted` equalled the previous baseline | resting | `accepted := baseline` | `sync`, `fieldUpdate`, `fieldRefresh` | accepted (an untouched field follows its new default) |
| Q5 | resting | OPTIONS | uncontrolled otherwise | resting | `options` | `fieldUpdate`, `fieldRefresh` | accepted |
| Q6 | composing | OPTIONS | valid | composing | `options`; controlled: `accepted := inputValue`, `deferred := true` | `fieldUpdate`, `fieldRefresh` (no value write) | accepted |
| Q7 | proposing | OPTIONS | valid (made inside the request handler) | proposing | `options`; controlled: `accepted := inputValue` | `fieldUpdate` | accepted (resolved by `REQUESTED`) |
| Q8 | resting | BEFORE_INPUT | `value === accepted` | resting | `pre := {value, selection}` | none | accepted |
| Q9 | resting | BEFORE_INPUT | `value !== accepted` | resting | `pre := null` | none | ignored (not in sync) |
| Q10 | composing, proposing | BEFORE_INPUT | | same | none | none | ignored |
| Q11 | resting | INPUT | `composing` | composing | `pre := null` | none | accepted (a composition whose start was missed) |
| Q12 | resting | INPUT | `value === accepted` | resting | none | none | ignored (a trailing input after a resolved composition, an engine duplicate, or a native event caused by this family's own write) |
| Q13 | resting | INPUT | `value !== accepted` | proposing | `proposal := {id: nextId + 1, reason: 'input', …}`, `late := null` | `request` | accepted |
| Q14 | composing | INPUT | | composing | none | none | ignored (composing) |
| Q15 | proposing | INPUT | | proposing | none | none | ignored (request in flight) |
| Q16 | resting | COMPOSITION_START | | composing | `pre := null` | none | accepted |
| Q17 | composing, proposing | COMPOSITION_START | | same | none | none | ignored |
| Q18 | composing | COMPOSITION_END | `value === accepted` | resting | `deferred := false` | `sync` when `deferred` | accepted |
| Q19 | composing, resting | COMPOSITION_END | `value !== accepted` | proposing | `proposal := {reason: 'composition', inputType: 'insertCompositionText', …}`, `late := null`, `deferred := false` | `request` | accepted (`forced` marks a composition resolved by blur) |
| Q20 | resting | COMPOSITION_END | `value === accepted` | resting | none | none | ignored (already resolved) |
| Q21 | proposing | REQUESTED | `id !== proposal.id` | proposing | none | none | ignored (stale) |
| Q22 | proposing | REQUESTED | controlled | resting | `late := accepted !== proposal.value && user-edit ? {value, selection} : null`; `proposal := null` | `sync {plan: reverted → pre; transformed → suffix distance; accepted → none}`; when `accepted === proposal.value` and a user edit: `arm`, `emptied`, `clearHighlight`; `fieldEdited` for `composition` and programmatic reasons | accepted |
| Q23 | proposing | REQUESTED | uncontrolled and `cancelled` | resting | `proposal := null` | `sync {plan: pre}` | accepted (refused; control reverted; no `arm`) |
| Q24 | proposing | REQUESTED | uncontrolled and not `cancelled` | resting | `accepted := proposal.value`; `proposal := null` | `sync` (a write for programmatic reasons), then for a user edit `arm`, `emptied`, `clearHighlight`; `fieldEdited` for `composition` and programmatic reasons | accepted |
| Q25 | resting | SET | `text === accepted`, or read-only for reasons `blur` and `commit` | resting | none | none | ignored (no change) |
| Q26 | resting | SET | otherwise | proposing | `proposal := {reason, value: text, pre: null}`, `late := null` | `request` | accepted (resolved by Q22 to Q24; programmatic reasons never `arm` or `emptied`) |
| Q27 | composing, proposing | SET | | same | none | none | ignored (a blur resolves the composition first) |
| Q28 | resting | FOLLOW | uncontrolled, `accepted` equalled the previously known label, `text` differs, input not focused | resting | `accepted := text` | `sync`, `fieldRefresh` | accepted (silent: no request, no `arm`) |
| Q29 | resting | FOLLOW | otherwise | resting | none | none | ignored |
| Q30 | resting | REFRESH | controlled | resting | none | `sync`, `fieldRefresh` | accepted (a script assignment is overwritten) |
| Q31 | resting | REFRESH | uncontrolled | resting | `accepted := dom` | `fieldRefresh` | accepted (a script assignment is adopted silently) |
| Q32 | composing, proposing | REFRESH | | same | none | `fieldRefresh` | accepted |
| Q33 | resting | RESET | `cancelled`, or `baseline === accepted` | resting | none | `fieldRefresh` | ignored |
| Q34 | resting | RESET | uncontrolled and `baseline !== accepted` | resting | `accepted := baseline` | `sync`, `fieldRefresh` | accepted (no notification) |
| Q35 | resting | RESET | controlled and `baseline !== accepted` | proposing | `proposal := {reason: 'reset', value: baseline, event}` | `request` | accepted (resolved by Q22) |
| Q36 | composing, proposing | RESET | | same | none | none | ignored |
| Q37 | resting, composing, proposing | DESTROY | | detached | none | `release` | accepted |
| Q38 | detached | any | | detached | none | none | ignored (the runtime counts late callbacks) |

Ordering and reentrancy (as text-field 6.1): a native `input` runs ComboBox's listener, which reads value, selection, `isComposing` and `inputType` and sends `INPUT`; the request is dispatched synchronously; host calls made inside the handler (`update`, `refresh`, `destroy`) enqueue behind the current step and are processed **before** `REQUESTED`; `sync` runs before `arm` so the popup never opens on an unaccepted string; `fieldEdited` and `fieldRefresh` run last.

### 7.3 Owner O: `combobox-popup`

O mirrors actual visibility, remembers the open trigger and strategy, and holds the **armed open intent**. It never writes visibility; it asks the popover (`show()` and `hide()` on the popover handle) and learns the outcome from the popover's observation callback and from one sample of `popup.matches(':popover-open')` taken immediately after each command, so that a vetoed command is noticed even though the platform fires no `toggle` (select 7.3).

States: `closed`, `opening`, `open`, `closing`, `detached`. Context: `trigger` (`input`, `focus`, `manual`, or null), `strategy` (`first`, `last`, null), `armed` (`input`, `focus`, or null), `showAll` (the open shows every item, 5.7), `size` (visible items), `focused`, `options` (disabled, readOnly, menuTrigger, allowsEmptyCollection), `entered` (focus target already chosen for this open).

Events: `START`, `OPTIONS`, `COLLECTION {size}`, `ARM {trigger}`, `DISARM`, `OPEN_INTENT {trigger: 'manual', strategy}`, `HIDE_INTENT {cause}`, `NATIVE_OPEN`, `NATIVE_CLOSE`, `SAMPLED {open}`, `FOCUS {focused}`, `QUERY_CHANGED`, `DESTROY`.

Effects: `projectFilter` (5.7, before showing), `popoverShow`, `popoverHide`, `sample`, `focusTarget`, `isolate` (start `hideOutside`), `release isolate`, `clearHighlight`, `announceCount`, `notifyOpen {open, trigger}`, `projectOpen` (input and trigger `aria-expanded`, `aria-controls`), `release`.

| # | State | Event | Guard | Next | Context | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| O1 | detached | START | | closed (or open if the popup is already visible) | options, `size`, `focused` | `projectOpen` | accepted |
| O2 | closed | ARM | enabled, not read-only, `menuTrigger` allows the trigger (`input`: `input` or `focus` modes; `focus`: `focus` mode), `focused`, and (`size > 0` or `allowsEmptyCollection`) | opening | `trigger`, `strategy := null`, `armed := null`, `showAll := trigger === 'focus'` | `projectFilter`, `popoverShow`, `sample` | accepted |
| O3 | closed | ARM | the same guards but `size = 0` and not `allowsEmptyCollection` | closed | `armed := trigger` | none | accepted (armed, CB-12) |
| O4 | closed, opening, open, closing | ARM | disabled, read-only, `menuTrigger` is `manual`, or not focused | same | none | none | rejected (`disabled`, `read-only`, `manual`, `not focused`) |
| O5 | opening, open, closing | ARM | | same | none | none | ignored (already open) |
| O6 | closed | COLLECTION | `armed` set, `focused`, `size > 0` | opening | as O2 with `trigger := armed` | `projectFilter`, `popoverShow`, `sample` | accepted (async items arrive) |
| O7 | closed | OPEN_INTENT | enabled, not read-only, and (`size > 0` or `allowsEmptyCollection`) | opening | `trigger := 'manual'`, `strategy`, `showAll := true`, `armed := null` | `projectFilter`, `popoverShow`, `sample` | accepted |
| O8 | closed | OPEN_INTENT | disabled, read-only, or empty without `allowsEmptyCollection` | closed | none | none | rejected (`disabled`, `read-only`, `empty collection`) |
| O9 | opening, open, closing | OPEN_INTENT | | same | none | none | ignored (already open) |
| O10 | opening | NATIVE_OPEN | | open | `entered := true` | `projectOpen`, `isolate`, `focusTarget`, `announceCount`, `notifyOpen {true, trigger}` | accepted (a request alone never establishes actual visibility) |
| O11 | opening | SAMPLED | `open: true` (an uncontrolled `showPopover()` is visible at once) | open | `entered := true` | `projectOpen`, `isolate`, `focusTarget`, `announceCount` | accepted (the later `NATIVE_OPEN` is O12: focus moves once per open) |
| O12 | open | NATIVE_OPEN | | open | none | `notifyOpen {true, trigger}` | accepted (the platform notification of an open already sampled) |
| O13 | opening | SAMPLED | `open: false` (vetoed, or the platform refused) | closed | `trigger := null`, `strategy := null` | `projectOpen` | accepted |
| O14 | open | HIDE_INTENT | | closing | `armed := null` | `popoverHide`, `sample` | accepted |
| O15 | closing | SAMPLED | `open: false` | closed | `entered := false`, `showAll := false`, `trigger := null` | `projectOpen`, `release isolate`, `clearHighlight` | accepted |
| O16 | closing | SAMPLED | `open: true` | open | none | none | accepted (a dismissal the popover vetoed) |
| O17 | opening, open, closing | NATIVE_CLOSE | | closed | as O15 | `projectOpen`, `release isolate`, `clearHighlight`, `notifyOpen {false}` | accepted (a managed dismissal, Escape, outside press, destroy never notifies) |
| O18 | closed | NATIVE_CLOSE | | closed | none | `notifyOpen {false}` | accepted (the notification of a close already sampled) |
| O19 | closed, opening, closing | HIDE_INTENT | | same | `armed := null` | none | ignored |
| O20 | open | COLLECTION | `size = 0`, not `allowsEmptyCollection`, not `showAll` | closing | `armed := focused and menuTrigger is not 'manual' ? 'input' : null` | `popoverHide`, `sample` | accepted (source `closedDueToEmpty`) |
| O21 | open | COLLECTION | otherwise | open | `size` | `announceCount` when `size` changed | accepted (an open popup does not close when the collection empties with `allowsEmptyCollection`; the listbox shows its `empty` part) |
| O22 | closed, opening, closing | COLLECTION | `armed` not set or not focused | same | `size` | none | accepted |
| O23 | any except detached | QUERY_CHANGED | | same | `showAll := false` | `projectFilter` when open | accepted |
| O24 | any except detached | DISARM | | same | `armed := null` | none | accepted (Escape, Tab, blur, a pick, disabled) |
| O25 | any except detached | FOCUS | `focused: false` | same | `focused := false`, `armed := null` | none | accepted |
| O26 | any except detached | FOCUS | `focused: true` | same | `focused := true` | none | accepted |
| O27 | any except detached | OPTIONS | `disabled` or `readOnly` became true | closing if open | `armed := null` | `popoverHide`, `sample` when open | accepted |
| O28 | any except detached | OPTIONS | otherwise | same | `options` | none | accepted |
| O29 | any except detached | DESTROY | | detached | none | `release isolate`, `release` | accepted (the popover is destroyed by ComboBox, which closes it silently) |
| O30 | detached | any | | detached | none | none | ignored (late callback counted) |

**`focusTarget` (the highlight on an observed open).** Computed from the committed value and the collection model: the first key of the committed value (value order) that has an item and is enabled wins whatever the strategy; else for strategy `first` the first enabled item and for `last` the last enabled item; with strategy null and no selected key there is no highlight. The result is `listbox.highlight(key)`; with no target the highlight stays cleared. Opening by typing has no strategy and the query change has just cleared the highlight, so nothing is highlighted (source: no auto-highlight while typing).

**Clearing the highlight.** The highlight is cleared (`listbox.highlight(null)`) by an accepted user edit of the query (Q22 to Q24), by ArrowLeft and ArrowRight, on close, on `disabled` or `readOnly`, and when the highlighted item is removed, hidden or disabled (listbox recovery rule, which also removes `aria-activedescendant` in the same reconcile).

### 7.4 Owner I: `combobox-interaction`

I decides when a blur commits. It observes native focus and the pointer hold; it never moves focus except `refocusInput` after a hold that lost it.

States: `blurred`, `focused`, `held` (a pointer press inside the popup, on the trigger or on a `remove` control while the input was focused), `detached`. Context: `atFocus` (`{query, value}` when focus entered, for `field.commit()`), `blurredDuringHold`, `picked`, `generation` (incremented at each hold; a document `pointerup` listener of an older hold is ignored).

Events: `FOCUS_IN`, `FOCUS_OUT {related: 'inside' | 'outside' | 'none'}`, `HOLD_START`, `HOLD_END`, `PICKED`, `OPTIONS`, `DESTROY`.

Effects: `snapshotAtFocus`, `armFocus` (O `ARM {trigger: 'focus'}`), `blurRule` (evaluate `commitDecision`; send Q `SET` or V `CUSTOM`; O `DISARM` and `HIDE_INTENT {cause: 'blur'}`; `clearHighlight`; `field.commit()` when `atFocus` differs from the current state), `refocusInput`, `release`.

| # | State | Event | Guard | Next | Context | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| I1 | blurred | FOCUS_IN | | focused | `atFocus` snapshot | `snapshotAtFocus`, `armFocus` when `menuTrigger` is `focus`, enabled and not read-only | accepted |
| I2 | focused, held | FOCUS_IN | | same | `blurredDuringHold := false` | none | ignored (already focused) |
| I3 | focused | FOCUS_OUT | `related` is `inside` (the trigger, a `remove` control, the popup) | focused | none | none | ignored (source: blur into the button or popover is not a blur) |
| I4 | focused | FOCUS_OUT | `related` is `outside` or `none` | blurred | none | `blurRule` | accepted |
| I5 | focused | HOLD_START | | held | `++generation`, `picked := false`, `blurredDuringHold := false` | none | accepted |
| I6 | held | FOCUS_OUT | | held | `blurredDuringHold := true` | none | accepted (the blur commit is deferred) |
| I7 | held | PICKED | | held | `picked := true` | none | accepted |
| I8 | held | HOLD_END | `blurredDuringHold` and not `picked` and the input is not focused | blurred | none | `blurRule` | accepted |
| I9 | held | HOLD_END | `picked`, or the input is focused again | focused | none | `refocusInput` when the input is not focused | accepted (no blur commit) |
| I10 | held | HOLD_END | otherwise | focused | none | none | accepted |
| I11 | blurred | HOLD_START, HOLD_END, PICKED | | blurred | none | none | ignored |
| I12 | any except detached | OPTIONS | `disabled` became true | blurred | none | none | accepted (the platform blurs a disabled control; no commit) |
| I13 | any except detached | DESTROY | | detached | none | `release` | accepted |
| I14 | detached | any | | detached | none | none | ignored |

### 7.5 Owner H: `combobox-view` (host mode only, P-4)

States `idle`, `awaiting`, `detached`. Context: `revision` (monotonic, starts at 1 after the first issue), `acked`. Events: `RENDER {reason}` (the displayed selection changed: V commit, collection change, options, attach, refresh), `ACK {revision}` (`refresh({viewRevision})`), `DESTROY`. Effects: `emitView` (dispatch `ui-view-change` or call `onViewChange`; set `hidden` on the value part until acknowledged), `reveal` (remove the part's `hidden` if ComboBox wrote it). Rows H1 to H8 are those of select 7.4 with the descriptor of 2.3.

| # | State | Event | Guard | Next | Context | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H1 | detached | START | host mode | idle | `revision = 0` | `RENDER {attach}` | accepted |
| H2 | idle, awaiting | RENDER | the descriptor differs from the last issued | awaiting | `++revision` | `emitView` | accepted |
| H3 | idle, awaiting | RENDER | identical descriptor | same | none | none | ignored |
| H4 | awaiting | ACK | `revision >= pending` | idle | `acked = revision` | `reveal` | accepted |
| H5 | awaiting | ACK | an obsolete revision | awaiting | none | none | ignored (obsolete acknowledgement) |
| H6 | idle | ACK | any | idle | none | none | ignored |
| H7 | awaiting, idle | refresh without argument | | same | none | none | ignored (does not acknowledge) |
| H8 | any except detached | DESTROY | | detached | none | none | accepted |

### 7.6 Lifecycle: attach, update, refresh, disconnect, destroy

| Step | What happens |
| --- | --- |
| **Initial attach** (`attachCombobox` or the element's `attachController`) | (1) validate the options (`TypeError`); (2) `lifetime(root, 'combobox')`; (3) discover the required parts with `part()`, validate their nesting and types (2.7), generate missing `popup`, `listbox` and `value` ids with `generateId`; (4) create owners V, Q, O, I (and H in host mode) in `detached`; (5) `attachListBox(listbox, listOptions)` with `virtualFocus: {owner: input}`: from here the listbox is a nested root, so the optional ComboBox parts are found without the items' same-named parts; a failure destroys the lifetime and rethrows; (6) discover `label`, `group`, `trigger`, `value`, `description`, `error`, `status`; (7) write the input's owned attributes; register ComboBox's own listeners (input `beforeinput`, `input`, `compositionstart`, `compositionend`, `keydown`, `focusin`, `focusout`; trigger press; the `value` part's `pointerdown` and `click`; popup `pointerdown`; document `pointerup` and `pointercancel` while held; label `click`; `observeFormReset`) **before** `attachField` so the order is ComboBox first, field second; (8) build the hidden inputs (2.5); (9) `attachPopover(root, popoverOptions)` with callbacks into O; (10) `attachField(root, fieldOptions)`; (11) write `data-ui-root="combobox"` again through `life.attr` (three lifetimes write the attribute; conditional restore then works in any destroy order); (12) `observeFormValidation` for the effective behaviour; (13) send `START` to V, Q, O, I (and H); (14) `autoFocus`. No value request, query request or open notification is raised. Controlled: the accepted value and query are written to the hidden inputs, the control and the listbox before the field's first observation. |
| **`update(options)`** | Validate (throws, state unchanged, D-038). Apply in this order: V (`OPTIONS`), Q (`OPTIONS`), `listbox.update(listOptions)`, hidden inputs, `popover.update(popoverOptions)`, `field.update(fieldOptions)`, O (`OPTIONS`), **then** rescan the collection, apply the filter projection if open, and send `COLLECTION` (6.2). Omitted options revert to defaults. A switch of control mode throws. |
| **`refresh()`** | `listbox.refresh()`, rescan, `COLLECTION` to V and O, filter projection when open, label memory, hidden inputs rebuilt if changed, `field.refresh()`, Q `REFRESH`, display text, H `RENDER`. Required-part replacement is detected by the element (`structure()` changes) and reattaches. No argument acknowledges nothing; `{viewRevision}` sends `ACK`. |
| **Element: property before upgrade, late parts** | The base recovers `options` assigned before upgrade, waits for the required parts (`data-ui-ready="false"` meanwhile), and attaches. `observedSubtreeAttributes` (3.2) triggers `refresh()`. |
| **Disconnect** | The element's `preserve()` returns `{restoredValue, restoredInputValue}` for the uncontrolled channels (not for a controlled one); the controller is destroyed; an open popup closes silently with no event; pending requests, the armed intent, holds, the highlight and view revisions are discarded. Reconnect attaches fresh with the restored values. |
| **Destroy** | Idempotent. Stop owners (`life.defer`), `field.destroy()`, `popover.destroy()` (closes silently; restore rules do not run), `listbox.destroy()`, release listeners, the `hideOutside` isolation and the pending announcement frame, remove the hidden inputs, `life.destroy()` (conditional restore of every attribute and style, removal of generated ids and of ComboBox's `hidden` writes). A stale callback (a popover toggle task, a field view acknowledgement, a listbox callback, a document `pointerup`) reaches a stopped owner, is counted and dropped; the handle's commands then do nothing and cannot mutate a replacement attachment on the same root. |

### 7.7 Resources

| Resource | Owner | Lifetime |
| --- | --- | --- |
| input `beforeinput`, `input`, `compositionstart`, `compositionend`, `keydown`, `focusin`, `focusout`; label `click`; `value` part `pointerdown`, `click`; popup `pointerdown` | `life.listen` | attach to destroy |
| trigger press handle | `attachPress(trigger, life, ...)` | attach to destroy |
| document `pointerup` and `pointercancel` during a hold | child scope of the lifetime, one per hold generation | hold start to hold end or destroy |
| `observeFormReset` listener and its task; `observeFormValidation` subscription | child scope of the lifetime, re-bound when the input's form changes | attach to destroy |
| `hideOutside` isolation | `hideOutside(life, keep)` | popup open to close or destroy |
| announcement frame (repeated identical message) | `createAnnouncer(life, ...)` | one animation frame, or destroy |
| owners V, Q, O, I, H | `createOwner`, stopped by `life.defer` | attach to destroy |
| dependency attachments (listbox, popover, field) | each its own lifetime, destroyed from ComboBox's destroy | attach to destroy |
| `autoFocus` and any deferred focus | `life.frame` or `life.task` | cancelled on destroy |

ComboBox starts no asynchronous work of its own and no timer: there is no promise and no host operation, so operation identity is the request `serial` of V, the proposal `id` of Q, the hold `generation` of I and the revisions of H. Host loading (`loading`, `stale`, `result`) is projected, never observed.

## 8. Public projections and style ownership

### 8.1 Projections

Read-only outputs derived from accepted state and native observations. None is a command or a substitute for native or ARIA semantics. ComboBox adds **no extension attribute** to `STATE_EXTENSIONS`; `data-ui-trigger="combobox"` is the popover's existing one.

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root (element) | `data-ui-ready` `true` or `false` | attached, or waiting or failed | element lifecycle | none |
| Root | `data-ui-state` token `open` | the popup is actually visible | native `:popover-open`, through the popover | input and trigger `aria-expanded` |
| Root | token `disabled` | the `disabled` option, or disabled by a fieldset | option; native `:disabled` of the input | input `disabled` |
| Root | token `readonly` | the `readOnly` option | field owner | input `readonly` |
| Root | token `invalid` | the displayed validation result is invalid | field owner | input `aria-invalid` |
| Root | token `empty` | no committed key and the accepted query is `''` (a selected key without an item is **not** empty) | committed state | none |
| Root | tokens `dirty`, `touched` | the committed value or query differs from the baseline; the user edited and left | field owner | none |
| Root | token `stale` | the host says the displayed options belong to a previous query | the `stale` option | none |
| Root | `data-ui-activity` `loading` or `idle` | the host's `loading` option | option | the listbox's `load-more` part has its own |
| Root | `data-ui-result` `none`, `success`, `error`, `cancelled` | the host's `result` option | option | none |
| `value` part | `data-ui-state="empty"` | the value placeholder is displayed (no selected key has a known label) | collection, label memory and committed value | none |
| Popup | `data-ui-trigger="combobox"`, `data-ui-placement`, `data-ui-transition` | popover projections | popover | none |
| Input | `aria-expanded`, `aria-controls` (open only), `aria-activedescendant` | popup relationship and virtual focus | O, listbox | native |
| Trigger | `aria-expanded`, `aria-controls` (open only), `aria-haspopup="listbox"` | popup relationship | O | native |
| Item | `aria-selected`, tokens `selected`, `highlighted`, `disabled`, `data-ui-focus-visible` | the listbox family's | listbox | native |
| Listbox | `data-ui-state="empty"`, `data-ui-layout` | the listbox family's | listbox | none |

Required is semantic only (native `required` or `aria-required`; no token). Hover, focus and focus-visible are the browser's (`:hover`, `:focus-within`, `:has(:focus-visible)`). The legacy `data-highlighted` item attribute and `aria-busy` on the popup are not written any more (11.5).

### 8.2 Style ownership

Only functional geometry, only while the stated condition holds, written through `life.style` with longhand properties and restored conditionally (a later host write is kept). No colour, font, border or decorative property. ComboBox writes **no style of its own** (no hidden-element styling: hidden inputs need none).

| Element | Properties | When | Owner |
| --- | --- | --- | --- |
| `[data-ui-part="popup"]` | `position`, `top`, `right`, `bottom`, `left`, `margin-top`, `margin-right`, `margin-bottom`, `margin-left`, `max-width`, `max-height`, `overflow-x`, `overflow-y`, `position-area`, `--ui-trigger-width`, `--ui-trigger-anchor-point` | popup open | popover (`POSITION_STYLE_PROPERTIES` plus the two custom properties) |

The spec's `styleOwnership` lists exactly these selector and property pairs. The popup is anchored to the group (else the input), so `--ui-trigger-width` is the group's width (source: menu width matches input plus button).

## 9. Acceptance matrix

### 9.1 Conventions

- One file, `tests/browser/combobox.spec.js`, plain JavaScript, `componentFile` with `entry: '/build/elements/combobox.js'`, `tags: ['ui-combobox']`, `controlledClock: true`, `verifyReleased: expectReleased`, the style ownership of 8.2. The behaviour module `/build/behaviours/combobox.js` is imported once in the page for the direct-attachment cases. `suite.consumeBrowserErrors(pattern)` is async. A refused `update()` keeps the previous snapshot and throws to the `.options` setter (D-038).
- Every title starts with the requirement ID. Browser projects: Chromium, Firefox and WebKit for every row unless it says otherwise. A row marked **[sim]** uses simulated input and its title says so; a row marked **[gap]** is a named evidence gap (11.3) with no passing case.
- Input is real: `page.keyboard`, `pointerPress`/`pointerPressAt` from `support/input.js` (D-047), `touchscreen` taps (a touch-enabled context option on the file page, labelled `(touch)`), `form.requestSubmit()`, a real submit-button click and a real reset-button click. Keyboard input is preferred where the requirement is not about the pointer (D-039, D-043). No `waitForTimeout`, `force`, `skip`, `fixme`, `only`, serial mode; timers through `suite.advance`. "Opening" is read from `:popover-open` and `ui-open-change`, which the platform delivers one task after the command: assertions wait with web-first assertions.
- Fixtures (each case mounts its own complete fixture inside a `<form id="f">` that also holds `<input id="before">`, `<input id="after">`, a submit button and a reset button; structured options are set in the mount's initialise step):
  - **S** single, key mode: `<ui-combobox name="country">` per 2.1 with the label "Country", the group with input and trigger button, a description, an error part, a `value` part, items `ca` Canada, `us` United States (`data-ui-text="United States"`), `mx` Mexico, `br` Brazil, the listbox `status` and the combobox `status`.
  - **M** = S with `selection-mode="multiple"`. **T** = S with `allows-custom-value`. **X** = S with `form-value="text"`.
  - **D** sections and disabled: sections `north` (`ca`, `us`) and `south` (`br` with `data-ui-disabled`, `mx`) with headers.
  - **K** keys that differ from labels and look alike: `1` One, `01` Zero one, `1.0` One point zero, `a b&c` Odd.
  - **F** filter: `ca` Canada, `cl` Chile, `cu` Cuba, `ec` Équateur, `sv` El Salvador, with `filter="contains"`.
  - **E** no items and an `empty` part. **L** a `load-more` part. **H** `value` part with `data-ui-content="host"` and `remove` controls rendered by the host. **N** no `trigger` and no `group`. **V** a native `<input list>` with a `<datalist>`.
- "Open" means the popup has `:popover-open`, and "pick" a real press or key on an item. Counts are counts of listener calls on the root. "The usual events" means the `ui-value-request`, `ui-value-change`, `ui-input-request` and `ui-open-change` logs of the fixture.

### 9.2 Matrix

#### COMBOBOX-001 initial values, defaults and reset

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-001 | Brief 001 | **S**, no value | input text `''`; root token `empty`; the `value` part is `empty`; no item `aria-selected="true"`; `FormData` has exactly one `country=`; exactly one generated hidden input with value `''`; no event at attach | COMBOBOX-001 single with no value submits one empty entry |
| COMBOBOX-001 | Brief 001 | **S** with `default-value="us"` | input text "United States"; only `us` has `aria-selected="true"`; `FormData` `country=us`; the input has no `name`; no request and no change | COMBOBOX-001 single default value from the attribute |
| COMBOBOX-001 | Source defaults; 3.2 | **S** with `default-value="ca"`; `.options = {defaultValue: 'mx'}`; then `{defaultValue: null}` | options beat the attribute (Mexico); `null` is an explicit empty default (empty text) | COMBOBOX-001 options beat the default-value attribute and null is empty |
| COMBOBOX-001 | Brief 001 | **M**, no value | `FormData` one `country=`; input text `''`; value part placeholder shown; popup open shows nothing selected | COMBOBOX-001 multiple with no value submits one empty entry |
| COMBOBOX-001 | Brief 001 | **M** with `defaultValue: ['us', 'ca']` | input text `''`; both items `aria-selected`; the committed order is the supplied order, so the value part reads "United States and Canada" and `FormData` has `country=us` then `country=ca`; no events | COMBOBOX-001 multiple default values keep their supplied order |
| COMBOBOX-001 | 5.2 | parameterised: single `defaultValue: ['us','ca']` shows United States; multiple `defaultValue: 'us'` gives `['us']`; multiple `null` gives empty; multiple `['ca','ca','us']` gives two entries | each normalised as 5.2 | COMBOBOX-001 value normalisation in both modes |
| COMBOBOX-001 | Brief 001; K | **K**: `defaultValue: '01'`; then `'1'`; then `['1','01','1.0']` | exactly one item selected each time (never `1` for `01`); three distinct keys; `FormData` submits each key exactly; numbers `1` supplied as a number is the key `'1'` (SD-8) | COMBOBOX-001 look-alike numeric and string keys stay distinct |
| COMBOBOX-001 | 3.1 validation | `.options = {value: {}}`, `{defaultValue: ['a', {}]}`, `{value: ''}`, `{value: NaN}`, `{selectionMode: 'none'}`, `{inputValue: 3}`, `{menuTrigger: 'hover'}` | each assignment throws `TypeError` from the setter; the previous snapshot stays in force (text, `FormData` unchanged) | COMBOBOX-001 invalid values are rejected and leave state unchanged |
| COMBOBOX-001 | Brief 001; K13 | **S** default `us`; pick `mx` (text now "Mexico"); click the reset button | value back to `us` and text "United States"; one `ui-value-change {value:'us', reason:'reset'}`; hidden input and display agree; no value request; no query notification | COMBOBOX-001 reset restores the single default value and its label |
| COMBOBOX-001 | Brief 001; K13 | **S** with `default-input-value="Can"`; type to change; reset | text returns to "Can"; value unchanged | COMBOBOX-001 reset restores the default query |
| COMBOBOX-001 | Brief 001; K13 | **M** default `['ca']`; pick `us`; reset; reset again | value `['ca']`; one entry; one change with reason `reset`; the second reset emits nothing | COMBOBOX-001 reset restores the multiple default and emits once |
| COMBOBOX-001 | 5.6 | **S** with no default, pick `br`, reset | back to empty (the initial value), text `''`, `FormData` `country=` | COMBOBOX-001 reset without a default returns to the initial value |
| COMBOBOX-001 | Source `useFormReset` | a `reset` listener calls `preventDefault()`, then reset click | nothing changes; no event | COMBOBOX-001 a cancelled reset changes nothing |

#### COMBOBOX-002 independent query and value ownership

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-002 | Brief 002; 5.3 | value uncontrolled, query uncontrolled (**S**): pick `us`; then pick again with the value request cancelled | accepted: value `us`, text "United States", one change; cancelled: value, text and popup unchanged, no query request | COMBOBOX-002 uncontrolled value and query accept and refuse |
| COMBOBOX-002 | Brief 002; 5.3 | value controlled `value: 'ca'`, query uncontrolled: pick `us`, the host assigns `value: 'us'` in the listener; then pick `mx` and the host ignores | accepted: committed `us` at once, text "United States" (the uncontrolled query request was not cancelled), **no** change event; refused: value `us`, text unchanged, popup stays open; no optimistic selection at any moment | COMBOBOX-002 controlled value with uncontrolled query |
| COMBOBOX-002 | Brief 002; 5.3 | value uncontrolled, query controlled `inputValue: ''`: pick `us`; the host accepts the `select` query request; repeat with the host ignoring it | accepted: value `us`, text "United States"; ignored: value `us` (committed), text reverts to `''` when the handler returns, then the blur rule asks for the label | COMBOBOX-002 uncontrolled value with controlled query |
| COMBOBOX-002 | Brief 002; SD-6 | both controlled: pick `us`; the host answers both; then answers only the value; then only the query | one value request and one `select` query request each time (SD-6); answered both: `us` and "United States"; value only: value `us`, text unchanged until the blur request; query only: text "United States", value unchanged until blur reverts it | COMBOBOX-002 both channels controlled accept each independently |
| COMBOBOX-002 | Brief 002; audit | an accepted query with a refused selection: **S** controlled value, the host accepts the `select` query request and refuses the value | text shows the label, value unchanged; a later blur raises one `ui-input-request` reason `blur` back to the committed label; `FormData` never carried the label | COMBOBOX-002 accepted query with refused selection reverts at blur |
| COMBOBOX-002 | 5.3 item 2 | controlled value; pick `us`; the host accepts only after `suite.advance(2000)` | commits at acceptance; before it nothing changed; no timeout took ownership | COMBOBOX-002 late acceptance commits and no timeout transfers ownership |
| COMBOBOX-002 | 5.3 item 2 | controlled value; pick `us`, the host answers `mx` | `mx` adopted silently; pending cleared; one request, no change event | COMBOBOX-002 a different host value is adopted without a change event |
| COMBOBOX-002 | 5.3 item 4 | the host assigns synchronously inside the request listener | one commit, display updated once, `FormData` updated, one request | COMBOBOX-002 a synchronous acceptance commits once |
| COMBOBOX-002 | Brief 002 | controlled `value: null`; pick `us` and accept; then host sets `null` | controlled empty works; `null` returns to empty text and the placeholder | COMBOBOX-002 null is a controlled empty value |
| COMBOBOX-002 | Shared rules 7 | `update({value: 'ca'})` on an uncontrolled combobox; `update({inputValue: undefined})` on a controlled one; `update({value: undefined})` on a controlled one | each throws `TypeError`; state and listeners unchanged | COMBOBOX-002 switching control mode of either channel is rejected |
| COMBOBOX-002 | Shared rules 7 | controlled query: type `a`; the host does nothing; then types `b` and the host accepts | the control reverts to the accepted string with the caret where it was; accepted: no write, request reason `input` | COMBOBOX-002 controlled query refusal reverts and acceptance writes nothing |
| COMBOBOX-002 | text-field TF-02 | controlled query, the host accepts a transform (uppercase) | the control shows the transform, caret keeps its distance from the end | COMBOBOX-002 a transformed controlled query keeps the caret distance |
| COMBOBOX-002 | 5.3 | `update()` with a changed `inputValue` and with a changed `value` while idle | text and value follow; zero requests, zero changes, zero `ui-open-change`; the popup does not open | COMBOBOX-002 update never emits and never opens |

#### COMBOBOX-003 menu trigger modes

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-003 | Brief 003; 5.3 | **S** `menu-trigger="input"` (default): focus the input by `focus()`; click it; type `c` | focus and click do not open; typing opens with `ui-open-change {open: true, trigger: 'input'}` once | COMBOBOX-003 input mode opens on typing only |
| COMBOBOX-003 | Brief 003 | **S** `menu-trigger="input"`: ArrowDown; Escape; ArrowUp; then press the trigger button; then `show()` | each opens with `trigger: 'manual'`; ArrowDown highlights `ca` (first), ArrowUp highlights `br` (last); the button and `show()` highlight nothing | COMBOBOX-003 manual actions open in input mode |
| COMBOBOX-003 | Brief 003 | **S** `menu-trigger="focus"`: Tab into the input from `#before` | opens with `trigger: 'focus'` once; clicking the input again while open changes nothing | COMBOBOX-003 focus mode opens on focus |
| COMBOBOX-003 | Brief 003 | **S** `menu-trigger="focus"`: Escape, then type | typing also opens (`trigger: 'input'`) | COMBOBOX-003 focus mode also opens on typing |
| COMBOBOX-003 | Brief 003 | **S** `menu-trigger="manual"`: focus; type `c`; ArrowDown | focus and typing never open; ArrowDown opens (`manual`) | COMBOBOX-003 manual mode opens only on explicit actions |
| COMBOBOX-003 | Brief 003 | the `menu-trigger` attribute changed after attach; `update` with an omitted `menuTrigger` | takes effect at once; omitted reverts to `input` | COMBOBOX-003 menu trigger changes follow the options |
| COMBOBOX-003 | Shared rules 8; CB-02 | **S**, every mode; listen on the root and the document | no `ui-open-request` is ever dispatched; `ui-open-change` details carry only `open` and, on open, `trigger`; `.options = {open: true}` neither opens the popup nor throws | COMBOBOX-003 open notifications are not a controlled-open API |
| COMBOBOX-003 | Brief 003 | **S** `disabled`, then `readonly`: type, ArrowDown, press the button, `show()` | nothing opens in either; no event | COMBOBOX-003 disabled and read-only never open |
| COMBOBOX-003 | 5.3 | a pick closes and a later typed edit reopens; the host-driven `update({inputValue: 'x'})` while focused | the edit reopens (`trigger: 'input'`); the host-driven change does not open | COMBOBOX-003 only user edits arm the input trigger |

#### COMBOBOX-004 composition, dead keys, repeated keys, editing shortcuts, Enter

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-004 | Brief 004; text-field F-7 | **S**: real composition (Chromium CDP `Input.imeSetComposition` then `insertText`) | during the composition no request and the popup stays closed; on resolution exactly one `ui-input-request {reason: 'composition'}`, then the popup opens; `composing` is true in between | COMBOBOX-004 a composition resolves to one request then opens |
| COMBOBOX-004 | Brief 004; F-7 | **S**: `keyboard.insertText` (Firefox composes natively; WebKit inserts plainly) | Firefox: one `composition` request whichever of `compositionend` and `input` comes first; WebKit: one plain `input` request; each engine's order recorded in a comment | COMBOBOX-004 insertText in each engine gives one request |
| COMBOBOX-004 | Brief 004 | **S** `(sim-ime)`: dispatch `compositionstart`, an `input` with `isComposing`, a `keydown` with `key: 'Process'` and `keyCode: 229`, then `compositionend` with the control holding `é` | no handler acts on the keydown (not prevented, no highlight move); one request at the end; order variant with a trailing non-composing `input` gives still one | COMBOBOX-004 composing keys are ignored and the end resolves once (sim-ime) |
| COMBOBOX-004 | Brief 004 | **S**: a `keydown` with `key: 'Dead'` (sim) then `keyboard.insertText('é')` | the dead key is not handled and raises nothing; the insertion raises one request | COMBOBOX-004 dead keys are not typed characters (sim-dead-key) |
| COMBOBOX-004 | Brief 004 | **S**: hold ArrowDown (`keyboard.down` repeat) with the popup closed then open | exactly one open; each repeat moves the highlight one enabled item (no wrap), repeats are not prevented while closed; after the end the highlight stays at the last | COMBOBOX-004 repeated arrow keys open once and then move |
| COMBOBOX-004 | Brief 004 | **S**: hold a letter (`keyboard.down('a')` repeating) | one `ui-input-request` per inserted character; the popup opens once | COMBOBOX-004 repeated characters give one request each |
| COMBOBOX-004 | Brief 004; 6.3 | **S** typed `abc`: Mod+A, Home, End, Shift+Home, Backspace, Delete, Mod+Z, Mod+C, Mod+V | none of the keydowns is default-prevented by the combobox; the caret and selection move natively; edits raise requests; undo restores the string through an `input` event and a request | COMBOBOX-004 editing shortcuts and Home and End stay native |
| COMBOBOX-004 | Brief 004; CB-06 | **S** in the form, popup closed, text equals the label: Enter | not prevented; the form submits once (`submit` listener count 1) | COMBOBOX-004 Enter with a closed popup submits the form |
| COMBOBOX-004 | Brief 004; CB-06 | **S** popup open, nothing highlighted, typed `zz`: Enter | not prevented; the query reverts (`ui-input-request {reason: 'commit'}`); the popup closes; the form submits once (SD-1) | COMBOBOX-004 Enter without an active option closes, reverts and submits |
| COMBOBOX-004 | Brief 004 | **S** popup open, `ArrowDown`, Enter | prevented; no submission; one pick | COMBOBOX-004 Enter on an active option is consumed |
| COMBOBOX-004 | Brief 004; CB-06 | **T** typed `Atlantis`: Enter, then Enter again | the first is prevented and commits the custom value (no submission); the second does not change anything, is not prevented and submits `country=Atlantis` | COMBOBOX-004 Enter consumes only the custom commit |
| COMBOBOX-004 | Brief 004 | **S** during an IME composition: Enter (sim-ime) | ignored, no commit, no submission | COMBOBOX-004 Enter during composition is ignored (sim-ime) |
| COMBOBOX-004 | 6.3 | Alt+ArrowDown, Ctrl+ArrowUp, Meta+Enter | not handled, not prevented | COMBOBOX-004 modified keys are not handled |

#### COMBOBOX-005 selection by keyboard, mouse and touch

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-005 | Brief 005 | **S**: type `u`, ArrowDown, Enter | order: `ui-value-request {value:'us', reason:'keyboard', label:'United States'}`, `ui-value-change`, `ui-input-request {value:'United States', reason:'select'}`, then `ui-open-change {open:false}`; exactly one of each; focus in the input | COMBOBOX-005 keyboard pick emits one value request and one query request |
| COMBOBOX-005 | Brief 005 | **S**: ArrowDown, then a real mouse press and release on `mx` | one value request reason `pointer`, one query request, closes; the input never fired `blur` (listener count 0); the pick happens on release (press alone selects nothing) | COMBOBOX-005 mouse pick on release keeps focus in the input |
| COMBOBOX-005 | Brief 005 | **S**: `touchscreen.tap` the input, type `m`, tap `mx` | one request reason `touch`; one query request; **[sim]** emulated touch, title says `(touch)`; if the file context cannot be touch-enabled this row becomes gap G-4 | COMBOBOX-005 touch tap picks once (touch) |
| COMBOBOX-005 | Brief 005 | **M**: ArrowDown, Enter on `ca`, ArrowDown, Enter on `us`, Enter on `ca` | popup stays open throughout; requests `['ca']`, `['ca','us']`, `['us']` in collection order; after each pick the query request `{value:'', reason:'select'}` only when the text was not already `''`; highlight stays | COMBOBOX-005 multiple toggles and stays open |
| COMBOBOX-005 | Brief 005; 5.3 item 6 | **S** with `us` selected: open, pick `us` again (by Enter, then by mouse) | zero value requests, zero changes; one query request only when the text differed; the popup closes both times | COMBOBOX-005 re-picking the selected item closes without a value request |
| COMBOBOX-005 | Brief 005 | **S** with the value request cancelled; **S** controlled and refusing | the popup stays open, the value and text are unchanged, no query request (cancelled) or the controlled query request (refused) | COMBOBOX-005 a refused pick keeps the popup open |
| COMBOBOX-005 | Brief 005 | the full gesture sequence open, navigate, pick, reopen, re-pick, remove | request counts equal gesture counts; no duplicated native and synthetic paths | COMBOBOX-005 each eligible gesture raises one request |
| COMBOBOX-005 | 5.3 | **S**: type the exact label `Canada`, then blur | typing the exact label of an item selects nothing (the text is not a pick); the blur reverts to the committed label | COMBOBOX-005 typing a label does not select |
| COMBOBOX-005 | SD-14 | **M** Mod+A in the input; Mod+A with the highlight on an option | native text selection; no `'all'` request, no value request | COMBOBOX-005 select-all is native text selection |

#### COMBOBOX-006 pointer-down, blur, acceptance and dismissal in both orders

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-006 | Brief 006; 7.4 | **S** open: real `mouse.down` on `us`; `input.blur()` in the page; `mouse.up` on `us` | order A (pointer then blur): the blur is deferred; the pick commits on release; the input is refocused; no `blur` revert request; value `us` | COMBOBOX-006 a blur during a press is deferred and the pick wins |
| COMBOBOX-006 | Brief 006 | **S** typed `x`, open: `mouse.down` on `us`, `input.blur()`, move the pointer off the popup, `mouse.up` | no pick; the hold ends: one blur revert request, popup closed, text back to the committed label | COMBOBOX-006 a blur during a press without a pick commits at release |
| COMBOBOX-006 | Brief 006 | **S** open: `input.blur()` first, then `mouse.down` and `mouse.up` on `us` | order B (blur then pointer): the blur rule has run (popup closed, text reverted) so the press finds a closed popup and does nothing | COMBOBOX-006 blur before the press closes the popup first |
| COMBOBOX-006 | Brief 006 | **S** controlled value, the host refuses: press and release `us` | text and value unchanged; popup open; focus in the input; a later Tab reverts and closes | COMBOBOX-006 refusal after a pointer pick leaves the popup open |
| COMBOBOX-006 | Brief 006 | controlled value, host accepts after `suite.advance(500)` while the pointer is long released | the acceptance closes the popup and the text follows the label even though the gesture ended | COMBOBOX-006 late acceptance after the pointer closes the popup |
| COMBOBOX-006 | Brief 006 | **S** open: `pointercancel` during a hold (CDP or dispatch **[sim]**) | the hold ends; the blur rule runs only if the input lost focus; the document listeners are released | COMBOBOX-006 pointer cancel ends the hold (sim-cancel) |
| COMBOBOX-006 | Brief 006; 6.4 | **S** open: press on the trigger | closes; focus stays in the input; one `ui-open-change`; press the trigger again opens with `trigger: 'manual'` | COMBOBOX-006 the trigger button toggles without taking focus |
| COMBOBOX-006 | 6.4 | **S** open: press inside the input and on the group | the popup stays open (managed dismissal predicate) | COMBOBOX-006 presses in the input and the group do not dismiss |
| COMBOBOX-006 | Brief 006 | **S** open: real press on `body` content with no focusable target | the popup closes once; the input blurred; one blur revert request when the text differed; focus is not restored | COMBOBOX-006 an outside press on a non-focusable area closes and blurs |
| COMBOBOX-006 | Brief 006 | **S** open: press on `#after` | the popup closes; `#after` keeps focus | COMBOBOX-006 an outside press on another control keeps that focus |
| COMBOBOX-006 | Brief 006 | **S** during a composition: blur by `#after.focus()` | the composition resolves first (one `composition` request) then the blur rule runs | COMBOBOX-006 blur during composition resolves it first (sim-ime) |
| COMBOBOX-006 | 6.3 | **S** with the pointer pressed on a disabled item | nothing changes; the popup stays open | COMBOBOX-006 a press on a disabled item does nothing |

#### COMBOBOX-007 custom values and form value

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-007 | Brief 007; 5.5 | **S** key mode: pick `us`; submit | `FormData` `country=us`; the visible text "United States" is **not** submitted; the input has no `name` | COMBOBOX-007 key mode submits the key not the label |
| COMBOBOX-007 | Brief 007 | **X** (`form-value="text"`): pick `us`; submit | `FormData` `country=United States`; no hidden input exists; the input carries `name` | COMBOBOX-007 text mode submits the label |
| COMBOBOX-007 | Brief 007 | **X**: type `Atl` without picking; blur; submit | after the blur revert the text is `''` so `country=`; with the text still focused and Enter: reverted first (SD-1) | COMBOBOX-007 text mode submits what the input holds after the commit rule |
| COMBOBOX-007 | Brief 007; CB-04 | **T** (`allows-custom-value`, `form-value="key"` attribute): type `Atlantis`, blur; submit | custom mode forces text: `country=Atlantis`; no hidden input; no revert; a `ui-value-request {value: null, reason: 'custom'}` only when a key had been selected | COMBOBOX-007 custom mode always submits text |
| COMBOBOX-007 | Brief 007 | **T** with `us` selected: type `Atlantis`, blur | one value request reason `custom` (null), one change; the text stays | COMBOBOX-007 a custom commit replaces the selection |
| COMBOBOX-007 | Brief 007 | **T** with `us` selected and the text equal to its label: blur | no request | COMBOBOX-007 a text equal to the label commits nothing custom |
| COMBOBOX-007 | Brief 007 | **T** with `us` selected: type `Atl`, Escape | the text reverts to "United States" (a key is selected); without a selected key Escape keeps `Atlantis` | COMBOBOX-007 Escape reverts only when a key is committed |
| COMBOBOX-007 | Brief 007 | **T** multiple with `['ca']`: type `Atlantis`, blur | selection kept, text kept, `FormData` only `country=Atlantis` (no `ca`: source) | COMBOBOX-007 custom multiple submits only the text |
| COMBOBOX-007 | Brief 007; 5.5 | **M** key mode, `['ca','us']`, in value order, and `['us','ca']` | two hidden inputs in value order; `FormData` two entries in that order | COMBOBOX-007 multiple key mode submits one entry per key in order |
| COMBOBOX-007 | 5.5; CB-10 | **S** and **M** empty | one `country=` in both | COMBOBOX-007 empty selection submits one empty entry |
| COMBOBOX-007 | 5.5 | **K** keys `a b&c`, `01`; `new URLSearchParams(new FormData(f))` is not used, `FormData.getAll` is | exactly the keys | COMBOBOX-007 awkward keys are submitted exactly |
| COMBOBOX-007 | 5.5 | **S** without `name`; with `name=""`; `name` removed by `update` | no entry, no hidden input names; `update` removes the `name` and the hidden inputs | COMBOBOX-007 no name means no entry |
| COMBOBOX-007 | 5.5 | **S** `form="other"` with the combobox outside the form | the entry is in `other`'s `FormData`, not in an ancestor form; the same in text mode | COMBOBOX-007 the form option associates the carrier |
| COMBOBOX-007 | 5.5; 114 | **S** switching `formValue` and `allowsCustomValue` by `update` | the carrier switches (hidden inputs removed, `name` moves to the input) with no duplicate entry at any moment | COMBOBOX-007 changing the carrier never duplicates an entry |

#### COMBOBOX-008 required, validation, disabled, read-only, reset

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-008 | Brief 008 | **S** `required`, native behaviour, empty: `requestSubmit()`; pick `us`; `requestSubmit()` | the first is blocked (`submit` not fired, `validity.valueMissing` on the input, `invalid` fired once, focus on the input, the error part shows); after the pick the form submits | COMBOBOX-008 native required blocks an empty single selection |
| COMBOBOX-008 | Brief 008; 3.1 | **M** `required`, empty then one key, then removed again | `required` is on the input only while the selection is empty; native `valueMissing` follows; submission allowed with a key | COMBOBOX-008 multiple required applies only while the selection is empty |
| COMBOBOX-008 | Brief 008 | **S** `required` `validation-behavior="aria"` | `aria-required="true"` and no native `required`; the form is not blocked; the error shows in real time for a `validate` result | COMBOBOX-008 aria behaviour reports without blocking |
| COMBOBOX-008 | 5.8 | **S** typed text without a pick, then `requestSubmit()` through a submit-button click | the blur reverted the text first so the form is blocked (required) | COMBOBOX-008 a submit press commits the text before validation |
| COMBOBOX-008 | Brief 008 | **S** with `validate: ({value, inputValue, selectedKey}) => value === 'us' ? 'No.' : true`; **M** with a validator; **M** empty | called with the three fields for single; for multiple `selectedKey` is the first key; **not called** for an empty multiple selection | COMBOBOX-008 the validator receives the source value shape |
| COMBOBOX-008 | Brief 008 | native mode: pick `us` (invalid), tab away; pick `ca`, tab away | the error appears at the commit (blur) not while typing; clears at the next accepted commit | COMBOBOX-008 native errors show at commit and clear on the next |
| COMBOBOX-008 | Brief 008 | **S** inside `ui-form` with `validationErrors: {country: 'Taken'}` | shown; clears when a selection commits or the form resets; a blocked submission does not clear it; a refused pick does not clear it | COMBOBOX-008 server errors clear on an accepted commit only |
| COMBOBOX-008 | Brief 008 | `invalid: true` option; `invalid` attribute | `aria-invalid` and root `invalid`; `false` clears; `undefined` not controlled | COMBOBOX-008 controlled invalid state |
| COMBOBOX-008 | Brief 008 | **S** `required` and `disabled`; `required` and `readonly` | not validated (barred): `requestSubmit()` succeeds and the entries follow 5.5 | COMBOBOX-008 disabled and read-only fields are not validated |
| COMBOBOX-008 | Brief 008 | a disabled fieldset around **S**; `legend` first-legend exception | disabled: no entry, `:disabled`; the exception legend does not disable | COMBOBOX-008 a disabled fieldset removes the entries |
| COMBOBOX-008 | Brief 008; K13 | an error displayed; reset; submit | reset clears the error and tokens `touched` `dirty`; the value returns to the default | COMBOBOX-008 reset clears the validation display |
| COMBOBOX-008 | Brief 008 | `validate` throwing; returning a promise | reported and counted valid | COMBOBOX-008 a throwing or asynchronous validator is reported and ignored |
| COMBOBOX-008 | 5.8 | `touched` and `dirty` tokens: focus, type, blur; reset | `touched` after edit then blur; `dirty` while the value or query differs from the baseline | COMBOBOX-008 dirty and touched follow the baseline |
| COMBOBOX-008 | 5.8 | `validation()` readout and `ui-form`'s `validation('country')` | the readout returns the displayed result; `ui-form` does not see a combobox (as text-field) | COMBOBOX-008 the validation readout matches the display |

#### COMBOBOX-009 filtering, sections, rich labels, empty results, disabled options, announcements

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-009 | Brief 009; 5.7 | **S** host filtering (default): type `c`; the host replaces the items in the `ui-input-request` listener with `ca`; ArrowDown | the combobox changed no `hidden`; the listbox shows exactly the host's items; the highlight lands on `ca`; `aria-activedescendant` is its id | COMBOBOX-009 host filtering renders the host's items |
| COMBOBOX-009 | Brief 009; 5.7 | **F** `filter="contains"`: type `ca` | `ca` Canada visible; `cl`, `cu`, `ec`, `sv` hidden by the combobox; clearing the text shows all | COMBOBOX-009 built-in contains filter hides non-matching items |
| COMBOBOX-009 | Brief 009; K19 | **F**: type `EQU`, then `equ` | `ec` Équateur matches (case and accent insensitive, `sensitivity: 'base'`) | COMBOBOX-009 the built-in filter ignores case and accents |
| COMBOBOX-009 | Brief 009; 3.1 | **F** with `defaultFilter: (text, query) => text.toLowerCase().startsWith(query.toLowerCase())`: type `a`; with `filter="host"` also set | `ca` hidden (Canada does not start with `a`); the function wins over `filter` | COMBOBOX-009 a defaultFilter function selects built-in filtering |
| COMBOBOX-009 | Brief 009 | **D** with `filter="contains"`: type `bra` | the section `south` shows only Brazil (disabled but visible); section `north` and its header are hidden; with no match anywhere both are hidden | COMBOBOX-009 sections with no match are hidden with their headers |
| COMBOBOX-009 | Brief 009; 5.7 | **F**: type `ca`, then ArrowDown (manual) with the query kept | a `manual` open under built-in filtering shows all items until the query changes; the next typed character filters again | COMBOBOX-009 a manual open shows every item until the query changes |
| COMBOBOX-009 | 5.7 | **F**: pick `ca` (the query becomes "Canada"); read the items during the exit transition and after | the projection is frozen while closed: the items do not change at close; they are recomputed at the next open | COMBOBOX-009 the filter is frozen while the popup is closed |
| COMBOBOX-009 | 5.7 | **F** with a host-authored `hidden` on `cu` | never matched, never unhidden; after destroy it is still hidden | COMBOBOX-009 a host hidden item is never touched by the filter |
| COMBOBOX-009 | Brief 009 | rich item markup (`<span>United</span> States`) with `data-ui-text` | filter, label memory, value display and typeahead use `data-ui-text`; without it the normalised text | COMBOBOX-009 rich labels use data-ui-text then the text content |
| COMBOBOX-009 | Brief 009 | **E** type `zz` (no item, `allowsEmptyCollection` false) | the popup does not open; no `ui-open-change`; the combobox `status` stays unchanged | COMBOBOX-009 an empty result does not open by default |
| COMBOBOX-009 | Brief 009 | **E** with `allows-empty-collection`: type `zz` | opens; the listbox `empty` part is shown; the listbox `status` says "No results." once; the count announcement says "0 options available."; no `aria-activedescendant` | COMBOBOX-009 allowsEmptyCollection shows the empty part |
| COMBOBOX-009 | Brief 009 | **D**: `disabledKeys: ['us']` plus host-disabled `br`; ArrowDown repeatedly, Enter on each, click each | disabled items are never highlighted or picked; navigation skips them; a click does not close the popup | COMBOBOX-009 disabled options are skipped |
| COMBOBOX-009 | Brief 009; K05 | after every mutation of the previous cases (items replaced, hidden, disabled, removed while highlighted) | `aria-activedescendant`, when present, references an existing, visible, enabled item; it is removed in the same reconcile as the item | COMBOBOX-009 the active descendant never references a missing item |
| COMBOBOX-009 | 6.5 | **S** open with 4 items then the host leaves 1 | the combobox `status` reads "4 options available." then "1 option available."; no announcement without the `status` part and no node injected into the body | COMBOBOX-009 the option count is announced through the host status part |

#### COMBOBOX-010 late labels, removed selected options, selection outside the loaded results

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-010 | Brief 010; 5.2 | **S** with `defaultValue: 'ca'` and the `ca` item absent at attach; the host adds it later while the input is unfocused | text `''` then "Canada" (silent follow, no request); `FormData` `country=ca` throughout; the value part appears when the label is known | COMBOBOX-010 a late label fills the text without a request |
| COMBOBOX-010 | Brief 010 | the same while the input is focused and the user typed | the typed text is not overwritten | COMBOBOX-010 a late label does not overwrite typing |
| COMBOBOX-010 | Brief 010 | **S** controlled `inputValue`: the late label | not followed (the host owns the query) | COMBOBOX-010 a late label does not touch a controlled query |
| COMBOBOX-010 | Brief 010 | **S** with `us` selected; the host removes the `us` item | value stays `us`; `FormData` `country=us`; the value part keeps "United States" (label memory); the input text is unchanged | COMBOBOX-010 a removed selected item keeps its key and its label |
| COMBOBOX-010 | Brief 010; 5.7 | **S** with `us` selected; the host filters the list so `us` is absent; type `ca`; Tab away | the blur revert text is "United States" (remembered label) | COMBOBOX-010 revert uses the remembered label of a filtered-out key |
| COMBOBOX-010 | Brief 010 | **S** `value: 'zz'` never in the list | value `zz`; `FormData` `country=zz`; text `''`; value part shows the placeholder; no error; root `empty` false | COMBOBOX-010 a selection outside the loaded results is retained |
| COMBOBOX-010 | Brief 010 | **M** `['ca','zz']`: pick `us` | the request is `['ca','us','zz']` (present keys in collection order, then absent keys in their previous order); the value part shows "Canada and United States" | COMBOBOX-010 multiple keeps absent keys after present ones |
| COMBOBOX-010 | Brief 010 | the item text changes (`data-ui-text` edited) while selected and unfocused | the text follows the new label silently; the value display updates | COMBOBOX-010 a changed label follows into the text and the display |
| COMBOBOX-010 | Brief 010; 5.5 | key mode, any of the above | the visible label never appears in `FormData` | COMBOBOX-010 a visible label is never submitted in key mode |

#### COMBOBOX-011 asynchronous loading, stale results

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-011 | Brief 011; 3.1 | **L** host loader with deferred promises: type `a`, then `ab`; resolve `ab` first, then `a` (the host guards its own generation) | the final items are those of `ab`; no value or query changed by either response; the popup does not reopen after dismissal (014) | COMBOBOX-011 an out-of-order response is the host's to drop and changes no channel |
| COMBOBOX-011 | Brief 011 | the host does not guard: `a`'s response arrives last and replaces the items | the combobox only reflects the DOM (collection, highlight valid, count announced); `value` and the committed text are untouched | COMBOBOX-011 a superseded response cannot commit anything |
| COMBOBOX-011 | Brief 011; 8.1 | `loading: true` during the load; `stale: true` while the old items show; `loading: false`, `stale: false` | root `data-ui-activity` `loading` then `idle`; token `stale` follows the option; the popup open state is independent of both | COMBOBOX-011 activity and stale tokens follow the host |
| COMBOBOX-011 | Brief 011 | a failed load: the host sets `loading: false, result: 'error'` | `data-ui-result="error"`; the items, popup and value are unchanged; no thrown error; a new load sets `result: 'none'` | COMBOBOX-011 a failed load is projected and changes nothing else |
| COMBOBOX-011 | Brief 011 | a cancelled load: `result: 'cancelled'` | `data-ui-result="cancelled"` | COMBOBOX-011 a cancelled load is projected |
| COMBOBOX-011 | Brief 011; 5.3 | pick an item from the retained (stale) list while `stale` is true | the pick commits normally (key and label known); a late response replaces the items afterwards and the committed value stays | COMBOBOX-011 selecting from stale retained options commits the key |
| COMBOBOX-011 | Brief 011 | **L** the response arrives after the user picked and the popup closed | the popup stays closed (armed intent cleared by the pick); the query is the picked label | COMBOBOX-011 a late response does not reopen after a pick |
| COMBOBOX-011 | 108 | `ui-load-more` through the listbox: a `load-more` part inside the viewport of an open popup | one `ui-load-more` per cycle while `loading` is false; none while `loading` is true (listbox rule; combobox forwards) | COMBOBOX-011 load-more is forwarded once per cycle |
| COMBOBOX-011 | Brief 011; 117 | remove the combobox with a deferred response pending; resolve it; mount a replacement with the same ids | no event, no error, the replacement is unaffected | COMBOBOX-011 a response after removal does not reach a replacement |

#### COMBOBOX-012 multiple selection, removal and focus return

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-012 | Brief 012; CB-04 | **H** with `['ca','us','mx']`: press the remove control of the first, the middle, the last (separate cases) | each raises one `ui-value-request {reason:'remove', key, value: remaining}`; accepted: the host re-renders the chips (view protocol) and acknowledges; the value part updates; focus is in the input | COMBOBOX-012 removing the first, middle and last selected values |
| COMBOBOX-012 | Brief 012 | **H** with only `['ca']`: remove it | the request value is `[]`; the form entry becomes one empty `country=`; the placeholder shows; focus in the input | COMBOBOX-012 removing the only selected value |
| COMBOBOX-012 | Brief 012 | **H** with the popup open: press a remove control with the real mouse | the popup stays open; the input never blurred; one request; focus in the input | COMBOBOX-012 removal by pointer does not close an open popup |
| COMBOBOX-012 | Brief 012 | **H** with the popup closed: Tab from the input to the first remove button, Enter | one request; focus returns to the input; the popup stays closed | COMBOBOX-012 keyboard removal returns focus to the input |
| COMBOBOX-012 | Brief 012 | **H** controlled and the host refuses | the key stays selected, the value part unchanged, focus still in the input | COMBOBOX-012 a refused removal keeps the value and returns focus |
| COMBOBOX-012 | Brief 012 | the `remove('ca')` command; a key not selected; a disabled or read-only combobox | one request; none for the unselected key; none when disabled or read-only | COMBOBOX-012 the remove command follows the same rules |
| COMBOBOX-012 | Brief 012 | **H** a selected key without an item: remove it | removed (the key is the identity); the value part drops its remembered label | COMBOBOX-012 removing an absent selected key |
| COMBOBOX-012 | Brief 012 | **M** pick items then remove with the popup open and the query typed | the query is untouched by a removal; the highlight stays valid | COMBOBOX-012 removal leaves the query and the highlight alone |
| COMBOBOX-012 | 6.3 | **H** in single mode: a remove control for the selected key | one request `{value: null, reason: 'remove'}`; the text is not changed (the query is a separate channel) | COMBOBOX-012 removal in single mode clears only the value |

#### COMBOBOX-013 Escape, Tab, outside dismissal and a modal

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-013 | Brief 013; CB-07 | **S** with `us` selected, typed `ca`, popup open: Escape | prevented; the popup closes; the text reverts to "United States" (one request reason `escape`); the value is kept; focus stays in the input | COMBOBOX-013 Escape closes and reverts without clearing the selection |
| COMBOBOX-013 | Brief 013; CB-07 | **S** `menu-trigger="manual"`, typed `xyz`, popup closed: Escape; Escape again | the first reverts and is prevented; the second is **not handled** and not prevented | COMBOBOX-013 Escape with nothing to revert is not handled |
| COMBOBOX-013 | Brief 013 | **M** Escape with the query typed | the query clears (reason `escape`), the selection is kept | COMBOBOX-013 Escape in multiple mode keeps the selection |
| COMBOBOX-013 | Brief 013; CB-05 | **S** popup open with a highlighted option: Tab | focus moves to `#after`; no value request; the popup closes; the text reverts; one blur request | COMBOBOX-013 Tab closes without selecting |
| COMBOBOX-013 | Brief 013 | **S**: Shift+Tab | focus moves to `#before`, same results | COMBOBOX-013 Shift+Tab closes without selecting |
| COMBOBOX-013 | Brief 013 | **S** open: an outside press on `#after` (focusable); on plain text (non-focusable) | closes; the first keeps focus there; the second leaves focus on the body; the text reverts once; no value request | COMBOBOX-013 outside dismissal preserves the destination's focus |
| COMBOBOX-013 | Brief 013 | **T** with Atlantis typed: Tab, outside press | the custom value commits (blur rule) and stays | COMBOBOX-013 dismissal commits a custom value |
| COMBOBOX-013 | Brief 013; 6.4 | **S** inside a native modal `<dialog>` (`showModal`): open the popup, Escape | the popup closes, the dialog stays open; the next Escape closes the dialog (the input then has nothing to revert) | COMBOBOX-013 Escape in a modal closes the popup first |
| COMBOBOX-013 | Brief 013; 6.4 | the same dialog: Tab out of the input, an outside press on dialog content | the popup closes; focus stays inside the dialog; the dialog stays open | COMBOBOX-013 Tab and outside press in a modal close only the popup |
| COMBOBOX-013 | Brief 013; 6.4 | **S** in the dialog; the popup open and `aria-hidden` isolation | only the input, popup and kept parts are exposed while open; the dialog's own isolation returns after close | COMBOBOX-013 isolation inside a modal is restored after close |

#### COMBOBOX-014 dismissal followed by an old snapshot

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-014 | Brief 014; CB-12 | **S** type `c` (opens); Escape; the host re-renders the same items and assigns an identical complete `.options` | stays closed; one `ui-open-change {open:false}`; no new `{open:true}` | COMBOBOX-014 Escape then an old snapshot does not reopen |
| COMBOBOX-014 | Brief 014 | `popup.hidePopover()` from script (a native dismissal), then the host assigns the previous `.options` and `refresh()` | `ui-open-change {open:false}` once; stays closed; the input stays focused | COMBOBOX-014 a native hide then an old snapshot stays closed |
| COMBOBOX-014 | Brief 014 | an outside press dismisses; the host's delayed items arrive | stays closed | COMBOBOX-014 an outside press then late items stays closed |
| COMBOBOX-014 | Brief 014; CB-12 | **E** type `a` with no items (armed); Escape; items arrive | stays closed (disarmed); a new typed edit opens | COMBOBOX-014 a dismissed armed intent does not reopen |
| COMBOBOX-014 | Brief 014; CB-12 | **E** type `a` with no items (armed); items arrive | opens at the first item with `trigger: 'input'`, once | COMBOBOX-014 an armed intent opens when items arrive |
| COMBOBOX-014 | 7.3 O20 | **S** open; the host removes all items (no `allowsEmptyCollection`); items return | closes when empty; reopens when they return while still focused (`input`); not when the input lost focus meanwhile | COMBOBOX-014 closing because the list emptied reopens when it refills |
| COMBOBOX-014 | Brief 014 | a pick closes (single); the host re-renders the list with the old items | stays closed | COMBOBOX-014 a pick then an old snapshot stays closed |

#### COMBOBOX-015 element attachment for every variant

Parameterised over the variants **S**, **M**, **T**, **X** and **N**; each variant is one case per row below (five cases per row where the row says "per variant").

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-015 | Shared rules 6; per variant | `.options` assigned before the element upgrades (a reserved tag, a subclass of the exported class, registered after the assignment) | the same state as an element configured after upgrade; no duplicate request | COMBOBOX-015 properties assigned before upgrade are recovered (per variant) |
| COMBOBOX-015 | Shared rules 6; per variant | mount with the `popup`, `listbox` or `input` part missing, then add it | `data-ui-ready="false"` and no error until the part arrives, then `"true"`; no request | COMBOBOX-015 late required parts delay readiness (per variant) |
| COMBOBOX-015 | Shared rules 5; per variant | `.options` replaced by a complete snapshot with fewer fields | omitted fields revert (menuTrigger, filter, formValue, allowsCustomValue, name, form removed; `required` removed from the input; hidden inputs removed) | COMBOBOX-015 a complete snapshot reverts omitted options (per variant) |
| COMBOBOX-015 | Shared rules 6; per variant | host changes an item's `data-ui-text`, disables an item, hides one, adds one, replaces a key | reconciled without a call; highlight and active descendant valid; no request | COMBOBOX-015 host DOM changes reconcile synchronously with refresh (per variant) |
| COMBOBOX-015 | Shared rules 5; per variant | `refresh()` directly after a host change | the DOM is already reconciled when it returns; a second `refresh()` writes nothing | COMBOBOX-015 refresh is synchronous and idempotent (per variant) |
| COMBOBOX-015 | 2.7 | invalid structures: missing, duplicate and empty `data-ui-key`; a nested section; an `<a href>` item; two `group` parts; `popup` inside `group`; `value` an `<input>`; a `ui-listbox` as the listbox; a legacy `option` part | the element reports once per message and stays not ready; fixing the markup retries without a reload (D-025); direct attachment throws the named error | COMBOBOX-015 invalid structure is reported and recovers |
| COMBOBOX-015 | Shared rules 5; direct | `attachCombobox` on a plain `div`: the single flow (type, pick, submit) | the same results as the element; callbacks fire where the element fires events; once each | COMBOBOX-015 direct attachment matches the element |
| COMBOBOX-015 | Shared rules 5 | a second `attachCombobox` on the same root; on an element-managed root | `Error: combobox is already attached` | COMBOBOX-015 duplicate attachment is rejected |
| COMBOBOX-015 | 7.6 | replace the `input` part while connected | the controller reattaches; the uncontrolled value and query carry over; the popup closes silently | COMBOBOX-015 replacing a required part reattaches and keeps the uncontrolled state |
| COMBOBOX-015 | 2.2 | **N** (no trigger, no group): type, pick, ArrowDown, Escape | everything works anchored on the input; the popup is positioned against the input; no `trigger` attributes exist | COMBOBOX-015 a combobox with no trigger button works |

#### COMBOBOX-016 lifecycle, removal, reconnection, stale work

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-016 | Brief 016; K28 | **S**: pick `us`, type `x`; `remove()` then re-append the element | the uncontrolled value and query survive; the popup is closed; no events; the reset baseline is the original default | COMBOBOX-016 reconnect keeps the uncontrolled value and query |
| COMBOBOX-016 | Brief 016 | **S** controlled: remove and reconnect | the host's snapshot rules; no uncontrolled carry-over | COMBOBOX-016 a controlled combobox takes nothing across reconnect |
| COMBOBOX-016 | Brief 016; K28 | **S** open with the highlight set: remove it from the DOM | the popup is gone silently (no `ui-open-change` after removal); `aria-hidden` isolation is released; hidden inputs are gone with the element; host `aria-hidden` writes survive | COMBOBOX-016 removal while open releases isolation and emits nothing |
| COMBOBOX-016 | Brief 016 | **S** with a pending request and a late acceptance; remove; assign `options` to the removed element; resolve | no event, no error, no write | COMBOBOX-016 a late host acceptance after removal does nothing |
| COMBOBOX-016 | Brief 016 | **S** with the popup armed and a hold started; remove; dispatch `pointerup`, `focusout` and an outside press | nothing happens; listener counts at baseline | COMBOBOX-016 holds and armed intents do not outlive the element |
| COMBOBOX-016 | Brief 016 | direct attach, `destroy()`, then the old handle's `show()`, `update()`, `remove()`, `clear()`; a new attachment on the same root | the old handle does nothing; the new attachment is unaffected; readouts keep their last values | COMBOBOX-016 an obsolete handle cannot mutate a replacement |
| COMBOBOX-016 | Brief 016 | remove, `suite.advance(5000)`, mount a replacement with the same ids | no old change reaches the replacement; no duplicate request | COMBOBOX-016 a replacement with the same ids receives no old work |
| COMBOBOX-016 | Shared rules 6 | adopt the element into an iframe document and back | old-document listeners released before new ones are acquired; the popup closes | COMBOBOX-016 adoption into another document releases the old resources |

#### COMBOBOX-017 independence and ownership

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-017 | Brief 017 | two comboboxes: open A, then type in B | A closes when focus leaves it (blur rule); B opens; values and queries are independent; each hidden input belongs to its own element | COMBOBOX-017 two instances are independent |
| COMBOBOX-017 | Brief 017 | two instances open in turn: the `hideOutside` stack | when B opens (A closed) only B's kept parts are exposed; after B closes the page is as before | COMBOBOX-017 isolation of two instances never leaks |
| COMBOBOX-017 | Brief 017; 2.2 | a nested `ui-text-field` inside the combobox root (with its own `data-ui-part="input"`) | the combobox binds only its own parts; the nested field keeps its own attachment; neither captures the other's | COMBOBOX-017 a nested component keeps its own parts |
| COMBOBOX-017 | Brief 017; shared rules 5 | direct attach, then the host rewrites `aria-describedby`, `placeholder`, `hidden` on a filtered item and removes `aria-expanded`; `destroy()` | only the controller's last writes are restored; the host's later writes survive | COMBOBOX-017 destroy preserves later host writes |
| COMBOBOX-017 | Brief 017 | destroy restores `name`, `required`, `readonly`, `autocomplete` on the input to their original presence and values | the original markup is back; no `aria-*` or `data-ui-*` of the combobox remains; generated ids and hidden inputs removed | COMBOBOX-017 destroy leaves the markup as it was |
| COMBOBOX-017 | Brief 017 | the combobox inside another `ui-popover` popup | the inner popup is a DOM descendant; Escape closes the combobox popup only; an outside press inside the outer popup closes only the inner | COMBOBOX-017 a combobox inside a popover closes independently |

#### COMBOBOX-018 repeatability

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-018 | Brief 018 | a sequence of three scenarios (single pick flow, multiple removal flow, filtered dismissal flow) run twice on the same page | the second run's observations equal the first's; resource diagnostics are at the recorded baseline after each fixture replacement | COMBOBOX-018 running the scenarios twice gives identical results |
| COMBOBOX-018 | Brief 018 | the same scenarios in the reverse order | identical per-scenario observations; baselines hold | COMBOBOX-018 a different order gives identical results |
| COMBOBOX-018 | Brief 018; 5.8 | after each scenario: `document.body` children, `html` attributes, `aria-hidden` on siblings, generated ids | unchanged from the baseline (no leak of `hideOutside`, no stale `aria-hidden`) | COMBOBOX-018 contamination checks stay clean between cases |

#### New requirements (101 onward)

New IDs and their rationale: 101 native variant, structure and accessible names; 102 value display (`ComboBoxValue`) and host mode; 103 popup relationship, geometry, isolation and virtual focus; 104 highlight and keyboard navigation; 105 the trigger button; 106 label, focus and `autoFocus`; 107 filter model and locale; 108 empty collection and the armed open intent; 109 announcements and strings; 110 public projections and style ownership; 111 query and selection coupling and commands; 112 deprecated aliases and default query; 113 events; 114 availability; 115 locale and direction; 116 commands and readouts; 117 black-box leak and late-work regressions; 118 legacy markup and migration.

#### COMBOBOX-101 native variant, structure and accessible names

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-101 | 2.4 | **V** (`<input list>`) in a form, no `ui-combobox` on the page for this case: type, pick a suggestion, submit, reset | the platform completes the text; `FormData` has the text; reset restores; no `data-ui-*` attribute anywhere in the fixture | COMBOBOX-101 the native datalist variant works with no element |
| COMBOBOX-101 | 2.4 | **V** next to **S** | the native input carries no `data-ui-state`, `data-ui-ready` or `data-ui-root`; the rich root carries them | COMBOBOX-101 native and rich variants do not share enhancement state |
| COMBOBOX-101 | 6.1 | **S** at attach | input `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded="false"`, no `aria-controls`, `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`; trigger `tabindex="-1"`, `aria-haspopup="listbox"`, `aria-expanded="false"`; the popup and listbox have ids; the popup has no role; the listbox has role `listbox` | COMBOBOX-101 the initial ARIA of the parts |
| COMBOBOX-101 | 6.1; K12 | **S** and **N** by role locators | `getByRole('combobox', {name: 'Country'})`; `getByRole('button', {name: 'Show suggestions Country'})`; the open listbox `getByRole('listbox', {name: 'Country'})`; with no label the listbox is named `Suggestions`; a host `aria-label` on the input, trigger or listbox wins | COMBOBOX-101 accessible names of the input, the button and the listbox |
| COMBOBOX-101 | 6.1 | **S** with a non-native label (`span`) | the input gets `aria-labelledby` the label id (generated); the listbox is named by it | COMBOBOX-101 a non-native label names the input and the listbox |
| COMBOBOX-101 | 2.2; 8.2 | **S** destroyed (direct attach) | generated ids (`ui-combobox-*`, `ui-form-*`) removed; the markup equals its original | COMBOBOX-101 generated ids are removed on destroy |

#### COMBOBOX-102 value display and host mode

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-102 | 2.3 | **S**, **M** with no value, one value, three values | the `value` part reads the empty text (placeholder when `valuePlaceholder` is set), "Canada", "Canada, United States, and Mexico" (English conjunction list); `data-ui-state="empty"` only while the placeholder shows | COMBOBOX-102 value text, placeholder and the empty token |
| COMBOBOX-102 | 2.3 | `value-placeholder="None"` attribute; `.options.valuePlaceholder` over it; `''` | option beats attribute; `''` shows nothing; the input's own `placeholder` is untouched | COMBOBOX-102 value placeholder precedence |
| COMBOBOX-102 | 2.3 | **S** with an unresolved key `zz` and no item ever seen; then the item appears | the placeholder shows (SD-7), then the label; the key never changed | COMBOBOX-102 an unresolved key shows the placeholder until its item appears |
| COMBOBOX-102 | 6.1 | the input's `aria-describedby` | contains the description id, the value part id (generated when missing) and, only while an error displays, the error id; host tokens kept; removed on destroy | COMBOBOX-102 the value part describes the input |
| COMBOBOX-102 | 2.3 | **H** with `['ca','us']`: assert the first `ui-view-change` | `{view: {value, selected: [{key, label, element}, …], selectedText, isPlaceholder}, revision: 1, reason: 'attach'}`; the value part has `hidden` until `refresh({viewRevision: 1})` | COMBOBOX-102 host mode issues a descriptor and withholds the part |
| COMBOBOX-102 | 2.3; 7.5 | **H**: a pick, then `refresh()`, then `refresh({viewRevision: 1})`, then `refresh({viewRevision: 2})` | attach issued revision 1 and the pick revision 2; a plain `refresh()` does not acknowledge; `{viewRevision: 1}` is obsolete and ignored (the part stays hidden); `{viewRevision: 2}` reveals it; an identical descriptor issues no new revision | COMBOBOX-102 acknowledgement rules of the view protocol |
| COMBOBOX-102 | 2.3 | **H** `selected[i].element` for a selected key whose item was removed | `element: null` with the remembered label | COMBOBOX-102 host mode hands null for an absent item |
| COMBOBOX-102 | 6.1 | **S** text mode destroyed after the text changed; and after the host rewrote it | restored to the original text only when unchanged; the host's rewrite survives | COMBOBOX-102 the value text is restored only if still the controller's |

#### COMBOBOX-103 popup relationship, geometry, isolation and virtual focus

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-103 | 6.1; 8.1 | **S**: open by typing, then close by Escape | open: input and trigger `aria-expanded="true"`, `aria-controls` = the listbox id, root token `open`, popup `popover="manual"`, `data-ui-trigger="combobox"`; closed: `aria-expanded="false"` and `aria-controls` removed | COMBOBOX-103 open and close project the relationship |
| COMBOBOX-103 | 8.2 | **S** open | the popup has only the listed longhands inline, anchored against the group: `--ui-trigger-width` equals the group's measured width; the popup's left edge is the group's left edge (`bottom start`); on close every property is restored; the page-wide `styleOwnership` check passes | COMBOBOX-103 the popup is placed against the group (geometry) |
| COMBOBOX-103 | 8.2; CB-01 | **N** open | anchored against the input; `--ui-trigger-width` equals the input's width | COMBOBOX-103 without a group the popup anchors to the input (geometry) |
| COMBOBOX-103 | 6.4 | **S** open: `document.activeElement` after the open, each ArrowDown, a pick (multiple), a hover | always the input; the popup and the items never take DOM focus | COMBOBOX-103 DOM focus never leaves the input |
| COMBOBOX-103 | 6.4; K05 | **S** open: highlight `ca` then `us` | the input's `aria-activedescendant` is the item's id; the item has token `highlighted` and (keyboard) `data-ui-focus-visible`; ids generated by the listbox are removed on destroy | COMBOBOX-103 aria-activedescendant follows the highlight |
| COMBOBOX-103 | 6.4; CB-13 | **S** open with sibling content and an outer `aria-hidden` the host wrote | siblings outside the kept parts get `aria-hidden="true"`; the input, popup, trigger, group, label, description, error, value and status are exposed; after close the page is as before and the host's own `aria-hidden` is untouched | COMBOBOX-103 outside content is isolated while open |
| COMBOBOX-103 | 6.4 | **S** open: a nested open `<dialog>` or popover raised from inside the popup | the newest isolation wins and the previous is restored on close | COMBOBOX-103 isolation composes with a later overlay |
| COMBOBOX-103 | 6.4 | **S** closed | the popup has no inline style and no `aria-controls`; the listbox is not in the accessibility tree (popover closed) | COMBOBOX-103 a closed popup leaves no trace |

#### COMBOBOX-104 highlight and keyboard navigation

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-104 | 7.3 | **S** nothing selected: ArrowDown opens (first), Escape, ArrowUp opens (last) | highlights `ca` then `br`; one `ui-open-change {trigger: 'manual'}` each | COMBOBOX-104 ArrowDown and ArrowUp open at the first and last item |
| COMBOBOX-104 | 7.3 | **S** with `mx` selected: ArrowDown, then ArrowUp (separate opens) | the selected key wins: `mx` highlighted both times; with the trigger button (no strategy) also `mx` | COMBOBOX-104 a selected item wins over the strategy |
| COMBOBOX-104 | 6.3 | open: ArrowDown x2, ArrowUp, End, Home | ArrowUp and ArrowDown move through enabled items without selecting; End and Home are not handled (the caret moves in the input) | COMBOBOX-104 navigation moves the highlight only |
| COMBOBOX-104 | 6.3 | open on the last item: ArrowDown; with `focus-wrap`; ArrowUp on the first | no wrap by default; wraps with `focus-wrap` | COMBOBOX-104 wrapping follows shouldFocusWrap |
| COMBOBOX-104 | 6.3 | open: PageDown then PageUp in a list that does not scroll | the highlight jumps to the last then the first enabled item; prevented | COMBOBOX-104 page keys jump to the ends of a non-scrolling list |
| COMBOBOX-104 | 6.3 | open with a highlight: ArrowLeft, ArrowRight | the highlight clears each time; `aria-activedescendant` removed; keys not prevented | COMBOBOX-104 horizontal arrows clear the highlight |
| COMBOBOX-104 | 5.3 | open with a highlight: type a character | the highlight is cleared by the accepted edit; typing never auto-highlights | COMBOBOX-104 a query change clears the highlight |
| COMBOBOX-104 | 6.3 | real mouse move over `us`, then keyboard to `ca`, then mouse move again | hover highlights `us`; while the last input was the keyboard a hover does not move it (modality) | COMBOBOX-104 hover highlights unless the keyboard was last used |
| COMBOBOX-104 | Brief 009 | highlighted `us`, the host removes it; highlighted `us`, the host disables it | `aria-activedescendant` removed in the same reconcile; the highlight stays cleared | COMBOBOX-104 a highlighted item that disappears clears the highlight |

#### COMBOBOX-105 the trigger button

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-105 | 6.3 | **S**: Tab from `#before` | focus goes to the input (the button is out of the tab order, `tabindex="-1"`); another Tab goes to `#after` | COMBOBOX-105 the trigger is out of the tab order |
| COMBOBOX-105 | 6.3 | real mouse press on the trigger (`pointerPress`, `release: false`) then release | the popup opens at press start (before release); focus is in the input although the press was on the button; one `ui-open-change {trigger: 'manual'}`; nothing is highlighted | COMBOBOX-105 a mouse press toggles at press start and focuses the input |
| COMBOBOX-105 | 6.3 | the press again | closes; focus stays in the input | COMBOBOX-105 a second press closes |
| COMBOBOX-105 | 6.3 | `touchscreen.tap` on the trigger | opens at release; the input focused; **[sim]** `(touch)`; gap G-4 if the context cannot be touch-enabled | COMBOBOX-105 a touch tap toggles at release (touch) |
| COMBOBOX-105 | 6.3 | `trigger.click()` (virtual activation); keyboard Enter on a focused trigger | focuses the input, opens with the first enabled item highlighted | COMBOBOX-105 virtual and keyboard activation open with the first item |
| COMBOBOX-105 | 6.3 | one press: count the toggles | exactly one open (the click after press start is ignored) | COMBOBOX-105 one press is one toggle |
| COMBOBOX-105 | 6.1; 114 | **S** `disabled`; `readonly` | the button is `disabled`; a press does nothing; the host's own `disabled` on the button is restored when the options revert | COMBOBOX-105 the button follows disabled and read-only |

#### COMBOBOX-106 label, focus and autoFocus

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-106 | 6.3; K12 | **S** native label: click it (real pointer) | the input is focused; the popup does not open (`menu-trigger="input"`); under `focus` mode it opens by the focus | COMBOBOX-106 a native label focuses the input |
| COMBOBOX-106 | 6.3 | a non-native label: click, and `label.click()` from script | the default is prevented; the input is focused; no open | COMBOBOX-106 a non-native label focuses the input without opening |
| COMBOBOX-106 | 3.1 | `auto-focus`; `update` after the first attach | focused once after the first reconciliation; a later `update` or `refresh` does not refocus | COMBOBOX-106 autoFocus focuses once per attachment |
| COMBOBOX-106 | 3.3 | `focus()` on the handle and the element; disabled; detached | focuses the input; no-ops when disabled or detached; the native `focus()` of the element is overridden | COMBOBOX-106 the focus command |
| COMBOBOX-106 | 8.1 | focus in the input; focus on the trigger (script); focus out | the root matches `:focus-within`; no `data-ui-focused` or `data-focused` attribute is ever written | COMBOBOX-106 focus is the browser's, not a mutable duplicate |

#### COMBOBOX-107 filter model and locale

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-107 | 4.3 `(unit)` | `createFilter('en')`: `contains('Équateur', 'equ')`, `startsWith`, `endsWith`, the empty substring, NFC and NFD forms | collator sensitivity base; empty matches; normalisation applied | COMBOBOX-107 createFilter matches the source semantics (unit) |
| COMBOBOX-107 | 4.3; K19 | **F** with an item `Åland` (`ax`): `lang="en"` type `a`; `lang="sv"` type `a` | English matches `Åland`; Swedish does not (distinct base letter) | COMBOBOX-107 the filter collator follows the nearest lang |
| COMBOBOX-107 | 3.1 | `defaultFilter` that throws | reported once per message; the item counts as a match | COMBOBOX-107 a throwing filter is reported and treated as a match |
| COMBOBOX-107 | 5.7 | items added while open; `data-ui-text` edited while open; query typed | `hidden` writes follow within the same reconcile; the highlight stays valid | COMBOBOX-107 the projection follows collection and query changes while open |
| COMBOBOX-107 | 5.7 | `update({filter: 'host'})` after built-in filtering | the controller's own `hidden` writes are removed; the host's remain | COMBOBOX-107 switching to host filtering removes the controller's hidden writes |
| COMBOBOX-107 | 5.7 | **F** destroyed while closed with the last projection frozen | every `hidden` the controller wrote is gone | COMBOBOX-107 destroy removes the filter projection |

#### COMBOBOX-108 empty collection and the armed open intent

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-108 | 5.3 | **E**: ArrowDown, the trigger press, `show()` | nothing opens, no event (vetoed: empty collection) | COMBOBOX-108 a manual open of an empty collection is vetoed |
| COMBOBOX-108 | 5.3 | **E** with `allows-empty-collection`: ArrowDown | opens with the `empty` part shown; no highlight; focus stays | COMBOBOX-108 allowsEmptyCollection permits a manual open |
| COMBOBOX-108 | CB-12 | **E** type `a` (armed), then add the first item | opens once with `trigger: 'input'`; the count is announced once | COMBOBOX-108 typing into an empty list opens when items arrive |
| COMBOBOX-108 | CB-12 | **E** type `a`, blur, add items | stays closed (blur disarms) | COMBOBOX-108 blur disarms the open intent |
| COMBOBOX-108 | CB-12; 3.1 | `menu-trigger="manual"`: type, add items | stays closed (manual never arms) | COMBOBOX-108 manual mode never arms |
| COMBOBOX-108 | CB-12 | armed, then `disabled` and `readonly` set before items arrive | disarmed; stays closed | COMBOBOX-108 disabled and read-only disarm |
| COMBOBOX-108 | Brief 011 | **L** with `allows-empty-collection`, `loading: true`, no items | the popup is open; the `load-more` part has `role="option"` while loading (listbox) and the combobox root `data-ui-activity="loading"` | COMBOBOX-108 loading with no items keeps an allowed popup open |
| COMBOBOX-108 | 7.3 O20 | open with `allows-empty-collection`: remove all items | stays open showing `empty`; without the option closes | COMBOBOX-108 an emptied open list closes only without allowsEmptyCollection |

#### COMBOBOX-109 announcements and strings

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-109 | 6.5 | **S** open by typing (no highlight), then the host leaves two items | the combobox `status` reads "4 options available." then "2 options available."; one item reads "1 option available." | COMBOBOX-109 the option count is announced on open and on change |
| COMBOBOX-109 | 6.5 | **S** with `mx` selected: ArrowDown opens with `mx` highlighted | non-Apple platforms: no count announcement at open (a highlighted item is read by the platform); Apple platforms: the count is announced; the assertion reads `isApplePlatform` in the page | COMBOBOX-109 a highlighted item at open suppresses the count off Apple platforms |
| COMBOBOX-109 | 6.5; CB-08 | `lang="fr"` and `lang="ru"` on the root; open | the status text equals the ported message for the locale and differs from English; plural categories come from `Intl.PluralRules` (3 options in Russian differs from 5) | COMBOBOX-109 announcements use the ported strings for the locale |
| COMBOBOX-109 | CB-08; 3.1 | `messages: {buttonLabel, listboxLabel, countAnnouncement}` | the trigger name, the listbox name and the count text use them | COMBOBOX-109 messages override the ported strings |
| COMBOBOX-109 | D-005 | no `status` part | nothing is announced and no node is added anywhere; the harness body check passes | COMBOBOX-109 without a status part nothing is injected |
| COMBOBOX-109 | 6.5 | open, close, open again with the same count | the identical message is cleared and rewritten in the next frame so it is announced again (`suite.advance` to the frame) | COMBOBOX-109 a repeated identical count is announced again |
| COMBOBOX-109 | 6.5 | Apple-only: a pick while focused; a highlight moving between sections | on Apple platforms the selection and group messages appear; elsewhere neither; platform-conditional assertion | COMBOBOX-109 selection and group announcements are Apple-platform only |
| COMBOBOX-109 | 6.5; 7.6 | destroy | the status text is cleared and its role, `aria-live` and `aria-atomic` restored | COMBOBOX-109 destroy clears the announcement region |

#### COMBOBOX-110 public projections and style ownership

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-110 | 8.1 | **S** through disabled, read-only, invalid, empty, dirty, touched, open, stale | root `data-ui-state` carries the tokens in canonical order, merged across field, popover and combobox; the attribute is removed when none; the host's original value is restored on destroy | COMBOBOX-110 root tokens are merged and ordered |
| COMBOBOX-110 | 8.1 | `loading` and `result` options | `data-ui-activity` `idle`/`loading`; `data-ui-result` `none`/`success`/`error`/`cancelled`; the listbox `load-more` part has its own activity | COMBOBOX-110 activity and result project the host's options |
| COMBOBOX-110 | 8.1 | writing `data-ui-state` or `data-ui-activity` by the host | outputs only: overwritten at the next projection; never read as input | COMBOBOX-110 projections are outputs not commands |
| COMBOBOX-110 | 8.1 | item tokens | `selected`, `highlighted`, `disabled` on items; `aria-selected` agrees | COMBOBOX-110 item tokens agree with the semantics |
| COMBOBOX-110 | 8.2 | the whole file | the only inline style written by the family is on the popup, only while open, only the listed properties; the input, trigger, hidden inputs, items have none | COMBOBOX-110 style ownership is exactly the popup geometry |
| COMBOBOX-110 | 8.1 | required | no `required` token; `:required` matches (native) or `[aria-required="true"]` (aria) | COMBOBOX-110 required is semantic only |
| COMBOBOX-110 | 8.1 | **S** with `tabindex`, `class`, `data-*` of the host on every part | untouched after attach and after destroy | COMBOBOX-110 host attributes are never overwritten |

#### COMBOBOX-111 query and selection coupling and commands

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-111 | 5.3 (c) | **S** with `us` selected: select all text, Backspace | one `ui-input-request ''` then one `ui-value-request {value: null, reason: 'clear'}` and a change; the popup opens (input trigger) | COMBOBOX-111 emptying the query clears the single selection |
| COMBOBOX-111 | 5.3 (c) | the same with both channels controlled; with **M** | no clear request in either | COMBOBOX-111 the clear rule is off for both-controlled and multiple |
| COMBOBOX-111 | 5.3 (c) | the clear request refused (controlled value); blur | the selection stays; the blur revert restores the label | COMBOBOX-111 a refused clear is repaired by the blur rule |
| COMBOBOX-111 | 3.3 | `clear()` with a value and a query; again with nothing; in **M**; disabled | value request `clear` then query request `clear`; nothing when already empty; `[]` in multiple; ignored when disabled or read-only | COMBOBOX-111 the clear command |
| COMBOBOX-111 | 5.3 | **M** pick | the query is cleared (one `select` query request) only when it was not already `''` | COMBOBOX-111 a multiple pick clears the query |
| COMBOBOX-111 | 6.3 | revert reasons | Enter `commit`, Tab and outside press `blur`, Escape `escape` | COMBOBOX-111 each revert carries its own reason |
| COMBOBOX-111 | 5.6 | reset in both controlled modes | value request `reset` then query request `reset`, in that order, each only when it differs | COMBOBOX-111 a controlled reset requests value then query |

#### COMBOBOX-112 deprecated aliases and default query

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-112 | 3.1 | `selectedKey: 'us'` (controlled alias), `defaultSelectedKey: 'ca'` (uncontrolled alias) in single mode | behave as `value`/`defaultValue`; `value` and `defaultValue` win when both are given; ignored in multiple mode | COMBOBOX-112 the deprecated key aliases map to the canonical channels |
| COMBOBOX-112 | 3.1 | the default query | `defaultInputValue` beats the label; the label of the default key when none; `''` otherwise; the host's markup `value` when none of those exists | COMBOBOX-112 the default query derives from the label |
| COMBOBOX-112 | 3.1 | `inputValue: 'x'` with `defaultValue: 'us'` (controlled query, uncontrolled value) | the text is `x`, the value `us`, no label write | COMBOBOX-112 a controlled query is not derived from the label |
| COMBOBOX-112 | 3.1 | the alias with no canonical source of a request detail | `ui-value-change` covers the callback of `onSelectionChange`; no separate event | COMBOBOX-112 no separate selection-change event exists |

#### COMBOBOX-113 events

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-113 | 3.4 | a full flow with listeners on the root | every event bubbles and is composed; `ui-value-request`, `ui-input-request` cancelable; `ui-value-change`, `ui-open-change`, `ui-load-more`, `ui-view-change` not; detail shapes as 3.4 (`label`, `key`, `inputType`, `trigger` only on open) | COMBOBOX-113 event flags and detail shapes |
| COMBOBOX-113 | 3.4 | typing, picking, resetting | the orders and counts of 3.4 | COMBOBOX-113 ordering and counts of a typed open, a pick and a reset |
| COMBOBOX-113 | 3.4 | a script assigning `input.value`; a `input` event caused by the family's own write | no request, no duplicate | COMBOBOX-113 the family's own writes are not user edits |
| COMBOBOX-113 | 3.4 | first attach, `update()`, `refresh()`, reconnect | zero requests, zero changes, zero open notifications | COMBOBOX-113 lifecycle operations are silent |
| COMBOBOX-113 | 2.6 | direct attachment with the callbacks | called once where the element fires events; `false` refuses an uncontrolled request; a throwing callback is reported and not a refusal | COMBOBOX-113 callbacks match events |
| COMBOBOX-113 | Popover | `hidePopover(); showPopover()` in one task | no `ui-open-change` (coalesced by the platform) | COMBOBOX-113 open change coalesces within a task |
| COMBOBOX-113 | 3.4 | the request listener calls `preventDefault()` for the value, then the query | each uncontrolled channel refuses independently | COMBOBOX-113 each channel is refused independently |

#### COMBOBOX-114 availability

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-114 | 3.1 | **S** `disabled` | input and trigger `disabled`; hidden inputs `disabled` so no entry; root token `disabled`; nothing handles keys; an open popup closes when `disabled` is set | COMBOBOX-114 disabled |
| COMBOBOX-114 | 3.1 | **S** `readonly`: type, ArrowDown, Enter, Escape, blur, press the trigger, `show()` | the input is `readonly`; typing is blocked natively; none of this family's handlers act; the blur does not commit; entries still submit; reset still works | COMBOBOX-114 read-only |
| COMBOBOX-114 | 3.1 | the host authored `disabled`, `readonly`, `required` on the input; options `false` or omitted; destroy | never removed by a `false` or omitted option; restored to the host's values | COMBOBOX-114 host attributes survive false options |
| COMBOBOX-114 | 5.5 | a fieldset toggled `disabled` at runtime | the browser's own submission and `:disabled` are immediate; the root token follows at the next refresh, option update or interaction (recorded point) | COMBOBOX-114 a runtime fieldset change is observed at the next interaction |
| COMBOBOX-114 | 3.1 | `readonly` and `disabled` both | disabled wins; no entries | COMBOBOX-114 disabled and read-only together |
| COMBOBOX-114 | 3.1 | `disabled` toggled off again | the combobox works as before; host attributes unchanged | COMBOBOX-114 re-enabling restores behaviour |

#### COMBOBOX-115 locale and direction

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-115 | 6.4 | `dir="rtl"` on the root, open | the popup aligns to the start edge of the group (its right edge equals the group's right edge) (geometry) | COMBOBOX-115 popup alignment follows the direction (geometry) |
| COMBOBOX-115 | 2.3; K19 | **M** with three values, `lang="de"` and `lang="es"` | the value text uses the locale's conjunction ("und", "y") | COMBOBOX-115 the value list follows the locale |
| COMBOBOX-115 | 6.3 | RTL: ArrowLeft and ArrowRight with a highlight | both only clear the highlight and are not prevented; logical direction does not change them | COMBOBOX-115 horizontal arrows are direction independent |
| COMBOBOX-115 | 5.7; 107 | locale change at runtime (`lang` attribute) | the next filter pass uses the new collator | COMBOBOX-115 a runtime lang change reaches the filter |

#### COMBOBOX-116 commands and readouts

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-116 | 3.3 | `show()`, `show('first')`, `show('last')`, `toggle()`, `hide()` | opens with `manual`; strategies as 104; `toggle()` closes an open popup; `hide()` keeps the query and value | COMBOBOX-116 show, hide and toggle |
| COMBOBOX-116 | 3.3 | the same while disabled, read-only, empty collection | nothing, no event | COMBOBOX-116 commands are vetoed when unavailable |
| COMBOBOX-116 | 3.3 | `value`, `inputValue`, `isOpen`, `isEmpty`, `selectedText`, `composing` through a flow | each is the accepted state; a controlled pending request is never shown; `composing` true only during a composition; `isEmpty` independent of the placeholder | COMBOBOX-116 readouts show the accepted state |
| COMBOBOX-116 | 3.3 | readouts and commands after `destroy()` and on a disconnected element | readouts keep their last values; commands do nothing | COMBOBOX-116 a destroyed handle is inert |
| COMBOBOX-116 | 3.3 | `validation()` | the displayed validation result | COMBOBOX-116 the validation readout |

#### COMBOBOX-117 black-box leak and late-work regressions

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-117 | 7.7 | type, open, pick, repeat the announcement; remove the element; `suite.advance(5000)` | no event, no error after removal; the announcement frame never fires into the removed element | COMBOBOX-117 the announcement frame does not outlive the element |
| COMBOBOX-117 | Popover | remove in the same task as a pending toggle task; advance | no `ui-open-change` after removal | COMBOBOX-117 a pending toggle task after removal is dropped |
| COMBOBOX-117 | 6.4 | remove while open with isolation applied | siblings' `aria-hidden` restored; none left behind | COMBOBOX-117 isolation is released by removal |
| COMBOBOX-117 | 7.7 | twenty mount and unmount cycles with typing, opening and picking | the resource diagnostics return to the detached baseline every time (also asserted by the harness after each case) | COMBOBOX-117 repeated mounting leaves no resources behind |
| COMBOBOX-117 | 2.6 | direct attach, `destroy()` twice | idempotent; hidden inputs, generated ids and `hidden` writes gone | COMBOBOX-117 destroy is idempotent and complete |
| COMBOBOX-117 | 7.5 | **H** removal with a view revision pending; acknowledge afterwards | the late acknowledgement is dropped | COMBOBOX-117 a late view acknowledgement is dropped |
| COMBOBOX-117 | 7.4 | remove during a composition and during a pointer hold | no request, no error, no listener left | COMBOBOX-117 removal during a composition or a hold is clean |

#### COMBOBOX-118 legacy markup and migration

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| COMBOBOX-118 | 11.5 | legacy markup: `data-ui-part="option"` items with `data-ui-value`, a hidden `data-ui-part="value"` input, no `listbox` part | the element reports one `ComboBoxStructureError` with a migration message and stays `data-ui-ready="false"` | COMBOBOX-118 legacy markup is rejected with a migration message |
| COMBOBOX-118 | 11.5 | the migrated markup of the same fixture | the same flow works (type, pick, submit) | COMBOBOX-118 migrated markup works |
| COMBOBOX-118 | 11.5 | legacy attributes `value`, `input-value`, `default-open` on the element | ignored: the element stays uncontrolled, no silent controlled mode | COMBOBOX-118 the legacy value attributes no longer control the element |
| COMBOBOX-118 | 11.5 | the legacy `getState()` | not a function; `show`, `hide`, `clear` remain | COMBOBOX-118 the removed and retained legacy commands |

### 9.3 Simulation boundaries

| Marker | What is simulated | Why it cannot be real | What it still proves |
| --- | --- | --- | --- |
| `(sim-ime)` | A `compositionstart`, an `input` with `isComposing`, a `keydown` with `key: 'Process'`, a `compositionend` | No platform IME in WebKit; Chromium has CDP `Input.imeSetComposition` and Firefox composes `insertText` natively (text-field F-7), so those are real where available | The request resolves once in both event orders and composing keys are ignored |
| `(sim-dead-key)` | A `keydown` with `key: 'Dead'` | Playwright cannot press a platform dead key | The key is not handled or counted |
| `(sim-cancel)` | A `pointercancel` event | Playwright cannot cancel a real pointer | The hold ends and listeners are released |
| `(touch)` | `touchscreen.tap` | A touch-enabled emulation, not a physical device | ComboBox's reaction to touch-originated press (listbox rules) |
| `(geometry)` | Real layout of the unstyled page | No authored layout | Alignment and width relations, not appearance |
| Apple-only strings | The platform is read in the page | Playwright runs on whatever the host is | The conditional branch of the rule that applies |

### 9.4 Counts

The matrix has **298 rows**, each with a unique title that starts with its requirement ID: the brief's COMBOBOX-001 to COMBOBOX-018 account for 182 rows and the 18 requirements resolved here (101 to 118) for 116. Rows that say "per variant" (COMBOBOX-015: five variants) or "parameterised" generate one named case per value, so the generated case count is about 326. Rows marked `(sim-*)` or `(touch)` use simulated input and are labelled in their titles; G-1 to G-9 have no passing case.

| Requirement | Rows |
| --- | --- |
| COMBOBOX-001 | 13 |
| COMBOBOX-002 | 13 |
| COMBOBOX-003 | 9 |
| COMBOBOX-004 | 13 |
| COMBOBOX-005 | 9 |
| COMBOBOX-006 | 12 |
| COMBOBOX-007 | 14 |
| COMBOBOX-008 | 14 |
| COMBOBOX-009 | 14 |
| COMBOBOX-010 | 9 |
| COMBOBOX-011 | 9 |
| COMBOBOX-012 | 9 |
| COMBOBOX-013 | 10 |
| COMBOBOX-014 | 7 |
| COMBOBOX-015 | 10 |
| COMBOBOX-016 | 8 |
| COMBOBOX-017 | 6 |
| COMBOBOX-018 | 3 |
| COMBOBOX-101 | 6 |
| COMBOBOX-102 | 8 |
| COMBOBOX-103 | 8 |
| COMBOBOX-104 | 9 |
| COMBOBOX-105 | 7 |
| COMBOBOX-106 | 5 |
| COMBOBOX-107 | 6 |
| COMBOBOX-108 | 8 |
| COMBOBOX-109 | 8 |
| COMBOBOX-110 | 7 |
| COMBOBOX-111 | 7 |
| COMBOBOX-112 | 4 |
| COMBOBOX-113 | 7 |
| COMBOBOX-114 | 6 |
| COMBOBOX-115 | 4 |
| COMBOBOX-116 | 5 |
| COMBOBOX-117 | 7 |
| COMBOBOX-118 | 4 |

Transition coverage: every row of the tables in 7.1 to 7.5 is reached by at least one case. V1 to V3 and V5 to V7 by 001, 002, 005; V4 by 005; V8 to V12 by 002 and 011; V13 and V14 by 015 and 002; V15 by 010; V16, V17, V17b by 111; V18, V19 by 007; V20, V21 by 012; V22 and V23 by 002; V24 to V26 by 001 and 111; V27 and V28 by 016 and 117. Q1 to Q38 by 002, 004, 005, 010, 111 and 117 (Q11 to Q20 by the composition cases of 004). O1 to O30 by 003, 006, 008, 013, 014 and 108 (O20 by 014 and 108). I1 to I14 by 006 and 117. H1 to H8 by 102.

## 10. Assignment boundary

| Item | Value |
| --- | --- |
| Allowed paths | `src/behaviours/combobox/` (index, model, machines, filter, hidden-input projection, strings), `src/elements/combobox.ts`, `src/react/combobox.tsx` (bounded compatibility edits, 11.5), `tests/browser/combobox.spec.js`, `docs/components/combobox.md`, `docs/implementation/contracts/combobox.md`, `docs/implementation/reports/combobox.json` (all under `packages/design-system/`) |
| Forbidden shared paths | as `assignments-combobox.json`: `package.json` files, `src/internal/` (so `internal/position.ts` stays untouched), `src/elements/base.ts`, `tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, `docs/implementation/` except this contract and the report. The dependency families (`listbox`, `popover`, `form`, `text-field`) are used through their public interfaces and are not edited |
| Browser spec | `tests/browser/combobox.spec.js`, plain JavaScript, one file, test port 43213, projects chromium, firefox, webkit |
| Commands | as `conventions.md` section 10 with `KEEL_TEST_PORT=43213 KEEL_TEST_OUTPUT=test-results/combobox`; three-engine run with `--workers=1`; `npx tsc -p tsconfig.json --noEmit`; `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/combobox src/elements/combobox.ts src/react/combobox.tsx tests/browser/combobox.spec.js` |
| Documentation | `docs/components/combobox.md`: consumer page (markup, options, events, value display, form behaviour, filtering, limits, the native variant's subset, migration from the narrow combobox), every example taken from a fixture in the spec. The orchestrator replaces the Combobox section of `docs/contracts.md` at integration |
| Evidence output | `docs/implementation/reports/combobox.json` in the `templates/worker-report.json` shape: requirement results per engine, commands and exit statuses, simulations, source differences, gaps |
| Needed before implementation | **CB-01** (popover `trigger` option) is a shared change in `behaviours/popover` that only the orchestrator can make; without it the fallback anatomy applies (a required, possibly `hidden`, `trigger` part) and rows COMBOBOX-015 (variant **N**), 103 and 101 change. **CB-02** (the `trigger` field of `ui-open-change`) needs central blessing but no code. CB-03 to CB-15 need an answer but not a shared change. **CB-08** is a decision to port, not a dependency |
| Blocked dependencies | none beyond the above |

## 11. Differences, proposals, gaps and approval

### 11.1 Source differences (orchestrator-classified when approved)

| ID | Source behaviour | Keel behaviour | Reason and authority | Cases |
| --- | --- | --- | --- | --- |
| SD-1 | Enter calls `preventDefault()` whenever the popup is open | prevented only when it selects the highlighted option or commits a custom value; otherwise the popup closes, the query reverts and native submission proceeds | Brief behaviour list; CB-06 | 004 |
| SD-2 | Tab commits the highlighted option (`state.commit()`) | Tab selects nothing; the blur rule applies | Brief ("Tab closes without inventing selection") and the legacy combobox; CB-05 | 013 |
| SD-3 | Escape sometimes continues propagation (so an enclosing dialog also closes) | Escape is consumed when it closes the popup or reverts the query, and otherwise not handled | The DOM has no selective propagation; shared rules 8; CB-07 | 013 |
| SD-4 | `onChange` and `onInputChange` are the value and query callbacks for every mode and ownership | cancelable `ui-value-request` and `ui-input-request`; `ui-value-change` only for uncontrolled changes; no query change event | Shared rules 7, D-044, text-field TF-03 | 002, 113 |
| SD-5 | The popup opens from a React effect: an accepted edit opens it only when the list is non-empty then; later items reopen it only after `closedDueToEmpty` | an armed open intent: opens at once or at the first item to arrive; disarmed by dismissal, blur, Tab, a pick, `disabled`, `readonly` | A DOM collection has no render effect; makes COMBOBOX-014 testable; CB-12 | 003, 008, 014, 108 |
| SD-6 | After a pick with both channels controlled nothing is raised; with one controlled the query follows the acceptance | the `select` query request is raised at the gesture in every combination | One protocol for all four combinations; CB-15 | 002, 005 |
| SD-7 | `selectedItems` come from the full collection, so a filtered-out selected item keeps its text; an absent item drops out | a label memory keeps the last known label of each selected key while its item is absent from the DOM | The host filters by removing items from the DOM; brief 010 asks for retained known labels | 010, 102 |
| SD-8 | Keys are `string \| number`; a number stays a number | Keys are strings; numbers are coerced; `1` and `'1'` are one key | The DOM carries strings; listbox SD-1; select SEL-03 | 001 |
| SD-9 | The default filter runs when `items` is uncontrolled; the displayed collection is the filtered one | `filter: 'host'` by default; built-in filtering hides items with `hidden`, frozen while closed | CB-11; the orchestrator note "the host filters by default" | 009, 107 |
| SD-10 | `onOpenChange(isOpen, menuTrigger)`; no controlled open | `ui-open-change {open, trigger?}` on the platform `toggle` task (coalescing within a task); no `open`, no `ui-open-request`; dismissals are not vetoable | D-018 (does not apply: the pinned ComboBox has no controlled open), CB-02 | 003, 113 |
| SD-11 | `onFocus`, `onBlur`, `onFocusChange` and `data-focused` track the combobox, ignoring a blur into the button or popover | the browser's `focusin`, `focusout` and `:focus-within`; no mutable duplicate; the blur rule ignores a blur into the trigger, the popup or a `remove` control | Shared rules 10 | 106 |
| SD-12 | `data-required` on the root; `data-placeholder` on `ComboBoxValue` | no token for required (native `required` or `aria-required`); `data-ui-state="empty"` on the value part | The common vocabulary has no `required`; select SD-7, SD-8 | 102, 110 |
| SD-13 | Validation is committed on blur from React state | a native `change` that precedes a blur revert can commit the display once for the text as typed; the blur commit corrects it | The browser fires `change` before `blur`; 5.8 | 008 |
| SD-14 | `Mod+A` in an open multiple popup requests `'all'`, which the state ignores | the same: ignored; the key in the input stays native text selection | Parity, noted so the listbox's `select-all` request is not mistaken for a gap | 005 |
| SD-15 | A late label updates the text through `setInputValue`, which notifies `onInputChange` | the text follows silently (no request) | The follow is not a user gesture; `refresh()` and `update()` never emit | 010 |
| SD-16 | `ComboBoxValueRenderProps.selectedItems` hands the application's objects | host mode hands item elements and labels | The DOM collection holds no objects (select SD-14) | 102 |

### 11.2 Proposals (not approved until the orchestrator decides)

| ID | Proposal | Affects |
| --- | --- | --- |
| P-1 | The controller creates and owns hidden inputs for key-mode submission (CB-03) | 2.5, 5.5, 007 |
| P-2 | Popover option `trigger` for button-less comboboxes (CB-01) | 2.2, 015, 103 |
| P-3 | `ui-open-change` carries `trigger` on open (CB-02) | 3.4, 003, 113 |
| P-4 | Host-rendered value content through `ui-view-change` and `refresh({viewRevision})`, with `remove` controls (CB-04) | 102, 012 |
| P-5 | `remove(key)`, `clear()`, request reasons `clear`, `custom`, `remove` and the `label` and `key` fields (CB-04) | 3.4, 012, 111 |
| P-6 | Host-owned `loading`, `stale`, `result` projections (CB-09) | 8.1, 011 |
| P-7 | Port the five source messages for every locale (CB-08) | 6.5, 109 |
| P-8 | Default host filtering; built-in filtering writes `hidden` (CB-11) | 5.7, 107 |
| P-9 | Label memory | 2.3, 010 |
| P-10 | The armed open intent (CB-12) | 5.3, 7.3, 108 |
| P-11 | `hideOutside` while open (CB-13) with the kept parts of 6.4 | 6.4, 103 |
| P-12 | `focus()` and `autoFocus` | 3.3, 106 |
| P-13 | Fixed popover settings (`triggerType: 'combobox'`, managed dismissal through `shouldCloseOnInteractOutside`, `restoreFocus: false`, anchor group or input) | 6.4, 103 |

### 11.3 Named evidence gaps (no passing case)

| ID | Gap | Missing |
| --- | --- | --- |
| G-1 | **Mounted-subset popups** (listbox `source`, virtualised collections): not exposed by ComboBox in this revision. The pass-through interface would be `source?: ListBoxCollectionSource`, with `entries()` also feeding ComboBox's collection model and label memory | the virtualizer family and a virtualised fixture |
| G-2 | **Link and action items** (source `linkBehavior: 'selection'`, `itemBehavior: 'action'`): invalid input here (CB-14) | a decision to support them; the listbox already has the action path |
| G-3 | **Browser form state restoration** (back and forward) of the visible input | a real browser profile |
| G-4 | **Physical touch, the on-screen keyboard, the source's iPad virtual-click quirk (`onTouchEnd` at the input's centre) and screen-reader behaviour** | physical devices and assistive technology; `(touch)` is emulated input |
| G-5 | **Popup scrolling and paging** (`PageUp`, `PageDown` over a scrolling list, `scrollIntoView` of the highlight, real `scroll-offset` load-more geometry) | authored layout; the unstyled page cannot scroll the listbox (listbox 11.4) |
| G-6 | **Visual appearance** of the popup, the group, the chips and the value | appearance work is out of this phase |
| G-7 | **A combobox inside the `ui-dialog` (modal family) with its stacked isolation** | the modal family's spec owns the cross-family scenario; COMBOBOX-013 and 103 cover a native modal `<dialog>` here |
| G-8 | **Real IME composition in WebKit** | no platform IME; `(sim-ime)` is synthetic there |
| G-9 | **Apple-platform announcements on a non-Apple host** | the platform check runs on whatever the host is, so one branch of 109 is asserted per run |

### 11.4 Recorded smaller points

- `validationState` (deprecated alias of `isInvalid`) is not adopted; `invalid` replaces it.
- `onSelectionChange` has no separate callback: `ui-value-change` (uncontrolled) and the request cover it.
- The source's `shouldCloseOnBlur` state option (default `true`) is not an option here: the blur rule always runs.
- `setValue`, `setSelectedKey` and `setInputValue` are not exposed: controlled mode is the programmatic path; a setter would be a second owner.
- ComboBox dispatches no native `input` or `change` event when the committed value changes (source parity); a host that listens for form `change` events must listen for `ui-value-change` or `ui-value-request`.
- In text mode with multiple selection only the text is submitted (source parity); a host that wants the keys as well must supply its own `name`d control.
- A runtime change of an enclosing `fieldset`'s `disabled` is observed at the next `refresh()`, option update or interaction; the browser's own submission and `:disabled` styling are immediate.
- Intl list formatting uses `Intl.ListFormat` with `{type: 'conjunction', style: 'long'}`, as the source's `useListFormatter` default; plurals use `Intl.PluralRules`.
- There is no clear button in the source ComboBox (the brief's "where the source has one" does not apply); removal controls and `clear()` cover the capability.
- The input's `placeholder` is the host's native attribute and is not read or written.
- With `inputValue` controlled and `defaultValue` uncontrolled the label of the default key is not written into the text (the host owns the text).

### 11.5 Changes to existing Keel code and breaking changes

Replaced: `src/behaviours/combobox/index.ts` (the narrow controller, 288 lines), `src/elements/combobox.ts` (a hand-written element on `observeParts`; becomes a `UiElement` subclass). Bounded compatibility edits: `src/react/combobox.tsx`. Not touched: `src/internal/position.ts`, which the narrow controller used and the combobox no longer does (positioning is the popover's). The Combobox section of `packages/design-system/docs/contracts.md` is replaced by the orchestrator at integration. The legacy `src/behaviours/combobox/combobox.spec.ts` (a Vitest browser spec that never ran, D-009) imports the narrow API and would stop the typecheck; I propose to **delete it** (superseded by the Playwright suite). Please confirm.

React adapter (bounded edits, no new React API): `ComboboxProps` keeps its own `options: readonly {value, label, disabled?}[]` prop (it no longer extends the controller options) and renders `listbox` and `item` parts with `data-ui-key`; the hidden value input is removed and `name` is passed to the controller; the `onValueChange` and `onInputValueChange` props are mapped to the new request callbacks with the old detail shape (reasons mapped `pointer|touch|pen|keyboard|virtual` to `select`); the status part stays. Documented in `docs/components/combobox.md`.

| ID | Old behaviour | New behaviour | Cases |
| --- | --- | --- | --- |
| B-1 | Items are given as the option `options: [{value, label, disabled}]` and rendered as `data-ui-part="option"` nodes with `data-ui-value` | Items are `item` parts with `data-ui-key` inside a required `listbox` part inside `popup`; the DOM is the collection; the `options` option is removed; legacy markup is rejected with a migration message | 118, 015 |
| B-2 | A hidden input `data-ui-part="value"` with a host `name` carried the value | The controller creates hidden inputs from the `name` option (key mode) or the input carries `name` (text mode); a legacy `value` hidden input is invalid input; `value` is now the optional display part | 007, 118 |
| B-3 | Attributes `value`, `input-value`, `default-open` | Removed (they silently made the element controlled); use `default-value` and `default-input-value`; `value` and `inputValue` are options only | 118, 001 |
| B-4 | `onValueChange` was the request callback with `reason` `select`, `clear`, `reset` and a `label`; `onInputValueChange` reasons `input`, `select`, `blur`, `clear`, `reset`; `onOpenChange(open)` | `onValueRequest` (reasons `pointer`, `touch`, `pen`, `keyboard`, `virtual`, `clear`, `custom`, `remove`, `reset`; `label` kept), `onValueChange` after an accepted uncontrolled change, `onInputRequest` (adds `composition`, `commit`, `escape`), `onOpenChange(open, trigger?)` | 113 |
| B-5 | `getState()` returned `{value, inputValue, label}` | Removed; readouts `value`, `inputValue`, `isOpen`, `isEmpty`, `selectedText`, `composing`. `show()`, `hide()`, `clear()` are kept | 116, 118 |
| B-6 | `side`, `align` and the other `PositionOptions` at the top level of the options | Under `popover` (placement subset); positioning is the shared overlay service | 103 |
| B-7 | The popup was `popover="auto"` and light-dismissed on any outside press including the input; `aria-controls` always present; `aria-busy` on the popup | `popover="manual"` with managed dismissal that never closes on a press in the input or group; `aria-controls` only while open; activity on the root (`data-ui-activity`) | 103, 006 |
| B-8 | Item `data-highlighted`, `aria-selected`, `aria-disabled` written by the combobox | The listbox writes `aria-selected`, `aria-disabled` and the `highlighted`, `selected`, `disabled` tokens in `data-ui-state`; `data-highlighted` is no longer written (the preserved CSS must select `[data-ui-state~="highlighted"]`) | 110 |
| B-9 | The status part read "N results available" or "Loading results" | Localised count announcement through the host `status` part; loading text is the listbox's | 109 |
| B-10 | Escape closed the popup only | Escape also reverts the query to the committed label (not to be confused with clearing the selection); Escape with nothing to revert is no longer prevented | 013 |
| B-11 | Typing opened the popup whether or not there were results; arrows opened and navigated | Opening follows `menuTrigger`, vetoes an empty collection unless `allowsEmptyCollection`, and arms the intent (CB-12) | 003, 108 |
| B-12 | Single selection only | Single and multiple selection; sections, rich labels, disabled keys, custom values, validation through the form field | 001, 007, 008 |
| B-13 | The element preserved `defaultValue` and `defaultInputValue` across reconnect through `configuration` | `preserve()` carries the uncontrolled value and query; the reset baseline stays the original default | 016 |

### 11.6 What this draft relies on that I could not check

- That `listbox.highlight(null)` clears the highlight and `aria-activedescendant` in virtual mode and that `highlight('next')` from no highlight is the first enabled item (listbox 6.6); I read the contract and docs, not every branch of `index.ts`.
- That `attachListBox` with `virtualFocus: {owner: input}` and `attachPopover` and `attachField` all on one root tolerate each other's `data-ui-root` writes (text-field TF-08 and select established the pattern for two of the three; popover with field is new).
- That `attachPopover` with `triggerAction: 'none'`, `triggerAttributes: false` and `shouldCloseOnInteractOutside` leaves a press in the input alone, and that its managed Escape listener honours `defaultPrevented` set by ComboBox's own handler (popover 5.4). If either fails, the matching rows of COMBOBOX-006 and 013 are the first evidence and I will return a precise issue rather than weaken them.
- That `hideOutside` keeps a live `status` region exposed when it is in the `keep` list (overlay.ts reads it; not run).
- That the file page's browser context can be touch-enabled; otherwise gap G-4 absorbs the `(touch)` rows.
- The source's locale strings for `buttonLabel`, `listboxLabel`, `countAnnouncement`, `selectedAnnouncement`, `focusAnnouncement` (34 locales, CB-08): I read the English file and counted the directory (34 entries), not the others.
- That a trusted pointer press on a `remove` control keeps focus in the input in all three engines when `mousedown` is prevented (D-017 and D-043 note WebKit differences for buttons).

### 11.7 Approval

Nothing in this draft is approved. Items needing a decision: CB-01 to CB-15 (section 0), proposals P-1 to P-13, differences SD-1 to SD-16 and the deletion of the legacy `combobox.spec.ts` (11.5). The worker returns to this file for any contract change after the freeze (`contract-compilation.md`, "Contract change control").

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 8f72331. These amendments override anything above that conflicts with them.

- **A-1 (CB-01).** Implemented centrally under the name `triggerElement` (decision D-060, POPOVER-117): `attachPopover(root, { triggerElement: input-or-group, triggerAction: 'none', triggerAttributes: false, ... })`. The `trigger` button part stays optional. `triggerElement` is option-only and fixed per attachment.
- **A-2.** CB-02 (`ui-open-change` carries `{open, trigger?}`; no `ui-open-request`), CB-03 (controller-owned generated hidden inputs, `data-ui-generated="combobox"`), CB-04, CB-09 (no shared loader contract exists; host-owned `loading`, `stale`, `result` as proposed), CB-10, CB-11, CB-12, CB-13 and CB-15 are approved as written.
- **A-3 (CB-05, CB-06, CB-07).** The brief governs where it deliberately differs from the source: Tab closes without committing, Enter consumes submission only when it commits, Escape is consumed only when it closes or reverts. Recorded as compatibility differences SD-1 to SD-3.
- **A-4 (CB-08).** Port the five source messages for every locale into `src/behaviours/combobox/strings.ts` with an Apache-2.0 attribution header.
- **A-5 (CB-14 rejected).** Link items are supported: a link item in the popup listbox navigates on selection through the listbox's link-item behaviour (`docs/components/listbox.md`), as the source opens links on selection; it never becomes the committed value. Add cases. Action items without links remain out of scope because the source ComboBox has no `onAction`.
- **A-6.** Delete the legacy `src/behaviours/combobox/combobox.spec.ts` (a Vitest browser spec that never ran, decision D-009, and imports the old API). Keep the full matrix.
- **A-7.** Remaining SD items and B-1 to B-13 are recorded compatibility differences and breaking changes, not user-approved deviations. The orchestrator updates the Combobox section of `docs/contracts.md` at integration; put migration notes in `docs/components/combobox.md`.
- **A-8.** If a section 11.6 assumption fails during implementation, return a contract issue before weakening a row. Use `pointerPress`/`pointerPressAt` (D-047). Before implementing: delete your untracked draft, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Accepted after the first Phase B report (`ca2d240`).

- **A-R2-1 (section 6.4).** The outside-press predicate also excludes the `value` part, so a removal control inside a host-rendered value does not dismiss the popup.
- **A-R2-2 (custom commits).** With `allowsCustomValue`, Enter commits the typed text once per distinct text; pressing Enter again on the same committed text does not commit again.

## Orchestrator correction (revision 3)

Recorded at integration of `b8ce5fc`.

- **A-R3-1 (hover highlight).** Hover moving the highlight (source `shouldFocusOnHover`) is listbox behaviour, not combobox behaviour. The listbox's `HOVER` transition now accepts virtual focus (listbox revision 2), and the combobox's own popup `pointermove` listener is removed. The combobox passes `shouldFocusOnHover: true` to its listbox.
- **A-R3-2 (section-change announcement).** On Apple platforms the source's `focusAnnouncement` is implemented: when the highlight moves into a different section, the announcer says "Entered group …". The Apple selection announcement is implemented but has no assertion; that is an evidence gap, not a claim.
- **A-R3-3 (coverage level).** Every one of the 298 matrix rows has a named case (`reports/combobox.json`, `matrixReconciliation`). Several cases assert a reduced form of the row's observable list: 009 beyond the count, 103 nested-overlay isolation, 004 real IME only in Chromium (CDP), 006 pointer cancel by a dispatched `pointercancel`, 008 one case per variant. These are recorded as reduced evidence, not full proof.
