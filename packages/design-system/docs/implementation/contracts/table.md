# Table implementation contract (revision 3, pass 1 of 3)

Family `table`. Tag `ui-table`. Browser file `tests/browser/table.spec.js`. Source commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Citations are to the pinned files: `Table.tsx` (react-aria-components/src), `packages/react-aria/src/table/*`, `packages/react-stately/src/table/*`, `packages/react-stately/src/grid/useGridState.ts`, `packages/react-stately/src/selection/*`, `packages/@react-types/table/src/index.d.ts`. Pinned files were read raw from GitHub at that commit; none was executed.

**Status: pass 1 built, verified in Chromium, Firefox and WebKit (54 cases, one worker each).** Still not built: drag and drop (TABLE-010, pass 2) and virtualisation (TABLE-011, pass 3). See section 10.

Revision 3 changes: the controller is rewritten on `defineMachine` and `createOwner` (lesson 10); spans, grouped headers, row actions and links, proportional, fractional and percentage widths, hierarchy and load more are built; `disabledBehavior` follows the source's runtime default (section 9, P-2).

## 1. Identity

- Parts: `table`, `header` (one or more header rows), `column` (leaf header), `column-group` (header spanning columns), `column-resizer`, `row`, `cell`, `load-more`. `TableFooter` is not built.
- Closest integrated family: `grid-list` (its focus model, its `loaderMachine` for load more, and its `ui-action` payload).
- Dependencies: `drop-zone` and `virtualizer` are composed in passes 2 and 3.

## 2. Anatomy

A static table needs no element: a plain `<table>` with `scope` headers is native. `ui-table` wraps the native `<table data-ui-part="table">` for the interactive grid. Markup the controller reads is listed in `src/behaviours/table/index.ts` (module comment).

## 3. Decisions

Status: **built** unless marked otherwise.

