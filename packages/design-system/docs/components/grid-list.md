# GridList

`ui-grid-list` turns a host-rendered list of rows into an accessible grid: single or multiple selection, keyboard navigation over rows and over the focusable controls inside them, typeahead, sections, row actions and links, a selection checkbox, load-more signalling and drag and drop with a keyboard-reachable drag handle. It is the collection to choose when a row contains buttons, links, checkboxes or text fields, which a listbox option may not. The host owns the data and the markup. The component owns the ARIA roles and states, the tab stop, the child traversal and the selection value channel. It never fetches, sorts, moves or deletes anything: a selection change is a request, an action is a notification and a drop is a request whose outcome the host performs.

It follows the same collection model as `ui-listbox` (request protocol, `data-ui-key` identity, `ui-action` on the item, the shared drag and drop module). Every example below comes from a fixture in `tests/browser/grid-list.spec.js`, so each is exercised in Chromium, Firefox and WebKit.

## Markup

```html
<ui-grid-list aria-label="Files" selection-mode="multiple" actions>
  <div data-ui-part="item" data-ui-key="report" data-ui-text="Quarterly report">
    <div data-ui-part="cell">
      <input type="checkbox" data-ui-part="selection-checkbox">
      <span data-ui-part="label">Quarterly report</span>
      <span data-ui-part="description">12 pages</span>
      <button type="button">Share</button>
      <button type="button" data-ui-part="drag-handle">Drag</button>
    </div>
  </div>
  <section data-ui-part="section" data-ui-key="archive" aria-label="Archive">
    <div data-ui-part="header">Archive</div>
    <div data-ui-part="item" data-ui-key="old"><div data-ui-part="cell"><a data-ui-part="link" href="#old">Old notes</a></div></div>
  </section>
  <div data-ui-part="empty" hidden><div data-ui-part="cell">No files.</div></div>
  <div data-ui-part="load-more"><div data-ui-part="cell">Loading more files</div></div>
  <div data-ui-part="status"></div>
</ui-grid-list>
```

| Part | Rules |
| --- | --- |
| root | The `ui-grid-list` element is the grid (`role="grid"`). Name it with `aria-label` or `aria-labelledby`. |
| `item` | A row (`role="row"`). Needs a unique, non-empty `data-ui-key`. Its name is `data-ui-text`, else the `label` part, else the text (written as `aria-label` unless you wrote a name). Disable it with `data-ui-disabled` or a host `aria-disabled="true"`. Optional: `data-ui-action` (the row has an action), `data-ui-focus-mode="child"`, `data-ui-arrow-navigation`. |
| `cell` | Exactly one inside every row, and inside `empty`. The component writes `role="gridcell"`; you supply the element. |
| `label`, `description` | Optional text slots. The description joins the row's name. |
| `selection-checkbox` | An `input[type=checkbox]` in the cell. The component writes its `checked`, names it "Select" plus the row, and disables it when the row cannot be selected. It always toggles. |
| `drag-handle` | A `button` in the cell. Enter or Space on it starts a drag session; Tab moves to the first target, the arrows navigate and Enter drops. |
| `link` | An `a[href]` in the cell. The row's action opens it (see Links). |
| `section`, `header` | A section needs a unique `data-ui-key` (`role="rowgroup"`). Sections do not nest. The header is presentational and names the section. |
| `empty`, `load-more`, `status` | At most one of each; see Loading and Announcements. |

Direct attachment works on any connected element:

```js
import { attachGridList } from '@keel/design-system/behaviours/grid-list';

const handle = attachGridList(root, { selectionMode: 'multiple', keyboardNavigationBehavior: 'arrow', onAction: (d) => open(d.key) });
handle.update({ selectionMode: 'single' });   // a complete snapshot; omitted fields revert to defaults
handle.focusKey('old');                       // a command; returns false for a row that cannot take focus
handle.refresh();                             // reconcile DOM changes now
handle.destroy();                             // idempotent
```

A missing, empty or duplicate key, a row without exactly one cell, a slot part on the wrong element, two `empty`, `load-more` or `status` parts and nested sections are invalid. Direct attachment throws; the element reports the error with `reportError` and stays `data-ui-ready="false"`. Problems introduced after a successful attach are reported once and the last valid snapshot is kept.

## Options

