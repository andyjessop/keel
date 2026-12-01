# Table implementation contract (revision 2, partial)

Family `table`. Tag `ui-table`. Browser file `tests/browser/table.spec.js`. Source commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Citations are to the pinned files: `Table.tsx` (react-aria-components/src), `packages/react-aria/src/table/*`, `packages/react-stately/src/table/*`, `packages/@react-types/table/src/index.d.ts`.

**Status: partial.** Built and passing in Chromium, Firefox and WebKit: navigation, typeahead, selection, sort requests, column resizing as a value part, and projections. Not built and therefore zero cases: hierarchy (TABLE-008), load more (TABLE-009), drag and drop composed with `dnd.ts` and `drop-zone` (TABLE-010), virtualisation composed with `virtual.ts` (TABLE-011). Also not built: spans and grouped columns (TABLE-002), row actions and links (TABLE-003), proportional, fractional and percentage widths (TABLE-006). Lesson 10 (defineMachine) is not yet met: the controller is plain guarded functions, and converting it is the first task of the next revision.

## 1. Identity

- Parts: `table`, `header`, `column`, `column-resizer`, `row`, `cell`. `TableBody`, `TableFooter` and `TableLoadMoreItem` are not built.
- Closest integrated family: `grid-list` (its focus model, press handling with `accepts` (D-063), and collection selection (D-045)).
- Dependencies: `drop-zone` and `virtualizer` are not composed yet.

## 2. Anatomy

A static table needs no element: a plain `<table>` with `scope` headers is native. `ui-table` wraps the native `<table data-ui-part="table">` for the interactive grid.

## 3. Decisions

1. **Static path is native.** Without the element nothing is written (TABLE-001).
2. **Roles.** `role="grid"` on the table, `row`, `columnheader`, `rowheader` for a column flagged row-header (`useTableCell.ts:71-73`), `gridcell` otherwise. `aria-multiselectable="true"` in a selection mode other than `none`. The source's `treegrid` role (`useTable.ts:120-123`) follows when hierarchy is built.
3. **Selection default `toggle`.** `Table.tsx:606-607`. Ctrl or Meta toggles, Shift extends in multiple mode, and `replace` makes a plain press replace.
4. **`disabledBehavior`: documented default `all`, runtime fallback `selection`. Conflict recorded.** `Table.tsx:611-613` annotates `@default 'all'`. The state hook then falls back with `props.disabledBehavior || 'selection'` (`useTableState.ts:147`), and the table keyboard delegate receives `selectionManager.disabledBehavior` (`useTable.ts:75`). Keel follows the annotated default, `all`, because the brief names it and the public type documents it. The runtime difference (what a host gets when the prop is omitted) needs an orchestrator decision (P-2, section 8).
5. **Enter and Space select.** `press.ts:146` (`pressKey`) defines these keys. A press on a focused body cell toggles its row with reason `keyboard`.
6. **`escapeKeyBehavior` default `clearSelection`.** `useTableState.ts:39-47`, annotated `@default 'clearSelection'`. Verified against the source this revision.
7. **`keyboardNavigationBehavior` default `arrow`.** `useTableState.ts:53-57`. `tab` leaves arrows to the browser and makes every enabled cell a tab stop.
8. **Navigation across columns and rows.** Column moves wrap (`TableKeyboardDelegate.ts:87-123`) and RTL flips them (`:133-151`). From a column, Down goes to the child column or to the cell at the same column index in the first row (`:29-48`). From a cell, Up goes to the header column with that index (`:77-81`). Home, End and Page keys use the same row and column indices. Arrows and Page keys skip unavailable rows.
9. **Resizers are native tab stops, outside the arrow path.** A horizontal arrow on a focused resizer resizes; any other key navigates from its column. The source puts the resizer in a range input (`useTableColumnResize.ts:244-252`), so it is a separate focus target. Keel keeps it outside the arrow path to avoid a trap.
10. **Editing keys belong to the control.** The grid acts only when the target is the focusable cell or resizer. Keys in an input, button or link inside a cell go to that control (TABLE-004).
11. **Embedded controls keep their press.** Presses that start in an interactive descendant or a resizer are refused by `accepts` (D-063).
12. **Sort request.** A press or Enter/Space on a sortable column emits `ui-sort-request`. The first request is `ascending`. A repeat is the opposite direction (`useTableState.ts:164-172`). The host reorders its rows.
13. **`aria-sort`.** The sorted column gets its direction. Any other sortable column gets `none` (`useTableColumnHeader.ts:93-95`). A column that is not sortable gets no `aria-sort`.
14. **Focus identity across reorder.** Focus is stored by row key and cell index. If a host reorder takes focus from a cell inside the grid, the reconcile restores focus to the same row key (TABLE-005).
15. **Column width resolution (source).** A column with a `width` prop is controlled (`useTableColumnResizeState.ts:45`). Otherwise its width is `defaultWidth`, then `getDefaultWidth`, then `'1fr'` (`TableColumnLayout.ts:79`, default at `:32`). A `ColumnSize` is a number, a `%` string or an `fr` string (`Column.ts:19-27`). Static sizes are numbers and percentages. `fr` and unitless values are dynamic (`TableUtils.ts:16-19`).
16. **Minimum and maximum (source).** The default minimum is 75 px (`TableColumnLayout.ts:33`). `minWidth` resolves with `getMinWidth` (`TableUtils.ts:58-60`), so a percentage resolves against the table width. The default maximum is `Number.MAX_SAFE_INTEGER` (`TableUtils.ts:50-55`). `minWidth` and `maxWidth` accept only static sizes (`Column.ts:41-43`). Resized widths are floored and clamped (`TableColumnLayout.ts:106-109`), and columns to the left freeze to their pixel values (`:115-117`).
17. **Keyboard resize step is 10 px.** `useTableColumnResize.ts:285-294`. Each step emits `ui-column-resize` start, resize (if accepted) and end. A step at a bound emits nothing. The source also ends an adjustment on Escape, Enter, Space and Tab (`:160-179`). This table completes each keyboard step within the key press, so the start, resize and end notices come together.
18. **Pointer resize.** Pointer capture is taken on the resizer for the drag (`life.capture`). Each accepted move emits a resize. A cancelled drag restores the starting width. Disconnect releases the capture through the lifetime. Drag movement uses `useMove` (`useTableColumnResize.ts:182-215`); RTL flips the delta (`:192-194`).
19. **P-1 (accepted in revision 2, replaces the proposed event).** The resizer is a value part. Each width request is a cancelable `ui-value-request` dispatched on the column's resizer, with `detail {value: width, key, reason}`. Preventing it refuses that width. The end of an adjustment is a `ui-value-commit` on the resizer, with `detail {value, key, reason}` (registry D-069). The existing `ui-column-resize` keeps its start, resize and end phases. No new event name is added (lesson 3). Source basis: the resizer is a range input whose value is the column width (`useTableColumnResize.ts:244-252`), and `onResize` and `onResizeEnd` are the request and commit points (`:121-150`).
20. **Controlled widths.** A width the host controls is not written until the host supplies it (`columnWidths`). The next reconcile writes whatever the host holds.
21. **Typeahead.** Printable keys within one second search the first cell of each body row, case-insensitively, from the current row (`TableKeyboardDelegate.ts:157-211`). A repeated single letter moves to the next match.
22. **Uncontrolled values survive reconnect.** `preserve()` keeps the selection as `defaultSelectedKeys` (grid-list element pattern).
23. **Property before upgrade.** Options assigned before definition are applied on connection (TABLE-013).

