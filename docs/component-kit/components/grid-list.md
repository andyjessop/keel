# GridList implementation contract

Family ID: `grid-list`. Browser file: `grid-list.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The collection controller owns row navigation/selection, while each embedded control retains its own editing or activation owner. The host owns row data and rendering.

Enhance a named grid-like list with rows and cells. Interactive descendants are supported here and must not be emulated by weakening ListBox options.

**Parts owned by this assignment:** `GridList`, `GridListItem`, `GridListSection`, `GridListHeader`, `GridListLoadMoreItem`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root role="grid" aria-label="Files">
  <div data-ui-part="item" data-ui-key="a" role="row">
    <div role="gridcell"><button type="button">Open</button></div>
  </div>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Collection | Stable keys/textValue, sections, dynamic rows, empty and load-more parts. |
| Selection | none/single/multiple, toggle/replace, controlled/default keys including all, disallow-empty and disabledBehavior all/selection. |
| Navigation | keyboardNavigationBehavior arrow/tab; per-item focusMode row/child and allowsArrowNavigation; optional typeahead suppression and wrapping. |
| Actions | Row actions, links, selection checkboxes and drag handles remain distinct operations. |
| Loading/DnD | Shared loader and drag session protocols; neither is an unowned row callback. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `GridListLoadMoreItemProps` | `scrollOffset` | `1` |
| `GridListProps` | `disallowTypeAhead` | `false` |
| `GridListProps` | `selectionBehavior` | `'toggle'` |
| `GridListProps` | `layout` | `'stack'` |
| `GridListProps` | `orientation` | `'vertical'` |
| `GridListProps` | `escapeKeyBehavior` | `'clearSelection'` |
| `GridListProps` | `keyboardNavigationBehavior` | `'arrow'` |
| `GridListProps` | `disabledBehavior` | `'all'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Coordinate row focus and focusable child traversal with one navigation strategy. Text inputs retain cursor keys according to the documented child policy.
- Prevent child button or checkbox activation from accidentally invoking the row action as well.
- Selection-only disabling may leave embedded actions available; all-interaction disabling does not.
- Handle empty rows and removed focused children deterministically, using a neighbouring eligible row or the grid owner.
- Expose grid/row/cell positions and names, including sections and virtualisation adapters where adopted.
- In the pinned GridList implementation, layout="grid" forces internal keyboardNavigationBehavior="tab"; do not promise that the arrow setting overrides that combination. Preserve or explicitly ledger this source rule.

## Public state projections

Selected and highlighted remain distinct on rows; disabled follows interaction policy. Root empty and loader activity are separate. Native focus-within covers actual child focus; specialised projections use the shared extension registry.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| unfocused | FOCUS_ENTER | eligible row/child | focused | Choose roving row/child target. |
| focused | NAVIGATE | key belongs to grid | focused | Move row or child focus under navigation policy. |
| focused | SELECTION_REQUEST | accepted | focused | Commit selected keys without duplicate child activation. |
| focused | ITEMS_CHANGE | complete current snapshot | focused or unfocused | Recover focus/selection identities. |
| any attached | DISCONNECT | always | detached | Release child navigation, loader and drag bindings. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **GRID-LIST-001** — Every selection mode and toggle/replace behaviour yields the expected selection under keyboard, pointer and modifier input.
- **GRID-LIST-002** — Arrow and Tab navigation modes cover rows with zero, one and several focusable descendants.
- **GRID-LIST-003** — Row/child focusMode and allowsArrowNavigation retain native input editing keys where required.
- **GRID-LIST-004** — Child action, selection checkbox and drag-handle activation do not also fire the row action.
- **GRID-LIST-005** — Selection-only versus all disabled behaviour preserves or blocks embedded controls as specified.
- **GRID-LIST-006** — Controlled selection acceptance/refusal and all-selection across unloaded rows remain stable.
- **GRID-LIST-007** — Sections, empty content and load-more rows never become selectable data rows.
- **GRID-LIST-008** — Removing focused rows/children, disabling the current row and reordering rows recover focus by stable identity.
- **GRID-LIST-009** — Links preserve modifiers and selection/action distinctions.
- **GRID-LIST-010** — Keyboard and pointer drag operations satisfy the shared DnD contract and preserve host data until acceptance.
- **GRID-LIST-011** — Loading while navigating and row replacement during a pending action do not use stale nodes.
- **GRID-LIST-012** — RTL, both orientations and stack/grid layouts use the intended navigation geometry; geometry cases follow the shared testing contract.
- **GRID-LIST-013** — The grid-layout plus requested-arrow combination follows the pinned source Tab-navigation rule or an explicitly recorded Keel deviation; no implicit mixed strategy is allowed.
- **GRID-LIST-014** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **GRID-LIST-015** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **GRID-LIST-016** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **GRID-LIST-017** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K17`, `K18`, `K22`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `GridList`, `GridListContext`, `GridListHeader`, `GridListHeaderContext`, `GridListHeaderProps`, `GridListItem`, `GridListItemProps`, `GridListItemRenderProps`, `GridListLoadMoreItem`, `GridListLoadMoreItemProps`, `GridListProps`, `GridListRenderProps`, `GridListSection`, `GridListSectionProps`.

- [GridList.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/GridList.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
