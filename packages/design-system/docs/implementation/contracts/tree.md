# Tree implementation contract

Revision 1 (worker draft, family `tree`, attempt tree-1). Tag `ui-tree`. Browser file `tests/browser/tree.spec.js`. Port 43253.

Status of this draft: the interaction core is implemented, and 41 browser cases pass in Chromium, Firefox and WebKit. Three things are not built and are raised as orchestrator issues in section 8: drag-and-drop reparenting (TREE-009), virtualised rendering through the virtualizer (TREE-011, and the VIRTUALIZER 110, 111, 016, 010 rows), and the section and header parts (TREE-001 part). Nothing here is verified as complete.

## 1. Identity

- **Tag:** `ui-tree`, with the controller attached to the same element (`src/behaviours/tree/index.ts`, `attachTree`).
- **Owned parts:** `Tree` (the `ui-tree` element), `TreeItem` (`data-ui-part="item"`), and `TreeLoadMoreItem` is not built. `TreeItemContent` is not a separate part: the row's own light DOM is its content. `TreeSection` and `TreeHeader` are not built (section 8).
- **Closest integrated family:** `grid-list` (rows, row focus, selection, typeahead, action, disabled policy, `ui-*` event vocabulary). Expanded state follows `disclosure` for the controlled and uncontrolled rules (`ui-expanded-request` and `ui-expanded-change`).
- **Dependencies:** `virtualizer` and `drop-zone` are not consumed in this draft (section 8).
- **Shared services used:** `lifetime` and `LifetimeControls` (`controller.ts`), `projectTokens` (`state.ts`), `projectRoving` and `textLabel` and `createTypeahead` and `moveForKey` and `directionOf` (`navigation.ts`), `applySelection` and `CollectionError` (`collection.ts`), `emit` (`events.ts`), `UiElement` (`elements/base.ts`).

## 2. Anatomy and plain initialisation

```html
<ui-tree aria-label="Files" selection-mode="multiple">
  <div data-ui-part="item" data-ui-key="folder">Folder</div>
  <div data-ui-part="group" data-ui-owner="folder">
    <div data-ui-part="item" data-ui-key="file">File</div>
    <div data-ui-part="item" data-ui-key="lazy" data-ui-has-children>Lazy folder</div>
  </div>
</ui-tree>
```

Group and item are siblings inside the parent's container, as in the brief. A group's `data-ui-owner` names the item that owns it. Expansion, selection and focus are kept by key, so the DOM can be replaced without losing them.

Direct attachment: `attachTree(root, options)` with a connected root. Element form: `<ui-tree>` with attributes and `.options`.

## 3. Decisions

Each line gives what Keel does, then the source file and line it follows (or the brief line that overrides the source). Source file shorthand: `Tree.tsx` is `packages/react-aria-components/src/Tree.tsx`; `useTree.ts`, `useTreeItem.ts` and `useGridListItem.ts` are under `packages/react-aria/src/`; `useTreeState.ts` is under `packages/react-stately/src/tree/`; `useSelectableCollection.ts` is under `packages/react-aria/src/selection/`. All are at commit aadf9e27.

