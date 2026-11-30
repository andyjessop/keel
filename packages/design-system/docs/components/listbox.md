# ListBox

`ui-listbox` turns a host-rendered list of options into an accessible listbox: single or multiple selection, keyboard navigation and typeahead, sections, link and action items, load-more signalling, and drag and drop with keyboard parity. The host owns the data and the markup. The component owns the ARIA roles and states on those elements, the tab stop, and the selection value channel. It never fetches, sorts, moves or deletes anything: a selection change is a request, an action is a notification, and a drop is a request whose outcome the host performs.

It is also the template the other collections (grid list, tree, table, tag group, menu, select, combobox) follow, so the surfaces they reuse are listed near the end. Every example below comes from a fixture in `tests/browser/listbox.spec.js`, so each is exercised in Chromium, Firefox and WebKit.

## Markup

```html
<ui-listbox aria-label="Animals" selection-mode="multiple">
  <div data-ui-part="item" data-ui-key="cat">Cat</div>
  <div data-ui-part="item" data-ui-key="dog">Dog</div>
  <section data-ui-part="section" data-ui-key="birds" aria-label="Birds">
    <div data-ui-part="header">Birds</div>
    <div data-ui-part="item" data-ui-key="owl">Owl</div>
    <a data-ui-part="item" data-ui-key="docs" href="#herons">Herons</a>
  </section>
  <div data-ui-part="empty" hidden>No animals match.</div>
  <div data-ui-part="load-more">Loading more</div>
  <div data-ui-part="status"></div>
</ui-listbox>
```

| Part | Rules |
| --- | --- |
| root | The `ui-listbox` element is the listbox. The component writes `role="listbox"`, `aria-multiselectable`, `aria-orientation` and the tab stop. Name it with `aria-label` or `aria-labelledby`. |
| `item` | Needs a unique, non-empty `data-ui-key` (a string; numbers are coerced). Typeahead and announcements use `data-ui-text`, else the text content. Disabled with `data-ui-disabled`, native `disabled` or a host `aria-disabled="true"`. An `<a href>` item is a link item. Options cannot contain interactive content: a button, input, link or anything with `tabindex` inside an item is rejected. Use a grid list for rows with controls. |
| `label`, `description` | Optional parts inside an item. They receive generated ids and become the item's `aria-labelledby` and `aria-describedby`. |
| `section`, `header` | A section needs a unique `data-ui-key`; it becomes `role="group"` named by its header or its own `aria-label`. Sections do not nest. |
| `empty` | Shown (and given `role="option"`) only while the list has no options. The component owns its `hidden` attribute. |
| `load-more` | At most one. The sentinel the component watches (see Loading). |
| `status` | Optional persistent container for announcements. Without it nothing is announced and nothing is injected into the page. |

Without JavaScript the markup is an ordinary list of text. Direct attachment works on any connected element:

```js
import { attachListBox } from '@keel/design-system/behaviours/listbox';

const handle = attachListBox(root, {
  selectionMode: 'multiple',
  onSelectionChange: (request) => request.value.length <= 3,   // return false to refuse (uncontrolled only)
  onAction: (detail) => open(detail.key),
});
handle.update({ selectionMode: 'single' });   // a complete snapshot; omitted fields revert to defaults
handle.refresh();                             // reconcile DOM changes now
handle.destroy();                             // idempotent
```

A missing, empty or duplicate key, a nested section, two `load-more` parts and interactive content in an option are invalid input. Direct attachment throws; the element reports the error with `reportError` and stays `data-ui-ready="false"` until the markup is fixed. Problems introduced after a successful attach are reported once and the last valid snapshot is kept.

## Options

Attributes exist for the scalar options; structured values are properties on `element.options`.