1. **Static path is native.** Without the element nothing is written (TABLE-001).
2. **Roles.** `role="grid"`, or `treegrid` when a column carries `data-ui-tree-column` (`useTable.ts:120-123`). `row`, `columnheader` for a leaf or group header, `rowheader` for a body `th scope="row"` (`useTableCell.ts:71-73`), `gridcell` otherwise. `aria-multiselectable="true"` in a multiple selection mode.
3. **Selection default `toggle`.** `Table.tsx:606-607`. Ctrl or Meta toggles, Shift extends in multiple mode, and `replace` makes a plain press replace.
4. **`disabledBehavior`: runtime default `selection`.** Resolved in pass 1 (P-2, section 9). Absent, it is `selection`; explicit `all` removes the row from navigation. Source: `Table.tsx:702-719` passes the props through unchanged, so an absent value reaches `useTableState` as `undefined`, and `useTableState.ts:147` substitutes `'selection'`. The JSDoc at `Table.tsx:611-613` says `all`, but the runtime wins.
5. **Enter and Space select.** `press.ts:146` (`pressKey`). A press on a focused body cell toggles its row with reason `keyboard`.
6. **`escapeKeyBehavior` default `clearSelection`.** `useTableState.ts:39-47`.
7. **`keyboardNavigationBehavior` default `arrow`.** `useTableState.ts:53-57`. `tab` leaves arrows to the browser and makes every enabled cell a tab stop.
8. **Navigation across columns and rows.** Vertical moves keep the column ordinal the cell starts on, and a cell that spans several ordinals is reached from any of them (`model.ts` `cellCovering`; `TableKeyboardDelegate.ts:29-81`). Horizontal arrows stop at the ends of a row (existing TABLE-004 case). **Open:** revision 2 cited `TableKeyboardDelegate.ts:87-123` for wrapping. Pass 1 did not re-read that range, and the built behaviour stops at the ends. Pass 2 must read those lines and either record the wrap as a source difference or add it, with a case.
9. **Resizers are native tab stops, outside the arrow path.** A horizontal arrow on a focused resizer resizes; any other key navigates from its column (`useTableColumnResize.ts:244-252`).
10. **Editing keys belong to the control.** The grid acts only when the target is the focusable cell or resizer. Keys in an input, button or link inside a cell go to that control (TABLE-004).
11. **Embedded controls keep their press.** A press that starts in an interactive descendant, a link or a resizer is refused by `accepts` (D-063). This covers the link in a row (TABLE-003).
12. **Sort request.** A press or Enter/Space on a sortable column emits `ui-sort-request`. The first request is `ascending`, and a repeat is the opposite (`useTableState.ts:164-172`).
13. **`aria-sort`.** The sorted column gets its direction; any other sortable column gets `none` (`useTableColumnHeader.ts:93-95`).
14. **Focus identity across reorder.** Focus is stored as the row identity and the column ordinal, not a DOM node. A host reorder that takes focus restores it to the same row (TABLE-005). A header row's identity is its index.
15. **Column size model.** A column size is a pixel number, a percentage (`'30%'`) or a flexible share (`'2fr'`, or a bare unitless string). A declared size is `data-width`; a runtime size is the `columnWidths` option (controlled) or the resize result (uncontrolled). Precedence: controlled, then resized or default, then declared, then `1fr` (`TableColumnLayout.ts:79`; `TableUtils.ts:17-19`, `:21-37`).
16. **Layout algorithm ported.** `layout.ts` ports `calculateColumnSizes` (`TableUtils.ts:109-272`), including the cascade rounding (`:274-292`) and the sub-pixel remainder on the last column (`:263-269`). Percentages resolve against the container, not the table box (decision 18).
17. **Minimum and maximum.** Default minimum 75 px (`TableColumnLayout.ts:33`), built in pass 1 (it was 0 in revision 2). Default maximum is unbounded (`TableUtils.ts:50-55`). `data-min-width` and `data-max-width` accept pixels or percentages (`getMinWidth`, `getMaxWidth`).
18. **Container basis.** The columns share the content width of the nearest block box at or above the `ui-table` host (`index.ts` `containerElement`). The host is inline by default, and the table's own box follows the widths written into it, so it cannot be the basis. The source's container is `ResizableTableContainer`; that equivalence is not verified. The layout reruns when this container's width changes (`ResizeObserver` on the container).
19. **Resize rule.** A width request follows `TableColumnLayout.resizeColumnWidth` (`:96-124`): the width is floored and clamped, columns to the left freeze at their pixel widths, the resized column takes the width, and columns to the right keep their declared size. `resizeWidths` in `layout.ts` implements this.
20. **Controlled widths.** A width the host controls is not written until the host supplies it (`columnWidths`). A refused request writes nothing.
21. **Typeahead.** Printable keys within one second search the first cell of each body row, case-insensitively. A fresh single letter starts from the next row; a longer search starts at the current row (`model.ts` `typeaheadTarget`).
22. **Uncontrolled values survive reconnect.** `preserve()` keeps the selection and the expansion as `defaultSelectedKeys` and `defaultExpandedKeys`.
23. **Property before upgrade.** Options assigned before definition are applied on connection (TABLE-013).
24. **Resizer is a value part (P-1, accepted in revision 2).** Each width request is a cancelable `ui-value-request` on the column's resizer, with `detail {value, key, reason}`. The end of an adjustment is `ui-value-commit` (registry D-069). No new event name.
25. **Grouped column headers (built).** Header rows are the `tr[data-ui-part="header"]` elements in order. A group cell is `th[data-ui-part="column-group"]` with `colspan`, no key, not sortable and not resizable. It is a focus target: vertical moves reach it. **Source difference:** `buildHeaderRows` (`TableCollection.ts:46-200`) builds grouped headers from column parents, but the public `Column` is a leaf component (`Table.tsx:1230`, `ColumnProps` at `:1156-1170` has no children). The brief requires grouped columns, so the brief governs: the host renders the header rows and the controller reads them.
26. **Spans (built).** A body cell's `colspan` covers that many ordinals (`CellProps.colSpan`, `Table.tsx:2094`). The row's cells start at ordinal 0 and advance by span. Vertical and page moves land on the cell that covers the origin ordinal (decision 8).
27. **Row actions (built).** A row carrying `data-ui-action` dispatches `ui-action` when activated in a `selectionMode` of `none`, by press (reason `pointer`, `touch`, `pen`) or by Enter/Space (reason `keyboard`). In a selection mode, activation selects. The payload follows the registry decision for collection families: `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey}`. **Source difference:** `onRowAction` is declared (`Table.tsx:616`) but not wired in `Table.tsx`; the source's per-row `onAction` is at `Table.tsx:1746`. The brief governs, so the Keel behaviour above is built.
28. **Links (built).** A link inside a cell is `a[data-ui-part="link"][href]`. It keeps its own press and keys (decision 11), so pressing it dispatches no row action. A row action's `href` is the row's link `href`. **Source difference:** the source models a row link as `LinkDOMProps` on `Row` (`Table.tsx:1710-1750`). Keel uses the in-cell link part, matching grid-list.
29. **Hierarchy (built).** Branch rows carry `data-ui-has-children` (or have a child). A child carries `data-ui-parent` (its parent's key); `data-ui-level` sets the depth when the parent is not rendered. The controller derives `aria-expanded`, `aria-level`, `aria-posinset` and `aria-setsize` (`useTableRow.ts:132-137`). **Gap:** posinset and setsize count rendered siblings only; the source counts collection siblings, which is not reproduced for lazy children.
30. **Expansion (built).** A branch's collapsed state hides its descendants with the `hidden` attribute (owned, restored). A collapsed row's selected descendants keep `aria-selected` (TABLE-008). `expandedKeys` and `defaultExpandedKeys` are the value channel. A request is a cancelable `ui-expanded-request` `{key, value, reason, originalEvent}`, and an accepted change is `ui-expanded-change` `{key, value, reason}` (registry, `tree` family).
31. **Expansion keys (built).** On a body cell in the tree column (`data-ui-tree-column`), the expansion key toggles a branch (`useTableRow.ts:98-130`): ArrowRight (RTL: ArrowLeft) expands a collapsed branch; ArrowLeft collapses an expanded branch; ArrowLeft on a collapsed or leaf child below level 1 moves focus to its parent. Otherwise the key falls through to navigation. **Keel decision:** the source checks `focusedKey === treeNode.key`, the row; Keel applies the keys to the tree-column cell, because a grid's focus is a cell here.
32. **Load more (built).** `tr[data-ui-part="load-more"]` is not a navigation target (it is not a `row`). Its sentinel is observed with `observeSentinel` (K18). A visible sentinel while armed and not loading emits `ui-load-more` `{reason: 'sentinel', direction}` once. A load in flight (`loading`) suppresses it; when loading ends, the cycle re-arms and reports again if the sentinel is still in view. `direction` is `data-ui-direction` (`start` or `end`, default `end`), and `scroll-offset` defaults to 1 (brief `TableLoadMoreItemProps`). **Keel decision:** the state machine is grid-list's `loaderMachine` in a smaller form, and `loading` and `scrollOffset` are element options, as in grid-list. The source puts `isLoading` and `scrollOffset` on the item (`Table.tsx:2344-2380`).
33. **Owned writes.** Every write goes through the lifetime (`attr`, `style`, `tokens`, `projectTokens`), so destroy restores it. `hidden` is written only on rows this controller hid, and removed only when it wrote it.

## 4. API mapping

| Source member | Keel | Attribute | Event |
| --- | --- | --- | --- |
| `selectionMode` | `selectionMode` | `selection-mode` | |
| `selectedKeys` / `defaultSelectedKeys` | same | | `ui-value-request`, `ui-value-change` |
| `disallowEmptySelection` | same | `disallow-empty-selection` | |
| `selectionBehavior` | same | `selection-behavior` | |
| `disabledKeys`, `disabledBehavior` | same (default `selection`) | `disabled-behavior` | decision 4 |
| `escapeKeyBehavior` | same | `escape-key-behavior` | decision 6 |
| `keyboardNavigationBehavior` | same | `keyboard-navigation-behavior` | decision 7 |
| `sortDescriptor`, `onSortChange` | `sortDescriptor`, `onSortRequest` | | `ui-sort-request` |
| `Column` `allowsSorting` | `data-ui-sortable` | | |
| `Column` `width`, `defaultWidth` | `columnWidths` / `defaultColumnWidths` values; `data-width` | `data-width` | decisions 15-16 |
| `Column` `minWidth`, `maxWidth` | `data-min-width`, `data-max-width` (pixels or percentages) | same | decision 17 |
| `onResizeStart`, `onResize`, `onResizeEnd` | `ui-column-resize` phases; `ui-value-request` per step; `ui-value-commit` at end | | decision 24 |
| `Column` `isRowHeader` | `th scope="row"` in the body | | decision 2 |
| `Cell` `colSpan` | `colspan` | | decision 26 |
| `Row` `UNSTABLE_childItems`, `hasChildItems`, `expandedKeys`, `defaultExpandedKeys` | `data-ui-has-children`, `data-ui-parent`, `expandedKeys`, `defaultExpandedKeys` | `data-ui-parent`, `data-ui-has-children` | `ui-expanded-request`, `ui-expanded-change` (decisions 29-31) |
| `treeColumn` | `data-ui-tree-column` on a column | `data-ui-tree-column` | decision 31 |
| `onRowAction`, `Row` `onAction` | `onAction` | `data-ui-action` | `ui-action` (decision 27) |
| `Row` `LinkDOMProps` (`href`) | link part in the cell | `a[data-ui-part="link"]` | decision 28 |
| `TableLoadMoreItem` `isLoading`, `onLoadMore` | `loading`, `onLoadMore` | `loading` | `ui-load-more` (decision 32) |
| `TableLoadMoreItem` `direction`, `scrollOffset` | `data-ui-direction`, `scrollOffset` | `data-ui-direction`, `scroll-offset` | decision 32 |
| `dragAndDropHooks` | not built (pass 2) | | |
| virtualisation | not built (pass 3) | | |

## 5. State machines

Six flat machines in `machine.ts`, one owner each, created with `createOwner` and stopped on teardown. The transitions are pure; effects run in `index.ts` and report DOM facts by sending events.

- **N (navigation)**: `outside | inside`. FOCUS moves to `inside` with the focused identity. LEAVE (focus out, or a pointer down outside) moves to `outside`. MOVE (a keyboard result) moves focus while `inside`. RESTORE (focus lost after a reorder) restores it while `inside`. Outside, a MOVE or RESTORE is ignored.
- **S (selection)**: `idle`. A change whose `changed` flag is set becomes one `request` effect, which calls the host and commits. An unchanged proposal is ignored.
- **O (sort)**: `idle`. SORT on a sortable column becomes one `request` effect; SORT on any other column is ignored.
- **R (resize)**: `idle | dragging`. STEP (keyboard, from the measured width, clamped to bounds; a step at a bound is ignored) emits `start`, `resize` (if accepted) and `end` within the key press. START moves to `dragging` and captures the pointer. MOVE computes a clamped width and asks the host; RESULT keeps an accepted width. END (or cancel) returns to `idle`; cancel restores the starting widths.
- **X (expansion)**: `idle`. TOGGLE on a branch in a different state becomes one `request` effect. A leaf or unchanged state is ignored.
- **L (load more)**: `off | armed | requested`. ELEMENT starts observing. INTERSECT is ignored unless its epoch is current, and a visible sentinel while armed and not loading moves to `requested` with one `emit`. OPTIONS re-arms after a load. KEYS re-observes when the row set changes.

Destroy stops every owner and destroys every child scope. A stale sentinel report after destroy is dropped by its scope.

## 6. Ownership

- `<table>`: `role`, `aria-multiselectable`.
- Header and body rows: `role`, `aria-selected` (selection modes only), `aria-expanded`, `aria-level`, `aria-posinset`, `aria-setsize` (tree tables only), `hidden` (collapsed descendants only).
- Body rows: `data-ui-state` tokens `selected` and `disabled`.
- Column headers: `role`, `aria-sort`, `data-ui-resizing` while dragging, `style.width` (leaves only, owned through `life.style`, restored on destroy).
- Load-more row: `aria-busy` while `loading`.
- Cells and resizers: `role`, `tabindex` (one tab stop; resizers are native tab stops).
- Presses are child scopes, one per row and per sortable header column. Sentinels are child scopes, one per load-more row.

## 7. Acceptance matrix

Each case is one title in `tests/browser/table.spec.js`, and each title starts with its requirement ID. **Passing in Chromium, Firefox and WebKit, one worker each: 54 cases.** The TABLE-016 scenarios are a parameterised loop of four scenarios, each run twice on one page.

| Requirement | Cases | Proved | Status |
| --- | --- | --- | --- |
| TABLE-001 | 2 | Grid roles and name; static table writes nothing | covered |
| TABLE-002 | 4 | Row header navigable; removed column leaves the path; a spanning cell is reached from the column it covers; a grouped header moves above and back down | covered for header rows, spans and grouped headers built in pass 1 |
| TABLE-003 | 10 | `none`; single toggle and replace; multiple control-click; `disabledBehavior` `all` and `selection`; absent `disabledBehavior` is `selection`; embedded button keeps its press; Enter dispatches a row action with the link href; a press on an embedded link dispatches none; a pointer press on the row dispatches with pointer reason | covered |
| TABLE-004 | 8 | Arrows; Home and End; Ctrl+Home and Ctrl+End; PageUp and PageDown; RTL; input keeps its keys; `tab` mode; typeahead (two cases) | covered for the arrow mode |
| TABLE-005 | 3 | Sort cycle; refused sort; focus identity after reorder | covered for the sort surface |
| TABLE-006 | 6 | Keyboard minimum bound; pointer maximum bound; DOM refusal on the resizer; controlled width not shown until supplied; a percentage and two fractions share the container; the default minimum of 75 px stops a keyboard shrink | covered for widths built in pass 1 |
| TABLE-007 | 5 | Keyboard phases; pointer phases; cancel restores width (synthetic `pointercancel`, labelled sim); disconnect releases capture; keyboard commit once on the resizer | covered; cancel simulated |
| TABLE-008 | 4 | Collapsed branch hides its child, ArrowRight expands, child is level 2 at position 1 of 1; ArrowLeft on a child moves to the parent and ArrowLeft collapses; a collapsed selected descendant stays selected; a refused expansion keeps the branch open | covered for the tree column |
| TABLE-009 | 2 | A visible sentinel requests one load, suppressed while loading, re-armed after the load; the load-more row is not a navigation target | covered for the end direction |
| TABLE-010 | 0 | not built (pass 2) | gap |
| TABLE-011 | 0 | not built (pass 3) | gap |
| TABLE-012 | 2 | Selected and disabled tokens on rows; none on the root; `aria-sort` and `data-ui-resizing` on the column | partial |
| TABLE-013 | 2 | Options before upgrade; complete replacement | partial |
| TABLE-014 | 1 | Uncontrolled selection survives reconnect | partial |
| TABLE-015 | 1 | Two instances keep separate selection | partial |
| TABLE-016 | 4 | Four scenarios (sort, selection, resize, typeahead), each run twice on the same page with fresh markup, identical results | covered for these four |

**Total: 54 cases** (2 + 4 + 10 + 8 + 3 + 6 + 5 + 4 + 2 + 2 + 2 + 1 + 1 + 4). Forbidden APIs (`skip`, `fixme`, `only`, `waitForTimeout`, `force`) do not occur.

**Virtualizer rows covered: none.** Pass 3 covers them (section 10).

## 8. Implementation notes

The controller (`index.ts`) reads the DOM into plain rows (`GridRow`, `GridCell` in `model.ts`) once per change. The machines decide; effects apply the result. One fact the layout needs, the container width, is read in an effect and sent back as an event (the observer). Interaction writes (roving `tabindex`, `aria-*`) happen in the projection, so no keystroke waits for a host re-render.

## 9. P-2 ruling: `disabledBehavior` default (resolved in pass 1)

The brief's default table lists `all` from the JSDoc annotation (`Table.tsx:611-613`). The source's runtime differs. The chain, with lines:

1. `Table.tsx:702`: `TableInner` takes the props and destructures out three keys; `disabledBehavior` is not among them, so it stays.
2. `Table.tsx:718-719`: `useTableState({...DOMCollectionProps, ...})`. When the caller omits the prop, the key is absent.
3. `useTableState.ts:147`: `useGridState({...props, collection, disabledBehavior: props.disabledBehavior || 'selection'})`. The value is `'selection'`.
4. `react-stately/src/grid/useGridState.ts`: forwards the props to `useMultipleSelectionState`, which accepts the value; its own `'all'` default (`useMultipleSelectionState.ts:68`) applies only when no value arrives.
5. `SelectionManager.ts:214-215` returns that value. `isDisabled` (`:530`) makes a key disabled only when the behaviour is `'all'`.

So the source's effective default is `selection`. Keel follows it, and the brief's `all` applies only when the host sets it. A case proves the default (TABLE-003, absent `disabledBehavior`). The consumer doc `docs/components/table.md` now says `selection`.

## 10. Pass plan

- **Pass 1 (this revision, built):** the machine rewrite; spans and grouped headers (TABLE-002); row actions and links (TABLE-003); proportional, fractional and percentage widths (TABLE-006); hierarchy (TABLE-008); load more (TABLE-009); the P-2 ruling.
- **Pass 2: drag and drop (TABLE-010).** Composes `drop-zone` and the shared `dnd.ts`. Keyboard and pointer reorder and reparenting; no host row removed before acceptance; reject stale targets. Also read `TableKeyboardDelegate.ts:87-123` (decision 8). Needs the `dnd.ts` edge auto-scroll decision, which is shared and stays with the orchestrator.
- **Pass 3: virtualisation (TABLE-011).** Composes `virtualizer`. Must cover these virtualizer rows, which revision A-R2-1 left partly covered: **110** (selection across unloaded rows), **111** (PageDown extents, arrows, focus retained while the focused row scrolls out), **010** (model or layout replacement racing a measurement frame), **016**, **104**, **105**, **012** (spatial navigation, sticky columns, clipping) and **002**. Each becomes a table case under TABLE-011 and is listed by its virtualizer row in the report.

## 11. Source differences and evidence gaps

- **Grouped columns:** the source's grouped header model is not reachable from the public `Column` (decision 25). Keel reads host header rows.
- **`onRowAction`:** declared but not wired in `Table.tsx` (decision 27).
- **Row link:** the source uses `LinkDOMProps` on `Row`; Keel uses an in-cell link part (decision 28).
- **Horizontal wrap:** unresolved, see decision 8.
- **Expansion keys** act on the tree cell, not the row (decision 31).
- **Posinset and setsize** count rendered siblings only (decision 29).
- **Container basis** for widths is the nearest block box, not the source's `ResizableTableContainer` (decision 18), which is not verified.
- **Load more:** `loading` and `scrollOffset` are element options, not per item (decision 32).
- **Simulations:** TABLE-007 cancel dispatches a synthetic `pointercancel` (labelled sim). No assistive technology check has been run.
- **Browser evidence:** 54 cases pass in Chromium, Firefox and WebKit. The Firefox load-more case needed its recorder attached in the mount step, because the first sentinel report arrives on the next frame; this is a harness-timing rule, not a component difference.
- **Remaining source reads** (not verified in pass 1): `@react-aria/table` `useTableRowGroup`, `useTableHeaderRow`, selection checkbox, `GridKeyboardDelegate`.