1. **Role and levels.** The root is `role="treegrid"` (`useTree.ts` 55 to 57). Rows are `role="row"`, groups are `role="rowgroup"`. Keel keeps the nested DOM where React Aria flattens it. Difference: DOM nesting is preserved; the flattened sibling model is not used. Each row has `aria-level` = depth + 1 (`useGridListItem.ts` 186), `aria-posinset` and `aria-setsize` among its siblings (187; sibling count from the same owner).
2. **Visible order.** Visible rows are the document-order rows whose every ancestor is expanded and present. A collapsed owner's group gets the native `hidden` attribute (owned; section 6). Rows under a group whose owner is missing, or in a cycle, are hidden and unreachable (stale results, decision 18).
3. **Branches.** A row is a branch if it has a group with its key as owner, or `data-ui-has-children` (unloaded children). Only branches get `aria-expanded` (`useGridListItem.ts` 167 to 185: `isExpanded` is undefined for leaves). Brief: `hasChildItems` advertises unloaded children, which is the `data-ui-has-children` attribute.
4. **Expansion channel.** `expandedKeys` (controlled) and `defaultExpandedKeys` (uncontrolled) are separate from selection (`Tree.tsx` 444 to 448, `useTreeState.ts` 60 to 64). Control mode is fixed per attachment; an update that switches it throws and changes nothing (conventions 4).
5. **Expansion requests.** A change is a cancellable `ui-expanded-request` with `{value: string[] (the next expanded keys), key, reason, originalEvent}`. `reason` is `pointer` or `keyboard`. Refusal (`preventDefault` on the element, or a callback returning false) leaves state unchanged. `ui-expanded-change` (`{value, key, reason}`) fires only after an accepted uncontrolled change (registry: `ui-expanded-change`).
6. **Expansion keys.** Right expands a collapsed branch and Left collapses an expanded one (LTR; swapped in RTL) (`Tree.tsx` 390 to 399; `useGridListItem.ts` 484 to 505). Brief override: Right on an already expanded branch moves focus to its first visible child. The source helper returns false there (`useGridListItem.ts` 496 to 499), so the brief governs and the difference is recorded.
7. **Left on a leaf or a collapsed row** moves focus to its parent row, if the parent is an item (`useGridListItem.ts` 507 to 521). A root row has no parent: Left does nothing.
8. **Activation of a branch.** With no `actions` option and selection mode `none`, activating a branch row (click, Enter or Space) toggles its expansion (`useGridListItem.ts` 159 to 165, `onAction = toggleKey`). With `actions` set, activation fires `ui-action` instead.
9. **Toggle part.** A child with `data-ui-part="toggle"` toggles expansion when clicked, is excluded from the tab order, and does not select the row (`useTreeItem.ts` 67 to 79: `excludeFromTabOrder`, `preventFocusOnPress`). Keel does not write an expand/collapse accessible name, because the source takes it from localised strings (`useTreeItem.ts` 60 to 65) and those strings are not ported (section 8).
10. **Selection channel.** `selectionMode` (default `none`, `Tree.tsx` 429), `selectionBehavior` (default `toggle`, `Tree.tsx` 349), `disallowEmptySelection` (`useSelectableCollection.ts` 158). Selection is controlled (`selectedKeys`) or uncontrolled (`defaultSelectedKeys`). A change is a cancellable `ui-value-request` with `{value: string[] (collection order), reason, originalEvent}`; `reason` is `pointer`, `keyboard` or `escape`. `ui-value-change` (`{value, reason}`) fires after every accepted request, controlled or not (registry: committed value changed after acceptance).
11. **Selection gestures.** Click, Enter and Space select with the gesture from `selectionBehavior`: `toggle` adds or removes, `replace` selects only this row. Single mode replaces. Applied through the shared `applySelection`. Selection never changes expansion (brief: separate channels).
12. **Escape.** With selection mode not `none` and `disallowEmptySelection` false, Escape clears the selection (`useSelectableCollection.ts` 160 and 365 to 369, default `escapeKeyBehavior='clearSelection'`).
13. **Focus model.** Roving tabindex: exactly one navigable row is `tabindex="0"`, chosen from the focused key, then the first selected navigable row, then the first navigable row. Focus moves by key (`navigation.ts` `projectRoving`). Focus mode is `row` only (`useGridListItem.ts` 105, default `row`). Child focus mode is not built (section 8).
14. **Navigation.** ArrowDown and ArrowUp move to the next and previous visible navigable row; Home and End go to the first and last (`moveForKey`). Movement does not wrap. Keys are handled only when the row itself is the event target, so an embedded control keeps its keys (decision 16).
15. **Typeahead.** A printable key with no Control, Meta or Alt modifier searches the visible navigable rows with the shared `createTypeahead`, using `data-ui-text` or the row text (`textLabel`). Grid-list follows the same rule (`navigation.ts` 113 to 186; decision D-045).
16. **Embedded controls.** A key or click whose target is a descendant of the row (a button, input or link inside it) is the control's own. The tree does nothing with it, except a toggle part (decision 9). Brief: child controls keep their editing and activation semantics and do not double-activate (`useGridListItem.ts` 330 to 345, the child-focus guard, is the source's equivalent; Keel uses the target test).
17. **Actions.** When `actions` is set, activation (click, Enter or Space) on a row fires `ui-action`, dispatched on the row with `{key, reason, element}` (decision D-046). `reason` is `pointer` or `keyboard`.
18. **Lazy loading and stale results.** An unloaded branch is `data-ui-has-children` without a group. Expanding it sends the expansion request; the host inserts the children later and the controller refreshes on the DOM mutation. A group that arrives for a collapsed owner, or for a missing or cyclic owner, is hidden, so stale children never become reachable. The controller starts no timer and tracks no request; retry and failure display belong to the host.
19. **Disabled.** A row is disabled when it has `disabled`, `aria-disabled="true"` or `data-ui-disabled` (conventions 3). `disabledBehavior` defaults to `all` (`Tree.tsx` 433). With `all`, disabled rows are skipped by navigation and cannot select or expand. With `selection`, they stay navigable but cannot select (`useGridListItem.ts` 426 to 429 for `aria-disabled`; the `selection` split is the source `disabledBehavior`).
20. **Focus recovery on collapse.** If focus is inside a group that is about to be hidden (by a user, a host update or a removal), focus moves first to the nearest visible owner, then the group is hidden. Hidden selection stays, because selection is keyed (brief TREE-004). The source resets a removed focused key (`useTreeState.ts` 79 to 84); the collapse rule is a brief requirement the source does not state, so the brief governs.
21. **Keys, not DOM position.** Expansion, selection and the focused key are stored by key, so filtering out and back in, or reordering, keeps them (brief TREE-008). A focused key that no longer exists falls back to the first selected or first navigable row.
22. **Lifetime.** The controller acquires its listeners through `lifetime(root, 'tree')`. Destroy restores every owned attribute and token; an attachment on a detached root throws (`controller.ts` 147).
23. **Attachment.** Element attachment follows `UiElement` (`elements/base.ts`): options from attributes, `.options` and defaults; uncontrolled selection and expansion survive disconnect and reconnect through `preserve()`. There are no required parts (`partsComplete` is true).
24. **Projections.** Rows carry `data-ui-state` tokens `expanded` (a branch that is expanded), `selected` and `disabled` through `projectTokens` (`state.ts`). Expanded and selected are distinct tokens; the focused key is not a token.
25. **Direct state machine.** Conventions 5 require `defineMachine`. This draft does not use it: the tree has one owner, no asynchronous work, and its transitions are guarded functions in `index.ts`. Recorded as a deviation for the orchestrator to accept or reject (section 8).

