# Select

`ui-select` is a button that shows the current value, a popup with a listbox of options, and one hidden native `<select>` that carries the value in a form. You write all the markup and own the data. The component owns the roles and states on that markup, opening and closing, keyboard and pointer behaviour, the value protocol, and what the form submits. It composes three other families through their public interfaces: the [listbox](./listbox.md) draws and navigates the options, the [popover](./popover.md) positions and dismisses the popup, and the [form](./form.md) family shows validation. It adds the closed-button behaviour (opening keys, typeahead, left and right stepping), the single and multiple value channel, and the form representation.

Every example below comes from a fixture in `tests/browser/select.spec.js`, so each is exercised in Chromium, Firefox and WebKit. The binding specification is `docs/implementation/contracts/select.md` (revision 1).

## When to use it, and when not

A plain `<select>` with a `<label>` is the right choice when the platform's own control is enough. It needs nothing from this family.

| Need | Native `<select>` | `ui-select` |
| --- | --- | --- |
| Single and multiple selection, keyboard, typeahead | yes | yes |
| FormData, `required`, validity, reset, `form` attribute, disabled fieldsets | yes | yes |
| Option groups | `<optgroup>` | sections with headers |
| A host that accepts or refuses each change (controlled value) | no | yes |
| Observing or controlling whether the popup is open, choosing its placement | no | yes |
| Rich option content, the selected values shown as one string | no | yes |
| Loading more options, an empty state, selected keys whose items are not loaded | no | yes |
| Validation messages, server errors through `ui-form` | the browser's bubble | yes |

`ui-select` never wraps or replaces a native select you wrote. It creates its own hidden one.

## Markup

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
  <button type="reset">Reset</button>
</form>
```

| Part | Rules |
| --- | --- |
| root | The `ui-select` element, or any connected element given to `attachSelect`. Do not mark it `data-ui-part="field"`: an enclosing `ui-form` would try to bind it as a text field. |
| `trigger` | Exactly one, a native `<button>`. Give it `type="button"`. The popover writes `aria-expanded`, `aria-controls`, `aria-haspopup="listbox"`, `popovertarget` and `disabled`. Select writes its `aria-labelledby` and `aria-describedby`. |
| `value` | Exactly one, inside the trigger. Select writes the selected labels, or the placeholder, as its text. Mark it `data-ui-content="host"` to render the content yourself (see Rich selected content). |
| `popup` | Exactly one, containing the listbox. It needs an `id`; a missing one is generated. |
| `listbox` | Exactly one, inside the popup, and a **plain element** (not a `ui-listbox`): Select attaches the listbox behaviour to it. It takes the listbox family's parts as that page describes them: `item`, `section`, `header`, `empty`, `load-more`, `status`. Items cannot be links and cannot contain interactive content. |
| `input` | Exactly one `<select data-ui-part="input">`, with no children and none of `name`, `form`, `required`, `disabled`, `autocomplete` or `multiple`: Select writes them and creates its options. |
| `label` | Optional. A `span` or similar. **Do not use `<label for="trigger">`**: the browser would click the button and open the popup. Clicking the label part focuses the trigger without opening it. |
| `description`, `error` | Optional, the form family's parts. The error part is shown, with the message, only while the field displays an error. |

Without JavaScript this markup is a visible list and an empty select. Use the native select where that matters.

## Using it

```js
import '@keel/design-system/elements/select';

const select = document.querySelector('ui-select');
select.options = {
  selectionMode: 'single',
  defaultValue: 'cat',                 // uncontrolled; use `value` to control it (null is a controlled empty value)
  disabledKeys: ['dog'],
  validate: (value) => (value === 'owl' ? 'Owls are not available.' : true),
};
select.addEventListener('ui-value-request', (event) => {
  // event.detail: { value: 'dog' | null (single) or string[] (multiple), reason, originalEvent? }
  // event.preventDefault() refuses an uncontrolled request.
});
select.addEventListener('ui-open-change', (event) => console.log(event.detail.open));
```

Direct attachment, with callbacks instead of events:

```js
import { attachSelect } from '@keel/design-system/behaviours/select';

