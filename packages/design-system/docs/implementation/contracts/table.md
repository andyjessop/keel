# Table implementation contract (phase A)

Family `table`. Tag `ui-table`. Browser file `tests/browser/table.spec.js`. Source commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`.

**Status: partial.** This phase implements the interactive grid: navigation, selection, sort requests, column resizing and projections. Hierarchy (TABLE-008), load more (TABLE-009), drag and drop (TABLE-010) and virtualisation (TABLE-011) are not implemented. No virtualizer row is covered. The contract records them as gaps rather than claiming them.

## 1. Identity

- **Parts owned:** `table` (the native `<table>`, required), `header` (header `tr`), `column` (header `th`), `column-resizer` (inside a column), `row` (body `tr`), `cell` (body `td` or `th`). `TableFooter`, `TableBody` and `TableLoadMoreItem` are structural, not yet built. `ResizableTableContainer` and `ColumnResizer` are reduced to the `column-resizer` part.
- **Closest integrated family:** `grid-list` (contract revision 1). I follow its focus model (one tab stop, roving `tabindex`), its press handling through `press.ts` with `accepts` (decision D-063), and its selection through the shared `collection.ts` functions (D-045).
- **Dependencies:** `drop-zone` and `virtualizer` are not composed in this phase. Both are needed for TABLE-010 and TABLE-011.
- **Files:** `src/behaviours/table/index.ts` (controller), `src/behaviours/table/types.ts` (public types), `src/elements/table.ts` (adapter), `tests/browser/table.spec.js`, `docs/components/table.md`, `docs/implementation/reports/table.json`.

## 2. Anatomy

A static table needs no JavaScript and no element. It is a plain `<table>` with `scope` on its headers. Only the interactive grid uses the element:

```html
<ui-table selection-mode="multiple">
  <table data-ui-part="table" aria-label="Files">
    <thead><tr data-ui-part="header">
      <th scope="col" data-ui-part="column" data-ui-key="name" data-ui-sortable data-min-width="40" data-max-width="300">Name<span data-ui-part="column-resizer"></span></th>
    </tr></thead>
    <tbody>
      <tr data-ui-part="row" data-ui-key="alpha"><th scope="row" data-ui-part="cell">Alpha</th></tr>
    </tbody>
  </table>