## 4. API mapping

| Source member (`Tree` / `useTreeState` / `useGridList`) | Keel |
| --- | --- |
| `selectionMode` (default `none`) | `selection-mode` attribute / `selectionMode` option |
| `selectionBehavior` (default `toggle`) | `selection-behavior` / `selectionBehavior` |
| `disabledBehavior` (default `all`) | `disabled-behavior` / `disabledBehavior` |
| `disallowEmptySelection` | `disallow-empty-selection` / `disallowEmptySelection` |
| `escapeKeyBehavior` (default `clearSelection`) | fixed to the source default (decision 12); no option |
| `selectedKeys` / `defaultSelectedKeys` | `selectedKeys` / `defaultSelectedKeys` options |
| `expandedKeys` / `defaultExpandedKeys` | `expandedKeys` / `defaultExpandedKeys` options |
| `onSelectionChange` (source) | `ui-value-request` (cancellable); callback `onSelectionChange` |
| `onExpandedChange` (source) | `ui-expanded-request` (cancellable); callback `onExpandedChange` |
| `ui-value-change` (registry) | `onSelectionCommit` callback; `ui-value-change` event |
| `ui-expanded-change` (registry) | `onExpandedCommit` callback; `ui-expanded-change` event (uncontrolled only) |
| `onAction` on `TreeItem` | `actions` option, `ui-action` on the row |
| `TreeItem` `data-ui-key` / `textValue` | `data-ui-key`; `data-ui-text` |
| `TreeItem` `hasChildItems` | `data-ui-has-children` (host) |
| `TreeItem` `isDisabled` | `disabled`, `aria-disabled="true"` or `data-ui-disabled` (host) |
| `TreeItem` `focusMode`, `allowsArrowNavigation` | native (row focus only, decision 13) |
| `expandButtonProps` | part `toggle` (decision 9) |
| `TreeProps.className`, `GlobalDOMAttributes` | native |
| `disabledKeys` | native `disabled` on rows |
| `dragAndDropHooks`, `renderEmptyState`, `TreeSection`, `TreeHeader`, `TreeLoadMoreItem` | not built (section 8) |
| `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded`, `aria-selected` | controller writes on rows |
| `role="treegrid"` / `role="row"` / `role="rowgroup"` | controller writes |