const handle = attachSelect(root, {
  selectionMode: 'multiple',
  defaultValue: ['cat'],
  name: 'animals',
  onValueRequest: (request) => request.value.length <= 3,   // false refuses (uncontrolled only)
  onValueChange: (change) => save(change.value),
  onOpenChange: (open) => track(open),
});
handle.update({ selectionMode: 'multiple', name: 'animals', placeholder: 'Pick up to three' }); // a complete snapshot
handle.show('last');   // open and focus the last item
handle.refresh();      // reconcile DOM changes now
handle.destroy();      // idempotent
```

`.options` and `update()` take a complete snapshot: omitted options go back to their defaults. Initially an explicit option beats its attribute, which beats the default; a later attribute change updates that one field. A key is a string; a number is converted with `String(n)`, so `1` and `'1'` are one key and `'01'` is another. The empty string is not a key. Invalid options throw `TypeError` and leave the previous state in force.

### Options

| Option | Attribute | Default | Notes |
| --- | --- | --- | --- |
| `selectionMode` | `selection-mode` | `single` | `single` or `multiple`. Changing it renormalises the value silently. |
| `value` | none | `undefined` | Controlled when not `undefined` at the first attachment. `null` is a controlled empty value (multiple mode reads it as `[]`). |
| `defaultValue` | `default-value` (one key) | none | Uncontrolled initial and reset value. A single mode array gives its first key; a multiple mode scalar gives `[key]`. |
| `selectedKey`, `defaultSelectedKey` | none | none | Deprecated aliases of the two above, single mode only. |
| `disabledKeys` | none | empty | Keys that cannot be focused or picked. Host markup (`data-ui-disabled`, `aria-disabled="true"`) counts too. A selected key that becomes disabled stays selected. |
| `disabled`, `required` | `disabled`, `required` | `false` | |
| `invalid` | `invalid` | `undefined` | Controlled invalid state. |
| `validate` | none | none | Synchronous. Called with the key (single) or the array (multiple), never for an empty value. A string or array of strings is the error; `true`, `null` and `undefined` mean valid. |
| `validationBehavior` | `validation-behavior` | the form's, else `native` | `native` or `aria`; see Forms. |
| `name`, `form`, `autoComplete` | `name`, `form`, `autocomplete` | none | Written to the hidden select. |
| `placeholder` | `placeholder` | `Select an item` in the language of the nearest `lang` | Text for an empty selection. |
| `shouldCloseOnSelect` | `close-on-select` | single: `true`, multiple: `false` | Set `false` through `.options`; the attribute can only say `true`. |
| `allowsEmptyCollection` | `allows-empty-collection` | `false` | Allow opening with no options (the listbox shows its `empty` part). |
| `open`, `defaultOpen` | none, `default-open` | `undefined`, `false` | The host's open intent; see Opening and closing. |
| `autoFocus` | `auto-focus` | `false` | Focus the trigger once per attachment. |
| `loading`, `scrollOffset` | `loading`, `scroll-offset` | `false`, `1` | Loading more options; see below. |
| `popover` | none | `{}` | `placement`, `offset`, `crossOffset`, `containerPadding`, `shouldFlip`, `maxHeight`, `boundaryElement`, `shouldUpdatePosition`, `skipAnimation`, passed to the popover. |
| `messages` | none | English | `loadingMore`, `noResults`, passed to the listbox. |

## The value

Single mode: `null` or one key. Multiple mode: an array. Keys that have no item in the DOM (not loaded, filtered out, removed) stay in the value and are still submitted; their label is simply missing from the text, and appears when an item with that key exists.

- **Uncontrolled.** A pick sends one cancelable `ui-value-request` with `{value, reason}`. If nobody cancels it the value changes and one `ui-value-change` follows. `reason` is `pointer`, `touch`, `pen`, `keyboard`, `virtual`, `typeahead`, `autofill` or `reset`.
- **Controlled.** The request is only a request. Nothing changes until you assign a new snapshot whose `value` matches:

```js
select.options = { value: 'cat' };
select.addEventListener('ui-value-request', (event) => {
  select.options = { ...select.options, value: event.detail.value };   // accept; do nothing to refuse
});
```

A refused request leaves the value, the displayed text, the options' `aria-selected` and the form entry unchanged. There is no timeout. `update()` never sends a request, and `ui-value-change` is for uncontrolled changes only.

The value in a multiple request is in collection order (the keys that have items, then the others in their previous order). Selecting by clicking does not preserve click order.

## Opening and closing

The popup's `:popover-open` is the actual visibility and the browser owns it. `ui-open-change` (`{open}`) reports it. `ui-open-request` (`{value, reason}`, cancelable) asks for a change; `reason` is `trigger`, `command` or `native`. Uncontrolled, not cancelling lets the change happen. Controlled (`open` defined at the first attachment), you answer by assigning `open`. The browser's own dismissal (Escape, an outside press, focus leaving) cannot be refused. See the popover page for the edge-triggered intent rules.

| Input | Result |
| --- | --- |
| Mouse or pen press on the trigger | Opens on press start. Pressing it again closes. |
| Touch tap, a script `click()`, assistive technology | Opens on the click. |
| Enter, Space | Opens (the native click). |
| ArrowDown, ArrowUp | Open and focus the first or last enabled item. |
| `show(focus?)`, `hide()`, `toggle(focus?)` | Commands; `focus` is `'first'`, `'last'` or `null`. |

A selected item always receives focus on open, whatever the strategy. With nothing selected, the first (or last) enabled item does; with no enabled item the listbox itself does. Opening a disabled select, or one with no options when `allowsEmptyCollection` is false, does nothing and sends no request.

The popup is modal, as the source's: while it is open the document cannot scroll and everything outside the popup and the trigger is hidden from assistive technology, restored on close. A pick closes the popup in single mode (also when the request was refused, and also when you pick the item that is already selected); multiple mode keeps it open. Focus goes back to the trigger when the closing interaction owned it. An outside press on another focusable element keeps that element's focus, and Tab or Shift+Tab inside the popup closes it and continues from the trigger.

## The closed trigger

| Key | Single | Multiple |
| --- | --- | --- |
| Printable character | Typeahead: selects the next enabled item whose label starts with what you typed (case and accent insensitive, in the language of the nearest `lang`), without opening. The buffer resets after one second; a repeated letter cycles. | not handled |
| Space | Extends the search while it is active, otherwise opens | opens |
| ArrowLeft, ArrowRight | Select the previous or next enabled item (swapped in right-to-left text) | not handled |

Inside the popup the listbox's keys apply: arrows, Home, End, PageUp, PageDown move focus; Enter and Space pick; typing moves focus.

## Forms

The hidden `<select>` is the only element that carries a `name`, so nothing is submitted twice.

| State | `FormData` for `name` |
| --- | --- |
| single, a key selected | one entry with the key (not the label) |
| single, empty | one entry with the empty string |
| multiple | one entry per key, in option order (collection order, then keys without items) |
| multiple, empty; disabled; no `name`; disabled fieldset | no entry |

- The `form` option associates the select with a form elsewhere in the document. `autocomplete` is written to the hidden select; a browser's autofill that sets it is treated as one `ui-value-request` with reason `autofill`.
- **Reset** returns to `defaultValue` (or the value at the first attachment): uncontrolled, with one `ui-value-change` of reason `reset`; controlled, as a request of reason `reset` when it differs.
- With more than 300 options the hidden select keeps only the blank option and the selected keys; submission, validity and reset are unaffected.
- **Validation** is the form family's, in the same two modes. `native`: `required` and custom messages block submission; the first invalid select receives focus on its trigger and the error part appears. `aria`: nothing blocks; errors from `validate`, `invalid` and `ui-form` show as the value changes. The effective mode is the option, then `data-ui-validation-behavior` on the root, then the enclosing form's, then `native`. `ui-form` server errors (`validationErrors`, keyed by `name`) show and are cleared when the user commits a new value. Read the result with `select.validation()`.
- `required` is semantic: native `required` on the hidden select (native mode) and `aria-required` on the popup listbox. A refused or cancelled edit never clears a server error.

## Loading, empty and unresolved selections

Put a `load-more` part after the last item. While the popup is open and it comes near the scrolled area the listbox asks once, and Select forwards it as `ui-load-more` `{reason: 'sentinel'}`. Set `loading` while you fetch (the root shows `data-ui-activity="loading"`) and append the items when they arrive; if the load fails set `loading` back to `false` and leave the items alone, and it does not loop. The list does not ask while the popup is closed.

## Rich selected content

By default Select writes plain text into the value part. For markup of your own, mark the part `data-ui-content="host"`. Select then writes nothing in it, hides it, and sends `ui-view-change` with `{view, revision, reason}` whenever the display changes:

```js
select.addEventListener('ui-view-change', (event) => {
  const { view, revision } = event.detail;   // view: {value, selected: [{key, label, element}], selectedText, isPlaceholder}
  view.value.replaceChildren(...view.selected.map((item) => renderChip(item)));
  select.refresh({ viewRevision: revision });   // reveals the part; a plain refresh() does not
});
```

## Public state

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-ui-ready` | root (element) | `true` once attached, `false` while waiting for parts or invalid |
| `data-ui-state` | root | tokens `open` (the popup is visible), `disabled`, `invalid` (an error is displayed), `empty` (the value is empty), `dirty` (differs from the reset value) |
| `data-ui-activity` | root | `loading` or `idle` |
| `data-ui-state="empty"` | value part | the placeholder is showing (no selected key has an item) |
| `data-ui-trigger="select"`, `data-ui-placement` | popup | the popover's |