| Option (attribute) | Default | Meaning |
| --- | --- | --- |
| `selectionMode` (`selection-mode`) | `none` | `none`, `single` or `multiple`. |
| `selectedKeys` | `undefined` | Controlled selection: an iterable of keys or `'all'`. Defined at the first attachment means controlled for the life of that attachment. |
| `defaultSelectedKeys` | empty | Uncontrolled initial selection, applied once per attachment. |
| `disallowEmptySelection` (`disallow-empty-selection`) | `false` | Refuses a result that would be empty. |
| `selectionBehavior` (`selection-behavior`) | `toggle` | `replace` selects on focus and uses modifier keys; a touch long press switches the runtime behaviour to `toggle` (readout `selectionBehavior`). |
| `disabledKeys` | empty | Keys that are disabled, in addition to disabled markup. |
| `disabledBehavior` (`disabled-behavior`) | `all` | `all`: not focusable, not actionable. `selection`: still focusable and actionable, never selectable (`data-ui-unavailable`). |
| `layout`, `orientation` | `stack`, `vertical` | `grid` and `horizontal` change which arrow keys move where. |
| `shouldFocusWrap` (`focus-wrap`) | `false` | Wrap at the ends. |
| `shouldFocusOnHover` (`focus-on-hover`) | `false` | A hovering mouse moves focus, unless the last input was the keyboard. |
| `shouldSelectOnPressUp` (`select-on-press-up`) | `false` | Select on release. Forced while items are draggable. |
| `escapeKeyBehavior` (`escape-key-behavior`) | `clearSelection` | `none` leaves Escape alone. |
| `autoFocus` (`auto-focus`) | `false` | `true`, `first` or `last`, applied once the list has items. |
| `actions` | `false` (direct attachment: whether `onAction` is given) | Every item has an action. An item can declare one with `data-ui-action`. The DOM cannot see event listeners, so an action must be declared. |
| `loading`, `scrollOffset` (`loading`, `scroll-offset`) | `false`, `1` | The host's load is in flight; how far ahead of the end to ask for more (a fraction of the scroll region's height). |
| `dragAndDrop`, `virtualFocus`, `source`, `messages` | none | See the sections below. |

An invalid value (an unknown enum, a negative `scrollOffset`, keys that are not strings or numbers) throws `TypeError` from `update` and `attachListBox`, and leaves the previous state untouched.

## Selection

Selection is a value channel with a request protocol. A gesture that would change the selection sends one cancelable `ui-value-request` with `{value, reason}`. `value` is `'all'` or an array of keys in collection order; `reason` is `pointer`, `touch`, `pen`, `keyboard`, `virtual`, `select-all`, `escape`, `focus` or `drop`. A gesture that changes nothing sends nothing.

```js
// Uncontrolled: not cancelling the request commits it, then ui-value-change fires once.
box.addEventListener('ui-value-request', (event) => { if (tooMany(event.detail.value)) event.preventDefault(); });

// Controlled: the host answers by assigning a new snapshot. Nothing changes until it does.
box.options = { selectionMode: 'multiple', selectedKeys: [] };
box.addEventListener('ui-value-request', (event) => {
  box.options = { ...box.options, selectedKeys: event.detail.value };
});
```

- `'all'` is a policy, not a snapshot: items that load later are selected too. Toggling one item out of `'all'` collapses to the explicit keys of the loaded items. Hidden (filtered) items stay part of `'all'`.
- Keys that are not in the DOM (filtered out, not loaded, not mounted) stay in the selection and are reported after the present keys.
- Selection and focus are independent: a refused request never blocks focus movement. Removing the focused item moves focus to the next surviving item (else the previous one, else the listbox itself); disabling it moves focus to the listbox. Neither changes the selection.
- `update()` never emits a request. Changing `selectedKeys` to something other than a pending request's value commits it silently (no `ui-value-change`) and resets the range anchor.
- The committed selection of an uncontrolled listbox survives disconnect and reconnect.
- Readouts: `box.selectedKeys` (`'all'` or a `Set`), `box.focusedKey`, `box.selectionBehavior`, `box.isEmpty`. Command: `box.focusKey(key, {preventScroll})` returns whether the key could take focus; `focusKey(null)` focuses the listbox itself.

## Keyboard and pointer

