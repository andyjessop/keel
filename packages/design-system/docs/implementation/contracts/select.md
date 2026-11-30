# Select family contract

Status: **DRAFT, revision 0, not frozen.** Drafted by the `select` worker (attempt `select-1`) from the brief, the exact source slice, the conventions, the shared rules and the integrated `listbox`, `popover` and `form` families, under decision D-021. The orchestrator reviews, amends, hashes and freezes it before any implementation starts. Anything marked **Proposal (P-n)**, **Source difference (SD-n)**, **Simulation** or **Issue (SEL-n)** is not approved until the orchestrator says so; the worker cannot approve its own omissions.

Reading order: section 0 lists the decisions I need. Sections 1 and 2 say what Select is and what the markup looks like. Section 3 gives the options, commands and events, section 4 maps every source member, and section 5 defines the value channels and the exact form encodings. Sections 6 and 7 cover DOM ownership and the state machines, section 8 the public projections and styles, section 9 the acceptance matrix, section 10 the assignment boundary and section 11 the differences and issues.

## 0. Decisions needed from the orchestrator

Each row says what I will do if the orchestrator answers "go with the recommendation". Detail is in the section named.

| ID | Question | Recommendation | Section |
| --- | --- | --- | --- |
| SEL-01 | **Several writers of `data-ui-state` on one root.** Select composes three controllers on one root: popover writes `data-ui-state` (`disabled`, `open`), `attachField` writes it (`disabled readonly invalid empty dirty touched`) and Select needs `open`, `disabled`, `invalid` and `empty` itself. `projectTokens` replaces the whole attribute, so the writers overwrite each other (found by reading `popover/index.ts` `project` and `form/field.ts` `project`). | Shared change, orchestrator-owned: make `projectTokens(life, el, tokens)` merge. The attribute holds the canonical-order union of the token sets of every live lifetime that has projected onto that element (keyed by `life`); a lifetime's set is withdrawn when it is destroyed or projects an empty set; the attribute is removed when the union is empty. No interface change for existing callers. Fallback if declined: a required host `[data-ui-part="overlay"]` wrapper around trigger and popup (popover root) and a required `[data-ui-part="fieldset"]` wrapper around the `input`, label, description and error parts (field root), with Select writing the root tokens itself. That changes the anatomy in 2.1 and the matrix rows 108 and 109 only. The body of this draft assumes the recommendation. | 6.1, 8.1 |
| SEL-02 | **Re-picking the selected item (`allowDuplicateSelectionEvents`).** In single mode the source closes the popup when the user picks the item that is already selected. Listbox sends no request when a gesture changes nothing, so Select would never see the gesture. | No listbox change. Select attaches its listbox with `disallowEmptySelection: false` in both modes. In single mode the listbox's own toggle rule turns a gesture on the only selected key into a request for the empty set. Select reads an empty request in single mode as "the user picked the current item again": it refuses the request (the listbox stays controlled), raises no value request and applies the close policy. Nothing else can produce an empty request in single mode (`escapeKeyBehavior: 'none'`, no select-all). An optional, cleaner interface for later: a listbox callback `onSelectionRepeat(detail: {key, reason, originalEvent?})` fired once for a selection gesture whose result equals the committed selection. | 5.4, 7.2 |
| SEL-03 | **Key type.** The source key is `string \| number` and a number stays a number in `onChange`. Listbox keys are strings (listbox SD-1), and a `data-ui-key` attribute can only carry a string. The brief (SELECT-007) asks that "numeric/string keys remain distinct". | Keys are strings throughout, as in listbox. A supplied number is coerced with `String(n)`; `1` and `'1'` are one key; `'1'`, `'01'` and `'1.0'` are three. Requests, changes, readouts and FormData report strings. Record this as source difference SD-1 and read SELECT-007 as "distinct strings that look like numbers stay distinct and are submitted exactly". A host that needs number identity maps the string back. | 5.2 |
| SEL-04 | **Does `ui-value-change` fire for a controlled select?** Text-field (TF-03) fires it for uncontrolled changes only. Listbox fires it for both. | Follow text-field: uncontrolled only (after a request was not cancelled, and after a form reset changed the value). A controlled host owns acceptance and needs no notification. Never for `update()`. | 3.4, 5.4 |
| SEL-05 | **Modal popup and Tab.** The source Select popup is modal (outside content hidden, scrolling prevented, outside press dismisses). Popover keeps non-modal as its default and offers the source behaviour as `nonModal: false` (popover A-7). Menu uses it and closes on Tab by moving focus to its trigger first (menu A-7, menu 6.6). | Mirror menu: Select attaches the popover with `nonModal: false`. Select's own `keydown` handler for Tab (and Shift+Tab) inside the popup moves focus to the trigger without preventing the key, so the browser continues from the trigger and the focus-out closes the popup before containment applies. If the popover's document-level containment still moves focus back (I could not run this before the contract is frozen), the matrix row SELECT-009 "Tab" fails and I will return a precise issue. | 7.3, 9 |
| SEL-06 | **The native form representation.** A hidden `<select>` gives exact FormData, native validity, reset and browser autofill, and one element carries the `name`, so nothing is submitted twice. It must stay rendered (Safari ignores `display: none` selects for autofill) and must not show in an unstyled page. | Approve P-1 to P-4: (1) the controller writes a documented visually-hidden set of longhand style properties on the native select (section 8.2); (2) the controller owns the `<option>` children of that one `<select>` and creates no other node; (3) one representation for every collection size: the options of the whole collection up to 300 entries, and above that only the empty option and the selected keys (the source switches to hidden inputs above 300; a single representation avoids two submission paths and keeps validity and autofill the same); (4) a `focus` on the hidden select is redirected to the trigger. | 2.2, 5.5, 6.1, 8.2 |
| SEL-07 | **`attachField` focuses its own control.** In native validation mode the form family focuses the `input` part of the first invalid field. For Select that is the hidden `<select>`. The source focuses the trigger. | No form change needed: the redirect in SEL-06 (4) sends that focus to the trigger. A cleaner optional form change: `FieldOptions.focusTarget?: () => HTMLElement`. Also note `touched` can never be set for Select (the field watches `focusout` on the hidden control, which is never focused), so `data-ui-state` never carries `touched`; `dirty` works through `source`. | 5.6, 6.1 |
| SEL-08 | **Placeholder strings.** The default placeholder is localised by the source (`selectPlaceholder` in `react-aria-components/intl/*.json`). | Port the strings for every source locale into `behaviours/select/strings.ts` with the Apache-2.0 attribution, as drop-zone and colour did (D-029, D-030). `placeholder` overrides. If declined, English only plus the override, recorded as a gap. | 3.1, 4.1 |
| SEL-09 | **Rich selected-value content.** The source renders the selected items' own React content in `SelectValue`. | Optional host mode through the existing view protocol: a `value` part marked `data-ui-content="host"` gets `ui-view-change` descriptors and is revealed only after `refresh({viewRevision})`, exactly as form's `error` part. Default mode writes text. Approve as proposal P-5; without it, rich content is a recorded gap. | 2.3, 3.4 |
| SEL-10 | **`aria-required` and `aria-invalid` on the popup listbox.** The brief says required uses semantic attributes, but a button cannot carry `aria-required` or `aria-invalid`. The listbox role supports both. | Proposal P-4: Select writes `aria-required` (when required) and `aria-invalid` (while an error is displayed) on the listbox part. The source writes neither. | 6.1 |
| SEL-11 | **Opening on press down.** The source opens a mouse press on `pointerdown` so that press, drag and release selects. Popover opens on the trigger's click. | Accept as source difference SD-3: open on release; selection on release (`shouldSelectOnPressUp`) still works once open. | 11.1 |
| SEL-12 | **Which close gestures a controlled-open host can refuse.** D-018: a native dismissal (Escape, outside press) cannot be vetoed; only opening, trigger and command closes can. | Confirm; recorded as SD-2 with the cases in SELECT-010. | 11.1 |
| SEL-13 | **Mounted-subset `source`.** Listbox offers `source` for virtualised popups (approved for select). The brief's required scope does not mention virtualisation. | Not exposed by Select in this revision; the collection model is the DOM. Named gap G-1 with the pass-through interface noted. | 11.3 |
| SEL-14 | **`focus()` command.** The source's `ref` and `autoFocus` give programmatic focus. | `select.focus(options?)` focuses the trigger (handle and element, overriding the element's inert native `focus`), and `autoFocus` focuses it once per attachment. | 3.3 |