## 4a. Element and events

Attributes: `selection-mode`, `selection-behavior`, `disabled-behavior`, `disallow-empty-selection` (boolean), `actions` (boolean). Events, all from `UI_EVENTS`: `ui-value-request`, `ui-value-change`, `ui-expanded-request`, `ui-expanded-change`, `ui-action`. No new event name, state token or extension is added. The element dispatches `ui-action` on the row (decision 17).

Commands on the element: `focusKey(key)`, and getters `selectedKeys`, `expandedKeys`.

## 5. State machines (transition tables)

Two independent owners: selection and focus are plain data in the controller; expansion is the only interaction that changes the structure. Rows are not a machine.

**Expansion (per key).** `collapsed --expand request accepted--> expanded`, `expanded --collapse request accepted--> collapsed`. A request is ignored when the row is not a branch, is disabled under `disabledBehavior=all`, or already has the requested state. A refused request (cancelled event or returning false) changes nothing. An accepted request under control changes nothing until the host updates `expandedKeys`. A host update that collapses a branch with focus inside runs decision 20 first.

**Focus (roving).** `focused key K --navigation key--> focused key K'` where K' is the next visible navigable row, the first or last row, the parent (Left on a leaf or collapsed row), or the first child (Right on an expanded branch). Typeahead moves focus to a matched row. A focused key that is no longer present falls back (decision 21). Focus events from an embedded control keep the owner row as the focused key.

## 6. Ownership

The controller writes, through `life.attr` (restored on destroy only if unchanged since): `role` on the root and on rows and groups; `aria-multiselectable` (multiple mode only); `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded` (branches), `aria-selected` (selection mode not `none`) and `tabindex` on rows; `tabindex="-1"` on toggle parts; `hidden` on groups. Tokens go through `projectTokens` (`data-ui-state`). The controller writes no style; `styleOwnership` is empty. Host attributes (`data-ui-key`, `data-ui-owner`, `data-ui-has-children`, `data-ui-disabled`, `data-ui-text`, `aria-disabled`, `disabled`) are read, never written.

## 7. Acceptance matrix

Every built requirement has cases whose titles begin with its ID. Finite variants run as parameterised loops (LTR and RTL, the two selection modes, the two disabled behaviours, the two Escape variants). The file has 41 cases; each engine runs all 41.