| Input | Result |
| --- | --- |
| Arrow keys, Home, End, PageUp, PageDown | Move focus. Up and Down move in a vertical stack; Left and Right also move in a horizontal stack or a grid and follow the direction of the element (`dir`). In a grid, Up and Down move to the item in the same column. Page keys jump to the ends of a list that does not scroll. |
| Shift + move | Extends the selection from the anchor (multiple mode). Keys outside the old range are kept. |
| Ctrl (Alt on Apple platforms) + move or Space | Moves, or toggles, without replacing the selection. |
| Ctrl or Cmd + A, Escape | Select all (multiple), clear selection. Unhandled keys are not prevented, so Escape still reaches an enclosing dialog. |
| Typing | Typeahead: a case- and accent-insensitive prefix search in the locale of the nearest `lang`, wrapping, repeating one letter cycles. It moves focus only and resets after one second. Composition keys and modified keys are ignored. |
| Space, Enter | Space selects. Enter acts when the item has an action, otherwise selects. |
| Click or tap | Mouse selects on press (on release with `select-on-press-up`); touch selects or acts on release; a scroll that cancels the touch selects nothing. Shift and Ctrl or Cmd clicks follow the usual rules. |
| Touch long press (500 ms) | In `replace` mode with actions, selects and switches the runtime behaviour to `toggle` (it returns to `replace` when the selection empties). |

The listbox is a single tab stop: the focused item (or the listbox itself when nothing is focused) has `tabindex="0"`. Tabbing in lands on the first selected item, or the first item; shift-tabbing in lands on the last selected item, or the last. In `replace` mode that entry item is selected.

## Links and actions

An action sends one `ui-action` event, dispatched on the item (it bubbles, so a listener on the listbox and a listener on the item both hear it), with `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey}`.

- `toggle` mode: an action item acts on press only while nothing is selected; a link item is never selectable, so a click or Enter on it is its action.
- `replace` mode: a click selects, a double click (mouse), Enter or a touch tap acts, Space selects. Shift-click on a link extends the selection.
- A link item opens by a second, synthetic click on the anchor carrying the original modifier keys, after `ui-action`. The original click is always prevented, so a link never navigates by accident. A client-side router listens for that click like any other. There is no router object.
- Disabled items never act. With `disabledBehavior="selection"` they still do.

## Loading