Inputs checked: worktree `HEAD` is `4c5a396bb178a00492418087341528d1008b13d9`, branch `comp/select`. The SHA-256 values in `assignments-select.json` match the files I read (section 1).

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `select`, Select |
| Owned parts | `Select` (the root, its `trigger`, `popup`, `listbox` and `input` parts and the optional `label`, `description` and `error` parts) and `SelectValue` (the `value` part inside the trigger) |
| Element tag | `ui-select` |
| Direct attachment | `attachSelect(root, options)` from `src/behaviours/select/index.ts` |
| Contract revision / hash | revision 0 / not hashed (`assignments-select.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/select.md`, sha256 `59c3b49de2aae3a7d3acccdd61e732aa5ffb453118fa4b2f7069dcfb2aca3b5e` |
| Repository base commit | `4c5a396bb178a00492418087341528d1008b13d9` (branch `comp/select`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/select.json` (47 records, 724 field rows) |
| Dependencies | `listbox` (contract revision 1, `docs/components/listbox.md`, `src/behaviours/listbox/`: `attachListBox`, its `focusKey` command and controlled `selectedKeys`), `popover` (contract revision 1, `docs/components/popover.md`, `src/behaviours/popover/`: `attachPopover`, the open-intent protocol, `triggerType: 'select'`, `popupType: 'listbox'`, `nonModal: false`), `form` (contract revision 1, `docs/components/form.md`, `src/behaviours/form/`: `attachField`, `observeFormValidation`). All three are contained in the base commit. |
| Capabilities | K01 native `<select>` and `<button>` semantics, K04 modality (through popover and listbox), K05 roving focus (inside the listbox), K06 keyboard policy and typeahead (closed trigger), K07 value channel and open-intent channel, K08 stable collection identity, K09 selection policy (single and multiple, through listbox), K12 naming, description, validation, K13 submission, reset, restoration, K14 popup surface (through popover), K19 locale (placeholder, list formatting, typeahead collation), K28 attachment lifecycle, K29 state projection |
| Shared services used | `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`, `generateId`, `setText`, `setValue`), `machine.ts`, `scope.ts`, `events.ts` (`emit`), `collection.ts` (`scanCollection`, `CollectionError`), `navigation.ts` (`createTypeahead`, `isTypeaheadKey`, `moveForKey`, `directionOf`, `textLabel`), `field.ts` (`mergeTokens`, `formOf`, `observeFormReset`, `disabledByForm`), `locale.ts` (`localeOf`), `state.ts` (`projectTokens`, `projectActivity`), `elements/base.ts`; `behaviours/listbox` (`attachListBox`), `behaviours/popover` (`attachPopover`), `behaviours/form` (`attachField`, `observeFormValidation`) |
| Implementation level | Level 1: a native `<select>` (the **native variant**, no JavaScript from this family, capability subset in 2.4). Level 4: the **rich variant** (`ui-select`, `attachSelect`) in single and multiple modes, composing a native button, a native popover, a listbox and one hidden native `<select>`. No level 5 renderer: Select generates no nodes except the `<option>` children of its own hidden `<select>` (P-2). |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files, not inferred from declarations:

- [Select.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Select.tsx): the root is a `div`; validation behaviour is `props.validationBehavior ?? FormContext.validationBehavior ?? 'native'`; root `data-focused`, `data-focus-visible`, `data-open`, `data-disabled`, `data-invalid`, `data-required`; the hidden select is rendered inside the root; `SelectValue` renders the selected items' content (a list formatter joins several), or the placeholder (`placeholder ?? 'Select an item'`, localised), with `data-placeholder` when no item is selected; the popover is placed `bottom start`; the listbox is named by the label.
- [useSelectState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/select/useSelectState.ts): `shouldCloseOnSelect` defaults to `selectionMode === 'single'`; the list state has `disallowEmptySelection` in single mode and `allowDuplicateSelectionEvents: true`; single mode with an array value displays its first key; selecting commits validation and closes when the policy says so; `open()` and `toggle()` do nothing when the collection is empty unless `allowsEmptyCollection`; the controlled value channel is `useControlledState(value, defaultValue, onChange)`.
- [useSelect.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/select/useSelect.ts): trigger name is `valueId`, then the label (and the trigger's own id when only `aria-label` exists); ArrowLeft and ArrowRight select the previous and next key of a closed single select; typeahead selects (`useTypeSelect`), disabled in multiple mode; clicking the label focuses the trigger; `menuProps` pass `autoFocus`, `shouldSelectOnPressUp: true`, `shouldFocusOnHover: true`, `disallowEmptySelection: true`; blur and focus change only while closed.
- [HiddenSelect.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/select/HiddenSelect.tsx): a visually hidden (not `display: none`) `<select tabindex="-1" aria-hidden>` with a leading empty option, one option per item up to 300 items (hidden inputs above that), `multiple` in multiple mode, `required` only in native validation mode, `name`, `form`, `autoComplete`, `disabled`, reset to the default through `useFormReset`, and `onChange`/`onInput` setting the value (autofill).
- [useFormReset.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/useFormReset.ts) and [useFormValidationState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/form/useFormValidationState.ts): reset calls `onReset(default)` unless the event was default-prevented; `validate` is not called for a null value; commit on selection; native mode displays the committed result, aria mode displays client errors in real time. The validation model is the `form` family's, already mapped in `contracts/form.md` section 4.2.
- Audit sections: "Shared collection contract", "Select", "Forms and validation", "Shared contracts" (value ownership, availability and validation, forms, composition) and "Parts outside the family navigation". Claim C13.

I read these files as text. I did not execute any downloaded code.

### 1.1 What is being built, in one paragraph

Select is a button that shows the current value, a popup holding a listbox, and one native `<select>` that carries the form value. The host writes all of that markup and owns the item data. The trigger opens the popup (popover family), the listbox (listbox family) shows the items and reports which one the user picked, and Select decides what that means: a value request in single or multiple mode, a close or no close, a displayed label, a form entry and a validity state. Select adds no keyboard or selection algorithm of its own for the popup; it adds the closed-trigger behaviour (open keys, typeahead, left and right stepping), the value channel, the form representation and the glue between the three dependencies.

## 2. Public anatomy

### 2.1 Element form (rich variant)

```html
<form id="pets">
  <ui-select name="animal" placeholder="Choose an animal" required>
    <span id="animal-label" data-ui-part="label">Animal</span>
    <button type="button" data-ui-part="trigger"><span data-ui-part="value"></span></button>
    <span data-ui-part="description">Pick the closest match.</span>
    <span data-ui-part="error" hidden></span>
    <div id="animal-popup" data-ui-part="popup">
      <div data-ui-part="listbox">
        <div data-ui-part="item" data-ui-key="cat">Cat</div>
        <div data-ui-part="item" data-ui-key="dog" data-ui-text="Dog">Dog</div>
        <section data-ui-part="section" data-ui-key="birds" aria-label="Birds">
          <div data-ui-part="header">Birds</div>
          <div data-ui-part="item" data-ui-key="owl" data-ui-disabled>Owl</div>
        </section>
        <div data-ui-part="empty" hidden>No animals.</div>
        <div data-ui-part="load-more" hidden>Loading more animals</div>
        <div data-ui-part="status"></div>
      </div>
    </div>
    <select data-ui-part="input"></select>
  </ui-select>
  <button type="submit">Save</button>
</form>
```

```js
import '/build/elements/select.js';

const select = document.querySelector('ui-select');
select.options = {
  selectionMode: 'single',
  defaultValue: 'cat',                 // uncontrolled; use `value` for controlled (null is a controlled empty value)
  disabledKeys: ['dog'],
  validate: (value) => (value === 'owl' ? 'Owls are not available.' : true),
};
select.addEventListener('ui-value-request', (event) => {
  // event.detail: { value: 'dog' | null (single) or string[] (multiple), reason, originalEvent? }
  // event.preventDefault() refuses an UNCONTROLLED request; a controlled select waits for the host
});
select.addEventListener('ui-open-change', (event) => console.log(event.detail.open));
```

The element has no required attribute. Everything listed in 3.1 as an attribute can also be set through `.options`. The `ui-select` element is not itself focusable and is not form-associated: it contributes nothing to a form except through its `input` part.

### 2.2 Parts and selectors (instance scoped)

All selectors are instance scoped (`owned`, `part`, `optionalPart` from `controller.ts`): a part inside a nested instance root (`[data-ui-root]` or any `ui-*` descendant) belongs to that nested instance. The listbox part becomes a nested instance root (`data-ui-root="listbox"`) as soon as Select attaches it, so the items' own `label`, `description`, `header`, `empty`, `load-more` and `status` parts never collide with Select's. **Attachment order matters for that reason** (section 7.5): required parts first, then the listbox, then the optional Select parts.

| Part | Selector | Required | Repeated | Rules |
| --- | --- | --- | --- | --- |
| Root | the `ui-select` element, or the connected element passed to `attachSelect` | yes | no | Receives the attachment lifetimes (`select`, `popover`, `form-field`), the root `data-ui-state` projection, the label click handler and the `focus` redirect. It must not carry `data-ui-part="field"` (an enclosing `ui-form` would try to bind it as a text field; `ui-*` roots are skipped, a plain direct-attach root is not). |
| `trigger` | `[data-ui-part="trigger"]` | yes | no | A native `<button>`. Give it `type="button"`; the popover cancels the click default anyway (popover contract), so a `type="submit"` trigger would not submit, but do not rely on it. The popover writes `aria-expanded`, `aria-controls`, `aria-haspopup="listbox"`, `popovertarget` and `disabled`. Select writes `aria-labelledby` and `aria-describedby` (6.1). |
| `value` (SelectValue) | `[data-ui-part="value"]` | yes | no | Inside the trigger (checked: outside it is invalid input). Text mode: Select owns its text content (the selected labels or the placeholder). Host mode (`data-ui-content="host"`, P-5): the host renders it (2.3). |
| `popup` | `[data-ui-part="popup"]` | yes | no | Contains the listbox part. Needs a stable `id`; a missing one is generated (`ui-select-<n>`, controller-owned, removed on destroy). The popover writes `popover` (`auto` with `nonModal: false`), `data-ui-trigger="select"`, geometry and `data-ui-placement`. |
| `listbox` | `[data-ui-part="listbox"]` inside `popup` | yes | no | A **plain element** (a `div`). Select attaches the listbox behaviour to it directly (`attachListBox`). A `ui-listbox` element here would attach twice and is invalid input. It holds the listbox family's parts exactly as `docs/components/listbox.md` describes: `item`, `section`, `header`, `empty`, `load-more`, `status`. Items are options only: no link items (`<a href>`), no interactive content (listbox 2.5), no `data-ui-action`. |
| `input` | `select[data-ui-part="input"]` | yes | no | The native form representation (2.5). A `<select>` with no children and no `multiple`, `name`, `form`, `required`, `disabled` or `autocomplete` of its own: Select writes all of them. Only the form family's own part name is used so that `attachField` finds it. |
| `label` | `[data-ui-part="label"]` | no | at most one | A `span` or other non-labelling element. **Do not give it `for` or use `<label for="trigger">`**: the browser would click the button and open the popup. Select writes a generated `id` if missing and a click handler that focuses the trigger without opening it (source `onClick`). |
| `description` | `[data-ui-part="description"]` | no | at most one | Form family part: generated `id` if missing; referenced from the trigger's `aria-describedby`. |
| `error` | `[data-ui-part="error"]` | no | at most one | Form family part: `hidden` and its text are owned while the field shows an error; its id joins the trigger's `aria-describedby` only while an error is displayed. `data-ui-content="host"` on it selects the form family's host-content mode, unchanged. |

### 2.3 The selected value display (`SelectValue`)

- **Text mode (default).** Select writes the value part's text with `setText`: the label of the selected item (single), the selected labels joined by `Intl.ListFormat(locale, {type: 'conjunction', style: 'long'})` in value order (multiple), or the placeholder when no selected key has an item (the source's `isPlaceholder`). A selected key that has no item (unloaded, filtered out, removed) contributes no text: this is the **unresolved-label policy** (SD-6, same as the source, which filters `selectedItems`). It keeps the value, the form entry and the root state; only the label is missing, and it appears as soon as an item with that key exists. The label of an item is its `data-ui-text`, else its normalised text content (`textLabel`).
- **Host mode (P-5).** With `data-ui-content="host"` on the value part, Select writes nothing into it. It dispatches `ui-view-change` (non-cancelable, `{view, revision, reason}`) on the root whenever the displayed selection changes, and withholds the part exactly as the form family does for its error part: the value part carries `hidden` (written by Select, restored on destroy) until `refresh({viewRevision})` acknowledges the newest revision. `view` is `{value: HTMLElement, selected: readonly {key, label, element}[], selectedText, isPlaceholder}` where `element` is the item element (the host may clone from it). The host renders with plain DOM operations; the descriptor never carries live state to mutate. Without a `ui-select` or an attachment nothing issues revisions. A plain `refresh()` reconciles but does not acknowledge. Revisions are monotonic within one live owner and start at 1.
- The value part is described in `aria-labelledby` of the trigger (6.1), so the accessible name of the trigger is the current text followed by the label, as in the source.
- The placeholder is a presentation of an empty display. It is never a collection item, never an option of the listbox, and the hidden select's blank option is a separate thing (5.5).

### 2.4 The native variant (level 1) and its capability subset

A plain `<select>` with a `<label>` is the right choice when the following is enough. It needs no import from this family and is tested natively (SELECT-001).

| Capability | Native `<select>` | `ui-select` rich variant |
| --- | --- | --- |
| Single and multiple selection, keyboard, typeahead | yes, platform behaviour | yes, Keel behaviour |
| FormData, required, validity, reset, `form` attribute, `autocomplete`, disabled fieldsets | yes | yes, through the hidden select |
| Placeholder as a non-selectable first option | yes (a disabled empty option) | yes (display text, not an option) |
| Option groups | `<optgroup>` | sections with headers |
| Value request and acceptance protocol (controlled value) | no | yes |
| Controlled and observed open state, popup placement control | no | yes |
| Rich option or value content, multiple-value display as one string | no | yes (content in items; host mode for the value) |
| Async loading, empty state, unloaded selected keys | no | yes |
| Validation display, server errors through `ui-form` | native bubble only | yes |

The native variant makes no claim beyond this table. The rich variant never wraps or replaces an authored native select: it creates its own hidden one.

### 2.5 The hidden native `<select>` (the form representation)

The `input` part is the **only** element that carries `name`, `form`, `required`, `disabled`, `autocomplete` and the value, so a form submits each entry once. It is `aria-hidden="true"` and `tabindex="-1"`, visually hidden by the style properties in 8.2, and never receives focus from a user (a script or the form family focusing it is redirected to the trigger, 6.1). Select owns its `<option>` children (P-2) and nothing else in it:

- single mode: a first `<option value="">` with the text ` ` (the placeholder-label option, so the browser treats an unselected select as `valueMissing` when `required`), then one option per collection entry, then one option per selected key that has no entry (value and text are the key), so the select always holds the accepted value;
- multiple mode: no blank option, same entries and unresolved keys, `multiple` set;
- an option's `value` is the key, its text is the entry's label, its `selected` state follows the accepted value and its `defaultSelected` state (the `selected` attribute) follows the default value, so a native form reset restores the default without script;
- no `disabled` on options (the source does not either: a disabled option that is selected would not submit);
- above 300 entries only the blank option, the selected keys and the unresolved keys are created (P-3). Autofill of an unlisted value is then unavailable; FormData, validity and reset are unchanged.

The select is rebuilt only when its key list, labels or selected set differ from what it holds.

### 2.6 Direct attachment

```js
import { attachSelect } from '/build/behaviours/select.js';

const handle = attachSelect(root, {
  selectionMode: 'multiple',
  defaultValue: ['cat'],
  name: 'animals',
  onValueRequest: (request) => request.value.length <= 3,   // false refuses (uncontrolled only)
  onValueChange: (change) => save(change.value),
  onOpenChange: (open) => track(open),
});
handle.update({ selectionMode: 'multiple', name: 'animals', placeholder: 'Pick up to three' }); // a complete snapshot; omitted fields revert to defaults
handle.show('last');   // command
handle.refresh();      // reconcile DOM changes now
handle.destroy();      // idempotent
```

`attachSelect` requires a connected root and rejects a second attachment of the same behaviour on the same root (`Error: select is already attached`). The behaviour module has no top-level `window`, `document` or `HTMLElement` use and no registration. Direct attachment takes callbacks; the element replaces them with the events in 3.4.

### 2.7 Invalid structure and what happens

| Input | Direct attachment | Element |
| --- | --- | --- |
| A required part missing or duplicated (`trigger`, `value`, `popup`, `listbox`, `input`) | throws `Error` naming the part, leaves no lifetime behind | waits: `data-ui-ready="false"`, no error (the base's waiting state); attaches when the part arrives |
| `value` not inside `trigger`; `listbox` not inside `popup`; `trigger` not a native button; `input` not a `<select>`; `listbox` is or contains a `ui-*` listbox root | throws | reported with `reportError`, `data-ui-ready="false"`, retries on any subtree change, `.options` assignment or attribute change (D-025) |
| Missing, empty or duplicate `data-ui-key`, a key equal to a section key, nested section, interactive item content, a link item | throws (`CollectionError`, `ListBoxStructureError`) | same as the row above |
| Dynamic invalidity after a successful attach | n/a | listbox's rule: reported once per distinct message, last valid snapshot kept, `data-ui-ready` stays `true` (listbox SD-12) |
| More than one `label`, `description` or `error` part | throws (`attachField`) | reported, not ready |

Required-part identity is `[trigger, value, popup, listbox, input]`. Replacing one while connected reattaches the controller and carries the uncontrolled value across, as a reconnect does.

## 3. API

### 3.1 Options (`SelectOptions`)

All options are optional. `update(options)` replaces the complete snapshot; an omitted field reverts to its default. Notification callbacks (`onValueRequest`, `onValueChange`, `onOpenRequest`, `onOpenChange`, `onLoadMore`, `onViewChange`) exist only on direct attachment; the element replaces them with the events in 3.4. A key is a string; a number is accepted and coerced with `String(n)` (SD-1).

| Option | Attribute | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `selectionMode` | `selection-mode` | `'single' \| 'multiple'` | `'single'` | Source default. The source type also admits `'none'` through the collection type; Select does not (an invalid value is a `TypeError` on `update`/attach, an ignored attribute on the element). A change by `update` renormalises the committed value silently (5.2). |
| `value` | none | single: `string \| number \| null`; multiple: `readonly (string \| number)[]` | `undefined` | Controlled when not `undefined` at the first attachment, fixed for the attachment. `null` is a controlled empty value in single mode; in multiple mode `null` is read as `[]`. Normalisation in 5.2. |
| `defaultValue` | `default-value` (a single key) | same types | none (`null` / `[]`) | Uncontrolled initial and reset value. Applied once per attachment (not by `update`). Ignored when `value` is defined. |
| `selectedKey`, `defaultSelectedKey` | none | `string \| number \| null` | `undefined` | Deprecated source aliases of `value` and `defaultValue`, single mode only, lower precedence than the canonical option. They are resolved into `value`/`defaultValue` before the machine sees them: no second owner. |
| `disabledKeys` | none | `Iterable<string \| number>` | empty | Keys that cannot be focused or selected in the popup and are skipped by typeahead and stepping. A selected key stays selected when disabled. Host disabled markup (`data-ui-disabled`, native `disabled`, `aria-disabled="true"`) counts too. |
| `disabled` | `disabled` | boolean | `false` | Source `isDisabled`. Disables the trigger (the popover writes its `disabled`), vetoes every way of opening, closes an open popup, disables the hidden select (no FormData entry). |
| `required` | `required` | boolean | `false` | Source `isRequired`. In native validation mode the hidden select is `required`; in aria mode it is not, and `aria-required` is written (6.1). |
| `invalid` | `invalid` (presence = `true`) | boolean | `undefined` | Source `isInvalid`: controlled invalid state of the form family. `undefined` means not controlled. |
| `validate` | none | `(value: string \| readonly string[]) => string \| readonly string[] \| boolean \| null \| undefined` | none | Source `validate`. Synchronous. Called with the accepted value (a string in single mode, an array in multiple mode) and **not called for an empty value** (source: `value == null`). A string or array of strings is the error; `true`, `null`, `undefined` and `false` mean valid. Select passes `attachField` a stable wrapper so the form family's memoisation holds. |
| `validationBehavior` | `validation-behavior` | `'native' \| 'aria'` | the form's, else `'native'` | Source default is `'native'` for the component (`'aria'` for the hook). Order: this option, the wrapper attribute `data-ui-validation-behavior` on the root, the owning form's behaviour, `native` (form contract). |
| `name` | `name` | string | none | Written to the hidden select. Absent or empty: the select has no `name` and submits nothing. Also the key of server errors. |
| `form` | `form` | string (an id) | none | Written to the hidden select. The id of a `<form>` in the same document; without it the select belongs to its ancestor form, if any. An id that matches no form leaves the select without a form (native). |
| `autoComplete` | `autocomplete` | string | none | Written to the hidden select's `autocomplete`. |
| `placeholder` | `placeholder` | string | localised `Select an item` (SEL-08) | Display text for an empty selection. An empty string is a valid placeholder (nothing shown). |
| `shouldCloseOnSelect` | `close-on-select` (presence = `true`; `false` through `.options`) | boolean | `selectionMode === 'single'` | Source default. Evaluated per selection gesture. |
| `allowsEmptyCollection` | `allows-empty-collection` | boolean | `false` | When false, an open request with no options is vetoed. |
| `open`, `defaultOpen` | none, `default-open` | boolean | `undefined`, `false` | Source `isOpen`, `defaultOpen`. Host open **intent**. `open` defined at the first attachment selects controlled intent, fixed for the attachment. Mapped to the popover protocol unchanged (5.3). |
| `autoFocus` | `auto-focus` | boolean | `false` | Focuses the trigger once per attachment after the first reconciliation. |
| `loading` | `loading` | boolean | `false` | Host-owned: a load is in flight. Passed to the listbox (its `load-more` part) and projected as root `data-ui-activity`. |
| `scrollOffset` | `scroll-offset` | number >= 0, finite | `1` | Passed to the listbox. |
| `popover` | none | `Pick<PopoverOptions, 'placement' \| 'offset' \| 'crossOffset' \| 'containerPadding' \| 'shouldFlip' \| 'maxHeight' \| 'boundaryElement' \| 'shouldUpdatePosition' \| 'skipAnimation'>` | `{}` | The popover part's own settings. Select fixes the rest: `triggerType: 'select'`, `popupType: 'listbox'`, `nonModal: false`, `closeOnFocusOut: true`, `restoreFocus: true`, `initialFocus: 'none'`, `triggerAction: 'toggle'`, `triggerAttributes: true`, `keyboardDismissDisabled: false`. The default placement is the popover's `bottom start`, as the source. |
| `messages` | none | `Partial<{loadingMore: string; noResults: string}>` | English | Passed to the listbox. |
| `onValueRequest(request)` | element: `ui-value-request` | `(request: SelectValueRequest) => boolean \| void` | none | `false` refuses an uncontrolled request. |
| `onValueChange(change)` | element: `ui-value-change` | `(change: SelectValueChange) => void` | none | After an accepted uncontrolled change (SEL-04). |
| `onOpenRequest(request)`, `onOpenChange(open)` | element: `ui-open-request`, `ui-open-change` | popover shapes | none | Popover protocol. |
| `onLoadMore(detail)` | element: `ui-load-more` | `{reason: 'sentinel'}` | none | Forwarded from the listbox. |
| `onViewChange(change)` | element: `ui-view-change` | `{view, revision, reason}` | none | Host mode of the value part only (P-5). |

`restoredValue` is an internal option the element's `preserve()` sets so that an uncontrolled selection survives disconnect, reconnect and structural reattachment without changing the reset baseline (section 7.5). It is not documented API and is ignored when `value` is defined.

Validation (identical for `attachSelect` and `update`): an unknown `selectionMode`, `validationBehavior`; a `value`, `defaultValue` or `disabledKeys` element that is neither a string nor a finite number (or, for the first two, not an iterable of those); a non-boolean flag; a non-function callback or `validate`; a negative or non-finite `scrollOffset`; a `popover` entry outside the allowed list or rejected by the popover family's validation; or a switch of control mode (`value` or `open` changing between `undefined` and defined) throws `TypeError` and leaves state unchanged (disposition `rejected`, D-038: the element restores the last accepted snapshot and the error reaches the `.options` setter).

### 3.2 Attributes and precedence

Scalar attributes map to one option field each. Precedence as the base implements it: explicit `.options` field, then attribute, then default; a later attribute change updates that one field; a later `.options` assignment is a new complete snapshot. Booleans use presence (`disabled="false"` is still present). An attribute with an invalid enum value is ignored. `default-value` is a single key; in multiple mode it is read as a one-element array. `observedSubtreeAttributes` is `['data-ui-text', 'data-ui-disabled', 'aria-disabled', 'hidden', 'data-ui-content']`: a host changing an item's label or disabled state, hiding an item or switching the value part to host mode is reconciled. The element does not observe attributes Select or its dependencies write (`aria-*` on the trigger, `data-ui-state`, `popover`, `tabindex`, ...), with the one exception of `aria-disabled` documented in 6.2.

### 3.3 Commands and readouts

| Name | Where | Meaning |
| --- | --- | --- |
| `update(options)`, `refresh(argument?)`, `destroy()` | handle; `refresh` also on the element | Standard shape. `refresh()` reconciles the DOM now. `refresh({viewRevision})` acknowledges a host-mode value render (P-5); a plain `refresh()` does not. |
| `show(focus?)` | handle and element | Requests that the popup open. `focus` is `'first'`, `'last'` or `null` (default `null`) and picks the key that receives focus when the open is observed (7.3). Uncontrolled and allowed: acts through the popover. Controlled: emits `ui-open-request` with reason `command` and waits. Returns nothing. Vetoed (disabled, or empty without `allowsEmptyCollection`): does nothing and emits nothing. |
| `hide()` | handle and element | Requests that the popup close. Same protocol, reason `command`. |
| `toggle(focus?)` | handle and element | `hide()` when the popup is open (or opening), else `show(focus)`. |
| `focus(options?)` | handle and element | Focuses the trigger (`HTMLElement.focus` options). The element overrides its inert native `focus` for this (SEL-14). Does nothing when disabled or detached. |
| `value` | readout | The accepted value: `string \| null` in single mode, a fresh `string[]` in multiple mode. In controlled mode the last accepted host snapshot; it never shows a pending request. |
| `isOpen` | readout | Actual visibility of the popup (`:popover-open`), not intent. |
| `isEmpty` | readout | `true` when the accepted value is empty (single `null`, multiple `[]`). Independent of the placeholder display. |
| `selectedText` | readout | The labels of the selected keys that have an item, joined as displayed (single: the label; multiple: the list-formatted string); `''` when none. The placeholder is not included (source `selectedText`). |
| `validation()` | handle | The displayed validation result `{isInvalid, validationErrors, validationDetails}` of the form family. |

```ts
interface SelectHandle extends Controller<SelectOptions> {      // Controller: update, refresh, destroy
  refresh(argument?: { viewRevision?: number }): void;
  show(focus?: 'first' | 'last' | null): void;
  hide(): void;
  toggle(focus?: 'first' | 'last' | null): void;
  focus(options?: FocusOptions): void;
  readonly value: string | null | string[];
  readonly isOpen: boolean;
  readonly isEmpty: boolean;
  readonly selectedText: string;
  validation(): ValidationResult;
}
```
A command on a destroyed handle does nothing; a readout keeps its last value (SELECT-013).

### 3.4 Events (exact)

All events bubble, are composed, use only names registered in `UI_EVENTS`, and are dispatched on the root. No new event name is needed.

```ts
type ValueReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'typeahead' | 'autofill' | 'reset';

interface SelectValueRequest {
  value: string | null | string[];     // single: the key, or null; multiple: keys in collection order, then keys that have no item, in their previous order
  reason: ValueReason;
  originalEvent?: Event;
}
interface SelectValueChange { value: string | null | string[]; reason: ValueReason }

interface SelectOpenRequest { value: boolean; reason: 'trigger' | 'command' | 'native'; originalEvent?: Event }   // the popover's request, vetoes applied first
interface SelectViewChange {                                        // host mode only
  view: { value: HTMLElement; selected: readonly { key: string; label: string; element: HTMLElement }[]; selectedText: string; isPlaceholder: boolean };
  revision: number;                                                 // monotonic, starts at 1
  reason: 'attach' | 'value' | 'collection' | 'options' | 'refresh';
}
```

| Event | Cancelable | Detail | When |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `SelectValueRequest` | one per eligible user gesture that would change the value (popup pick, closed-trigger typeahead or arrow stepping), one for a native-select edit by autofill, one for a form reset that would change a controlled value |
| `ui-value-change` | no | `SelectValueChange` | after an uncontrolled request was not cancelled (and after an uncontrolled form reset changed the value) |
| `ui-open-request` | yes | `SelectOpenRequest` | the popover's request, after Select's own vetoes (disabled, empty collection) |
| `ui-open-change` | no | `{open: boolean}` | actual visibility, on the platform `toggle` task (popover) |
| `ui-load-more` | no | `{reason: 'sentinel'}` | forwarded from the listbox; single flight is the listbox's rule |
| `ui-view-change` | no | `SelectViewChange` | host mode of the value part |

**Ordering and counts.** A pick in the popup (single, uncontrolled, not cancelled, close on select): `ui-value-request`, `ui-value-change`, then the popover's `ui-open-request` (`value: false`, reason `command`) and, one task later, `ui-open-change {open: false}`. A re-pick of the selected item sends no value request or change, only the close. A refused or cancelled request leaves the value alone and (source parity) still closes. `update()`, `refresh()`, option changes, reconnect and a first attach emit no value request and no value change. Neither notification may be duplicated by overlapping native and synthetic paths (a native `change` on the hidden select from a Select write is not observed as an edit, 7.4). The user opening emits one `ui-open-request` then one `ui-open-change`.

## 4. API mapping (source member to Keel)

Dispositions: **implement**, **native equivalent** (the platform does it), **integration deferred** (React only, no DOM counterpart), **appearance deferred**, **difference** (implemented with a recorded difference), **gap** (named evidence or capability gap). Requirement IDs refer to section 9.

### 4.1 `Select`, `SelectProps` (react-aria-components) and the contexts

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `Select` | A `div` root providing label, button, value, popover, listbox, description and error contexts; hidden select inside | behaviour | `ui-select`, `attachSelect(root, options)`; anatomy 2.1 | 001, 012 | implement |
| `SelectContext`, `SelectStateContext`, `SelectValueContext` | React contexts for slots and state | framework-integration | none: explicit parts and the composed controllers (1.1). A context export is not an HTML element | none | integration deferred |
| `SelectProps.className`, `style`, `render`, `children`, `slot`, `SelectRenderProps` as render-function input | CSS class or style function of render state; render override; children function; slot name | appearance / framework-integration | markup, CSS and the state projections of section 8 | 108 | appearance deferred / integration deferred |
| `placeholder` | Text when empty; `'Select an item'` localised | behaviour | option and attribute `placeholder`; localised default (SEL-08); written into the value part | 006, 101, 109 | implement |
| `onChange` | Called with the new value (`Key \| null` single, `Key[]` multiple) | behaviour | `ui-value-request` (cancelable, `{value, reason}`) and, uncontrolled only, `ui-value-change` | 003, 005, 113 | implement; difference SD-4 (request protocol) |
| `value` | Controlled value; `Key \| null` single, `readonly Key[]` multiple | behaviour | option `value` (not an attribute), string keys (SD-1) | 002, 003, 011, 012 | implement |
| `defaultValue` | Uncontrolled initial value; single falls back to `defaultSelectedKey ?? null`, multiple to `[]` | behaviour | option `defaultValue`, attribute `default-value` (one key) | 002 | implement |
| `selectedKey`, `defaultSelectedKey`, `onSelectionChange` | Deprecated single-value aliases; `onSelectionChange` fires when the key changes | compatibility | options `selectedKey`, `defaultSelectedKey` resolved into `value`/`defaultValue` (single mode, lower precedence). `onSelectionChange` is covered by `ui-value-change` (uncontrolled) and `ui-value-request`; no separate callback | 112 | implement (aliases); difference for the callback |
| `autoComplete` | Hidden select's `autoComplete` | native-platform | option and attribute `autoComplete` / `autocomplete`, written to the hidden select | 104, 105 | implement |
| `disabledKeys` | Items that cannot be selected, focused or interacted with | behaviour | option `disabledKeys`, plus host disabled markup; passed to the listbox | 006 | implement |
| `isDisabled` | Disables the field | behaviour | option and attribute `disabled` (Keel spelling); token `disabled` | 111 | implement |
| `autoFocus` | Focus the trigger on render | behaviour | option and attribute `auto-focus`; focuses the trigger once per attachment | 110 | implement |
| `onFocus`, `onBlur`, `onFocusChange` | Reported for the trigger; blur is not reported while open (focus moved into the popup) | native-platform | native `focusin` and `focusout` bubbling from the trigger and the popup; the root's `:focus-within` is the "focused" state because the popup is a DOM descendant. No custom event | 009 | native equivalent; difference SD-5 |
| `onKeyDown`, `onKeyUp` | Trigger key handlers (the select's own shortcuts run in the same chain) | native-platform | native `keydown` and `keyup` bubbling from the trigger. Select's handlers do not call `stopPropagation` except typeahead's Space capture (6.3) | 005 | native equivalent |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | Forwarded to the trigger button | native-platform | host-authored on the **trigger**; Select merges its own tokens into `aria-labelledby` and `aria-describedby` and restores only its own on destroy | 101, 014 | native equivalent |
| `id` | The trigger's id (the root's id is deleted from DOM props) | native-platform | host-authored `id` on the trigger | 101 | native equivalent |
| `form`, `name` | Hidden select's `form` and `name` | behaviour | options and attributes `form`, `name`, written to the hidden select | 007, 105 | implement |
| `selectionMode` | `'single'` default | behaviour | option and attribute `selection-mode` | 001, 012 | implement |
| `isInvalid` | Controlled invalid state | behaviour | option and attribute `invalid`, handed to `attachField` | 008 | implement |
| `isRequired` | Required before submission | behaviour | option and attribute `required` | 008 | implement |
| `validate` | Returns an error or `true`; shown on submit in native mode, in real time in aria mode | behaviour | option `validate` (3.1) | 008 | implement |
| `validationBehavior` | `'native'` default for the component, from `FormContext` | behaviour | option and attribute `validation-behavior`; wrapper attribute and form behaviour (form family) | 008 | implement |
| `onOpenChange` | Called when open state changes | behaviour | `ui-open-change {open}` (actual visibility) | 010 | implement; difference SD-2 |
| `isOpen`, `defaultOpen` | Controlled and default open state | behaviour | options `open`, `defaultOpen` (intent) with `ui-open-request` (5.3) | 010 | implement; difference SD-2 |
| `shouldCloseOnSelect` | `true` single, `false` multiple | behaviour | option and attribute `close-on-select` | 004 | implement |
| `allowsEmptyCollection` | Allow opening with no items | behaviour | option and attribute `allows-empty-collection` | 006 | implement |
| `dir`, `lang`, `hidden`, `inert`, `translate` (GlobalDOMAttributes) | Forwarded to the root `div` | native-platform | host-authored attributes on the root element. `dir` and `lang` are read: `lang` (nearest) gives the locale, computed direction gives stepping direction | 109 | native equivalent |
| `suppressHydrationWarning` | React hydration flag | framework-integration | none | none | integration deferred |
| 64 global event-handler members: `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture`, `onMouse*` (`Down`, `Enter`, `Leave`, `Move`, `Out`, `Over`, `Up` and their capture forms), `onTouch*` (`Cancel`, `End`, `Move`, `Start` and capture forms), `onPointer*` (`Down`, `Move`, `Up`, `Cancel`, `Enter`, `Leave`, `Over`, `Out` and capture forms), `onGotPointerCapture`, `onLostPointerCapture` (and capture forms), `onScroll`, `onScrollCapture`, `onWheel`, `onWheelCapture`, `onAnimation*` (`Start`, `End`, `Iteration` and capture forms), `onTransition*` (`Cancel`, `End`, `Run`, `Start` and capture forms) | React synthetic handlers on the root div | native-platform | the corresponding native DOM events, which bubble to the root from the trigger and the popup (the popup is a DOM descendant). Select neither adds nor removes any | none | native equivalent |

### 4.2 `AriaSelectProps`, react-stately `SelectProps`, `FocusableProps`, `FocusableOptions`

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `children` (`CollectionChildren<T>`), `items`, `Collection`, `CollectionProps` (`items`, `children`, `dependencies`, `idScope`, `addIdAndValue`) | Static children or a dynamic `items` list with a render function; cached rendering | host-rendering | host markup of `item` and `section` parts with stable `data-ui-key` (listbox 2.3). There is no dependency invalidation: the DOM is the collection | 006, 012 | native equivalent (host rendering) |
| `label`, `description`, `errorMessage` (React nodes) | The field's label, description and error content | host-rendering | the `label`, `description` and `error` parts (2.2); `errorMessage` as a function of `ValidationResult` is `data-ui-content="host"` on the `error` part (form family) | 008 | native equivalent |
| `validationState` | Deprecated alias of `isInvalid` (`'valid' \| 'invalid'`) | compatibility | not provided; use `invalid` | none | not adopted (deprecated, no Keel precedent); recorded in 11.4 |
| `placeholder` (react-stately `TextInputBase`) | As above | behaviour | as above | 101 | implement |
| `excludeFromTabOrder` | Omitted by `Omit<FocusableDOMProps, 'excludeFromTabOrder'>` | native-platform | `tabindex` on the trigger is host-authored | none | native equivalent |
| `FocusableProps.onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp`, `autoFocus` and `FocusableOptions.isDisabled`, `autoFocus`, `excludeFromTabOrder`, `id`; `FocusableComponentProps.children` | Focus plumbing of `useFocusable` | native-platform / framework-integration | as in 4.1 | 009, 110 | native equivalent |
| `ValueBase`, `InputBase`, `Validation`, `HelpTextProps`, `LabelableProps`, `TextInputBase` members not listed above | Inherited shapes of the members already mapped | behaviour | as mapped | none | see above |

### 4.3 Render props and `SelectValue`

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `SelectRenderProps.isFocused` (`data-focused`) | Focus is on the trigger or in the popup | behaviour | native `:focus-within` on the root. No mutable duplicate (shared rules 10) | 009, 108 | native equivalent; difference SD-5 |
| `SelectRenderProps.isFocusVisible` (`data-focus-visible`) | Keyboard focus within | behaviour | native `:has(:focus-visible)` on the root; `:focus-visible` on the trigger | 108 | native equivalent |
| `SelectRenderProps.isDisabled` (`data-disabled`) | Option | behaviour | root `data-ui-state` token `disabled` | 108, 111 | implement |
| `SelectRenderProps.isOpen` (`data-open`) | Open | behaviour | root `data-ui-state` token `open` (actual visibility) | 108 | implement |
| `SelectRenderProps.isInvalid` (`data-invalid`) | Displayed validation | behaviour | root token `invalid` | 108, 008 | implement |
| `SelectRenderProps.isRequired` (`data-required`) | Option | behaviour | no token (the common vocabulary has none): native `required` on the hidden select (native mode), `aria-required` on the listbox (P-4). A styling hook is the host-authored `required` attribute on `ui-select` | 008 | implement; difference SD-7 |
| `SelectValueProps` (`HTMLAttributes<HTMLElement>` minus render props, 279 members) | Any global or ARIA attribute and React handler for the value `span` | native-platform | host-authored attributes and native events of the value part. Select owns only its `id` (generated if missing), its text (text mode), `hidden` (host mode, until acknowledged) and `data-ui-state` | 101 | native equivalent |
| `SelectValueProps.className`, `style`, `children`, `render` | Render overrides | appearance / framework-integration | CSS; host mode (P-5) for content | 102 | appearance deferred / implement (host mode) |
| `SelectValueRenderProps.isPlaceholder` (`data-placeholder`) | No selected item | behaviour | value part `data-ui-state="empty"` (no new extension: `empty` here means "the placeholder is displayed") | 101, 108 | implement; difference SD-8 |
| `SelectValueRenderProps.selectedItem`, `selectedItems` | The first / all selected items' `value` objects | host-rendering | not provided: the DOM collection holds no objects. Host mode (P-5) hands the item elements and labels; the host maps keys to its own objects | 102 | integration deferred; partial through P-5 |
| `SelectValueRenderProps.selectedText` | The selected items' `textValue`, list formatted for multiple | behaviour | readout `selectedText`; displayed text in text mode | 101, 109 | implement |
| `SelectValueRenderProps.state` | The `SelectState` | framework-integration | the handle readouts | 110 | integration deferred |
| `ValidationResult` (`isInvalid`, `validationErrors`, `validationDetails`) | Displayed validation | behaviour | `validation()` readout and the `error` part (form family) | 008 | implement |

### 4.4 `SelectState`, `ListState`, `OverlayTriggerState`, `Node`, `Collection` and platform types

| Source member | Source behaviour and default | Class | Keel surface | Reqs | Disposition |
| --- | --- | --- | --- | --- | --- |
| `SelectState.value`, `defaultValue`, `selectedKey`, `defaultSelectedKey` | Current and default value | behaviour | readout `value`; default in 5.1 | 002 | implement |
| `SelectState.setValue`, `setSelectedKey` | Set the value (calls `onChange`) | framework-integration | not exposed: a second setter would be a second owner. Controlled mode is the programmatic path (`update` with a new `value`); the user path is the request protocol | 003 | integration deferred; recorded in 11.4 |
| `SelectState.selectedItem`, `selectedItems` | The selected nodes | behaviour | text and host mode (2.3) | 101, 102 | implement |
| `SelectState.isFocused`, `setFocused` | Focus flag | behaviour | native focus (4.1) | 009 | native equivalent |
| `SelectState.focusStrategy`, `open(focusStrategy)`, `toggle(focusStrategy)` | Which key gets focus on open; opening is vetoed for an empty collection | behaviour | commands `show(focus)`, `toggle(focus)`; strategy rule in 7.3 | 005, 006, 110 | implement |
| `SelectState.isOpen`, `setOpen`, `close` | Open flag and setters | behaviour | readout `isOpen`; `hide()`; controlled intent `open` | 010, 110 | implement |
| `SelectState.point`, `setPoint` | Cursor position for menu triggers | internal-extension | none: not used by Select | none | not applicable |
| `SelectState.collection`, `disabledKeys`, `selectionManager` and `ListState` | The built collection, disabled set, selection manager | behaviour | the DOM collection scanned with `scanCollection`; listbox owns selection mechanics | 006 | native equivalent (host rendering) |
| `SelectState.realtimeValidation`, `displayValidation`, `updateValidation`, `resetValidation`, `commitValidation` | Validation state machine | behaviour | the form family's field owner (attached with `attachField`): `validation()` readout; `commit()` after an accepted selection; reset through its own form observation | 008 | implement (through `form`) |
| `Node` (19 fields), `Collection` (12 members), `Point`, `OverlayTriggerState` (type records) | Collection and overlay shapes used by the state | internal-extension | none beyond the above | none | not applicable |
| `Key`, `SelectionMode`, `ValueType`, `ChangeValueType`, `ValidationState` | Type aliases | behaviour | strings (SD-1); `'single' \| 'multiple'`; value shapes in 5.2 | 002, 012 | implement |
| `FocusableElement` (191 DOM members), `KeyboardEvent` (31 members) | Platform interfaces | native-platform | the DOM interfaces themselves | none | native equivalent |
| `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `RenderProps`, `StyleRenderProps`, `DOMRenderProps`, `DOMRenderFunction`, `ContextValue`, `SlotProps` | React rendering and slot types | framework-integration | none | none | integration deferred |

### 4.5 Keel additions with no source member

| Keel surface | Why | Reqs |
| --- | --- | --- |
| `popover` option (placement and geometry subset) | The source's `Popover` part carries them; Select owns the popover internally | 107 |
| `loading`, `scrollOffset`, `messages`; event `ui-load-more` | The source composes `ListBoxLoadMoreItem` inside the listbox; the host owns loading | 103 |
| `restoredValue` (internal), element `preserve` | Uncontrolled value across reconnect (K28) | 013 |
| `focus()` command | Programmatic focus (source `ref`) | 110 |
| `ui-view-change` for the value part | Host-rendered selected content (P-5) | 102 |

## 5. Value channels, requests and the form contract

### 5.1 Channels

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Selected value (committed keys) | `value`, not `undefined` at the first attachment; fixed for the attachment | `defaultValue` (or the alias), applied once per attachment; across reconnect the element carries the committed value (`restoredValue`) | `ui-value-request` (cancelable) | Controlled: the host assigns `.options` or calls `update()` with a changed `value`; that is the only acceptance and it has no timeout. Uncontrolled: not cancelling the request commits it and `ui-value-change` follows | The form's `reset` returns to the default (uncontrolled: commit and `ui-value-change {reason: 'reset'}`; controlled: a request with reason `reset`, only when the default differs from the accepted value) | the hidden select (5.5) |
| Open intent | `open`, not `undefined` at the first attachment | `defaultOpen` (once per attachment) | `ui-open-request` (cancelable) | Popover protocol, unchanged (5.3) | A new attachment starts closed (or `defaultOpen`) | none |
| Open (actual visibility) | none | none | none | Native: observed on the popover's `toggle` task as `ui-open-change`; never written by Select | Destroy and disconnect close the popup silently | none |
| Highlighted or focused item inside the popup | none | none | none | Listbox-owned (roving focus); Select asks for a target on open (7.3) | New attachment | none |
| Typeahead buffer (closed trigger) | none | empty | none | Select-owned transient state, reset one second after the last character, on open, on blur of the trigger and on disconnect | none | none |
| Validation display | `invalid`, `validate`, server errors | none | none | Form family's field owner | form `reset` (field observes it itself) | none |
| Loading | `loading` | `false` | `ui-load-more` | host sets the option | none | none |

The selected value, the open intent and the open state are independent: a controlled value does not make the popup controlled, and the reverse. Focus within the popup and the committed value are independent: a refused request never blocks focus movement.

### 5.2 Representation and normalisation

- Keys are strings (SD-1). A supplied number is `String(n)`. The empty string, a non-finite number, and any other type are a `TypeError`. `'1'`, `'01'` and `'1.0'` are three keys. Keys of items that are absent from the DOM (unloaded, filtered, removed) are kept as supplied.
- `normalise(mode, raw)` (pure, exported for tests of the model):
  - single: `undefined` and `null` give the empty value; a string or number gives that key; an **array gives its first element** (source: `displayValue`), the rest ignored.
  - multiple: `undefined` and `null` give `[]`; an array gives its distinct keys in first-occurrence order (duplicates dropped); a scalar gives `[key]` (source `convertValue`).
- The committed value is a `readonly string[]` internally (length at most one in single mode); the public shapes are `string | null` (single) and `string[]` (multiple). A fresh array is returned each time.
- Changing `selectionMode` through `update()` renormalises the committed value with the rules above, silently (no request, no change event). A controlled host passes the new `value` in the same snapshot.
- Disabled keys are legal values. A selected key whose item becomes disabled stays selected.
- Equality for "no change" is ordered equality of the normalised arrays.

### 5.3 Requests, acceptance and the open protocol

**Selection value.**

1. A popup gesture reaches Select as a listbox request (5.4, 7.2). Select maps it (in single mode the key, or the empty request of SEL-02; in multiple mode the array, in listbox order: present items in document order, then absent keys in their previous order). It then applies the close policy (below) and, unless the gesture changed nothing, raises **one** `ui-value-request`. Closed-trigger typeahead and arrow stepping raise one request each (reasons `typeahead`, `keyboard`).
2. **Uncontrolled.** If the request is not cancelled the value is committed, projections are written, the hidden select is updated, the field is told (`edited()` then `commit()`), and `ui-value-change` is emitted once. A cancelled request changes nothing.
3. **Controlled.** The committed value does not change. The request is remembered as pending with a serial number. An `update()` whose `value` equals the pending value commits it (the field is told) and clears pending, with no `ui-value-change` (SEL-04). An `update()` with any other changed `value` adopts it silently and clears pending (a host decision, not a gesture). An `update()` with an unchanged `value` leaves pending in place; it neither accepts nor cancels. A second gesture replaces pending. Refusal is not an event: the host simply never assigns.
4. A host that assigns synchronously inside the request listener is accepted before the original dispatch returns (the listbox's rule, listbox 5.4 item 4); the commit happens once and the stale settlement is recognised by its serial and ignored.
5. `update()` never emits a value request or change. In uncontrolled mode `update()` never changes the committed value (its `defaultValue` is ignored); a `value` there is a control-mode switch and is rejected.
6. A reset, an autofill edit and a typeahead step use the same request path with their own reasons (7.4).

**Close policy.** After a popup gesture that reaches Select, if `shouldCloseOnSelect` (default: single true, multiple false) Select asks the popover to hide (`hide()`, reason `command`). This happens whether or not the value request was cancelled or later accepted (source parity: `setValue` then `close()`), and also for a re-pick that raised no value request. Multiple mode with the default policy leaves the popup open and focus on the item.

**Open intent** is the popover's protocol, unchanged (popover contract section 4). Select adds two vetoes before it forwards the popover's request to the host as `ui-open-request`: the select is disabled, or the open request has `value: true` while the collection has no options and `allowsEmptyCollection` is false. A vetoed request emits nothing and, uncontrolled, returns `false` to the popover. In controlled mode the host answers with `open`. Intent is edge-triggered and browser dismissal (Escape, outside press, focus-out) is not vetoable (SD-2). `ui-open-change` is the actual visibility.

### 5.4 The popup as a controlled listbox, and the re-pick

Select attaches the listbox once, as a **controlled** listbox: `selectedKeys` is always the committed value of Select (an array, possibly with keys that have no item), `selectionMode` is Select's mode, and every request the listbox raises is answered by Select, never committed by the listbox itself. The listbox options Select fixes:

| Listbox option | Value |
| --- | --- |
| `selectionMode` | `single` or `multiple` |
| `selectedKeys` | the committed value (controlled) |
| `disallowEmptySelection` | `false` in both modes (SEL-02): single mode needs the empty request for the re-pick; multiple mode must be able to empty |
| `selectionBehavior` | `toggle` (the source's) |
| `disabledKeys`, `disabledBehavior` | the select's `disabledKeys`, `all` |
| `shouldFocusOnHover`, `shouldSelectOnPressUp` | `true`, `true` (source `menuProps`) |
| `escapeKeyBehavior` | `none` (Escape closes the popup, it never clears) |
| `loading`, `scrollOffset`, `messages` | from the select |
| `actions`, `dragAndDrop`, `virtualFocus`, `source` | not set |
| `autoFocus` | not set: Select moves focus on open itself (7.3) |

Single mode request mapping (value `v` is the listbox request value, `current` the committed key): `v = [k]` with `k !== current` raises a value request for `k`; `v = []` is the re-pick of `current` (no value request; close policy only); `v = [current]` cannot occur (the listbox sends nothing when nothing changes). Multiple mode: `v` is forwarded as the request value. Select calls `listbox.update()` with the new committed value after every acceptance, from inside the request callback where needed; the listbox queues it and settles it by its pending serial (listbox 5.4).

### 5.5 Native form representation and exact FormData

One element contributes to the form: the hidden select (2.5). Select writes `name`, `form`, `autocomplete`, `disabled`, `multiple`, and `required` (native mode only) on it. The trigger, the listbox, the items and the root have no `name`.

| State | `new FormData(form)` entries for `name` | `validity` of the hidden select |
| --- | --- | --- |
| single, key `cat` selected | one entry `name=cat` | valid (`valueMissing` false) |
| single, empty | **one entry `name=`** (the blank option is selected; source parity: the native select submits its selected empty option) | `valueMissing` when `required` in native mode |
| single, selected key without an item (`zzz`) | one entry `name=zzz` (the generated option) | valid |
| multiple, `['a', 'c']` | two entries, `name=a` then `name=c`, in **option order**: the collection order of the keys that have items, then keys without items in value order. A native multiple select submits in option order, not selection order (SD-9) | valid |
| multiple, empty | **no entry** | `valueMissing` when `required` in native mode |
| `disabled` option, or inside a disabled fieldset (first-legend exception natively) | no entry | not validated (barred) |
| no `name` | no entry | unchanged |
| a key containing `&`, `=`, `+`, `%`, spaces or non-ASCII | the key exactly (FormData is read, not the encoded query string) | valid |
| `form="other"` on the select (option `form`) | submitted with `other`, not with an ancestor form | validates in `other` |

Validity is the native `ValidityState` of the hidden select plus the custom message the form family writes with `setCustomValidity` in native mode (`customError`). In aria mode no `required` attribute and no custom message is written and nothing blocks submission (form contract). The hidden select is updated (selected options, `required`, `name`, ...) before any event that announces the new value, so a handler reading `FormData` sees the new state.

Large collections: with more than 300 entries only the blank option and the options for selected keys exist (2.5, P-3).

### 5.6 Reset, restoration and autofill

- **Reset.** The form's `reset` event: Select observes it with `observeFormReset` (next task). If it was default-prevented nothing changes. Otherwise the value returns to the default: the default is `defaultValue` (normalised), and when none was given, the value at the first attachment. Uncontrolled: commit, hidden select updated (it was already restored natively through `defaultSelected`), `ui-value-change {reason: 'reset'}` once if the value changed, field reset by its own observation. Controlled: if the default differs from the accepted value, one `ui-value-request` with reason `reset`; whatever the host answers, the hidden select is converged to the accepted value afterwards.
- **Restoration across reconnect.** An uncontrolled committed value survives disconnect and reconnect through `preserve()` (`restoredValue`); the reset baseline stays the original default. Open state, typeahead and pending requests do not survive.
- **Autofill and script edits of the hidden select** (7.4): a `change` or `input` event on the hidden select whose selected keys differ from the accepted value is an edit by the browser's autofill. It raises one request with reason `autofill`; afterwards the select is converged to the accepted value. Autofill itself cannot be exercised by Playwright; the cases simulate the browser's own protocol (set `value` or `selectedOptions`, dispatch `input` then `change`) and say so in their titles.
- **Browser form state restoration** (back/forward) of the hidden select is a platform feature that does not apply to a select whose options are created after parsing; it is not claimed (named gap G-3).

### 5.7 Validation through the form family

Select calls `attachField(root, {events: 'native', source, validate, invalid, validationBehavior})` after the listbox attach, with these rules:

- `source.value()` is the committed value (`string | null` single, `string[]` multiple); `source.baseline()` the default; `equals` compares arrays; `isEmpty` is `null` or `[]`. `validate` is the host's function wrapped to skip empty values.
- `events: 'native'` (as text-field, TF-09): `manual` leaves `invalid` unhandled. Select registers its own listeners **before** `attachField` where order matters (7.5).
- After an accepted commit Select calls `field.edited()` then `field.commit()`; after a refused or cancelled request it calls neither, so a server error is not cleared by a refused edit (form 3.2). A reset is observed by the field itself.
- A blocked submission fires `invalid` on the hidden select; in native mode the field prevents the browser's bubble and, for the first invalid control, focuses the control. Select redirects that focus to the trigger (6.1).
- **Mirroring the field's output.** The field projects its result on the hidden select: `aria-invalid` and an `aria-describedby` holding the description id and, only while an error is displayed and has content, the error id. Select observes those two attributes of the hidden select with one scope-owned `MutationObserver` (counted, released with the lifetime; Select never writes them itself, so there is no loop) and mirrors the result: the trigger's `aria-describedby` becomes the host's own tokens plus the field's tokens (`mergeTokens`, Select's previous tokens removed), and the listbox's `aria-invalid` follows `aria-invalid` (P-4).
- The root's `data-ui-state` tokens `invalid`, `empty` and `disabled` are the field's projection and `open` and `disabled` are the popover's; Select writes **no token on the root itself** and relies on SEL-01 for the merge. `touched` is never set (SEL-07); `dirty` follows `source.baseline()`.

## 6. DOM ownership and semantics

### 6.1 Ownership table

Every controller write goes through `life.attr` (restored on destroy only if the current value still equals the last write; a later host write is kept) or `life.style`. The three lifetimes (`select`, `popover`, `form-field`) write to the same root; each restores only its own writes. Select creates no element except the `<option>` children of the hidden select (P-2); it moves no element and replaces no host content.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root | `id`, `class`, `dir`, `lang`, `hidden`, `inert`, the option attributes, `data-ui-validation-behavior`, children | `data-ui-root` (written by each of the three lifetimes; Select writes `select` last through `life.attr`), `data-ui-ready` (element only), `data-ui-state` (**merged** field and popover tokens, SEL-01), `data-ui-activity` (`loading` or `idle`, from the `loading` option) | form owner resolution (the `form` attribute is on the hidden select), focus-within | Conditional restore of each; destroy in any order leaves no stale `data-ui-root` |
| `label` | text, `id` | `id` (generated if missing); a `click` handler that prevents the default and focuses the trigger when enabled | none | generated id removed; listener released |
| `trigger` | `type`, `id`, `class`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, content (the value part inside) | popover: `aria-expanded`, `aria-controls`, `aria-haspopup="listbox"`, `popovertarget`, `disabled` (the `disabled` option). Select: `aria-labelledby` (host tokens, then the value id, then the label id; plus the trigger's own id when the host gave `aria-label` and no `aria-labelledby`, as the source), `aria-describedby` (host tokens plus the field's tokens, 5.7), `id` (generated only for that last case) | focus, click, form submission (cancelled by the popover), `:disabled` | Conditional restore. Tokens Select added are removed; host tokens stay |
| `value` | `id`, `class`, attributes, `data-ui-content` | `id` (generated if missing, referenced by the trigger's `aria-labelledby`); text content in text mode; `hidden` and the revision handshake in host mode; `data-ui-state="empty"` while the placeholder is displayed | none | text restored to the original text only if unchanged since the last write (as the form family's error text); id removed; token removed |
| `description`, `error` | text, `id` | form family: generated ids, `hidden`, text in the error part | none | form family |
| `popup` | `id`, `class`, content | popover: `popover` (`auto`), `data-ui-trigger="select"`, `data-ui-placement`, `data-ui-transition`, the geometry in 8.2; Select: `id` (generated if missing) | `:popover-open`, top layer, light dismiss, Escape | Conditional restore; popover writes only while open |
| `listbox` | `aria-label`, `aria-labelledby`, `class`, content | listbox family (`role="listbox"`, `aria-multiselectable`, `tabindex`, `aria-orientation`, `data-ui-state`, `data-ui-layout`). Select: `aria-labelledby` **only if the host gave neither `aria-label` nor `aria-labelledby`** (the label id, else the trigger's own id when the trigger has an `aria-label`: the source's `menuProps['aria-labelledby']`), `aria-required="true"` while `required` (P-4), `aria-invalid="true"` while the field displays an error (P-4) | focus, scroll | Conditional restore |
| `item`, `section`, `header`, `empty`, `load-more`, `status` | as the listbox family | as the listbox family (`aria-selected`, `tabindex`, `aria-disabled`, `data-ui-state` `selected` `disabled` ...) | as the listbox family | as the listbox family; Select writes nothing on them |
| `input` (hidden select) | `id`, `class`, `data-ui-part="input"` | `name`, `form`, `autocomplete`, `disabled`, `multiple`, `required` (native mode), `aria-hidden="true"`, `tabindex="-1"`, the visually-hidden style properties (8.2), the `<option>` children and their `value`, `selected` and `defaultSelected`; form family: `aria-invalid`, `aria-labelledby`, `aria-describedby`, custom validity | selected options, `validity`, FormData, `reset`, `:disabled` through a fieldset | Attributes and styles restored conditionally; the generated `<option>` children are removed on destroy (the original, empty child list is restored) |

**Accessible name and role of the trigger.** The trigger is a native `<button>`: its role is `button`, with `aria-haspopup="listbox"` and `aria-expanded`, as the source's button. Its accessible name is computed from `aria-labelledby` = host tokens, then the value part, then the label part, so a selected "Cat" under the label "Animal" is named "Cat Animal"; the placeholder is part of that name when shown. The popup listbox is named by the label (or by the trigger when the trigger has `aria-label`), exactly as the source passes `aria-labelledby` to `Popover` and `ListBox`. The hidden select is `aria-hidden`, so a screen-reader user meets one control.

**Description and error.** The trigger's `aria-describedby` has the description id always and the error id only while an error with content is displayed (5.7).

### 6.2 How Select classifies disabled items

Select needs the collection model for closed-trigger typeahead, stepping, the hidden select's options and the empty test. It scans with `scanCollection(listbox, '[data-ui-part="item"]', '[data-ui-part="section"]', {isDisabled})` where `isDisabled` is `el.matches(':disabled,[disabled],[data-ui-disabled],[aria-disabled="true"]') || disabledKeys.has(key)`. The listbox writes `aria-disabled="true"` on items it makes inert, so Select **always updates the listbox first and scans second** in every reconciliation (7.5); then the only `aria-disabled` Select can see is either the host's or the listbox's own write for a key that is in `disabledKeys`, which Select counts as disabled anyway. This avoids the loop the listbox contract describes in its 7.2 without a second owned-element set.

### 6.3 Interaction contract

**Closed trigger, keyboard.** Events are handled on the trigger in the bubbling phase except the typeahead capture of Space. Events from an element that is not the trigger (the popup is a DOM descendant of the root) are ignored by these handlers; modified keys (Alt, Ctrl, Meta) and composition (`isComposing`, `key === 'Process'`, `keyCode === 229`) are never handled.

| Key | Single mode | Multiple mode |
| --- | --- | --- |
| Enter, Space (no typeahead buffer) | the native button click: the popover toggles the popup (reason `trigger`); focus strategy `null` | same |
| ArrowDown | prevented; opens with strategy `first` (closed). Already open or opening: ignored | same |
| ArrowUp | prevented; opens with strategy `last` | same |
| ArrowLeft, ArrowRight | prevented only when a step is taken. Logical direction: with `directionOf(trigger)` LTR, ArrowLeft is previous and ArrowRight next; RTL swaps them (SD-10). The step selects the previous or next **enabled** key relative to the committed key (the first enabled key when nothing is selected), no wrap; no key beyond the end: nothing happens, nothing is prevented. One value request, reason `keyboard`. Source: `useSelect` shortcuts | not handled (source returns `false`) |
| a printable character (`isTypeaheadKey`), Space while the buffer is active | typeahead (below) | not handled |
| Tab, Shift+Tab, Escape, Home, End, other | not handled | not handled |

**Closed-trigger typeahead (single mode).** `createTypeahead(scope, 1000, {locale: () => localeOf(root)})` over the collection model's enabled entries in order, labels from `textLabel`. A handled character is prevented. Matching: case- and accent-insensitive prefix, wrapping, searching after the committed key (or from the start when none); one repeated character cycles through the items that begin with it. A match raises one `ui-value-request` with reason `typeahead` and **does not open the popup** (source `onTypeSelect`: `setSelectedKey`). No match raises nothing. Space is typeahead only while the buffer is active (otherwise it opens). The buffer resets one second after the last character (the file's controlled clock), on open, on trigger `focusout` and on destroy.

**Popup, keyboard** (listbox family, unchanged): ArrowUp, ArrowDown, Home, End, PageUp, PageDown move focus (no selection, `toggle` behaviour); Space and Enter pick the focused item (selection on key down); typing moves focus by the listbox's own typeahead; Escape is not handled by the listbox (`escapeKeyBehavior: 'none'`), so the popover's Escape closes the popup. **Tab and Shift+Tab** inside the popup: Select's `keydown` handler (registered on the listbox element, bubbling, not `defaultPrevented`, not composing) moves focus to the trigger with `preventScroll` and does **not** prevent the key (SEL-05); the focus-out closes the popup and the browser continues from the trigger.

**Pointer.** A click on the trigger opens (popover). In the popup a mouse press-and-release on an item selects on release (`shouldSelectOnPressUp`), a hover moves focus (`shouldFocusOnHover`, not while the last input was the keyboard), touch selects on tap (listbox 6.3). A press on a disabled item does nothing and does not close the popup. An outside press closes the popup through native light dismissal and, with `nonModal: false`, outside content is hidden from assistive technology and the document cannot scroll while open (popover A-7). The press that dismisses is not swallowed (no underlay element, popover contract).

**Label.** A `click` on the label part is default-prevented and focuses the trigger when the select is enabled. It does not open the popup. After `label.click()` from script the same holds.

### 6.4 Focus, dismissal and restoration

Focus follows the popover's rules (popover contract "Focus"); Select sets `restoreFocus: true`, `initialFocus: 'none'` and moves focus into the popup itself (7.3).

| Event | Result |
| --- | --- |
| Open observed | focus moves to the target key's item inside the popup: the first selected enabled key with an item (value order), else per strategy the first (`null`, `first`) or last (`last`) enabled item; with no enabled item, the listbox element itself. Multiple mode and single mode alike |
| Pick in single mode, close on select | popup closes; focus returns to the **trigger** (popover restore: focus was inside the popup) |
| Pick in multiple mode, default policy | popup stays open; focus stays on the picked item |
| Escape | popup closes; focus to the trigger |
| Outside press on a non-focusable area | popup closes; focus to the trigger (it was lost to the body) |
| Outside press on another focusable element | popup closes; that element keeps focus (the closing interaction does not own it) |
| Tab, Shift+Tab inside the popup | popup closes; focus continues from the trigger to the next or previous tabbable; no restoration to the trigger |
| Trigger pressed while open | popup closes (popover: a second press closes); focus stays on the trigger |
| `disabled` set while open | popup closes without restoring focus to a disabled trigger (the popover skips an unusable target) |
| Select removed while open | popup closed silently by the popover's destroy; no event after removal |

Focus restoration never targets a disconnected, disabled or inert trigger (popover rule). WebKit does not focus a button on a mouse press (D-017, D-043): cases assert focus through keyboard paths and the programmatic restoration, and record the engine difference.

## 7. State machines

Select has three flat owners of its own, each created with `createOwner` and stopped through `life.defer`: **V** (the value channel), **O** (the open lifecycle as observed) and **H** (the host-rendered value handshake, idle unless P-5 is used). It reuses, unchanged, the owners of the dependencies: the element lifecycle (`UiElement`), the popover owner (actual visibility, open intent, dismissal, geometry), the listbox owners (selection mechanics, focus, press, loading) and the field owner (`attachField`: validation display). Nothing here duplicates those. The closed-trigger typeahead buffer is the shared `createTypeahead` service and is observed (`typeahead.active`), not mirrored in a state.

**Messages between owners.** V to O: `HIDE_INTENT` (close policy, 5.3). O to the typeahead service: `reset` on open and on close. V to the field: `edited()` then `commit()` after an accepted commit (effects of V). Dependencies report to Select through the callbacks it gave them: popover `onOpenRequest` and `onOpenChange`, listbox `onSelectionChange` and `onLoadMore`; the field through the observed attributes (5.7). Each callback sends one event to one owner, except `onOpenRequest`, which Select answers synchronously (below).

### 7.1 Owner V: `select-value`

States: `settled` (no request in flight), `requesting` (a request was raised and its result has not been processed), `pending` (controlled: the host has not answered a raised request), `detached` (initial before `START`, terminal after `DESTROY`).

Context: `mode`, `controlled`, `value` (committed keys), `baseline` (the reset default), `request` (`{serial, value, reason}` or null), `serial`, `entries` (the collection model: key, label, disabled, section), `options` (the normalised snapshot).

Events: `START {options, entries}`, `OPTIONS {options, entries}`, `COLLECTION {entries}`, `LIST_REQUEST {keys, reason, event}`, `STEP {delta, event}`, `TYPE_RESULT {key, event}`, `NATIVE_EDIT {keys, event}`, `RESET {cancelled}`, `REQUESTED {serial, cancelled}`, `DESTROY`.

Effects (executed in listed order after the snapshot is committed): `raise` (call `onValueRequest` or dispatch `ui-value-request`, then send `REQUESTED`), `commit` (write the accepted value everywhere: listbox `update`, hidden select, value display, view descriptor, `field.edited()` and `field.commit()` when the cause is a user gesture), `change` (emit `ui-value-change`), `closeIfPolicy` (send `HIDE_INTENT` to O), `converge` (rewrite the listbox and the hidden select to the committed value, undoing any refused edit), `sync` (project options and collection without a value change), `release`.

| # | State | Event | Guard | Next | Context | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| V1 | detached | START | | settled | mode, controlled (`value` defined), `value` = normalised `restoredValue` ?? `value` ?? `defaultValue`, `baseline` = normalised `defaultValue` ?? initial value | `sync` (no request, no change) | accepted |
| V2 | settled | LIST_REQUEST | single, `keys = [k]`, `k` differs from the committed key; or multiple and the keys differ | requesting | `request = {++serial, value, reason}` | `raise`, `closeIfPolicy` | accepted |
| V3 | settled | LIST_REQUEST | single and `keys = []` (the re-pick, SEL-02) | settled | none | `converge`, `closeIfPolicy` | accepted |
| V4 | settled, pending | LIST_REQUEST | multiple and `keys` equal the committed keys, or `keys` is `'all'` | same | none | none | ignored (nothing changed; source ignores `'all'`, SD-11) |
| V5 | requesting | REQUESTED | serial current, uncontrolled, not cancelled | settled | `value = request.value`, `request = null` | `commit`, `change` | accepted |
| V6 | requesting | REQUESTED | serial current, uncontrolled, cancelled | settled | `request = null` | `converge` | accepted |
| V7 | requesting | REQUESTED | serial current, controlled (cancelled or not) | pending | none | `converge` (the committed value is shown) | accepted |
| V8 | requesting, pending | REQUESTED | stale serial | same | none | none | ignored (stale) |
| V9 | requesting, pending | OPTIONS | controlled, new `value` equals `request.value` | settled | `value = request.value`, `request = null` | `commit` (field told, no change event) | accepted |
| V10 | requesting, pending | OPTIONS | controlled, `value` changed and differs from `request.value` | settled | `value` adopted, `request = null` | `sync` | accepted (a host decision, not a gesture) |
| V11 | requesting, pending | OPTIONS | controlled, `value` unchanged | same | other options applied | `sync` | accepted (pending kept) |
| V12 | settled | OPTIONS | controlled, `value` changed | settled | `value` adopted | `sync` | accepted |
| V13 | settled | OPTIONS | uncontrolled | settled | options applied; a changed `selectionMode` renormalises `value` silently; `defaultValue` ignored | `sync` | accepted |
| V14 | settled, requesting, pending | OPTIONS | a switch of control mode | unchanged | none | none (the call throws `TypeError` before the event) | rejected |
| V15 | settled, pending | COLLECTION | | same | `entries` replaced | `sync` (labels, hidden options, display, listbox) | accepted (no request, a selected key may gain or lose its item) |
| V16 | settled, pending | STEP | single, enabled, a previous or next enabled key exists | requesting | as V2, reason `keyboard` | `raise` | accepted |
| V17 | settled, pending | STEP | no target, or multiple, or disabled | same | none | none | ignored |
| V18 | settled, pending | TYPE_RESULT | single, key differs from the committed key | requesting | as V2, reason `typeahead` | `raise` | accepted |
| V19 | settled, pending | NATIVE_EDIT | keys differ from the committed value | requesting | as V2, reason `autofill`; keys filtered to non-empty keys, single keeps the first | `raise`, then `converge` | accepted |
| V20 | settled, pending | NATIVE_EDIT | keys equal the committed value (Select's own write or no change) | same | none | none | ignored |
| V21 | pending | LIST_REQUEST, STEP, TYPE_RESULT, NATIVE_EDIT | as V2, V16, V18, V19 | requesting | the new request replaces the pending one (`++serial`) | `raise` | accepted (the earlier request is obsolete) |
| V22 | requesting | LIST_REQUEST, STEP, TYPE_RESULT, NATIVE_EDIT | a gesture arriving inside the callback | requesting | none | none | the owner queues it; it is processed after `REQUESTED` |
| V23 | settled, pending | RESET | not cancelled, uncontrolled, `baseline` differs from `value` | settled | `value = baseline` | `commit` (no field commit: the field resets itself), `change` with reason `reset` | accepted |
| V24 | settled, pending | RESET | not cancelled, controlled, `baseline` differs from `value` | requesting | as V2, reason `reset` | `raise`, then `converge` | accepted |
| V25 | settled, pending | RESET | cancelled (`defaultPrevented`), or `baseline` equals `value` | same | none | none | ignored |
| V26 | any except detached | DESTROY | | detached | none | `release` | accepted |
| V27 | detached | any event | | detached | none | none | ignored; a late callback is counted by the owner (`recordLateCallback`) |

### 7.2 What the listbox request callback does

`onSelectionChange(request)` is the listbox's synchronous callback. Select sends `LIST_REQUEST {keys: request.value, reason: request.reason, event: request.originalEvent}` to V and **returns `false`** to the listbox in every case, because the listbox is controlled by Select and must not commit anything itself. Reasons `pointer`, `touch`, `pen`, `keyboard` and `virtual` pass through as the value request's reason. `Mod+A` in a multiple popup makes the listbox request `'all'` (reason `select-all`); the source's state ignores `'all'` (`if (keys === 'all') return`), so V ignores it (row V4, SD-11) and the select-all key does nothing. The reasons `focus`, `escape` and `drop` are unreachable with the options in 5.4.

### 7.3 Owner O: `select-open`

O mirrors actual visibility and remembers the focus strategy. It never writes visibility; it asks the popover (`show()`, `hide()` on the popover handle) and learns the outcome from the popover's observation callback and from one sample of `popup.matches(':popover-open')` taken immediately after each command (so a refused or vetoed command is noticed even though the platform fires no `toggle`).

States: `closed`, `opening`, `open`, `closing`, `detached`. Context: `strategy` (`first`, `last`, `null`), `options` (disabled, allowsEmptyCollection), `empty` (no options now).

Events: `START`, `OPTIONS`, `COLLECTION`, `OPEN_INTENT {strategy, reason}` (arrow keys, `show`, `toggle`), `HIDE_INTENT {reason}` (commands, close policy), `NATIVE_OPEN` and `NATIVE_CLOSE` (popover `onOpenChange`), `SAMPLED {open}` (the immediate sample), `DESTROY`.

Effects: `popoverShow`, `popoverHide`, `sample` (read `:popover-open`, send `SAMPLED`), `focusTarget` (below), `resetTypeahead`, `release`.

| # | State | Event | Guard | Next | Context | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| O1 | detached | START | | closed (or open if the popup is already visible) | options, `empty` | none | accepted |
| O2 | closed | OPEN_INTENT | enabled, and not (empty and not allowsEmptyCollection) | opening | `strategy` set | `popoverShow`, `sample` | accepted |
| O3 | closed, opening, open, closing | OPEN_INTENT | disabled, or empty and not allowsEmptyCollection; or already opening or open | same | none | none | rejected (`disabled`, `empty collection`) or ignored (already open) |
| O4 | closed, opening | NATIVE_OPEN | | open | none | `focusTarget`, `resetTypeahead` | accepted (a request alone never establishes actual visibility) |
| O4b | open, closing | NATIVE_OPEN | | same | none | none | ignored (already observed through the sample; `focusTarget` ran once on entering `open`) |
| O5 | opening | SAMPLED | `open: false` (the request was refused, vetoed or controlled and unanswered) | closed | `strategy = null` | none | accepted |
| O6 | opening, closed | SAMPLED | `open: true` (an uncontrolled `showPopover()` is visible at once) | open | none | `focusTarget`, `resetTypeahead` | accepted (the later `NATIVE_OPEN` is ignored by O4b, so focus moves once per open) |
| O7 | open | HIDE_INTENT | | closing | none | `popoverHide`, `sample` | accepted |
| O8 | closing | SAMPLED | `open: true` (the host refused, controlled) | open | none | none | accepted |
| O9 | open, closing, opening | NATIVE_CLOSE | | closed | `strategy = null` | `resetTypeahead` | accepted (the popover restores focus itself, 6.4) |
| O10 | closing, closed | HIDE_INTENT | | same | none | none | ignored |
| O11 | closed | NATIVE_CLOSE | | closed | none | none | ignored |
| O12 | any except detached | OPTIONS | disabled became true | same | options | none (the popover is told `disabled` and closes itself; its `NATIVE_CLOSE` follows) | accepted |
| O13 | any except detached | COLLECTION | | same | `empty` recomputed | none | accepted (an open popup does not close when the collection empties; the listbox shows its empty part) |
| O14 | any except detached | DESTROY | | detached | none | `release` | accepted |
| O15 | detached | any | | detached | none | none | ignored (late callback counted) |

**`focusTarget` (what receives focus on an observed open).** Compute from the committed value and the collection model: the first key of the committed value (in value order) that has an item and is enabled; else, for strategy `last`, the last enabled item; else (`first` or `null`) the first enabled item. Call `listbox.focusKey(target)`; if there is no target or the call returns `false`, call `listbox.focusKey(null)` (the listbox element takes focus and its entry rule applies). This is the source's `autoFocus` rule: a selected key wins over the strategy.

**The popover's `onOpenRequest` answer.** The popover calls it synchronously (also from inside `popoverShow`). Select answers without sending an event to O: it reads the current options and the collection, returns `false` (emitting nothing) when the select is disabled or the request opens an empty collection that may not open, and otherwise forwards the request (`ui-open-request` on the element, `onOpenRequest` on direct attachment) and returns the host's verdict (`false` when cancelled). In controlled-open mode the popover ignores the verdict and waits for `open`, as its contract says.

**Opening by key.** ArrowDown and ArrowUp on the closed trigger send `OPEN_INTENT {strategy}` and prevent the key. The native click (Enter, Space, pointer) is the popover's own `trigger` path and sends nothing to O until `NATIVE_OPEN`, so `strategy` is `null`.

### 7.4 Owner H: `select-view` (host mode only, P-5)

States `idle`, `awaiting`, `detached`. Context: `revision` (monotonic, starts at 1 after the first issue), `acked`. Events: `RENDER {reason}` (the displayed selection changed: V commit, collection change, options, attach, refresh), `ACK {revision}` (`refresh({viewRevision})`), `DESTROY`. Effects: `emitView` (dispatch `ui-view-change` or call `onViewChange`; set `hidden` on the value part until acknowledged), `reveal` (remove the part's `hidden` if Select wrote it).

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

### 7.5 Lifecycle: attach, update, refresh, disconnect, destroy

| Step | What happens |
| --- | --- |
| **Initial attach** (`attachSelect` or the element's `attachController`) | (1) validate the options (`TypeError`); (2) `lifetime(root, 'select')`; (3) discover the required parts with `part()` and validate their nesting and types (2.7), generate missing `popup` and `value` ids with `generateId`; (4) create owners V, O (and H in host mode) in `detached`; (5) `attachListBox(listbox, listOptions)`: from here the listbox is a nested root, so the optional Select parts are found without the items' same-named parts; a failure destroys the lifetime and rethrows; (6) discover `label`, `description` and `error` with `optionalPart`; (7) register Select's own listeners (trigger `keydown` and `focusout`, listbox `keydown` for Tab, label `click`, hidden select `focus`, `change`, `input`, `observeFormReset`) **before** `attachField` so their order is Select first, field second; (8) build the hidden select (attributes, style, options); (9) `attachPopover(root, popoverOptions)` with callbacks into O (a `defaultOpen` popup may raise a request here; the answer in 7.3 reads current options and needs no owner state); (10) `attachField(root, fieldOptions)`; (11) write `data-ui-root="select"` again through `life.attr` (three lifetimes write the attribute; conditional restore then works in any destroy order); (12) the field-output observer (5.7); (13) `observeFormValidation` for the effective behaviour; (14) send `START` to V, O, H; (15) `autoFocus`. No value request and no change event is raised. Controlled: the accepted value is written to the hidden select and listbox before the field's first observation. |
| **`update(options)`** | Validate (throws, state unchanged, D-038). Apply in this order: V (`OPTIONS`), `listbox.update(listOptions)`, hidden select, `popover.update(popoverOptions)`, `field.update(fieldOptions)`, O (`OPTIONS`), **then** rescan the collection and send `COLLECTION` (6.2). Omitted options revert to defaults. A switch of control mode throws. |
| **`refresh()`** | `listbox.refresh()`, rescan, `COLLECTION` to V and O, hidden select options rebuilt if changed, `field.refresh()`, display text, H `RENDER`. Required-part replacement is detected by the element (`structure()` changes) and reattaches. No argument acknowledges nothing; `{viewRevision}` sends `ACK`. |
| **Element: property before upgrade, late parts** | The base recovers `options` assigned before upgrade, waits for the five required parts (`data-ui-ready="false"` meanwhile), and attaches. `observedSubtreeAttributes` (3.2) triggers `refresh()`. |
| **Disconnect** | The element's `preserve()` returns `{restoredValue}` for an uncontrolled select (not for a controlled one); the controller is destroyed; an open popup closes silently with no event; pending requests, typeahead and view revisions are discarded. Reconnect attaches fresh with `restoredValue`. |
| **Destroy** | Idempotent. Stop owners (`life.defer`), `field.destroy()`, `popover.destroy()` (closes silently, restores focus rules do not run), `listbox.destroy()`, release listeners and observers, `life.destroy()` (conditional restore of every attribute and style, removal of generated ids and `<option>` children). A stale callback (a popover toggle task, a field view acknowledgement, a listbox callback) reaches a stopped owner, is counted and dropped; the handle's commands then do nothing and cannot mutate a replacement attachment on the same root. |

### 7.6 Resources

| Resource | Owner | Lifetime |
| --- | --- | --- |
| trigger `keydown`, `focusout`; listbox `keydown` (Tab); label `click`; hidden select `focus`, `change`, `input` | `life.listen` | attach to destroy |
| `observeFormReset` listener and its task; `observeFormValidation` subscription | child scope of the lifetime, re-bound when the form of the hidden select changes | attach to destroy |
| field-output `MutationObserver` on the hidden select | `life.observe` | attach to destroy |
| typeahead timer | `createTypeahead(life, ...)` | one second after the last character, or destroy |
| owners V, O, H | `createOwner`, stopped by `life.defer` | attach to destroy |
| dependency attachments (listbox, popover, field) | each its own lifetime, destroyed from Select's destroy | attach to destroy |
| `autoFocus` and any deferred focus | `life.frame` or `life.task` | cancelled on destroy |

There are no promises and no host operations: Select starts no asynchronous work of its own, so there is no operation identity beyond the request `serial` of V and the revisions of H.

## 8. Public projections and style ownership

### 8.1 Projections

Read-only outputs derived from accepted state and native observations. None is a command or a substitute for native or ARIA semantics. Select adds **no extension attribute** to `STATE_EXTENSIONS`; `data-ui-trigger="select"` is the popover's existing one.

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root (element) | `data-ui-ready` `true` or `false` | attached, or waiting or failed | element lifecycle | none |
| Root | `data-ui-state` token `open` | the popup is actually visible | native `:popover-open`, through the popover | trigger `aria-expanded` |
| Root | `data-ui-state` token `disabled` | the `disabled` option, or the select is disabled by a fieldset | option; native `:disabled` of the hidden select | trigger `disabled` |
| Root | `data-ui-state` token `invalid` | the displayed validation result is invalid | form family's field owner | listbox `aria-invalid` (P-4) |
| Root | `data-ui-state` token `empty` | the committed value is empty (single `null`, multiple `[]`); a selected key without an item is **not** empty | committed value | none |
| Root | `data-ui-state` token `dirty` | the committed value differs from the reset baseline | field owner | none |
| Root | `data-ui-activity` `loading` or `idle` | the `loading` option | option | `ui-load-more` flow; the listbox's `load-more` part has its own |
| Root | `data-ui-result` | never written (Select runs no operation of its own) | none | none |
| `value` part | `data-ui-state="empty"` | the placeholder is displayed (no selected key has an item); SD-8 | collection and committed value | none |
| Popup | `data-ui-trigger="select"`, `data-ui-placement`, `data-ui-transition` | popover projections | popover | none |
| Trigger | `aria-expanded`, `aria-controls`, `aria-haspopup="listbox"` | popover relationship | popover | native |
| Item | `aria-selected`, token `selected` (and `disabled`) | the listbox family's | listbox | native |

`readonly` and `touched` are never projected (SEL-07). Required is semantic only (6.1, SD-7). Hover, focus and focus-visible are the browser's (`:hover`, `:focus-within`, `:has(:focus-visible)`).

### 8.2 Style ownership

Only functional geometry, only while the stated condition holds, written through `life.style` with longhand properties and restored conditionally (a later host write is kept). No colour, font, border or decorative property.

| Element | Properties | When | Owner |
| --- | --- | --- | --- |
| `[data-ui-part="popup"]` | `position`, `top`, `right`, `bottom`, `left`, `margin-top`, `margin-right`, `margin-bottom`, `margin-left`, `max-width`, `max-height`, `overflow-x`, `overflow-y`, `position-area`, `--ui-trigger-width`, `--ui-trigger-anchor-point` | popup open | popover (`POSITION_STYLE_PROPERTIES` plus the two custom properties) |
| `html` | `overflow-x`, `overflow-y`, `padding-right` | popup open (`nonModal: false` scroll prevention) | popover (A-7), restored on close |
| `select[data-ui-part="input"]` | `position: fixed`, `top: 0`, `left: 0`, `width: 1px`, `height: 1px`, `overflow-x: hidden`, `overflow-y: hidden`, `clip-path: inset(50%)`, `white-space: nowrap` | attached (P-1) | Select |

The spec's `styleOwnership` lists exactly these selector and property pairs. The hidden-select properties keep it rendered (Safari ignores `display: none` selects for autofill, Firefox needs it rendered to associate a label) while hiding it from the user and from hit testing in an unstyled page.

## 9. Acceptance matrix

### 9.1 Conventions

- One file, `tests/browser/select.spec.js`, plain JavaScript, `componentFile` with `entry: '/build/elements/select.js'`, `tags: ['ui-select']`, `controlledClock: true`, `verifyReleased: expectReleased`, the style ownership of 8.2. The behaviour module `/build/behaviours/select.js` is imported once in the page for the direct-attachment cases. `suite.consumeBrowserErrors(pattern)` is async. A refused `update()` keeps the previous snapshot and throws to the `.options` setter (D-038).
- Every title starts with the requirement ID. Browser projects: Chromium, Firefox and WebKit for every row unless it says otherwise. A row marked **[sim]** uses simulated input and its title says so; a row marked **[gap]** is a named evidence gap (11.3) with no passing case.
- Input is real: `page.keyboard`, `pointerPress`/`pointerPressAt` from `support/input.js` (D-047), `touchscreen` taps (a touch-enabled context option on the file page, labelled `(touch)`), the native `form.requestSubmit()` and a real reset-button click. Keyboard input is preferred where the requirement is not about the pointer (D-039, A-14). No `waitForTimeout`, `force`, `skip`, `fixme`, `only`, serial mode; timers through `suite.advance`.
- Fixtures (each case mounts its own complete fixture inside a `<form id="f">` that also holds a submit button, a reset button and `<input id="before">`/`<input id="after">` for Tab order; structured options are set in the mount's initialise step):
  - **S** single: `<ui-select name="animal">` per 2.1 with label "Animal", items `cat` Cat, `dog` Dog, `owl` Owl, `eel` Eel, a `description` and an `error` part, and the hidden `input` part.
  - **M** = S with `selection-mode="multiple"`.
  - **D** sections and disabled: sections `mammals` (`cat`, `dog`) and `birds` (`owl` with `data-ui-disabled`, `eel`), each with a header.
  - **K** keys that differ from labels: `us` United States, `ca` Canada, and the look-alike keys `1`, `01`, `1.0`.
  - **E** no items, an `empty` part. **H** value part with `data-ui-content="host"`. **L** a `load-more` part and `status`. **N** a native `<select name="animal" required>` with a label.
- "Open" means the popup has `:popover-open`, and "pick" a real press or key on an item. Counts are counts of listener calls on the root.

### 9.2 Matrix

#### SELECT-001 native and rich variants, capability subsets

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-001 | Brief 001; 2.4 | **N** in a form, no `ui-select` on the page for this case; type `d` on the focused select, submit, reset | native typeahead picks the matching option; FormData has one `animal` entry; `required` with the blank option blocks `requestSubmit`; reset restores; no `data-ui-*` attribute anywhere in the fixture | SELECT-001 the native select variant works with no element |
| SELECT-001 | Brief 001 | **N** next to **S** | the native select carries no `data-ui-state`, `data-ui-ready` or `data-ui-root`; the rich root carries them; the rich root has exactly one `name`d form control | SELECT-001 native and rich variants do not share enhancement state |
| SELECT-001 | Brief 001; audit "Select" | **S**: Enter on the trigger, ArrowDown, Enter on Dog, submit | popup opens with focus on the first item, Dog is picked, popup closed, trigger text "Dog", FormData `animal=dog` | SELECT-001 rich single mode completes the whole flow |
| SELECT-001 | Brief 001 | **M**: open, pick Cat and Owl, Escape, submit | popup stays open between picks; text "Cat and Owl"; FormData two `animal` entries | SELECT-001 rich multiple mode completes the whole flow |
| SELECT-001 | Shared rules 3, 5 | direct `attachSelect` on a plain `div` with the same parts, callbacks for value and open, the single flow | the same results; callbacks fire where the element fires events, once each; `destroy()` twice is safe | SELECT-001 direct attachment matches the element |

#### SELECT-002 initial values, defaults and reset

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-002 | Brief 002 | **S**, no value | trigger text is the placeholder `Select an item`; root `data-ui-state` has `empty`; value part `empty`; FormData `animal=` (one empty entry); no item has `aria-selected="true"`; no event at attach | SELECT-002 single with no value shows the placeholder and submits empty |
| SELECT-002 | Brief 002 | **S** with `default-value="dog"` | text "Dog"; only Dog `aria-selected="true"`; FormData `animal=dog`; no request, no change | SELECT-002 single default value from the attribute |
| SELECT-002 | Source defaults; 3.2 | **S** with `default-value="dog"` and `.options = {defaultValue: 'owl'}`; then `{defaultValue: null}` | options beat the attribute (Owl); `null` is an explicit empty default (placeholder) | SELECT-002 options beat the default-value attribute and null is empty |
| SELECT-002 | Brief 002 | **M**, no value | placeholder shown; no `animal` entry; root `empty`; popup open shows nothing selected | SELECT-002 multiple with no value submits nothing |
| SELECT-002 | Brief 002 | **M** with `defaultValue: ['cat', 'owl']` | text "Cat and Owl"; both `aria-selected`; FormData `cat`, `owl` in that order; no events | SELECT-002 multiple default values |
| SELECT-002 | 5.2 | parameterised: single `defaultValue: ['dog','cat']` -> Dog; multiple `defaultValue: 'dog'` -> `['dog']`; multiple `null` -> empty; multiple `['cat','cat','dog']` -> two entries | each normalised as 5.2 | SELECT-002 value normalisation in both modes |
| SELECT-002 | 3.1 validation | `.options = {value: {}}`, `{defaultValue: ['a', {}]}`, `{value: ''}`, `{value: NaN}`, `{selectionMode: 'none'}` | each assignment throws `TypeError` from the setter; the previous snapshot stays in force (display, FormData unchanged) | SELECT-002 invalid values are rejected and leave state unchanged |
| SELECT-002 | Brief 002; K13 | **S** default Dog; pick Cat; click the reset button | value returns to Dog; one `ui-value-change` `{value:'dog', reason:'reset'}`; hidden select and display agree; no request | SELECT-002 reset restores the single default |
| SELECT-002 | Brief 002; K13 | **M** default `['cat']`; pick Dog; reset | value `['cat']`; FormData one entry; one change with reason `reset`; reset again emits nothing | SELECT-002 reset restores the multiple default and emits once |
| SELECT-002 | 5.6 | **S** with no default, pick Owl, reset | back to empty (the initial value); placeholder; FormData `animal=` | SELECT-002 reset without a default returns to the initial value |
| SELECT-002 | Source `useFormReset` | `reset` listener calls `preventDefault()`, then reset click | nothing changes; no event | SELECT-002 a cancelled reset changes nothing |

#### SELECT-003 controlled value, acceptance and refusal

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-003 | Brief 003; 5.3 | **S** `value: 'cat'`; pick Dog; the request handler assigns `options = {...options, value: event.detail.value}` | one `ui-value-request {value:'dog', reason:'pointer'}`; after the handler Dog is committed (display, `aria-selected`, FormData); **no** `ui-value-change` | SELECT-003 controlled single accepts a request |
| SELECT-003 | Brief 003 | same, the handler does nothing; pick Dog | still Cat everywhere (display, `aria-selected`, FormData, `value`); popup closed (close policy); a second pick of Dog raises a second request | SELECT-003 controlled single refusal leaves value and label consistent |
| SELECT-003 | 5.3 item 3 | same; accept after `suite.advance(2000)` | the value commits at acceptance; before it nothing changed; no timeout took ownership | SELECT-003 late acceptance commits and no timeout transfers ownership |
| SELECT-003 | Brief 003; 5.2 | **S** `value: null`, pick Owl, handler accepts; then host sets `value: null` | controlled empty works; `null` returns to the placeholder | SELECT-003 null is a controlled empty value |
| SELECT-003 | 5.3 item 3 | **S** `value: 'cat'`, pick Dog, the host answers with `value: 'eel'` | Eel is adopted silently; pending cleared; one request, no change event | SELECT-003 a different host value is adopted without a change event |
| SELECT-003 | 5.3 item 4 | handler assigns synchronously inside the listener | one commit, display updated once, FormData Dog, one request | SELECT-003 a synchronous acceptance commits once |
| SELECT-003 | 5.3 item 3 | **M** open, controlled `value: []`; toggle Cat (host ignores), then toggle Dog (host accepts both Dog) | two requests; the listbox `aria-selected` equals the committed value after each; stale pending replaced | SELECT-003 a second gesture supersedes a pending request |
| SELECT-003 | Brief 003; multiple | **M** controlled, accept Cat then refuse Dog | committed `['cat']`; FormData one entry; text "Cat"; popup stays open (multiple policy) | SELECT-003 controlled multiple acceptance and refusal |
| SELECT-003 | Shared rules 7 | `update({value: 'cat'})` on an uncontrolled select; `update({value: undefined})` on a controlled one | each throws `TypeError`; state and listeners unchanged | SELECT-003 switching control mode is rejected |
| SELECT-003 | Shared rules 7 | controlled, pending request, `update()` with the same `value`; then with the pending value | an unchanged value leaves pending; `update()` emits nothing; the pending value then commits | SELECT-003 update never emits and an unchanged value keeps pending |
| SELECT-003 | Brief 003 | **S** uncontrolled; `preventDefault()` on the request; pick Dog; then do not cancel and pick Dog | cancelled: unchanged, no change event; accepted: committed, exactly one `ui-value-change` | SELECT-003 uncontrolled cancellation and acceptance |

#### SELECT-004 close policy

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-004 | Brief 004 | **S** open, pick Dog | popup closes; order: value request, value change, open request (`false`, `command`), open change `false`; focus on the trigger | SELECT-004 single closes on select |
| SELECT-004 | Brief 004 | **M** open, pick Cat then Dog, toggle Cat off | popup stays open throughout; focus stays on the picked item; value `['dog']` | SELECT-004 multiple stays open on select |
| SELECT-004 | Brief 004 | **S** with `shouldCloseOnSelect: false`, pick Dog | stays open; value Dog | SELECT-004 single can be told to stay open |
| SELECT-004 | Brief 004 | **M** with `shouldCloseOnSelect: true`; **M** with the `close-on-select` attribute | closes after the first pick in both | SELECT-004 multiple can be told to close, by option and attribute |
| SELECT-004 | Source `allowDuplicateSelectionEvents`; SEL-02 | **S** Dog selected, open, pick Dog again (pointer; again by Enter) | zero value requests, zero changes; popup closes both times | SELECT-004 re-picking the selected item closes without a request |
| SELECT-004 | 5.3 close policy | **S** with the request cancelled; **S** controlled and refusing | the popup closes in both; the value is unchanged | SELECT-004 close follows the gesture, not the outcome |
| SELECT-004 | D-018 | **S** controlled `open: true`, pick Dog; the host answers the open request with `false`; then with nothing | closing is a `ui-open-request` (`false`, `command`); answered: closes; unanswered: stays open | SELECT-004 close on select is a request in controlled-open mode |

#### SELECT-005 keyboard, typeahead, pointer and touch

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-005 | Brief 005 | **S** nothing selected; focus the trigger; ArrowDown; Escape; ArrowUp | ArrowDown opens with focus on the first item (Cat); ArrowUp opens with focus on the last (Eel); one `ui-open-request` each, reason `command` (see the note under the table) | SELECT-005 ArrowDown and ArrowUp open at the first and last item |
| SELECT-005 | Source `useMenuTrigger` | **S** Enter; Escape; Space | each opens with focus on the first item; one open request (reason `trigger`) each | SELECT-005 Enter and Space open the popup |
| SELECT-005 | Source `autoFocus` rule | **S** with Owl selected; ArrowUp opens | focus lands on Owl, not the last item (a selected key wins) | SELECT-005 opening focuses the selected item |
| SELECT-005 | Brief 005 | open, ArrowDown x2, ArrowUp, End, Home | focus moves item to item; selection and value unchanged; no request | SELECT-005 popup navigation moves focus only |
| SELECT-005 | Brief 005 | open, ArrowDown, Enter; repeat with Space | exactly one `ui-value-request` per pick, reason `keyboard`; value Cat then Cat again as a re-pick | SELECT-005 Enter and Space pick one item once |
| SELECT-005 | Brief 005 | real mouse: press the trigger, press and release on Dog | one open request (`trigger`) on the click; one value request (`pointer`) on release; the pick happens on release, not on press (a press-down alone selects nothing) | SELECT-005 pointer opens and picks on release |
| SELECT-005 | Brief 005 | `touchscreen.tap` the trigger, tap Owl | open then pick, one value request with reason `touch`; **[sim]** touch input through `touchscreen`, so the title says `(touch)`; if the file context cannot be touch-enabled this row becomes gap G-4 | SELECT-005 touch tap opens and picks (touch) |
| SELECT-005 | Source `useTypeSelect` | **S**, trigger focused, closed; type `d` | Dog selected with reason `typeahead`; popup stays closed; one request | SELECT-005 closed typeahead selects without opening |
| SELECT-005 | Source `useTypeSelect` | type `o` `w`; separately `e`,`e`; a repeated letter cycles | `ow` -> Owl; the same letter again cycles among items starting with it (wraps); disabled items skipped (fixture D) | SELECT-005 typeahead prefix, cycling, wrapping and disabled items |
| SELECT-005 | 6.3 | type `d`, `suite.advance(1000)`, type `c` | the buffer expired: second search starts fresh (Cat), not `dc` | SELECT-005 the typeahead buffer expires after one second |
| SELECT-005 | 6.3 | type `x` (no match); then `d` | no request for `x`; buffer cleared; `d` still works | SELECT-005 a non-matching character raises nothing |
| SELECT-005 | 6.3 | Space with an empty buffer; then type `d`, Space | empty buffer: Space opens; active buffer: Space is typeahead and does not open | SELECT-005 Space opens or extends the search |
| SELECT-005 | Source: multiple disables it | **M**: type `d`; ArrowLeft; ArrowRight | nothing selected; no request; keys not prevented | SELECT-005 multiple mode ignores typeahead and stepping |
| SELECT-005 | Source `useSelect` shortcuts | **S** Dog selected: ArrowLeft; ArrowRight x2 (fixture D: owl disabled); ArrowLeft at Cat | Cat; then the next enabled key (skipping disabled), then none at the ends; nothing selected: first enabled key; each step one request, reason `keyboard` | SELECT-005 left and right step through enabled keys |
| SELECT-005 | 6.3 | Ctrl+D, Alt+D, Meta+D on the trigger; composition `Process`/`isComposing` keydown (sim-ime) | none handled, none prevented | SELECT-005 modified and composing keys are ignored (sim-ime) |
| SELECT-005 | Listbox typeahead | open, type `e` | focus moves to Eel; selection and value unchanged | SELECT-005 typeahead inside the open popup moves focus only |
| SELECT-005 | Popover protocol | open, press the trigger again | the popup closes; one more open request (`false`, `trigger`) | SELECT-005 a second trigger press closes |
| SELECT-005 | Brief 005 | the full gesture sequence open, navigate, pick, reopen, re-pick | request counts equal gesture counts; no duplicated native and synthetic paths | SELECT-005 each eligible gesture raises one request |

Note on the first row: ArrowDown and ArrowUp on the closed trigger raise the popover's own open request with reason `command` because Select asks the popover through `show()`; Enter, Space and pointer open with reason `trigger`.

#### SELECT-006 placeholder, sections, disabled items, empty collections, unknown selections and naming

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-006 | Brief 006 | **S** and **M** empty; `placeholder="Pick"`; `.options.placeholder = 'Choose'` over the attribute; `placeholder: ''` | default `Select an item`; attribute text; option beats attribute; the empty string shows nothing; the value part is `empty` in each | SELECT-006 placeholder text and precedence |
| SELECT-006 | Brief 006 | open an empty **S** | the listbox has only the four `role="option"` items; the placeholder is not an option and not focusable; the hidden select's blank option is separate and not in the listbox | SELECT-006 the placeholder is never an item |
| SELECT-006 | Source `useSelect` naming | **S** with value Dog | trigger accessible name is `Dog Animal`; `aria-labelledby` tokens are value id then label id; opened, the listbox is named `Animal`; the description names the trigger | SELECT-006 trigger and popup names |
| SELECT-006 | Brief 006 | **D** open | two `role="group"` named by headers; items in each; pick across sections; typeahead crosses sections; the hidden select has no `optgroup` | SELECT-006 sections keep naming and cross-section picking |
| SELECT-006 | Brief 006 | **D** with `disabledKeys: ['dog']` plus host-disabled Owl; arrows, click, Enter on each | disabled items cannot be focused or picked; a press on one does not close the popup; typeahead and stepping skip them | SELECT-006 disabled items are inert in the popup, typeahead and stepping |
| SELECT-006 | Brief 006 | **S** Dog selected, then `disabledKeys: ['dog']` | stays selected, still displayed, still submitted; the popup shows it unavailable (listbox projection) | SELECT-006 a selected key that becomes disabled stays selected |
| SELECT-006 | Source `open()` | **E**, closed: click trigger, ArrowDown, `show()` | no popup, no `ui-open-request`, no event, trigger `aria-expanded="false"` | SELECT-006 an empty collection cannot be opened |
| SELECT-006 | Source `allowsEmptyCollection` | **E** with `allows-empty-collection` | opens; the `empty` part is shown; focus on the listbox element; Escape closes | SELECT-006 allowsEmptyCollection opens and shows the empty state |
| SELECT-006 | Brief 006 | **S** open, host removes every item | the popup stays open; empty part shown; no value change | SELECT-006 a collection that empties while open stays open |
| SELECT-006 | Brief 006; 2.3 | **S** `defaultValue: 'zzz'` (no such item) | FormData `animal=zzz`; text is the placeholder; root **not** `empty`; value part `empty`; the hidden select has an option `zzz` | SELECT-006 an unknown selected key is preserved and submitted |
| SELECT-006 | Brief 006 | then the host appends an item `zzz` "Zebra" | text becomes `Zebra`; no request, no change; the hidden option text updates | SELECT-006 a late-loaded selected item resolves its label |
| SELECT-006 | Brief 006 | Dog selected; the host removes Dog while closed, then re-adds it | value and FormData stay `dog`; text placeholder then `Dog` again | SELECT-006 removing the selected item keeps the value |
| SELECT-006 | Listbox recovery | open with focus on Dog; host removes Dog | focus moves to the next surviving item; selection and value unchanged; no request | SELECT-006 removing the focused item recovers focus |
| SELECT-006 | K08, `generateId` | two selects; ids; host ids; destroy | generated ids are unique across both and removed on destroy; host ids and tokens are kept | SELECT-006 generated ids are unique and restored |

#### SELECT-007 FormData exactness

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-007 | Brief 007 | **K**: pick `us` "United States" | FormData `animal=us`; text `United States`; the value request carries `us` | SELECT-007 the key is submitted, not the label |
| SELECT-007 | Shared rules 9 | **S** Dog selected | the form's `elements` named `animal` number one (the hidden select); `FormData.getAll('animal')` is `['dog']`; trigger, listbox and root submit nothing | SELECT-007 one form representation, no double submission |
| SELECT-007 | Brief 007 | **M** pick Owl then Cat | `getAll('animal')` is `['cat','owl']` (option order, SD-9); the value array is `['cat','owl']` (listbox order) | SELECT-007 multiple submits repeated entries in option order |
| SELECT-007 | 5.5 | **S** empty; **M** empty | single: one entry `animal=`; multiple: none | SELECT-007 empty submission rules |
| SELECT-007 | 5.5 | `disabled`; a disabled fieldset; the select in the first `legend` of a disabled fieldset | no entry in the first two; the legend case submits and is enabled | SELECT-007 disabled controls and the first-legend exception |
| SELECT-007 | Shared rules 9 | select outside the form with `form="f"`; and an ancestor form with `form="other"` | submitted by `f` only; not by the ancestor | SELECT-007 external form association through the form attribute |
| SELECT-007 | 5.5 | no `name` | no entry; the select still works | SELECT-007 no name, no entry |
| SELECT-007 | SEL-03 | **K** keys `1`, `01`, `1.0`: pick each; `defaultValue: 1` | each submitted exactly; three distinct keys; the number `1` equals key `'1'`; requests report strings | SELECT-007 look-alike keys stay distinct and numbers are strings |
| SELECT-007 | 5.5 | key `a&b=c +%é` | `getAll` returns it exactly | SELECT-007 special characters submit exactly |
| SELECT-007 | 5.5 | `defaultValue: 'zzz'` (no item) on **S**; and `['zzz','dog']` on **M** | `zzz` submitted; multiple order: `dog` then `zzz` (items first, then unresolved) | SELECT-007 unresolved selected keys are submitted |
| SELECT-007 | 5.5 | in the `ui-value-change` handler read `new FormData(f)` | already the new value (the hidden select is written before the event) | SELECT-007 FormData is current when the change event fires |
| SELECT-007 | P-3 | 301 items (a rich popup of 301) with Dog selected, then 300 | 301: the hidden select has only the blank option and the selected key's option; FormData, `required` validity and reset are correct. 300: every option exists | SELECT-007 large collections keep one correct representation |
| SELECT-007 | Brief 003 | controlled refusal then reading FormData | unchanged | SELECT-007 a refused request leaves FormData unchanged |

#### SELECT-008 required, validation, server errors, disabled and reset

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-008 | Brief 008 | **S** `required`, empty; `requestSubmit()` | the form does not submit; the hidden select gets `invalid` with `valueMissing`; the error part shows the native message; root `invalid`; trigger `aria-describedby` has the error id; **focus is on the trigger** | SELECT-008 required single blocks submission and focuses the trigger |
| SELECT-008 | Brief 008 | then pick Dog; `requestSubmit()` | the error clears at the pick (commit); the form submits `animal=dog` | SELECT-008 choosing a value clears the error |
| SELECT-008 | Brief 008 | **M** `required`, empty; submit; pick Cat; submit | blocked with `valueMissing`; then valid | SELECT-008 required multiple |
| SELECT-008 | Form 5 | **S** `required` with `validation-behavior="aria"` | the hidden select has no `required`; submit is not blocked and submits `animal=`; the listbox has `aria-required="true"` | SELECT-008 required in aria mode never blocks |
| SELECT-008 | Brief 008 | **S** with `validate: v => v === 'owl' ? 'No owls' : true`, native mode, pick Owl, submit | submission blocked by the custom message (`customError`); error text `No owls`; pick Dog clears | SELECT-008 custom validation in native mode |
| SELECT-008 | Form 5 | the same in aria mode | the error appears at the pick, in real time; submit is not blocked | SELECT-008 custom validation in aria mode |
| SELECT-008 | Source `value == null` | record `validate` calls | not called while empty; called with `'owl'` (single) and with an array (multiple) | SELECT-008 validate sees only non-empty values |
| SELECT-008 | Brief 008 | `invalid: true`, then `false`, then removed; both behaviours | root `invalid` follows; listbox `aria-invalid`; no custom message needed; removal returns to the computed result | SELECT-008 the controlled invalid state |
| SELECT-008 | Form server errors | `ui-form` with `validationErrors: {animal: 'Taken'}`; pick Dog; again a new snapshot; refused controlled pick | shown; cleared at the accepted pick; shown again for a new object; a refused edit does not clear | SELECT-008 server errors through ui-form |
| SELECT-008 | Shared rules 9 | `required` and `disabled`, submit | not blocked; no entry | SELECT-008 a disabled required select does not validate |
| SELECT-008 | Shared rules 9 | the select outside the form with `form="f"`, `required` | validated and blocked by `f` | SELECT-008 validation through external form association |
| SELECT-008 | Form reset | blocked submission shows the error; click reset | error cleared, `invalid` and `dirty` gone | SELECT-008 reset clears the displayed error |
| SELECT-008 | Form 3 | behaviour precedence: option, wrapper attribute, form (`ui-form validation-behavior="aria"`), default | each wins in that order | SELECT-008 validation behaviour precedence |
| SELECT-008 | 6.1 | host `aria-describedby="hint"` on the trigger; description part; error shown and cleared | host token kept first; description id always; error id only while shown | SELECT-008 describedby merges host and field tokens |
| SELECT-008 | Form tokens | pick Dog from default Cat, then reset | `dirty` present, then gone | SELECT-008 dirty follows the baseline |
| SELECT-008 | Form first invalid | two required selects, both empty, submit | focus lands on the first select's trigger | SELECT-008 the first invalid select receives focus |

#### SELECT-009 focus, dismissal and restoration

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-009 | Brief 009 | open, Escape | closed; `document.activeElement` is the trigger | SELECT-009 Escape closes and restores focus |
| SELECT-009 | Brief 009 | open, press on empty page area (real mouse) | closed; focus on the trigger (it was lost to the body) | SELECT-009 an outside press on the page restores focus |
| SELECT-009 | Brief 009 | open, press `#after` | closed; `#after` keeps focus (its press owns it); on WebKit assert via a keyboard-focusable target and record D-017 | SELECT-009 an outside press keeps the destination's focus |
| SELECT-009 | SEL-05 | trigger between `#before` and `#after`; open, Tab; open, Shift+Tab | closed; focus on `#after` and on `#before`; no focus trap; no restoration to the trigger | SELECT-009 Tab and Shift+Tab leave from the trigger |
| SELECT-009 | Brief 009 | pick by Enter; pick by real mouse | single: closed, focus on the trigger in both | SELECT-009 picking restores focus to the trigger |
| SELECT-009 | Brief 009 | **M** pick | popup open; `activeElement` is the picked item | SELECT-009 multiple keeps focus in the popup |
| SELECT-009 | 7.3 | open with `disabled` set by `update()` | closed; focus not on the disabled trigger; no error | SELECT-009 disabling an open select closes it safely |
| SELECT-009 | 7.3 | focus target: nothing selected; selected Owl; strategy last; empty with allowsEmptyCollection | first item; Owl; last item; the listbox element | SELECT-009 focus on open lands as the contract says |
| SELECT-009 | Shared rules 8 | remove the select while open (fixture replacement) | no error, no later event, `document.activeElement` is the body or the next focusable, nothing aria-hidden remains | SELECT-009 removal while open leaves focus and the page clean |

#### SELECT-010 open intent versus actual visibility

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-010 | Brief 010; D-018 | controlled `open: false`; click the trigger; the host answers `open: true` | one request `{value:true, reason:'trigger'}`; closed until the answer; then open and one `ui-open-change {open:true}` | SELECT-010 controlled open request and acceptance |
| SELECT-010 | D-018 | the host never answers | stays closed; no `ui-open-change`; trigger `aria-expanded="false"` | SELECT-010 a refused open request leaves the popup closed |
| SELECT-010 | Brief 010 | controlled `open: true`; press Escape; the host's `open` still true; assign `open: true` again | closed natively; `ui-open-change false`; reassigning `true` does not reopen; `false` then `true` reopens | SELECT-010 native dismissal cannot be undone by stale open intent |
| SELECT-010 | Brief 010 | the same with an outside press | same | SELECT-010 outside-press dismissal is not reopened by stale intent |
| SELECT-010 | 3.1 | `default-open`; Escape; unrelated `update()`; disconnect and reconnect | opens once; stays closed after Escape and the update; reopens after reconnect (per attachment) | SELECT-010 defaultOpen applies once per attachment |
| SELECT-010 | 3.3 | `show()`, `hide()`, `toggle()` uncontrolled, then controlled, then disabled | uncontrolled act directly; controlled emit one request each (`command`); disabled: nothing | SELECT-010 commands follow the open protocol |
| SELECT-010 | 5.3 | empty collection: `show()`; with `allowsEmptyCollection`; disabled | vetoed: no request, no event; allowed: forwarded | SELECT-010 vetoes emit no open request |
| SELECT-010 | Popover protocol | `hide(); show()` in one task while open | no `ui-open-change` (coalesced); `isOpen` stays true | SELECT-010 ui-open-change reports actual changes only |

#### SELECT-011 multiple display, order and duplicates

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-011 | Brief 011; source list formatter | **M** with one, two, three, four items selected (`lang="en"`) | `Cat`, `Cat and Dog`, `Cat, Dog, and Owl`, `Cat, Dog, Owl, and Eel` | SELECT-011 selected labels are list-formatted |
| SELECT-011 | K19 | the same under `lang="de"` and `lang="fr"` | `Cat und Dog`, `Cat et Dog` (as `Intl.ListFormat`) | SELECT-011 the list format follows the locale |
| SELECT-011 | 5.2 | host `value: ['owl','cat','owl']` | deduplicated `['owl','cat']`; text in value order `Owl and Cat`; FormData in option order `cat`, `owl` | SELECT-011 host order is kept for display, duplicates dropped |
| SELECT-011 | 5.4 | pick Owl then Cat; toggle Owl off and on | the request arrays are in collection order (`['cat','owl']`); no duplicates | SELECT-011 requests are in collection order without duplicates |
| SELECT-011 | Brief 011 | `update` with a reordered value | display and hidden options follow; no request | SELECT-011 host updates reorder display silently |
| SELECT-011 | 2.3 | selected `['cat','zzz','owl']` (zzz unresolved) | text `Cat and Owl`; FormData `cat`, `owl`, `zzz`; the request array keeps `zzz` after the present keys | SELECT-011 unresolved keys keep identity and drop out of the text |

#### SELECT-012 attachment, upgrade, options and structure

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-012 | Shared rules 6 | reserved unregistered tag with `options` assigned before registering a subclass of the production class | the pre-upgrade options are recovered; the value is applied; `data-ui-ready="true"` | SELECT-012 options assigned before upgrade are recovered |
| SELECT-012 | Shared rules 6 | mount without the `listbox` part, then append it | `data-ui-ready="false"` while waiting, no error; attaches when complete; no request | SELECT-012 late required parts attach without error |
| SELECT-012 | Shared rules 5 | `.options = {placeholder: 'x', disabled: true}` then `{}` | omitted options revert: placeholder default, not disabled, `disabled` restored on the trigger | SELECT-012 a complete options snapshot reverts omitted fields |
| SELECT-012 | 3.2 | attribute versus `.options` precedence; a later attribute change; an invalid enum attribute | option beats attribute; a later attribute change updates that field; an invalid `selection-mode` is ignored | SELECT-012 attribute and option precedence |
| SELECT-012 | 7.5 | host adds and removes items; `refresh()`; no call | after `refresh()` immediately, and after one microtask without a call, the display, hidden options and listbox agree | SELECT-012 synchronous and batched reconciliation |
| SELECT-012 | 2.7 | duplicate `data-ui-key`; missing key; fix it | `reportError` once (consumed), `data-ui-ready="false"`, retries on the fix and becomes ready | SELECT-012 invalid collection input is reported and recovered |
| SELECT-012 | 2.7 | a `ui-listbox` as the listbox part; `value` outside the trigger; a link item; interactive item content | each reported, not ready | SELECT-012 structural violations are reported |
| SELECT-012 | 2.7 | replace the popup element while connected | the controller reattaches; the uncontrolled value survives; open state resets | SELECT-012 replacing a required part reattaches and keeps the value |
| SELECT-012 | 3.1 | `selectionMode` changed single to multiple by `update` | value renormalised silently; hidden select `multiple`; no events | SELECT-012 changing the selection mode renormalises |
| SELECT-012 | 3.1 | invalid `popover` entry; `.options` throws; then `show()` | previous snapshot kept and working | SELECT-012 a refused snapshot keeps the previous one |
| SELECT-012 | Shared rules 5 | `attachSelect` on a disconnected root; a second attach; `update`, `refresh`, `destroy` twice | throws; throws; idempotent; no duplicate request after update or refresh | SELECT-012 direct attachment guards and idempotence |
| SELECT-012 | Shared rules 7 | pick once; `update()`; `refresh()`; reconnect | exactly one request in total | SELECT-012 update, refresh and reconnect add no requests |

#### SELECT-013 lifecycle, removal and stale work

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-013 | Shared rules 6 | fixture replacement after each case | the harness's resource baseline (listeners, observers, timers, machines, services) is zero; body and document attributes unchanged | SELECT-013 removal releases every resource |
| SELECT-013 | 7.5 | pick Dog (uncontrolled); detach and reattach the element | value Dog kept; popup closed; typeahead reset; the reset baseline still the original default | SELECT-013 reconnect preserves the uncontrolled value |
| SELECT-013 | 7.5 | controlled value; reconnect | the host's value is used; no restored value | SELECT-013 reconnect of a controlled select uses the host value |
| SELECT-013 | Browser contract | open; remove; `suite.advance(5000)`; press Escape and a document pointerdown | no `ui-open-change`, no request, no error; no `aria-hidden`, scroll lock or listener left | SELECT-013 removal while open leaves no late effects |
| SELECT-013 | Browser contract | controlled pending request; remove; the host answers late; mount a replacement with the same ids | the replacement receives no old change and no duplicate request | SELECT-013 a replacement does not receive stale work |
| SELECT-013 | Browser contract | loading; remove; scroll; `suite.advance(5000)` | no `ui-load-more` after removal | SELECT-013 no load-more after removal |
| SELECT-013 | Shared rules 5 | `destroy()` a direct handle; attach a second on the same root; call the old handle's `show`, `update`, `focus` | the old handle does nothing and cannot touch the new attachment; readouts keep their last value | SELECT-013 an obsolete handle cannot mutate a replacement |
| SELECT-013 | Form reset | remove the select, click reset on the form | no event, no error, no mutation | SELECT-013 a form reset after removal does nothing |
| SELECT-013 | Shared rules 5 | adopt the element into an iframe document (document adoption) | old-document resources released, the new document works | SELECT-013 adoption releases and reacquires |

#### SELECT-014 independence and ownership

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-014 | Brief 014 | two selects in one form: pick in each | independent values, requests, FormData entries; opening the second light-dismisses the first | SELECT-014 two instances are independent |
| SELECT-014 | Brief 014 | a select inside a `ui-popover` popup; pick; Escape inside the select popup; Escape again | the select closes, the parent popover stays; the second Escape closes the parent; DOM-ancestry nesting | SELECT-014 a select inside a popover closes independently |
| SELECT-014 | Brief 014 | a select inside `ui-form` | the form binds nothing of the select and reports no error; server errors reach it through `names` | SELECT-014 ui-form leaves the select to its own field |
| SELECT-014 | Shared rules 5 | after attach the host rewrites the trigger's `aria-labelledby`, `aria-describedby` tokens, the popup `id`, the hidden select's `name`; destroy | the host's later writes survive; only Select's own tokens and writes are removed | SELECT-014 destroy keeps later host writes |
| SELECT-014 | Shared rules 5 | root attributes after destroy in each order of the three lifetimes | no stale `data-ui-root`, `data-ui-state` or `data-ui-activity` | SELECT-014 the three lifetimes restore the root cleanly |
| SELECT-014 | 2.2 | items that contain their own `label` and `description` parts (listbox 2.3) next to Select's `label`, `description` and `error` parts | Select finds exactly its own parts (no duplicate-part error); the items' parts keep their generated ids and are untouched | SELECT-014 same-named item parts do not collide with Select's parts |
| SELECT-014 | Brief 014 | two selects sharing item keys and ids | no cross effects on ids, labels or focus | SELECT-014 identical keys in two instances do not interact |

#### SELECT-015 repeatability

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-015 | Brief 015 | the single flow, the multiple flow and the form flow run twice each on the same page | identical results; the shared reset and leak assertions return to baseline after every `innerHTML` replacement | SELECT-015 flows repeat on the same page |
| SELECT-015 | Brief 015 | the same cases in a deterministic reverse order (generated, fixed seed, recorded) | identical results | SELECT-015 reverse order gives the same results |
| SELECT-015 | Brief 015 | a failure-prone sequence (open, remove, remount, open) five times | no accumulation of listeners or top-layer popups | SELECT-015 repeated open and remove does not accumulate |

#### New requirements (101 onward)

| ID | Rationale | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| SELECT-101 | 2.3, source `SelectValue` | **S**: an item with `data-ui-text="Doggo"` and content `Dog`; a rich item `<span>Owl</span> <small>night</small>`; pick each | the displayed text, the hidden option text and typeahead use `Doggo`; the rich item uses its normalised text content (`Owl night`) | SELECT-101 labels come from data-ui-text or normalised content |
| SELECT-101 | 6.1 | **S** with `aria-label="Pet"` on the trigger and no label part; and with a host `aria-labelledby="extra"` | tokens: host first, then the value id, then the trigger id (aria-label case) or the label id; the host token is kept; the value part has a generated id | SELECT-101 trigger naming tokens merge with host tokens |
| SELECT-101 | 2.3 | pick and remove selected items repeatedly; count mutations on the value part | text written only when it changes; no mutation for an identical refresh; value part `empty` toggles with the placeholder | SELECT-101 the value text is written only on change |
| SELECT-102 | P-5 | **H** attach | no text written by Select; one `ui-view-change` with revision 1, reason `attach`, `view.isPlaceholder` true; the value part has `hidden` until acknowledged | SELECT-102 host mode issues a descriptor and withholds the part |
| SELECT-102 | P-5 | `refresh()`; `refresh({viewRevision: 1})`; an obsolete `{viewRevision: 0}` | plain refresh does not acknowledge; revision 1 reveals the part; an obsolete acknowledgement is ignored | SELECT-102 only the newest acknowledgement reveals the part |
| SELECT-102 | P-5 | pick Dog; pick two in **M** host mode | revision 2 then 3; `view.selected` lists `{key, label, element}` in value order with the item elements; the host renders them and acknowledges | SELECT-102 selection changes issue new descriptors |
| SELECT-102 | P-5 | destroy in host mode | the part's `hidden` is removed if Select wrote it; host content stays | SELECT-102 destroy restores the host-mode part |
| SELECT-103 | Brief 103; listbox 6.11 | **L**, popup open, sentinel in view; the host sets `loading` true, appends items, sets it false | one `ui-load-more {reason:'sentinel'}`; single flight while `loading`; root `data-ui-activity="loading"` then `idle` | SELECT-103 load-more is forwarded once and activity is projected |
| SELECT-103 | listbox 6.11 | no `ui-load-more` while the popup is closed; the host fails (sets `loading` false, adds nothing) | no event when closed; no loop after the failure | SELECT-103 no load-more while closed and no loop after failure |
| SELECT-103 | Brief 103 | selected key on an unloaded page; the page loads | the key stays selected and submitted throughout; the label resolves on arrival; `all` is never produced | SELECT-103 a selection outside the loaded page survives loading |
| SELECT-103 | listbox 6.13 | `messages.loadingMore`; a `status` part | the message is announced in the listbox's `status` part; nothing is injected anywhere else | SELECT-103 loading is announced in the host status part |
| SELECT-104 | 5.6 **[sim]** | **S**: set the hidden select's value to `dog`, dispatch `input` then `change` (labelled simulation of browser autofill) | one `ui-value-request` with reason `autofill`; uncontrolled: committed, one `ui-value-change`, text `Dog`; FormData `dog` | SELECT-104 autofill edit of the hidden select is one request (sim-autofill) |
| SELECT-104 | 5.6 **[sim]** | the same, controlled and refused; and with the host's handler `preventDefault()` | the hidden select is converged back to the accepted value; one request | SELECT-104 a refused autofill edit is reverted (sim-autofill) |
| SELECT-104 | 5.6 **[sim]** | **M**: select two options on the hidden select and dispatch `change` | one request with both keys; the blank/empty selection ignored | SELECT-104 multiple autofill (sim-autofill) |
| SELECT-104 | 3.1 | `autoComplete: 'country'`, then omitted by `update`, then destroy | the hidden select's `autocomplete` is written, reverted when omitted and restored on destroy | SELECT-104 autocomplete reaches the hidden select |
| SELECT-104 | 7.1 V20 | Select's own writes to the hidden select (value change, rebuild) | no `change` is observed as an edit; no request raised | SELECT-104 Select's own writes are not observed as edits |
| SELECT-105 | 2.5 | **S**, **M** | hidden select: `aria-hidden="true"`, `tabindex="-1"`, `name`, `multiple` only in multiple, not in the accessibility tree (`getByRole('combobox')` and `listbox` find nothing while closed), skipped by Tab from `#before` | SELECT-105 the hidden select is hidden from users and assistive technology |
| SELECT-105 | 2.5 | option structure: **S** blank first, items, unresolved key; **M** no blank; counts and texts; `defaultSelected` follows the default | as 2.5; after a click on the reset button the hidden select shows the default (native `defaultSelected`, then convergence) | SELECT-105 option structure and default selection |
| SELECT-105 | 8.2 | style audit while attached and after destroy | exactly the nine properties, none `display`; the select is rendered (not `display: none`, nonzero client rects), clipped and not hit-testable; restored on destroy | SELECT-105 the hidden select is visually hidden but rendered |
| SELECT-105 | SEL-06 (4) | `input.focus()` from script; and the field's first-invalid focus | `document.activeElement` is the trigger | SELECT-105 focus on the hidden select is redirected to the trigger |
| SELECT-105 | 2.7 | the host authors option children in the `input` part | reported as invalid input; not ready | SELECT-105 a pre-filled hidden select is invalid input |
| SELECT-105 | 2.5 | change the value repeatedly | option nodes keep their identity (only `selected` changes); rebuilt only when keys or labels differ | SELECT-105 options are rebuilt only when the collection differs |
| SELECT-106 | 6.3 | click the label part | focus on the trigger, popup not opened, no open request; disabled select: nothing | SELECT-106 clicking the label focuses without opening |
| SELECT-107 | 6.1, popover | open **S** | trigger `aria-haspopup="listbox"`, `aria-expanded="true"`, `aria-controls` equals the popup id, `popovertarget`; popup `popover="auto"`, `data-ui-trigger="select"`; a generated popup id is removed on destroy | SELECT-107 trigger and popup relationship |
| SELECT-107 | 8.2 | open; compare popup styles; close | only the listed popup properties written; `--ui-trigger-width` equals the trigger width; all restored on close; below the trigger by default (`data-ui-placement="bottom"`) | SELECT-107 popup geometry is only the listed longhands |
| SELECT-107 | 3.1 | `popover: {placement: 'top end'}`; `offset` | the popup is above the trigger (`data-ui-placement="top"`); `offset` applies | SELECT-107 popover placement options pass through |
| SELECT-107 | popover A-7 | open: outside siblings `aria-hidden="true"`, trigger and popup exposed; close | outside content hidden while open and restored exactly after; `html` overflow written and restored | SELECT-107 the popup is modal and restores the page |
| SELECT-108 | 8.1 | **S**: closed; open; disabled; invalid; empty combinations | `data-ui-state` is exactly the canonical-order union (`disabled invalid empty open` ...) at each step; never `touched`/`readonly`; no `data-ui-result` | SELECT-108 root tokens are the merged canonical set |
| SELECT-108 | 8.1 | element ready states; waiting; failed | `data-ui-ready` `false`, `true`, `false` as the base | SELECT-108 readiness projection |
| SELECT-108 | 8.1 | `loading` true and false | `data-ui-activity` `loading` / `idle` | SELECT-108 activity projection |
| SELECT-108 | 8.1 | item `selected` token equals `aria-selected` in the open popup, both modes | equal after every pick | SELECT-108 item selection projection |
| SELECT-109 | SEL-08 | `lang="de"` empty select | the ported German placeholder; a `placeholder` option overrides | SELECT-109 the default placeholder follows the language |
| SELECT-109 | K19 | items `Éclair`, `Eel`: type `e` | accent-insensitive match; `lang` read at use | SELECT-109 typeahead is accent insensitive in the locale |
| SELECT-109 | SD-10 | `dir="rtl"`: ArrowLeft, ArrowRight | ArrowLeft steps to the next, ArrowRight to the previous key | SELECT-109 left and right stepping is logical in RTL |
| SELECT-109 | popover | `dir="rtl"` open | popup aligns to the trigger's logical start (its right edge) | SELECT-109 popup alignment follows the direction |
| SELECT-110 | 3.3 | `focus()`; on a disabled select | focus on the trigger; nothing when disabled | SELECT-110 focus() focuses the trigger |
| SELECT-110 | 3.1 | `autoFocus`; reconnect | focused once per attachment; a reconnect is a new attachment | SELECT-110 autoFocus applies once per attachment |
| SELECT-110 | 3.3 | readouts: `value` (copy), `isOpen`, `isEmpty`, `selectedText`, `validation()` through open, pick, reset | each as defined; the array readout is a copy | SELECT-110 readouts reflect committed state |
| SELECT-111 | 3.1 | `disabled`; then enabled by `update` | trigger `disabled`, hidden select `disabled`, token, no open by click or key, no typeahead; no FormData entry; restored when enabled | SELECT-111 the disabled option |
| SELECT-111 | Shared rules 9 | a disabled `fieldset` around the select; and its first `legend` | trigger cannot open; no entry; token `disabled` (read through the hidden select); the legend case stays enabled | SELECT-111 disabled fieldsets |
| SELECT-111 | 3.2 | toggle the fieldset's `disabled` at runtime, then `refresh()` | token and FormData follow after `refresh()` (named limit: not observed without it) | SELECT-111 a runtime fieldset change is observed at refresh |
| SELECT-111 | Shared rules 9 | disabled and invalid and empty independently | each token independent; invalid is about the value, not availability | SELECT-111 disabled, invalid and empty are independent |
| SELECT-112 | 3.1 | single `selectedKey: 'dog'`, `defaultSelectedKey: 'owl'`; with `value`; in multiple mode | alias used when the canonical option is undefined; the canonical option wins; ignored in multiple; no second owner | SELECT-112 deprecated aliases resolve into the canonical channel |
| SELECT-113 | 3.4 | collect every event of the single flow with details | exact names, `bubbles` and `composed`, cancelable only for the two requests, dispatched on the root, detail shapes and reasons as 3.4 | SELECT-113 event shapes and cancelability |
| SELECT-113 | 3.4 | the pick sequence in single, multiple and controlled modes | the orders in 3.4; no duplicates; `update()` and reconnect emit none | SELECT-113 event order and counts |
| SELECT-114 | Browser contract | wrap `document.addEventListener` and `removeEventListener` before mount; open and close twenty times; remove | the net listener count on `document` and `window` is zero after removal (host cleanup registered) | SELECT-114 black-box listener leak regression |
| SELECT-114 | 7.6 | type a character (typeahead timer), remove, `suite.advance(2000)` | no request and no error after removal | SELECT-114 the typeahead timer does not outlive the element |
| SELECT-114 | 7.5 | direct attach, destroy | the hidden select has no children and none of the 8.2 properties; no `aria-*` or `data-ui-*` of Select remains; generated ids removed | SELECT-114 destroy leaves the markup as it was |
| SELECT-114 | Popover | open, remove in the same task as a toggle task is pending, advance the clock | no `ui-open-change` after removal | SELECT-114 a pending toggle task after removal is dropped |

### 9.3 Simulation boundaries

| Marker | What is simulated | Why it cannot be real | What it still proves |
| --- | --- | --- | --- |
| `(sim-autofill)` | A script sets the hidden select's value and dispatches `input` then `change` | Playwright cannot trigger browser autofill | Select's handling of the edit protocol; not that a browser fills the field |
| `(sim-ime)` | A `keydown` with `isComposing` or key `Process` | No platform IME | Select ignores composing keys |
| `(touch)` | `touchscreen.tap` | A touch-enabled emulation, not a physical device | Select's reaction to touch-originated press (listbox rules) |

### 9.4 Counts

The matrix has **198 rows**, each with a unique title that starts with its requirement ID: the brief's SELECT-001 to SELECT-015 account for 149 rows and the 14 requirements resolved here (101 to 114) for 49. Rows that say "parameterised" or list several values generate one named case per value (about two dozen more cases); the report counts generated cases. Rows marked **[sim]** and the `(touch)` row use simulated input and are labelled in their titles; G-1 to G-6 have no passing case. Cases that read a native `validationMessage` assert it is non-empty and tied to the right field, not its wording.

| Requirement | Rows |
| --- | --- |
| SELECT-001 | 5 |
| SELECT-002 | 11 |
| SELECT-003 | 11 |
| SELECT-004 | 7 |
| SELECT-005 | 18 |
| SELECT-006 | 14 |
| SELECT-007 | 13 |
| SELECT-008 | 16 |
| SELECT-009 | 9 |
| SELECT-010 | 8 |
| SELECT-011 | 6 |
| SELECT-012 | 12 |
| SELECT-013 | 9 |
| SELECT-014 | 7 |
| SELECT-015 | 3 |
| SELECT-101 | 3 |
| SELECT-102 | 4 |
| SELECT-103 | 4 |
| SELECT-104 | 5 |
| SELECT-105 | 6 |
| SELECT-106 | 1 |
| SELECT-107 | 4 |
| SELECT-108 | 4 |
| SELECT-109 | 4 |
| SELECT-110 | 3 |
| SELECT-111 | 4 |
| SELECT-112 | 1 |
| SELECT-113 | 2 |
| SELECT-114 | 4 |

New requirement IDs and their rationale: 101 value display and naming (`SelectValue`); 102 host-rendered value content; 103 async loading (`ListBoxLoadMoreItem`); 104 native-select edits, autofill and `autocomplete`; 105 the hidden native select (structure, hiding, focus redirect); 106 label click; 107 the popover composition (relationship, geometry, placement, modality); 108 public projections; 109 locale and direction; 110 commands, `autoFocus` and readouts; 111 availability (disabled, fieldsets); 112 deprecated aliases; 113 events; 114 black-box leak and late-work regressions.

Transition coverage: every row of the tables in 7.1, 7.3 and 7.4 is reached by at least one case. V1 to V3 and V5 to V7 by 001, 002, 003 and 004; V4 and V8 to V12 by 003, 010 and 011 (the `'all'` request by 005); V13 and V14 by 012 and 003; V15 by 006 and 103; V16 to V18 by 005; V19, V20 by 104; V21, V22 by 003; V23 to V25 by 002 and 003; V26 and V27 by 013 and 114. O1 to O15 (including O4b) by 005, 009, 010, 111 and 013; H1 to H8 by 102.

## 10. Assignment boundary

| Item | Value |
| --- | --- |
| Allowed paths | `src/behaviours/select/` (index, model, machines, native-select projection, strings), `src/elements/select.ts`, `tests/browser/select.spec.js`, `docs/components/select.md`, `docs/implementation/contracts/select.md`, `docs/implementation/reports/select.json` (all under `packages/design-system/`) |
| Forbidden shared paths | as `assignments-select.json`: `package.json` files, `src/internal/`, `src/elements/base.ts`, `tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, `docs/implementation/` except this contract and the report. The dependency families (`listbox`, `popover`, `form`) are used through their public interfaces and are not edited |
| Browser spec | `tests/browser/select.spec.js`, plain JavaScript, one file, test port 43237, projects chromium, firefox, webkit |
| Commands | as `conventions.md` section 10 with `KEEL_TEST_PORT=43237 KEEL_TEST_OUTPUT=test-results/select`; three-engine run with `--workers=1`; `npx tsc -p tsconfig.json --noEmit`; `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/select src/elements/select.ts tests/browser/select.spec.js` |
| Documentation | `docs/components/select.md`: consumer page (markup, options, events, form behaviour, limits, the native variant's subset), every example taken from a fixture in the spec |
| Evidence output | `docs/implementation/reports/select.json` in the `templates/worker-report.json` shape: requirement results per engine, commands and exit statuses, simulations, source differences, gaps |
| Needed before implementation | **SEL-01** (merged `projectTokens`) is a shared change in `src/internal/state.ts` that only the orchestrator can make, and it blocks the root projections and the field and popover composition. Without it the fallback anatomy of SEL-01 applies and the contract changes before freezing. SEL-02 to SEL-07 and SEL-09, SEL-10 need an answer but not a shared change. SEL-08 (strings) is a decision to port, not a dependency |
| Blocked dependencies | none beyond the above |

## 11. Differences, proposals, gaps and approval

### 11.1 Source differences (orchestrator-classified when approved)

| ID | Source behaviour | Keel behaviour | Reason and authority | Cases |
| --- | --- | --- | --- | --- |
| SD-1 | Keys are `string \| number`; a number stays a number | Keys are strings; numbers are coerced; `1` and `'1'` are one key | Same as listbox SD-1; the DOM carries strings. SEL-03 | 007, 002 |
| SD-2 | Controlled `isOpen` can refuse every close (`onOpenChange`) | `open` is intent; Escape, outside press and focus-out are native dismissals and not vetoable; trigger and command closes are requests | D-018, popover contract section 4 | 010 |
| SD-3 | A mouse press opens on `pointerdown`, so press-drag-release selects | Opens on the trigger's click | The popover opens on click. SEL-11 | 005 |
| SD-4 | `onChange` is the one value callback for every mode | A cancelable request, and `ui-value-change` only for uncontrolled changes | Shared rules 7, text-field TF-03. SEL-04 | 003, 113 |
| SD-5 | `onFocus`, `onBlur`, `onFocusChange` and `data-focused` track the select, ignoring blur while open | The browser's `focusin`, `focusout` and `:focus-within`; no mutable duplicate | Shared rules 10 | 009 |
| SD-6 | An unresolved selected key is dropped from `selectedItems` and the placeholder shows | The same (parity), made explicit as the unresolved-label policy; root `empty` stays false | Brief 006 asks for a documented policy | 006 |
| SD-7 | `data-required` on the root | no token; native `required` on the hidden select (native mode) and `aria-required` on the listbox (P-4) | The common vocabulary has no `required` token | 008 |
| SD-8 | `data-placeholder` on `SelectValue` | `data-ui-state="empty"` on the value part | no new extension; `empty` is per subject | 101 |
| SD-9 | Value arrays follow click order | Requests carry collection order (listbox); the native select submits in option order (as the source's hidden select) | the listbox request shape | 011, 007 |
| SD-10 | ArrowLeft and ArrowRight step physically | Logical: they swap in RTL | Shared rules 8 | 109 |
| SD-11 | `Mod+A` in a multiple popup requests `'all'`, which the state ignores | The same: nothing happens | Parity, noted so the listbox's `select-all` request is not mistaken for a gap | 005 |
| SD-12 | Above 300 items the form value is hidden inputs | One hidden select with a reduced option list (P-3) | One representation, one validity path | 007 |
| SD-13 | Label click sets keyboard modality to show the focus ring | Focuses the trigger; the ring follows the browser's `:focus-visible` rules | `modality.ts` has no setter used by other families | 106 |
| SD-14 | `selectedItem(s)` hand the application's item objects to `SelectValue`; `setValue` and `setSelectedKey` on the state | none (host mode, P-5, gives item elements); controlled mode is the programmatic path | The DOM collection holds no objects; a setter would be a second owner | 102 |
| SD-15 | The popover's underlay element swallows the dismissing press | Not generated (popover contract); the dismissing press reaches its target | Popover family | 009 |

### 11.2 Proposals (not approved until the orchestrator decides)

| ID | Proposal | Affects |
| --- | --- | --- |
| P-1 | Select writes the nine visually-hidden style properties of 8.2 on the hidden select (SEL-06). Alternative: the host stylesheet hides `[data-ui-part="input"]` and Select writes none; the unstyled suite then shows a visible native select and the audit has nothing to list | 105, 8.2 |
| P-2 | Select owns the `<option>` children of the hidden select and creates no other node | 105, 6.1 |
| P-3 | One hidden select for every collection size, with a reduced option list above 300 entries | 007 |
| P-4 | `aria-required` and `aria-invalid` on the popup listbox (SEL-10) | 008, 108 |
| P-5 | Host-rendered value content through `ui-view-change` and `refresh({viewRevision})` (SEL-09) | 102 |
| P-6 | `focus()` command and `autoFocus` (SEL-14) | 110 |
| P-7 | `selectedKey` and `defaultSelectedKey` kept as aliases of the canonical options (single mode) rather than dropped | 112 |
| P-8 | Fixed popover settings: `nonModal: false` mirroring menu (SEL-05) | 107, 009 |

### 11.3 Named evidence gaps (no passing case)

| ID | Gap | Missing |
| --- | --- | --- |
| G-1 | **Mounted-subset popups** (listbox `source`, virtualised collections): not exposed by Select in this revision (SEL-13). The pass-through interface would be `source?: ListBoxCollectionSource`, with `entries()` also feeding Select's collection model | the virtualizer family and a virtualised fixture |
| G-2 | **Select inside a modal dialog** (stacked isolation, Escape ownership across families) | the modal family's spec owns this scenario |
| G-3 | **Browser form state restoration** (back and forward) of the hidden select and **real autofill** | a real browser profile; the autofill protocol is simulated (9.3) |
| G-4 | **Physical touch and the on-screen keyboard**, screen-reader behaviour | physical devices and assistive technology; `(touch)` is emulated input |
| G-5 | **Popup scrolling and paging** (`PageUp`, `PageDown` over a scrolling list, `scroll-offset` geometry) | authored layout; the unstyled page cannot scroll the listbox (listbox 11.4) |
| G-6 | **Visual appearance** of the popup, the hidden select and the value | appearance work is out of this phase |

### 11.4 Recorded smaller points

- `validationState` (deprecated alias of `isInvalid`) is not adopted; no Keel precedent and `invalid` replaces it.
- `onSelectionChange` has no separate callback: `ui-value-change` (uncontrolled) and the request cover it.
- Select has no `readOnly` (the source omits `isReadOnly`).
- The popup listbox cannot contain link items or interactive content (listbox rule); a link in a select option has no source counterpart here (source `linkBehavior: 'selection'`).
- Select does not dispatch native `input` or `change` events on the hidden select when the value changes (source parity); a host that listens for form `change` events must listen for `ui-value-change` or `ui-value-request`.
- A runtime change of an enclosing `fieldset`'s `disabled` is observed at the next `refresh()`, option update or interaction; the browser's own form submission and `:disabled` styling are immediate.
- The hidden select's blank option text is a no-break space; it is never read to users (the select is `aria-hidden`).
- Intl list formatting uses `Intl.ListFormat` with `{type: 'conjunction', style: 'long'}`, as the source's `useListFormatter` default.

### 11.5 What this draft relies on that I could not check

- That the popover's document-level Tab containment does not move focus back after Select moves focus to the trigger (SEL-05); this is menu's mechanism (menu A-7) and is not yet implemented in the integrated tree, so the Tab rows of SELECT-009 are the first evidence.
- That `ListBox.update()` called from inside its own `onSelectionChange` callback queues and settles by serial as listbox 5.4 item 4 states. The listbox code has a test for the synchronous controlled acceptance (LISTBOX-102); I read the contract, not every branch of `index.ts`.
- That `attachPopover` and `attachField` on the same root as `attachSelect` tolerate each other's `data-ui-root` writes (text-field TF-08 established the same pattern for `lifetime` and `attachField`; popover and field together are new).
- That the file page's browser context can be touch-enabled (row SELECT-005 touch); otherwise gap G-4 absorbs it.
- The source's `selectPlaceholder` strings and their locales (SEL-08): I have not read `intl/*.json` yet; the count of locales is the source's 34 only by analogy with the other ported tables.

### 11.6 Approval

Nothing in this draft is approved. Items needing a decision: SEL-01 to SEL-14 (section 0), proposals P-1 to P-8, differences SD-1 to SD-15. The worker returns to this file for any contract change after the freeze (`contract-compilation.md`, "Contract change control").

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit b176cb8. These amendments override anything above that conflicts with them.

- **A-1 (SEL-01).** Implemented centrally (decision D-056, FOUNDATION-046): `projectTokens` merges each lifetime's token set on one element and restores the host value after the last contributor ends. Keep the single-root anatomy.
- **A-2.** SEL-02 (re-pick read from the listbox's empty single-mode request), SEL-03, SEL-04 (`ui-value-change` for uncontrolled commits only), SEL-05 (modal popup; Tab moves focus to the trigger; SELECT-009 is the first evidence and a failure there is a contract issue to return, not a row to weaken), SEL-07, SEL-09, SEL-10, SEL-12, SEL-13 and SEL-14 are approved as written.
- **A-3 (SEL-06).** P-1 to P-3 and the focus redirect are approved. Style ownership on the hidden select is exactly your nine visually-hidden longhand properties; list them in the spec's `styleOwnership`.
- **A-4 (SEL-08).** Port the source's `selectPlaceholder` strings for every locale into `src/behaviours/select/strings.ts` with an Apache-2.0 attribution header; `placeholder` overrides.
- **A-5 (SEL-11 changed, SD-3 withdrawn).** Source parity and consistency with menu: a mouse or pen press opens the popup on pointer down (press start through the shared press service), touch and virtual activation open on the native click, and the keyboard opens with Enter, Space, ArrowDown and ArrowUp. Add cases for each modality.
- **A-6.** P-4 to P-8 are accepted as orchestrator-classified decisions; the remaining SD items are recorded compatibility differences, not user-approved deviations.
- **A-7.** Use `pointerPress`/`pointerPressAt` (D-047). Before implementing: delete your untracked draft of this contract, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control, from the implementation report.

- **R2-1 (row V22).** A gesture that arrives while a value request is pending (including one issued from inside a request handler) supersedes it, as row V21 does: the earlier request's result is dropped as stale and the newest gesture's request proceeds. The row no longer promises deferral behind the pending request.
- **R2-2.** Accepted implementation notes: Select raises the cancelable `ui-open-request` itself for intents it starts while `open` is uncontrolled (reasons `trigger` and `command`); the spec's `styleOwnership` lists the engines' `white-space` longhands (`white-space-collapse`, `text-wrap-mode`, `white-space-trim`) as the same owned write; a non-matching typeahead character clears the buffer.