| ID | Requirement | Cases | Title prefixes |
| --- | --- | --- | --- |
| TREE-001 | Semantics and levels of leaf, branch, unloaded and empty trees | 3 | rows, levels and positions; an unloaded branch exposes expansion; an empty tree is a ready treegrid |
| TREE-002 | Visible-only navigation, Home and End, expand and collapse, RTL, typeahead | 6 | Down and Up visit visible rows; Home and End; Right expands and Left leaves; expand and collapse follow ltr and rtl (loop of 2); a printable key moves focus |
| TREE-003 | Selection modes, Enter and Space, Escape, controlled refusal, independence from expansion | 9 | single and multiple by pointer (loop of 2); multiple in collection order; controlled refusal; selecting a branch does not expand; branch toggles when selection is none; Enter and Space; Escape (loop of 2) |
| TREE-004 | Collapse with focus inside recovers focus; hidden selection kept | 2 | a host collapse moves focus to its branch; keyboard collapse keeps focus and hidden selection |
| TREE-005 | Lazy children; stale results rejected | 3 | unloaded branch requests expansion by pointer; by keyboard; children for a collapsed or missing branch stay hidden |
| TREE-006 | Disabled rows under each disabled behaviour | 3 | skipped under all; selection-only keeps navigation and blocks selection; disabled branch neither selects nor expands |
| TREE-007 | Embedded controls, toggle part, actions | 3 | embedded button keeps its clicks and keys; toggle part expands without selecting; actions fire once per activation |
| TREE-008 | Expansion and selection kept by key across removal and reorder | 2 | survive removal and reinsertion; reordering keeps selection by key |
| TREE-009 | Reparent and reorder by drag | 0 | not built (section 8) |
| TREE-010 | Removal of the focused row repairs the roving stop | 2 | removing the focused row; removing the branch that holds focus |
| TREE-011 | Virtualised rendering | 0 | not built (section 8) |
| TREE-012 | Attachment: options before connection, synchronous replacement, complete snapshots | 3 | options set before connection apply; replacement is synchronous and silent; an omitted field reverts |
| TREE-013 | Reconnect and duplicate attachment | 2 | reconnect keeps uncontrolled expansion; a duplicate attachment is refused |
| TREE-014 | Two instances isolated; destroy restores only owned writes | 2 | two instances are isolated; destroy removes owned attributes and keeps host ones |
| TREE-015 | Repeated mount returns to the baseline | 1 | a repeated mount starts from the baseline |

Totals: 41 cases, 13 requirements covered, 2 not built (TREE-009 and TREE-011). Engines: Chromium 41/41, Firefox 41/41, WebKit 41/41.

## 8. Source differences, evidence gaps and orchestrator issues

**Not built (orchestrator decision needed).**
- **TREE-009 drag reparenting.** Needs `drop-zone` (`dnd.ts`, `DropZone` contract) for pointer and keyboard drags, cycle rejection and host acceptance. Proposed interface: `dragAndDrop: true` plus the drop-zone options, with reparent as a cancellable `ui-drop` request. Recommendation: a separate slice after this one.
- **TREE-011 and the virtualizer rows.** Needs composition with `attachVirtualizer` (`virtualizer/index.ts`). The VIRTUALIZER 110, 111, 016 and 010 rows listed in the assignment are therefore not covered here. Recommendation: after drag, as a second slice.
- **Sections, headers and load-more row (TREE-001 part; TREE-005 load-more row).** Not built; no part exists for them.
- **Child focus mode, link rows and select-all (Ctrl+A).** `focusMode="child"` is not built; `useGridListItem.ts` 437 to 438 and `useSelectableCollection.ts` 357 are the source references.
- **Localised expand/collapse names** (`useTreeItem.ts` 60 to 65, `intl/tree/*.json`). Not fetched, not ported. Hosts name the toggle part.

**Source differences recorded.** Right on an expanded branch enters its first child (decision 6, brief overrides source). Nested DOM rather than the flattened sibling model (decision 1). Keys are the identity, not React element identity (`data-ui-key`). Commit notice for controlled selection (decision 10) follows the registry, not the source.

**Evidence gaps.** The Enter and Space selection path depends on `useSelectableItem.ts` (press model), which was not read in full (only the tree hooks and `useGridListItem`/`useSelectableCollection` excerpts were). Its behaviour is taken from grid-list's decisions, not from the source text. The virtualised and drag paths are untested because they are not built.

**Orchestrator issues.** (1) Accept the deviation from `defineMachine` (decision 25). (2) Decide the scope for TREE-009 and TREE-011 (section 8). (3) Confirm the new host markup attributes `data-ui-has-children` and `data-ui-owner`, which are input markup, not registered events or state tokens.