The host owns data acquisition. Put a `load-more` part after the last item. When it comes within `scrollOffset` (a fraction of the scroll region's height) of the visible area, the listbox sends one `ui-load-more` `{reason: 'sentinel'}`.

```js
box.addEventListener('ui-load-more', async () => {
  box.options = { ...box.options, loading: true };
  const page = await fetchNext();          // host work
  appendItems(page);
  box.options = { ...box.options, loading: false };
});
```

- It is single flight: while `loading` is true, or after a request until the items change, the list does not ask again. After the items change and the sentinel is still visible it asks once more, so a short first page fills the viewport.
- A failed load: set `loading` back to `false` and leave the items alone. The list does not loop; scrolling away and back asks again. The listbox cannot observe failure and writes no result state.
- While `loading` is true the part gets `data-ui-activity="loading"`, and, if it has content, `role="option"` and `tabindex="-1"`.
- Selection survives paging, including `'all'`.

## Drag and drop

```js
box.options = {
  selectionMode: 'multiple',
  dragAndDrop: {
    getItems: (keys) => [...keys].map((key) => ({ 'text/plain': key })),   // presence makes items draggable
    routes: ['reorder', 'insert'],                                          // which routes the host handles
    acceptedDragTypes: ['text/plain'],
  },
};
box.addEventListener('ui-drop', (event) => {
  const { route, target, keys, isInternal, dropOperation } = event.detail;
  if (route === 'reorder') moveRows(keys, target);   // the host moves the data
  // event.preventDefault() refuses the drop
});
```

A drag started on a selected item carries the whole selection, otherwise just the item. Routes are `drop` (overrides the rest), `reorder`, `move`, `insert`, `itemDrop` and `rootDrop`; a route that is not declared is never offered as a target. Items in different sections are different parents, so a drag across sections is a `move`, not a `reorder`. An item cannot be dropped on itself. `getDropOperation(types, allowed, target)` and `shouldAcceptItemDrop(target, types)` refine eligibility.

Events: `ui-drag-start` (cancelable; dispatched on the dragged item with `{key, element, keys}`), `ui-drag-move`, `ui-drag-end`, `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate` and `ui-drop`. A keyboard drag starts with Enter (Alt+Enter on an item that has an action), moves between targets with the arrow keys, drops with Enter and cancels with Escape; a click with no pointer drops or cancels. Messages are announced in the `status` part, in the strings of the page's language. After a delivered, unrefused drop that adds items, the new items are selected and the first is focused (unless the host changed the selection meanwhile).

Public state: `data-ui-dragging="true"` on dragged items, `data-ui-drop-target` (`on`, `before`, `after`) on the current target item and `root` on the listbox. The browser's own drag image is used; no indicator elements are created.

## Public state

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-ui-ready` | root | `true` once attached, `false` while the structure is invalid |
| `data-ui-state="empty"` | root | no options (sections and the loader do not count) |
| `data-ui-orientation`, `data-ui-layout` | root | the options |
| `data-ui-state` tokens `selected`, `disabled`, `pressed`, `highlighted` | item | selected, inert, being pressed, the virtual-focus highlight |
| `data-ui-unavailable="true"` | item | disabled for selection only |
| `data-ui-focus-visible="true"` | item | the virtual-focus highlight after keyboard use |
| `data-ui-activity` | `load-more` part | `idle` or `loading` |

Hover and focus are not projected: use `:hover`, `:focus` and `:focus-visible`. These attributes are outputs; writing them has no effect.

## Surfaces other families reuse

**Virtual focus** (combobox, select, autocomplete). With `virtualFocus: {owner}` DOM focus stays on `owner`, the component writes no tab stops, and `aria-activedescendant` on the owner points at the highlighted item (which gets the `highlighted` token). Drive it with `box.highlight('first' | 'last' | 'next' | 'previous' | 'pageNext' | 'pagePrevious' | key | null)` and `box.activateHighlighted()` (select or act, as Enter would). The owner family maps its own keys to these commands. A highlighted item that is removed, hidden or disabled clears `aria-activedescendant` in the same step.

**Mounted subsets** (virtualised lists). With `source: {entries(), reveal(key)}` the collection model (order, labels, disabled state, sections, size) comes from `entries()` instead of the DOM. Navigation, typeahead, range selection and `'all'` work on entries; moving focus to an unmounted key calls `reveal(key)`, which must mount the item and return its element; mounted items get `aria-posinset` and `aria-setsize`. The renderer keeps `data-ui-key` stable, never reuses an element for another key without changing the attribute first, and calls `box.refresh()` after anything changes.

**Pure model** (importable without a DOM from the behaviour entry): `itemPolicy`, `selectionAfter`, `eligibleDropOperation`, `dropTargetAtPoint`, `normaliseOptions`, `ListBoxStructureError`.

## Limits

- Options cannot contain interactive content.
- A scrolled-container listbox (paging by visible page, scroll restoration, a scroll parent that is not the viewport for load-more) needs authored layout and is not covered by the unstyled suite; PageUp and PageDown jump to the ends of a list that does not scroll.
- A keyboard or virtual drop is reported as internal by listbox itself (it reads the drag session), because the shared module reports it as external.
- The virtualizer integration is not part of this family; the `source` interface is what it must satisfy.
- Real touch devices, real IME composition and assistive technology are not covered by the automated suite; the report lists which cases are simulated.

## Evidence

The suite uses real keyboard and mouse input, `touchscreen` taps, and native drags in Chromium and WebKit. Case titles say `(sim-pointer)`, `(sim-ime)`, `(sim-dt)`, `(host-subset)`, `(geometry)`, `(virtual)` or `(unit)` where the input is simulated or the case reads real layout.