## 4. API mapping

| Source member | Keel | Attribute | Event |
| --- | --- | --- | --- |
| `selectionMode` | `selectionMode` | `selection-mode` | |
| `selectedKeys` / `defaultSelectedKeys` | same | | `ui-value-request`, `ui-value-change` |
| `disallowEmptySelection` | same | `disallow-empty-selection` | |
| `selectionBehavior` | same | `selection-behavior` | |
| `disabledKeys`, `disabledBehavior` | same | `disabled-behavior` | decision 4 |
| `escapeKeyBehavior` | same | `escape-key-behavior` | decision 6 |
| `keyboardNavigationBehavior` | same | `keyboard-navigation-behavior` | decision 7 |
| `sortDescriptor`, `onSortChange` | `sortDescriptor`, `onSortRequest` | | `ui-sort-request` |
| `Column` `allowsSorting` | `data-ui-sortable` | | |
| `Column` `width`, `defaultWidth`, `minWidth`, `maxWidth` | not built as options; pixel widths only | `data-min-width`, `data-max-width` | |
| `onResizeStart`, `onResize`, `onResizeEnd` | `ui-column-resize` phases and `ui-value-request` per step, `ui-value-commit` at end | | decision 19 |
| `Column` `isRowHeader` | `th scope="row"` in the body | | decision 2 |
| `Row` `UNSTABLE_childItems`, `hasChildRows`, `treeColumn`, `expandedKeys` | not built | | gap |
| `onRowAction`, `Row` `href` | not built | | gap |
| `TableLoadMoreItem` `direction`, `scrollOffset` | not built | | gap |
| `dragAndDropHooks` | not built | | gap |

## 5. State machines

Not yet on `defineMachine` (lesson 10). The behaviour is the transition table below, to be converted.

Focus (arrow mode): `outside` moves to `inside` on focusin to a cell or resizer. Arrow, Home, End and Page keys in `inside` move focus to an available target; with no target the key is not consumed. Focusout to an element outside, or a pointerdown outside, ends `inside`. A reorder that takes focus restores it to the same row key.