| Option (attribute) | Default | Meaning |
| --- | --- | --- |
| `selectionMode`, `selectedKeys`, `defaultSelectedKeys`, `disallowEmptySelection`, `selectionBehavior`, `disabledKeys`, `disabledBehavior` | as listbox | The selection options of `ui-listbox`. Controlled mode is fixed per attachment. |
| `layout` (`layout`), `orientation` | `stack`, `vertical` | `layout="grid"` forces the Tab strategy below (the source rule). |
| `keyboardNavigationBehavior` (`keyboard-navigation-behavior`) | `arrow` | `arrow`: ArrowLeft and ArrowRight walk a ring of the row and its focusable children. `tab`: the browser's Tab order moves through the children. |
| `disallowTypeAhead`, `escapeKeyBehavior`, `shouldSelectOnPressUp`, `autoFocus` | `false`, `clearSelection`, `false`, `false` | As listbox. |
| `actions`, `loading`, `scrollOffset` | `false`, `false`, `1` | As listbox. |
| `dragAndDrop`, `source`, `messages` | none | As listbox, plus `dragAndDrop.pointerDragSource` (`item` or `handle`). `messages` holds the selection announcements (`selectedItem`, `deselectedItem`, `selectedCount`, `selectedAll`, `longPressToSelect`, `selectLabel`) and `loadingMore`, `noResults`. |

There is no `shouldFocusWrap`, `shouldFocusOnHover` or virtual focus: the source component offers none.

## Rows with controls

Focus is one tab stop over the rows. Entering the grid by Tab lands on the focused row (or the first or last selected one). Inside a row:

- **Arrow strategy** (default): ArrowLeft and ArrowRight move around the ring `[row, child 1 ... child n]` and wrap, swapped in RTL. ArrowUp and ArrowDown from a child move to the row above or below. Tab leaves the grid in one step.
- **Tab strategy**: Tab walks the row's tabbable children and then leaves; Shift+Tab leaves the grid. Keys pressed in a child never reach the grid, except ArrowUp and ArrowDown when the row has `data-ui-arrow-navigation`.
- `data-ui-focus-mode="child"` moves focus into the first tabbable child when the row is focused.

A press, a key or a double click that starts in a child control (a button, the checkbox, the handle, a field, a nested component) is that control's own and never selects or acts on the row.

**Fields in rows.** A text input keeps its editing keys: typing, Space, Home, End, Mod+A and Escape stay with the field, ArrowLeft and ArrowRight move the caret and only hand over to the ring at the edge of the text (arrow strategy), and ArrowUp and ArrowDown move to another row from a single-line input. A `select`, number input, slider or `contenteditable` keeps every arrow key; leave it with Tab.

## Selection, actions and links

Selection works as in `ui-listbox` (`ui-value-request`, then `ui-value-change` after an uncontrolled commit; refusal by `preventDefault()` or by never assigning a controlled value). A row has an action when `actions` or `data-ui-action` says so, or when it has a `link` part. With `toggle` behaviour the first click acts while nothing is selected and selects afterwards; with `replace` a click selects and a double click, Enter or a touch tap acts. `ui-action` is dispatched on the row with `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey}`.

**Links.** A row with a `link` part opens that anchor when it acts: the component dispatches one click on it carrying the modifier keys, so the browser follows `href` and `target` as for any link and a client router can listen for the click. Using the anchor directly is an ordinary link click.

**Selection checkbox.** A change of the checkbox sends a toggle request whatever the behaviour. After the request settles the checkbox shows the committed selection again, so a refused or still pending toggle snaps back.

**Disabled rows.** `disabledBehavior="all"`: not focusable, not actionable, and the row's cell is `inert`, so its controls cannot be used. `selection`: the row stays focusable and actionable, its controls keep working, it cannot be selected (`data-ui-unavailable`) and its checkbox is disabled.

## Loading, announcements, drag and drop

`load-more` and `loading` behave as in `ui-listbox` (one `ui-load-more` per request cycle, `data-ui-activity` on the part); while loading and with content the part is a `row`. With a `status` part the grid announces selection changes ("Beta selected.", "2 items selected.", "All items selected."), loading and an empty result, and a `longPressToSelect` hint on touch devices. Drag and drop is the shared module: a row without a handle starts a keyboard drag with Enter (Alt+Enter when it has an action); a row with a `drag-handle` starts one from the handle, which is labelled "Drag {item}" or "Drag N selected items". With `pointerDragSource: 'handle'` only the handle starts a pointer drag.

## Public state

`data-ui-ready`, `data-ui-state="empty"`, `data-ui-layout`, `data-ui-orientation` and `data-ui-drop-target="root"` on the root; `selected`, `disabled`, `pressed` tokens, `data-ui-unavailable`, `data-ui-dragging` and `data-ui-drop-target` on rows; `data-ui-activity` on `load-more`. Hover and focus are the browser's (`:hover`, `:focus-within`, `:has(:focus-visible)`).

## Limits and evidence

Not provided: virtual focus, wrapping, hover focus, drop indicator rows, drag previews and auto-scroll. The mounted-subset `source` is implemented and proved with a spec-defined host, not a real virtualizer. A native text drag started in an input inside a draggable row is left to the browser in Chromium and Firefox; WebKit starts the row drag. Touch, IME and assistive technology are simulated or unproven; see the report.
