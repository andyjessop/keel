# Table implementation contract (revision 4, pass 2 of 3)

Family `table`. Tag `ui-table`. Browser file `tests/browser/table.spec.js`. Source commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Citations are to the pinned files: `Table.tsx` (react-aria-components/src), `packages/react-aria/src/table/*`, `packages/react-stately/src/table/*`, `packages/react-stately/src/grid/useGridState.ts`, `packages/react-stately/src/selection/*`, `packages/@react-types/table/src/index.d.ts`. Pinned files were read raw from GitHub at that commit; none was executed.

**Status: passes 1 and 2 built, verified in Chromium, Firefox and WebKit (64 cases, one worker each).** Still not built: virtualisation (TABLE-011, pass 3). See section 10.

Revision 4 changes (pass 2): drag and drop is built (TABLE-010, decisions 34-39). Keyboard focus now reaches a body row itself, and a header row wraps (decision 8, corrected from the source). A row action follows the source's press rules and is not unwired (decision 27, corrected). The two orchestrator rulings are recorded as accepted (sections 3 and 9).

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
8. **Navigation across columns and rows (resolved in pass 2; built).** Vertical moves keep the column ordinal the cell starts on, and a cell that spans several ordinals is reached from any of them (`model.ts` `cellCovering`; `TableKeyboardDelegate.ts:29-81`).
   - **Body rows do not wrap between rows.** `TableKeyboardDelegate.ts:87-123` (`findNextColumnKey` and `findPreviousColumnKey`) wraps only among the column headers of one header row (`this.collection.headerRows[column.level]`). It has no effect on body cells.
   - **Body-cell horizontal arrows reach the row, then the row's first or last cell.** `TableKeyboardDelegate` takes its `focusMode` from its constructor, and `useTable.ts:79-88` builds it without one, so it defaults to `row` (`GridKeyboardDelegate.ts:72`). At the end of a row, `getKeyRightOf` and `getKeyLeftOf` return the parent row (`GridKeyboardDelegate.ts:264-266`, `305-307`). An arrow on the row returns its first child (Right) or last child (Left) (`:237-243`, `:280-286`), flipped in RTL. Keel models this with `ON_ROW` (`model.ts`): the focus lands on the row element, and it does not wrap to another row.
   - **Header rows wrap** within their own row: past the last column comes the first, and back again (`TableKeyboardDelegate.ts:87-123`). Grouped headers wrap within the header row Keel reads, which is an approximation: the source's wrap walks the collection's key order, which is not verified for multi-level headers (section 11).
   - **Home and End** from a cell move within its row. From the row itself they move to the first or last body row (`GridKeyboardDelegate.ts:336`, `373`). Ctrl+Home and Ctrl+End keep pass 1's behaviour.
   - **Case:** TABLE-004 (two cases) and TABLE-002 (removed column) prove the body and header rules.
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
27. **Row actions (built; corrected in pass 2).** A row carrying `data-ui-action` is a row that has an action. The source's `onRowAction` does reach the row (`Table.tsx:736-744` spreads the props into `useTable`; `useTable.ts:104-112` passes them to `useGrid`; `useGrid.ts:174` stores `onRowAction` in `gridMap`; `useGridRow.ts:63-72` makes it the row's `onAction`). So pass 1's claim that it was not wired was wrong. Keel's `data-ui-action` remains the way a host declares a row action, and the rules that decide when the action fires are the source's, shared with grid-list through `interpretPress` and `itemPolicy` (`collection-model.ts`):
   - **Mouse:** with no primary action, a press selects on press start (`useSelectableItem.ts:335-344`). With a primary action, the action fires on press (`:352-358`, `:340`). A row's action is primary when the selection mode is `none`, or when nothing is selected under `toggle` (`collection-model.ts` `itemPolicy`, `hasPrimaryAction`; source `useSelectableItem.ts:250-254`). So under the default `toggle` behaviour, a press on an action row performs the action while the selection is empty, and selects it once something is selected.
   - **Touch, pen and virtual:** the press performs the action when the row has one, otherwise selects (`useSelectableItem.ts:352-364`).
   - **Keyboard:** Space selects and never performs the action (`:340-341`, `:356`, `isActionKey` is Enter only). Enter performs the action on key up. Without an action, Enter selects on key down.
   - **Payload:** `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey}` (registry decision for collection families). `href` is the row's link (decision 28).
   - **Source difference (kept):** the source's `onRowAction` takes only the key. Keel's `ui-action` carries the element and the modifiers, as the registry requires for every collection family.