</ui-table>
```

Plain initialisation: `attachTable(root, options)` from `behaviours/table`, with callbacks in the options object.

## 3. Decisions

1. **Static path is native.** No controller runs without the element, so the static table writes nothing. The spec proves this (TABLE-001 second case).
2. **Grid roles.** The controller writes `role="grid"` on the `<table>`, `row` on rows and header rows, `columnheader` on header columns, `rowheader` for `th scope="row"` cells, `gridcell` for other cells, and `separator` with `aria-orientation="vertical"` on resizers. `aria-multiselectable="true"` appears only in a selection mode other than `none`. Source: `Table.tsx` describes these parts but the roles come from the pinned `@react-aria/table` (not read in this phase; see section 8).
3. **Selection default `toggle`.** `selectionBehavior` defaults to `'toggle'` (`Table.tsx` lines 606-607, the `@default` annotation on `TableProps.selectionBehavior`). A plain press toggles a row. Ctrl or Meta toggles, and Shift extends a range in multiple mode. With `replace`, a plain press replaces the selection.
4. **`disabledBehavior` default `all`.** `Table.tsx` lines 611-613 (`@default 'all'`). With `all`, a disabled row refuses selection and is skipped by arrow and page moves. With `selection`, it stays focusable but refuses selection.
5. **Keyboard selection keys are Enter and Space.** These match the press service (`src/internal/press.ts` line 146, `pressKey`). A press on a focused body cell toggles its row with reason `keyboard`.
6. **Escape clears selection by default.** `escapeKeyBehavior` defaults to `'clearSelection'` (brief annotation). The pinned `Table.tsx` does not hold this default, so it is taken from the brief (see section 8).
7. **Navigation.** Arrows move by cell and by row. Home and End move within the row. Ctrl (Meta on Apple) with Home or End moves to the grid corners. PageUp and PageDown move ten rows. RTL flips horizontal arrows (`moveForKey`, `navigation.ts`). Vertical moves keep the column ordinal, so a resizer maps to its column.
8. **Resizers are native tab stops, outside the arrow path.** A horizontal arrow on a focused resizer resizes; any other key navigates from its column. This avoids a trap where an arrow could never leave a resizer.
9. **`keyboardNavigationBehavior: 'tab'`.** Arrows are left to the browser and every enabled cell is a tab stop. Default `arrow`.
10. **Editing keys belong to the control.** The grid handles a key only when the event target is the focusable cell or resizer itself. A key pressed in an input, button or link inside a cell goes to that control (TABLE-004 input case).
11. **Embedded controls keep their own press.** `acceptsPress` refuses presses that start in an interactive descendant or a resizer, so a button in a row does not select the row.
12. **Sort request.** A press or Enter/Space on a `data-ui-sortable` column emits a request. The first request is `ascending`. A second request on the same column is `descending`. Sorting does not reorder the DOM; the host supplies the new order.
13. **Focus identity across reorder.** The focus position is stored by row key and cell index. When a host reorder removes the focused cell while focus was in the grid, a `MutationObserver` reconcile restores focus to the same row key (TABLE-005 case). Focus ends its session only on a move outside the grid or a pointer press outside it.
14. **Resizing bounds.** Each column reads `data-min-width` and `data-max-width` in CSS pixels. Without them the bounds are 0 and unbounded. The 0 and unbounded defaults are a Keel choice, not checked against the source (section 8).
15. **Keyboard resize step is 10 px.** Each step emits `start`, `resize` (if accepted) and `end`. A step at a bound emits nothing.
16. **Pointer resize.** Pointer capture is taken on the resizer for the drag only (`life.capture`). Each accepted move emits `resize`. A cancelled drag restores the starting width and emits `end`. Disconnect releases the capture through the lifetime.
17. **Width ownership.** The controller writes `width` on column headers and nothing else. A refused request writes nothing.
18. **Controlled width refusal.** Refusal is by the direct option `onColumnResizeRequest` returning `false`. The DOM event path cannot refuse a width (see section 8, proposal P-1).
19. **Uncontrolled values survive reconnect.** `preserve()` keeps the selection as `defaultSelectedKeys` (grid-list element pattern).
20. **Property before upgrade.** Options assigned before the element is defined are applied on connection (base element recovery; TABLE-013).

## 4. API mapping

| Source member (`Table.tsx` or `@react-types`) | Keel option or handle | Attribute | Event | Notes |
| --- | --- | --- | --- | --- |
| `selectionMode` | `selectionMode` | `selection-mode` | | `none`, `single`, `multiple` |
| `selectedKeys` / `defaultSelectedKeys` | `selectedKeys`, `defaultSelectedKeys` | | `ui-value-request`, `ui-value-change` | `'all'` supported |
| `disallowEmptySelection` | `disallowEmptySelection` | `disallow-empty-selection` | | |
| `selectionBehavior` | `selectionBehavior` | `selection-behavior` | | default `toggle` (decision 3) |
| `disabledKeys` / `disabledBehavior` | `disabledKeys`, `disabledBehavior` | | | default `all` (decision 4) |
| `escapeKeyBehavior` | `escapeKeyBehavior` | `escape-key-behavior` | | default `clearSelection` (decision 6) |
| `keyboardNavigationBehavior` | `keyboardNavigationBehavior` | `keyboard-navigation-behavior` | | default `arrow` |
| `sortDescriptor` / `defaultSortDescriptor` | `sortDescriptor`, `defaultSortDescriptor` | | `ui-sort-request` | `null` is controlled-unsorted |
| `onSortChange` | `onSortRequest` (return false refuses) | | `ui-sort-request` (cancelable) | |
| `Column` `allowsSorting` | `data-ui-sortable` on the column | | | markup, not an option |
| `Column` `minWidth` / `maxWidth` | `data-min-width` / `data-max-width` | | | markup, pixels |
| `columnWidths` / `defaultColumnWidths` | `columnWidths`, `defaultColumnWidths` | | | `Map` or entry array |
| `onResizeStart/Change/End` (`Map<Key, ColumnSize>`) | `onColumnResize({phase, widths})` | | `ui-column-resize` | `widths` is a `Map` |
| width refusal (no source member) | `onColumnResizeRequest` (return false refuses) | | none | proposal P-1 |
| `onRowAction`, `dragAndDropHooks`, `onLoadMore`, `expandedKeys`, `treeColumn`, `hasChildItems` | not implemented | | | gaps, section 7 |
| `ResizableTableContainer`, `ColumnResizer` | `column-resizer` part | | | reduced |
| `TableLoadMoreItem` `direction`, `scrollOffset` | not implemented | | | gap |

## 5. State machines

**Focus (roving, one tab stop in arrow mode).**

| State | Event | Guard | Next | Effect |
| --- | --- | --- | --- | --- |
| `outside` | focusin on an owned cell or resizer | | `inside` | Record the row key and cell index; roving `tabindex` moves to it |
| `inside` | arrow, Home, End, Page key | target is available | `inside` | Move DOM focus; focusin records the new position |
| `inside` | arrow, Home, End, Page key | no available target | `inside` | Nothing moves; the key is not consumed |
| `inside` | focusout to an element outside | | `outside` | Session ends |
| `inside` | host reorder or removal (MutationObserver) | focus was in the grid and is now on `body` | `inside` | Focus the same row key, or the header column when the row is gone |
| any | pointerdown outside | | `outside` | Session ends |

**Column resize.**

| State | Event | Guard | Next | Effect |
| --- | --- | --- | --- | --- |
| `idle` | pointerdown on a resizer | button 0, no drag running | `dragging` | Capture the pointer; mark `data-ui-resizing`; emit `start` |
| `dragging` | pointermove | the clamped width changed | `dragging` | Ask `onColumnResizeRequest`; on accept write `width` and emit `resize` |
| `dragging` | pointermove | refused or unchanged | `dragging` | Write nothing |
| `dragging` | pointerup | pointer matches | `idle` | Remove `data-ui-resizing`; emit `end` |
| `dragging` | pointercancel | pointer matches | `idle` | Restore the starting width (uncontrolled); emit `end` |
| `idle` | ArrowLeft or ArrowRight on a resizer | not at a bound | `idle` | Emit `start`, `resize` (if accepted), `end` |
| any | disconnect | | `detached` | Lifetime releases capture and restores owned writes |

**Selection** has no separate machine. Each gesture calls `applySelection` or `extendSelection`, and each accepted change emits `ui-value-request` then `ui-value-change` (uncontrolled only).

## 6. Ownership

| Target | Writes | Restored on destroy |
| --- | --- | --- |
| `ui-table` root | `data-ui-root` (lifetime) | yes |
| `<table>` | `role`, `aria-multiselectable` | yes (`life.attr`) |
| header `tr`, body `tr` | `role`, `aria-selected` (selection modes only) | yes |
| body row | `data-ui-state` tokens `selected`, `disabled` | yes (`projectTokens`, merged with host tokens) |
| column `th` | `role`, `aria-sort` (the sorted column only), `tabindex`, `data-ui-resizing` (while dragging) | yes |
| column `th` | `style.width` (owned, from widths) | yes (`life.style`, conditional) |
| cell and resizer | `role`, `tabindex` | yes |
| focus restoration | `focus()` on the same row key | not a write |

Presses are child scopes of the lifetime, one per row and per sortable column. A press for a removed element is destroyed in the same reconcile.

## 7. Acceptance matrix

Cases are individual titles in `tests/browser/table.spec.js`. Each title starts with its requirement ID. The matrix has 32 cases, and all pass in Chromium, Firefox and WebKit (one worker each).

| Requirement | Cases | What is proved | Status |
| --- | --- | --- | --- |
| TABLE-001 | 2 | Grid roles and the table name; static table writes nothing | covered |
| TABLE-002 | 2 | Row header is a navigable `rowheader`; a removed column leaves the path | partial: spans and grouped columns not built |
| TABLE-003 | 6 | `none`; single toggle and replace; multiple control-click; `disabledBehavior` `all` and `selection`; embedded button keeps its press | partial: row actions and links not built |
| TABLE-004 | 6 | Arrows; Home, End, Ctrl+Home, Ctrl+End; PageUp and PageDown; RTL; input keeps its keys; `tab` mode | partial: typeahead not built |
| TABLE-005 | 3 | Sort request cycle and `aria-sort`; refused sort; focus identity after host reorder | covered for the phase-A surface |
| TABLE-006 | 3 | Keyboard minimum bound; pointer maximum bound; controlled refusal writes nothing | partial: proportional and absolute sizes not built |
| TABLE-007 | 4 | Keyboard event phases; pointer phases; cancel restores width (synthetic `pointercancel`, labelled sim); disconnect releases the capture | covered; cancel is simulated |
| TABLE-008 | 0 | not built | gap |
| TABLE-009 | 0 | not built | gap |
| TABLE-010 | 0 | not built | gap |
| TABLE-011 | 0 | not built | gap |
| TABLE-012 | 2 | Selected and disabled tokens on the row, none on the table root; `aria-sort` and `data-ui-resizing` on the column | partial: cell and resizer projections not all asserted |
| TABLE-013 | 2 | Options before upgrade; complete replacement drops omitted fields | partial: late required parts and duplicate requests not tested |
| TABLE-014 | 1 | Uncontrolled selection survives a reconnect | partial: obsolete handle case not tested |
| TABLE-015 | 1 | Two instances keep separate selection; removing one leaves the other | partial: nested component not tested |
| TABLE-016 | 0 | not run | gap: full same-page rerun |

**Total: 32 cases.** Forbidden APIs (`skip`, `fixme`, `only`, `waitForTimeout`, `force: true`) do not occur.

**Virtualizer rows covered: none.** The rows 110, 111, 010, 016, 104, 105, 012 and 002 that revision A-R2-1 assigned to table are not implemented.

## 8. Source differences and evidence gaps

- **Source defaults not verified.** `Table.tsx` annotates `selectionBehavior` and `disabledBehavior`, which I checked (decisions 3 and 4). `escapeKeyBehavior`, `keyboardNavigationBehavior` and the `TableLoadMoreItem` defaults (`direction` `'end'`, `scrollOffset` `1`) live in other pinned files I have not read. Those defaults come from the brief and are unverified.
- **Column resize bounds.** The default minimum (0) and maximum (unbounded) are Keel choices. I did not check `@react-aria/table`'s column-resize defaults.
- **Behaviour in `@react-aria/table`** (`useTable`, `useTableCell`, `useTableColumnResize`) was not read. Roles, focus and resize behaviour are Keel decisions cross-checked only against `Table.tsx` and the grid-list family.
- **Pointer resize in a controlled table.** The drag does not write a provisional width, because a controlled width the host refuses must not become visible. The width moves only after the host supplies it.
- **Proposal P-1 (needs orchestrator).** A DOM-level refusal for a column width has no registered cancelable event. The registry has `ui-column-resize` (non-cancelable). I propose adding `ui-column-resize-request` (cancelable, detail `{key, width, reason}`) to `src/internal/events.ts`. Until then, refusal is by the direct option only.
- **Shift extension** uses `extendSelection` from `collection.ts`, which the grid-list family already uses. Its behaviour in a table is not separately verified.
- **Evidence:** keyboard and pointer input are real Playwright input, except the `pointercancel` in the cancel case, which is a labelled synthetic event (`sim`).

## 9. Requested decisions

1. **P-1:** approve or decline `ui-column-resize-request` in `events.ts`.
2. **Scope of TABLE-010 and TABLE-011.** Both need composition with `dnd.ts` and `virtual.ts`. Building them here means consuming two shared modules. I recommend a follow-up phase after this one is accepted, and I have not started it.
3. **Defaults:** confirm `escapeKeyBehavior`, `keyboardNavigationBehavior` and the `TableLoadMoreItem` defaults, or allow me to read the pinned `@react-aria/table` and `@react-types/table` files for them.
