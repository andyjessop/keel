# Table implementation contract

Family ID: `table`. Browser file: `table.spec.js`. Implementation level: **2 or 4; renderer integration at 5**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The host owns row order/content. Separate controllers own collection selection/navigation, sort requests, expansion and resize. The table coordinates their public contract without duplicating their state.

Keep a static native table path. The interactive variant supplies grid/treegrid navigation and selection while preserving correct row/column/header semantics. Virtualisation is a renderer adapter.

**Parts owned by this assignment:** `Table`, `TableHeader`, `Column`, `TableBody`, `Row`, `Cell`, `TableFooter`, `ResizableTableContainer`, `ColumnResizer`, `TableLoadMoreItem`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<table data-ui-root aria-label="Files">
  <thead><tr><th data-ui-key="name" scope="col">Name</th></tr></thead>
  <tbody><tr data-ui-key="file-a"><th scope="row">File A</th></tr></tbody>
</table>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Selection/actions | Shared none/single/multiple, toggle/replace, disabled policy, row actions/links, selection checkboxes and drag handles. |
| Sorting | sortDescriptor and change request; columns declare allowsSorting. Host supplies the reordered data. |
| Hierarchy | expandedKeys/defaultExpandedKeys, treeColumn and hasChildItems support lazy descendant rows. |
| Columns/cells | Stable keys, row headers, grouped columns, spans, textValue, focusMode and allowsArrowNavigation. |
| Widths | Controlled/default column sizes with minimum/maximum bounds; resize start/change/end use a keyed width map. |
| Loading/rendering | Load more at start/end; variable rows and virtual rendering through the explicit renderer protocol. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `TableLoadMoreItemProps` | `direction` | `'end'` |
| `TableLoadMoreItemProps` | `scrollOffset` | `1` |
| `TableProps` | `selectionBehavior` | `'toggle'` |
| `TableProps` | `disabledBehavior` | `'all'` |
| `TableProps` | `escapeKeyBehavior` | `'clearSelection'` |
| `TableProps` | `keyboardNavigationBehavior` | `'arrow'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Keyboard movement handles rows, columns and embedded controls according to focus mode, leaving text editing keys to their controls.
- A sorting request does not reorder host DOM directly. Preserve focused row identity after the host supplies the new order.
- Pointer/keyboard resizing acquires geometry/capture only for its lifetime. A controlled width refusal cannot become a silent committed width.
- Hierarchical rows preserve parent/child levels, aria-expanded and accurate row positions even with unloaded children.
- Do not project a row's selected state indiscriminately onto the whole table. Body empty/loading and column sort/resize state belong to their own parts.
- Shared DnD requests distinguish same-parent reorder from reparenting; never remove host rows before acceptance.

## Public state projections

Selected on rows/cells as specified, expanded on branch rows, highlighted on navigation target. Sort direction/orientation/level/column constraints are structural metadata. Resizing/DnD/presence extensions use the shared registry.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| navigation-ready | NAVIGATE_OR_SELECT | eligible row/cell; accepted change | navigation-ready | Move focus or request selection without duplicate action. |
| navigation-ready | SORT_REQUEST | column sortable and accepted | navigation-ready | Emit descriptor; await host row snapshot. |
| resize-idle | RESIZE_START | column resizable | resizing | Capture pointer or keyboard session and starting widths. |
| resizing | RESIZE_MOVE | current session and bounded width | resizing | Request/apply provisional width under ownership policy. |
| resizing | RESIZE_END_OR_CANCEL | current session | resize-idle | Commit accepted widths or restore; release capture. |
| any attached | DISCONNECT | always | detached | Release navigation, resize, loader and drag bindings. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TABLE-001** — Static table and interactive grid/treegrid variants preserve correct accessible names and header associations.
- **TABLE-002** — Grouped columns, row headers, spans and hidden/removed columns produce valid row/cell navigation.
- **TABLE-003** — All selection modes, disabled behaviours, row actions and embedded controls retain distinct outcomes.
- **TABLE-004** — Arrow/Tab navigation, Home/End, RTL and cell editing consume only keys owned by the table.
- **TABLE-005** — Controlled sorting acceptance/refusal preserves descriptor and stable focused-row identity after host reorder.
- **TABLE-006** — Pointer and keyboard resizing honour min/max, proportional/absolute sizes and controlled refusal.
- **TABLE-007** — Resize start/change/end event counts and maps are correct; cancellation and disconnect release capture and restore owned geometry.
- **TABLE-008** — Hierarchy expansion, lazy children, collapsed selected descendants and tree-column semantics remain independent from selection.
- **TABLE-009** — Start/end loading suppresses overlapping requests and retains focus/scroll identity across prepended/appended data.
- **TABLE-010** — Keyboard/pointer drag reorder and reparenting preserve host ownership and reject stale/invalid targets.
- **TABLE-011** — Virtualised rows retain focused identity, row counts/positions and offscreen selection through the renderer contract.
- **TABLE-012** — Every part's selected/sort/resize/expanded projection is asserted on that part rather than only on the root.
- **TABLE-013** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TABLE-014** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TABLE-015** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TABLE-016** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K10`, `K17`, `K18`, `K21`, `K22`, `K26`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Cell`, `CellProps`, `CellRenderProps`, `Column`, `ColumnProps`, `ColumnRenderProps`, `ColumnResizer`, `ColumnResizerProps`, `ColumnResizerRenderProps`, `ResizableTableContainer`, `ResizableTableContainerProps`, `Row`, `RowProps`, `RowRenderProps`, `Table`, `TableBody`, `TableBodyProps`, `TableBodyRenderProps`, `TableColumnResizeStateContext`, `TableContext`, `TableFooter`, `TableFooterProps`, `TableHeader`, `TableHeaderProps`, `TableLoadMoreItem`, `TableLoadMoreItemProps`, `TableProps`, `TableRenderProps`, `TableStateContext`, `useTableOptions`.

- [Table.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Table.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