28. **Links (built).** A link inside a cell is `a[data-ui-part="link"][href]`. It keeps its own press and keys (decision 11), so pressing it dispatches no row action. A row action's `href` is the row's link `href`. **Source difference:** the source models a row link as `LinkDOMProps` on `Row` (`Table.tsx:1710-1750`). Keel uses the in-cell link part, matching grid-list.
29. **Hierarchy (built).** Branch rows carry `data-ui-has-children` (or have a child). A child carries `data-ui-parent` (its parent's key); `data-ui-level` sets the depth when the parent is not rendered. The controller derives `aria-expanded`, `aria-level`, `aria-posinset` and `aria-setsize` (`useTableRow.ts:132-137`). **Gap:** posinset and setsize count rendered siblings only; the source counts collection siblings, which is not reproduced for lazy children.
30. **Expansion (built).** A branch's collapsed state hides its descendants with the `hidden` attribute (owned, restored). A collapsed row's selected descendants keep `aria-selected` (TABLE-008). `expandedKeys` and `defaultExpandedKeys` are the value channel. A request is a cancelable `ui-expanded-request` `{key, value, reason, originalEvent}`, and an accepted change is `ui-expanded-change` `{key, value, reason}` (registry, `tree` family).
31. **Expansion keys (built).** On a body cell in the tree column (`data-ui-tree-column`), the expansion key toggles a branch (`useTableRow.ts:98-130`): ArrowRight (RTL: ArrowLeft) expands a collapsed branch; ArrowLeft collapses an expanded branch; ArrowLeft on a collapsed or leaf child below level 1 moves focus to its parent. Otherwise the key falls through to navigation. **Keel decision:** the source checks `focusedKey === treeNode.key`, the row; Keel applies the keys to the tree-column cell, because a grid's focus is a cell here.
32. **Load more (built).** `tr[data-ui-part="load-more"]` is not a navigation target (it is not a `row`). Its sentinel is observed with `observeSentinel` (K18). A visible sentinel while armed and not loading emits `ui-load-more` `{reason: 'sentinel', direction}` once. A load in flight (`loading`) suppresses it; when loading ends, the cycle re-arms and reports again if the sentinel is still in view. `direction` is `data-ui-direction` (`start` or `end`, default `end`), and `scroll-offset` defaults to 1 (brief `TableLoadMoreItemProps`). **Keel decision:** the state machine is grid-list's `loaderMachine` in a smaller form, and `loading` and `scrollOffset` are element options, as in grid-list. The source puts `isLoading` and `scrollOffset` on the item (`Table.tsx:2344-2380`).
33. **Owned writes.** Every write goes through the lifetime (`attr`, `style`, `tokens`, `projectTokens`), so destroy restores it. `hidden` is written only on rows this controller hid, and removed only when it wrote it. A body row takes `tabindex` 0 only when it holds the roving position (`-1` otherwise, and no tabindex in `tab` mode).
34. **Drag and drop composition (built, pass 2).** Each visible body row is a drag source and the table is one drop target, both registered through the shared `dnd.ts` module with `registerDragSource` and `registerDropTarget`, as grid-list does (`grid-list/index.ts`, the drop adapter). **Recorded difference:** the `drop-zone` element is not nested inside the table. grid-list does not nest it either, and the drop-zone family builds on the same `dnd.ts` module, so the table uses that module directly. Drop eligibility is the shared `eligibleDropOperation`, hit testing is `dropTargetAtPoint` in stack layout, and routing is `routeDrop` (`collection-model.ts`, `dnd.ts:2374`). No new events: `ui-drag-start` (cancelable), `ui-drag-move`, `ui-drag-end` go on the row, and `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate`, `ui-drop` (cancelable) go on the table. All are registered in `src/internal/events.ts`.
35. **Routes (built).** `dragAndDrop.routes` takes the shared route names. `reorder` moves a row between siblings, which is a between-rows target whose dragged rows share a parent (`sameParent`). `move` reparents a row onto another row (an `on` target). `insert` takes an outside drop between rows, `itemDrop` an outside drop onto a row, and `rootDrop` an outside drop on the table. `drop` takes every request. A drop no route can take is refused. Source: `useDroppableCollection`'s `onDrop` routing; the brief's "distinguish same-parent reorder from reparenting" is kept by `routeDrop`'s `sameParent` argument.
36. **Pointer and keyboard drags (built).** A pointer drag uses the native drag events on the row, as grid-list does. A keyboard drag starts with `Enter` on a row without an action, or `Alt+Enter` on a row with one (the source's `startKeys`, from grid-list). The table calls `handle.start('keyboard')` itself, because the shared keyboard start is only bound to the source element and focus here sits on a cell. Starting consumes the key, so Enter does nothing else (GRID-LIST-004). While the shared session runs, the table's own key handling steps aside: arrows move the target, Enter drops and Escape cancels.
37. **Refusal and stale targets (built).** The controller never moves or removes a row. An accepted drop is the host's to apply. A refused drop (the host cancels `ui-drop`, or no route takes it) changes no DOM. A target whose row has gone since the target was chosen is refused in the drop handler, so the host sees no drop onto it. In practice the shared module revalidates the target on every step of a keyboard session and moves the session to another valid target when the chosen row is removed (`dnd.ts`, `delegate.has`), so a stale drop lands on a valid target or is cancelled, and the host never receives the removed key. The explicit check is defensive. **Evidence gap:** the source's own handling of a vanished drop target is not read in pass 2.
38. **Drop target collection (built).** Targets follow the shared `dropTargets` order: the root, a before-target on the first row, and an on-target and an after-target on each row. `initialTarget` follows grid-list: a keyboard drag starts after the focused row, or after the last selected row. `targetAtPoint` uses the shared hit test. Labels come from the shared messages (`dndMessagesFor`), as grid-list's do.
39. **Not built in pass 2.** `pointerDragSource: 'handle'` (dragging only from a handle inside the row), selection checkboxes and the drag preview. The shared module's edge auto-scroll is not used by the table, and no shared file was changed.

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
| `dragAndDropHooks` | `dragAndDrop` (`getItems`, `routes`, `acceptedDragTypes`, `getDropOperation`, `shouldAcceptItemDrop`, `dropActivateDelay`, `disabled`); `onDragStart`, `onDrop` and the other drag and drop callbacks | `data-ui-key` on the row | `ui-drag-start`, `ui-drag-move`, `ui-drag-end`, `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate`, `ui-drop` (decisions 34-39) |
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

Each case is one title in `tests/browser/table.spec.js`, and each title starts with its requirement ID. **Passing in Chromium, Firefox and WebKit, one worker each: 64 cases.** The TABLE-016 scenarios are a parameterised loop of four scenarios, each run twice on one page.

| Requirement | Cases | Proved | Status |
| --- | --- | --- | --- |
| TABLE-001 | 2 | Grid roles and name; static table writes nothing | covered |
| TABLE-002 | 4 | Row header navigable; removed column leaves the path; a spanning cell is reached from the column it covers; a grouped header moves above and back down | covered for header rows, spans and grouped headers built in pass 1 |
| TABLE-003 | 13 | `none`; single toggle and replace; multiple control-click; `disabledBehavior` `all` and `selection`; absent `disabledBehavior` is `selection`; embedded button keeps its press; Enter dispatches a row action with the link href; a press on an embedded link dispatches none; a pointer press on the row dispatches with pointer reason; Space on an action row selects and acts on nothing; with nothing selected a press on an action row acts, and once a row is selected a press selects instead | covered |
| TABLE-004 | 9 | Arrows, with header rows wrapping (two cases: the header wrap, and a body row's focus moving onto the row); Home and End; Ctrl+Home and Ctrl+End; PageUp and PageDown; RTL; input keeps its keys; `tab` mode; typeahead (two cases) | covered for the arrow mode |
| TABLE-005 | 3 | Sort cycle; refused sort; focus identity after reorder | covered for the sort surface |
| TABLE-006 | 6 | Keyboard minimum bound; pointer maximum bound; DOM refusal on the resizer; controlled width not shown until supplied; a percentage and two fractions share the container; the default minimum of 75 px stops a keyboard shrink | covered for widths built in pass 1 |
| TABLE-007 | 5 | Keyboard phases; pointer phases; cancel restores width (synthetic `pointercancel`, labelled sim); disconnect releases capture; keyboard commit once on the resizer | covered; cancel simulated |
| TABLE-008 | 4 | Collapsed branch hides its child, ArrowRight expands, child is level 2 at position 1 of 1; ArrowLeft on a child moves to the parent and ArrowLeft collapses; a collapsed selected descendant stays selected; a refused expansion keeps the branch open | covered for the tree column |
| TABLE-009 | 2 | A visible sentinel requests one load, suppressed while loading, re-armed after the load; the load-more row is not a navigation target | covered for the end direction |
| TABLE-010 | 6 | A pointer drag of a row onto the top of another reorders it through `ui-drop` (real mouse in Chromium and WebKit, simulated native drag in Firefox, sim); a keyboard drag: Enter, ArrowUp, Enter reorders through `ui-drop` and the host applies it; a refused drop reaches the host but changes no DOM; a stale target (its row removed mid-drag) is never delivered; Escape cancels a keyboard drag; a row with an action starts a keyboard drag only with Alt+Enter, and plain Enter performs the action | covered for reorder, refusal, cancel and stale targets; reparenting (`move`) not exercised |
| TABLE-011 | 0 | not built (pass 3) | gap |
| TABLE-012 | 2 | Selected and disabled tokens on rows; none on the root; `aria-sort` and `data-ui-resizing` on the column | partial |
| TABLE-013 | 2 | Options before upgrade; complete replacement | partial |
| TABLE-014 | 1 | Uncontrolled selection survives reconnect | partial |
| TABLE-015 | 1 | Two instances keep separate selection | partial |
| TABLE-016 | 4 | Four scenarios (sort, selection, resize, typeahead), each run twice on the same page with fresh markup, identical results | covered for these four |

**Total: 64 cases** (2 + 4 + 13 + 9 + 3 + 6 + 5 + 4 + 2 + 6 + 2 + 2 + 1 + 1 + 4). The count is taken from the spec's titles (`grep` of `test('TABLE-`), plus the four TABLE-016 scenarios. The run passed 64 of 64 in each engine. Forbidden APIs (`skip`, `fixme`, `only`, `waitForTimeout`, `force`) do not occur.

**Virtualizer rows covered: none.** Pass 3 covers them (section 10).

## 8. Implementation notes

The controller (`index.ts`) reads the DOM into plain rows (`GridRow`, `GridCell` in `model.ts`) once per change. The machines decide; effects apply the result. One fact the layout needs, the container width, is read in an effect and sent back as an event (the observer). Interaction writes (roving `tabindex`, `aria-*`) happen in the projection, so no keystroke waits for a host re-render.

## 9. P-2 ruling: `disabledBehavior` default (resolved in pass 1; accepted by the orchestrator in pass 2)

The brief's default table lists `all` from the JSDoc annotation (`Table.tsx:611-613`). The source's runtime differs. The chain, with lines:

1. `Table.tsx:702`: `TableInner` takes the props and destructures out three keys; `disabledBehavior` is not among them, so it stays.
2. `Table.tsx:718-719`: `useTableState({...DOMCollectionProps, ...})`. When the caller omits the prop, the key is absent.
3. `useTableState.ts:147`: `useGridState({...props, collection, disabledBehavior: props.disabledBehavior || 'selection'})`. The value is `'selection'`.
4. `react-stately/src/grid/useGridState.ts`: forwards the props to `useMultipleSelectionState`, which accepts the value; its own `'all'` default (`useMultipleSelectionState.ts:68`) applies only when no value arrives.
5. `SelectionManager.ts:214-215` returns that value. `isDisabled` (`:530`) makes a key disabled only when the behaviour is `'all'`.

So the source's effective default is `selection`. Keel follows it, and the brief's `all` applies only when the host sets it. A case proves the default (TABLE-003, absent `disabledBehavior`). The consumer doc `docs/components/table.md` now says `selection`.

## 10. Pass plan

- **Pass 1 (built):** the machine rewrite; spans and grouped headers (TABLE-002); row actions and links (TABLE-003); proportional, fractional and percentage widths (TABLE-006); hierarchy (TABLE-008); load more (TABLE-009); the P-2 ruling.
- **Pass 2 (built, revision 4):** drag and drop (TABLE-010, decisions 34-39), through the shared `dnd.ts` as grid-list does, with the `drop-zone` element not nested (decision 34). Keyboard and pointer reorder, refusal with no DOM change, stale targets, and Escape. Reparenting (`move`) is wired through `routeDrop` but has no case yet. Decision 8 (the wrap and the row edge) and decision 27 (the row action) were read from the source and corrected. The two orchestrator rulings are recorded (sections 3 and 9). Edge auto-scroll stays with the shared module and is not used by the table.
- **Pass 3: virtualisation (TABLE-011).** Composes `virtualizer`. Must cover these virtualizer rows, which revision A-R2-1 left partly covered: **110** (selection across unloaded rows), **111** (PageDown extents, arrows, focus retained while the focused row scrolls out), **010** (model or layout replacement racing a measurement frame), **016**, **104**, **105**, **012** (spatial navigation, sticky columns, clipping) and **002**. Each becomes a table case under TABLE-011 and is listed by its virtualizer row in the report.

## 11. Source differences and evidence gaps

- **Grouped columns:** the source's grouped header model is not reachable from the public `Column` (decision 25). Keel reads host header rows.
- **`onRowAction`:** declared but not wired in `Table.tsx` (decision 27).
- **Row link:** the source uses `LinkDOMProps` on `Row`; Keel uses an in-cell link part (decision 28).
- **Horizontal wrap:** resolved in pass 2 (decision 8). Body rows do not wrap; header rows wrap within their own row. **Gap:** for grouped (multi-level) headers, the source's wrap walks the collection's key order (`findNextKey`, `GridKeyboardDelegate.ts`), and `TableCollection.ts` was not read to confirm the order; Keel wraps within the row Keel reads.
- **Drag and drop, pass 2:** the drop-zone element is not nested (decision 34). `move` (reparenting) has no case. The stale-target check is defensive; the shared module moves a session away from a removed row (decision 37). A pointer drag in Firefox is simulated (`sim`), because Firefox delivers no trusted drag events under Playwright.
- **Expansion keys** act on the tree cell, not the row (decision 31).
- **Posinset and setsize** count rendered siblings only (decision 29).
- **Container basis** for widths is the nearest block box, not the source's `ResizableTableContainer` (decision 18), which is not verified.
- **Load more:** `loading` and `scrollOffset` are element options, not per item (decision 32).
- **Simulations:** TABLE-007 cancel dispatches a synthetic `pointercancel` (labelled sim). No assistive technology check has been run.
- **Browser evidence:** 64 cases pass in Chromium, Firefox and WebKit (pass 2 adds 10 cases and changes two; pass 1 had 54). The Firefox load-more case needed its recorder attached in the mount step, because the first sentinel report arrives on the next frame; this is a harness-timing rule, not a component difference.
- **Remaining source reads** (not verified in pass 2): `useTableRowGroup`, `useTableHeaderRow`, the selection checkbox, `TableCollection.ts` key order (the grouped-header gap above), and the source's own handling of a vanished drop target. Read in pass 2: `TableKeyboardDelegate.ts` (whole), `GridKeyboardDelegate.ts` (whole), `useTable.ts`, `useGrid.ts`, `useGridRow.ts`, `useTableRow.ts`, `useSelectableItem.ts` (whole), `useTableState.ts`, `useGridState.ts`, `Table.tsx` (the table props and `useTable` call site).