Column resize: `idle` moves to `dragging` on pointerdown on a resizer (button 0, no drag running). Accepted moves emit resize. `pointerup` returns to `idle` with end. `pointercancel` restores the starting width and returns to `idle`. A keyboard step is `idle` to `idle`: start, resize, end.

## 6. Ownership

- `<table>`: `role`, `aria-multiselectable`.
- Header and body rows: `role`, `aria-selected` (selection modes only).
- Body rows: `data-ui-state` tokens `selected` and `disabled` (`projectTokens`, merged with host tokens).
- Column headers: `role`, `aria-sort`, `tabindex`, `data-ui-resizing` while dragging.
- Column headers: `style.width`, owned through `life.style` and restored on destroy.
- Cells and resizers: `role`, `tabindex`.
- Presses are child scopes of the lifetime, one per row and per sortable column.

## 7. Acceptance matrix

Each case is one title in `tests/browser/table.spec.js`, and each title starts with its requirement ID. Passing in Chromium, Firefox and WebKit, one worker each: **40 cases**.

| Requirement | Cases | Proved | Status |
| --- | --- | --- | --- |
| TABLE-001 | 2 | Grid roles and name; static table writes nothing | covered |
| TABLE-002 | 2 | Row header is a navigable `rowheader`; removed column leaves the path | partial: spans, grouped columns not built |
| TABLE-003 | 6 | `none`; single toggle and replace; multiple control-click; `disabledBehavior` `all` and `selection`; embedded button keeps its press | partial: row actions and links not built |
| TABLE-004 | 8 | Arrows; Home and End; Ctrl+Home and Ctrl+End; PageUp and PageDown; RTL; input keeps its keys; `tab` mode; typeahead (two cases) | covered for the arrow mode |
| TABLE-005 | 3 | Sort cycle, `aria-sort` (`none` for other sortable columns); refused sort; focus identity after reorder | covered for the sort surface |
| TABLE-006 | 4 | Keyboard minimum bound; pointer maximum bound; DOM refusal on the resizer; controlled width not shown until the host supplies it | partial: proportional, fractional and percentage widths not built |
| TABLE-007 | 5 | Keyboard phases; pointer phases; cancel restores width (synthetic `pointercancel`, labelled sim); disconnect releases capture; keyboard commit once on the resizer | covered; cancel simulated |
| TABLE-008 | 0 | not built | gap |
| TABLE-009 | 0 | not built | gap |
| TABLE-010 | 0 | not built | gap |
| TABLE-011 | 0 | not built | gap |
| TABLE-012 | 2 | Selected and disabled tokens on rows; none on the root; `aria-sort` and `data-ui-resizing` on the column | partial |
| TABLE-013 | 2 | Options before upgrade; complete replacement | partial |
| TABLE-014 | 1 | Uncontrolled selection survives reconnect | partial |
| TABLE-015 | 1 | Two instances keep separate selection | partial |
| TABLE-016 | 4 | Four scenarios (sort, selection, resize, typeahead), each run twice on the same page with fresh markup, identical results | covered for these four; the alternative-order run is not built |

**Total: 40 cases.** Forbidden APIs do not occur.

**Virtualizer rows covered: none** (110, 111, 010, 016, 104, 105, 012 and 002 are not composed yet). TABLE-011 maps to them and is at zero.

## 8. Source differences and open decisions

- **P-2 (orchestrator decision needed): `disabledBehavior` default.** The annotated default is `all` (`Table.tsx:611-613`). The runtime fallback is `selection` (`useTableState.ts:147`). Keel uses `all`. If the orchestrator prefers the runtime behaviour, change decision 4.
- **Column minimum (`TableColumnLayout.ts:33`) and maximum (`TableUtils.ts:50-55`)** are now taken from source, not Keel choices. Keel currently uses 0 and unbounded in the code, which is a difference to fix when the width algorithm is ported (section 7, TABLE-006).
- **`@react-aria/table` behaviour beyond the files read here** (`useTableRowGroup`, `useTableHeaderRow`, selection checkbox, `useTreeGridState`, `GridKeyboardDelegate`) is not verified.
- **Pointer resize in a controlled table** writes no provisional width (decision 20).
- **Simulations:** TABLE-007 cancel dispatches a synthetic `pointercancel` (labelled sim). No assistive technology check has been run.

## 9. Requested decisions for the orchestrator

1. P-2: confirm `disabledBehavior` default `all` (or `selection`).
2. Scope: TABLE-008 (hierarchy), TABLE-009 (load more), TABLE-010 (drag and drop) and TABLE-011 (virtualisation) are not built, and the coordinator asked for them to be part of this family. They need about the same work as this whole pass again. Confirm whether to split them into a follow-up phase or keep them here.