These are outputs. Use `:focus-within`, `:focus-visible` and `:hover` for focus and hover; Select projects neither.

## Commands and readouts

`show(focus?)`, `hide()`, `toggle(focus?)`, `focus(options?)` (the trigger), `refresh(argument?)`, `validation()`; readouts `value`, `isOpen`, `isEmpty` and `selectedText`. A command on a destroyed handle does nothing.

## What the component writes

On the root, `data-ui-root`, `data-ui-state` and `data-ui-activity`. On the trigger the popover's attributes plus `aria-labelledby` (your tokens, then the value part, then the label) and `aria-describedby` (your tokens, the description and, while shown, the error). On the popup listbox, `aria-labelledby` (only when you gave it no name), `aria-required` and `aria-invalid`. On the hidden select its attributes and options, and these nine style properties so it stays rendered (browsers ignore `display: none` selects for autofill) but invisible: `position: fixed`, `top: 0`, `left: 0`, `width: 1px`, `height: 1px`, `overflow-x: hidden`, `overflow-y: hidden`, `clip-path: inset(50%)` and `white-space: nowrap`. The popover's own geometry is on the popup while it is open. Everything is restored on destroy unless you wrote to it later.

## Limits

- Scrolling and paging inside a long popup (PageUp, PageDown, the `scroll-offset` geometry) need authored layout and are not covered by the unstyled suite. A popup with virtualised items (the listbox's `source`) is not supported yet.
- Real browser autofill, form-state restoration on back and forward, physical touch devices and assistive technology are not covered; the autofill and pen cases simulate the browser's events and say so in their titles.
- A runtime change of an enclosing `fieldset`'s `disabled` is picked up at the next `refresh()`, option update or interaction. The browser's own submission and `:disabled` are immediate.
- Select dispatches no native `input` or `change` event on the hidden select when the value changes; listen for `ui-value-change`.
- `shouldCloseOnSelect` and `placeholder` have attributes; structured options (`value`, arrays, `disabledKeys`, `popover`, `messages`, callbacks) are properties on `.options` only.
