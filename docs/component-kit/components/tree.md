# Tree implementation contract

Family ID: `tree`. Browser file: `tree.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

A hierarchical collection owns parentage and visible order. Separate accepted expansion and selection channels coordinate navigation, row actions, child controls and drag sessions.

Enhance a named tree of stable keyed items and groups in light DOM. Preserve host structure; virtualised/tree editing renderers use an explicit adapter.

**Parts owned by this assignment:** `Tree`, `TreeItem`, `TreeItemContent`, `TreeSection`, `TreeHeader`, `TreeLoadMoreItem`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-tree aria-label="Files">
  <div id="folder" data-ui-part="item" data-ui-key="folder">Folder</div>
  <div data-ui-part="group" data-ui-owner="folder">
    <div id="file" data-ui-part="item" data-ui-key="file">File</div>
  </div>
</ui-tree>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Selection | Shared none/single/multiple, toggle/replace, controlled/default keys and disabled policy. |
| Expansion | expandedKeys/defaultExpandedKeys are independent from selection; hasChildItems represents unloaded descendants. |
| Rows | textValue, row/child focusMode, allowsArrowNavigation, links/actions, checkboxes and drag handles. |
| Structure | Parent/child keys, levels, sections/headers and load-more item levels. Tree section maturity is recorded separately from whole-Tree status. |
| Transfers | Keyboard/pointer drag supports reorder and reparent, with host accepted data mutation. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `TreeItemProps` | `focusMode` | `'row'` |
| `TreeLoadMoreItemProps` | `scrollOffset` | `1` |
| `TreeProps` | `selectionBehavior` | `'toggle'` |
| `TreeProps` | `disabledBehavior` | `'all'` |
| `TreeProps` | `escapeKeyBehavior` | `'clearSelection'` |
| `TreeProps` | `keyboardNavigationBehavior` | `'arrow'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Up/Down navigate visible eligible items. Logical expand moves into the first child when already expanded; collapse moves to parent when already collapsed, following RTL policy.
- Collapsing a branch containing focus recovers to the branch before hiding its descendants. Selection may remain on a hidden descendant.
- Lazy expansion preserves has-child semantics while a loader supplies children. Stale responses for collapsed/removed/replaced branches cannot overwrite current hierarchy.
- Child controls keep editing/activation semantics; row action cannot also fire from an embedded button event.
- Reject cycles and duplicate key registration. Reparenting changes parentage only after host acceptance.
- Filtering/unfiltering restores persistent expansion/selection by key, not by currently mounted DOM position.

## Public state projections

Expanded and selected are distinct item tokens; highlighted is navigation. Level/has-child/position/count are structural semantics. Loading belongs to the relevant branch loader. Current route belongs to NavigationTree.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| ready | EXPANSION_REQUEST | eligible branch and accepted | ready | Reconcile visible hierarchy; start host load only under explicit loader contract. |
| ready | NAVIGATE | eligible visible target | ready | Move row/child focus without forced selection. |
| ready | SELECTION_REQUEST | accepted | ready | Commit selected-key policy. |
| ready | BRANCH_RESULTS | current branch generation | ready | Reconcile children and positions. |
| ready | REPARENT_REQUEST | acyclic valid target and accepted | ready | Await host hierarchy snapshot; preserve stable identity. |
| any attached | DISCONNECT | always | detached | Release branch loading, navigation and drag bindings. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TREE-001** — Leaf, branch, empty tree, unloaded-child and section/header structures expose valid tree semantics and levels.
- **TREE-002** — Up/Down, Home/End, expand/collapse, parent/child movement and RTL operate only on visible eligible items.
- **TREE-003** — Selection modes and controlled acceptance/refusal remain independent from expansion and keyboard focus.
- **TREE-004** — Collapsing a focused descendant recovers focus to its branch while retaining permitted hidden selection.
- **TREE-005** — Lazy loading, failure/retry and collapse/remove before completion reject stale branch results.
- **TREE-006** — Disabled ancestors/items and selection-only disabling preserve the declared navigation/action subset.
- **TREE-007** — Row/child focus modes, embedded checkboxes/buttons and link modifiers do not double-activate.
- **TREE-008** — Filtering and reordering preserve expansion/selection by stable keys, including temporarily absent nodes.
- **TREE-009** — Keyboard and pointer reparent/reorder requests reject cycles, stale targets and host refusal without mutating source data.
- **TREE-010** — Dynamic removal/disconnection repairs active descendants and cancels branch effects.
- **TREE-011** — Virtualised rendering retains hierarchy positions/counts and offscreen selected/focused identity through the renderer interface.
- **TREE-012** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TREE-013** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TREE-014** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TREE-015** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K10`, `K17`, `K18`, `K22`, `K26`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Tree`, `TreeContext`, `TreeEmptyStateRenderProps`, `TreeHeader`, `TreeHeaderProps`, `TreeItem`, `TreeItemContent`, `TreeItemContentProps`, `TreeItemContentRenderProps`, `TreeItemProps`, `TreeItemRenderProps`, `TreeLoadMoreItem`, `TreeLoadMoreItemProps`, `TreeLoadMoreItemRenderProps`, `TreeProps`, `TreeRenderProps`, `TreeSection`, `TreeSectionProps`, `TreeStateContext`.

- [Tree.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Tree.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
