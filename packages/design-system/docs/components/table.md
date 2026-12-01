# Table

`ui-table` turns a native `<table>` into an interactive grid. It adds keyboard navigation, row selection, sort requests and column resizing. The host still renders the table and owns its rows, so the element never reorders or removes rows itself.

**Status: partial.** This version covers navigation, selection, sorting, resizing, drag and drop reordering, hierarchy, load more, spans and row actions. Virtualised rows are not built yet. A static table needs no element at all: a plain `<table>` with `scope` on its headers is already accessible.

## Markup

Mark the parts with `data-ui-part`. Each row and column needs a stable `data-ui-key`.

```html
<ui-table selection-mode="multiple">
  <table data-ui-part="table" aria-label="Files">
    <thead>
      <tr data-ui-part="header">
        <th scope="col" data-ui-part="column" data-ui-key="name" data-ui-sortable data-min-width="40" data-max-width="300">
          Name<span data-ui-part="column-resizer"></span>
        </th>
        <th scope="col" data-ui-part="column" data-ui-key="kind">Kind</th>
      </tr>
    </thead>
    <tbody>
      <tr data-ui-part="row" data-ui-key="alpha">
        <th scope="row" data-ui-part="cell">Alpha</th>
        <td data-ui-part="cell">Doc</td>
      </tr>
    </tbody>
  </table>
</ui-table>
```

- `data-ui-sortable` on a column makes a press or Enter on it request a sort.
- `data-min-width` and `data-max-width` bound a column's resize, in CSS pixels.
- A `column-resizer` inside a header makes that column resizable. The resizer is a separate tab stop.
- Keys must be non-empty and unique. A missing or duplicate key throws, and the element reports it.

Do not put `style` attributes in the markup for widths. The component writes `width` on column headers itself and restores it when it is removed.

## Options and attributes

| Option | Attribute | Default | Meaning |
| --- | --- | --- | --- |
| `selectionMode` | `selection-mode` | `none` | `none`, `single` or `multiple` |
| `selectedKeys` / `defaultSelectedKeys` | | none | Controlled or uncontrolled selection, as keys or `'all'` |
| `selectionBehavior` | `selection-behavior` | `toggle` | Plain press toggles a row, or replaces the selection with `replace` |
| `disabledKeys` | | none | Rows that cannot be selected |
| `disabledBehavior` | `disabled-behavior` | `selection` | `selection` keeps a disabled row focusable and only refuses selection; `all` also removes the row from keyboard navigation. The default is the runtime value of the pinned source (`useTableState.ts:147`), not its JSDoc annotation |
| `escapeKeyBehavior` | `escape-key-behavior` | `clearSelection` | Escape clears the selection, or does nothing with `none` |
| `keyboardNavigationBehavior` | `keyboard-navigation-behavior` | `arrow` | `tab` leaves arrows to the browser |
| `sortDescriptor` / `defaultSortDescriptor` | | none | `{column, direction}`; `null` is controlled and unsorted |
| `columnWidths` / `defaultColumnWidths` | | none | Size per column key, as a `Map` or an entry array. A size is pixels (`120`), a percentage of the container (`'30%'`) or a flexible share (`'2fr'`). A column with no size is `1fr` |
| `expandedKeys` / `defaultExpandedKeys` | | none | Expanded branch rows. A branch is a row with `data-ui-has-children`; its children carry `data-ui-parent` |
| `loading` / `scrollOffset` | `loading` / `scroll-offset` | `false` / `1` | While `loading`, a load-more row sends no new request. `ui-load-more` fires when a row's sentinel comes into view |

Keyboard use: arrows move between cells and rows. Home and End move within a row, and Ctrl (or Meta on macOS) with Home or End moves to the corners. PageUp and PageDown move ten rows. Space or Enter selects the focused row or sorts the focused column. Arrow keys inside an input in a cell edit that input and do not move the grid.

## Events

- `ui-value-request` (cancelable): a selection is about to change. Cancelling it refuses the change. Detail: `{value, reason}`, where `value` is `'all'` or the keys in order.
- `ui-value-change`: an uncontrolled selection changed.
- `ui-sort-request` (cancelable): a sort is requested. Detail: `{value: {column, direction}, reason}`. Cancelling it refuses the change. The host reorders its own rows.
- `ui-column-resize`: `{phase: 'start' | 'resize' | 'end', widths, key, reason}`. `widths` is a `Map` of every column's width in pixels.
- `ui-value-request` (cancelable), dispatched on the column's resizer: `{value, key, reason}`, the width about to apply. Preventing it refuses the width.
- `ui-value-commit`, dispatched on the resizer when an adjustment ends: `{value, key, reason}`.

Keyboard resizing emits `start`, `resize` and `end` for each step. Pointer resizing emits `start`, one `resize` per accepted move, then `end`.

The resizer is a value part, as in the source: a width request is the cancelable `ui-value-request`, and the end of an adjustment is `ui-value-commit`. For controlled widths, supply `columnWidths`. The table does not show a width until the host supplies it.

## Focus after a reorder

When the host reorders or removes rows while focus is inside the grid, the component keeps focus on the same row key. If that row is gone, focus moves to the header column. The component also re-checks itself on every DOM change inside the table, so a host does not need to call anything. Direct attachment callers can call `refresh()` on the handle to force the same check.

## Not built yet

- Virtualised rows through the virtualizer (pass 3).
- Reparenting by drop (`routes: ['move']`) is wired but has no test yet.
- Selection checkboxes, drag handles and the drag preview.
- `TableFooter`.

Drag and drop is built for row reordering with `dragAndDrop` (see `contracts/table.md`, decisions 34-39): a row is dragged with the mouse, or with Enter (Alt+Enter on a row that has an action), and the host applies the move when `ui-drop` is accepted. Hierarchy, load more, spans, grouped headers, row actions and links, and proportional, fractional and percentage widths are also built.
