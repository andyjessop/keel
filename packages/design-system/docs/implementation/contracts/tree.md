# Tree implementation contract

Revision 2 (family `tree`). Tag `ui-tree`. Browser file `tests/browser/tree.spec.js`. Port 43253.

**Status.** Revision 2 corrects the decisions against the pinned React Aria source and sets the pass plan (section 9). The code at commit 8e84940 implements revision 1. Its 41 cases pass in Chromium, Firefox and WebKit. Revision 2 decisions marked **pending** are not built yet. The implementation status of each decision is given in section 3.

Source citations use the raw pinned files at commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (URLs in section 9). File shorthand: `Tree.tsx` is `packages/react-aria-components/src/Tree.tsx`; `useTree.ts`, `useTreeItem.ts`, `useGridList.ts`, `useGridListItem.ts`, `useSelectableCollection.ts`, `useSelectableItem.ts` are under `packages/react-aria/src/` (`tree/`, `gridlist/`, `selection/`); `useTreeState.ts` and `TreeCollection.ts` are under `packages/react-stately/src/tree/`; `en-US.json` is `packages/react-aria/intl/tree/en-US.json`. Keel files are shorthand for `packages/design-system/`.

## 1. Identity

- **Tag:** `ui-tree`, with the controller attached to the same element (`src/behaviours/tree/index.ts`, `attachTree`).
- **Owned parts:** `Tree` (the `ui-tree` element), `TreeItem` (`data-ui-part="item"`), `TreeSection` (`data-ui-part="section"`), `TreeHeader` (`data-ui-part="header"`), `TreeLoadMoreItem` (`data-ui-part="load-more"`, not built, decision 32). `TreeItemContent` is not a separate part: the row's own light DOM is its content. The toggle (`data-ui-part="toggle"`) is a part of the row.
- **Closest integrated family:** `grid-list`. It is the model for rows, arrow-mode navigation, child focus, selection, typeahead, actions and the `ui-*` event vocabulary. Expanded state follows `disclosure` for the controlled and uncontrolled rules.
- **Dependencies:** `drop-zone` (pass 2) and `virtualizer` (pass 3). Neither is consumed yet.
- **Shared services:** `lifetime`, `projectTokens`, `projectRoving`, `textLabel`, `createTypeahead`, `moveForKey`, `directionOf`, `applySelection` (`src/internal/collection.ts`), `interpretPress`, `resolveSelect`, `selectAllAfter`, `clearAfter` (`src/internal/collection-model.ts`), `emit`, `UiElement`.

## 2. Anatomy and initialisation

```html
<ui-tree aria-label="Files" selection-mode="multiple">
  <div data-ui-part="section" data-ui-key="pinned" aria-label="Pinned">
    <div data-ui-part="header">Pinned</div>
    <div data-ui-part="item" data-ui-key="notes">Notes</div>
  </div>
  <div data-ui-part="item" data-ui-key="docs">
    Docs
    <button type="button" data-ui-part="toggle">+</button>
  </div>
  <div data-ui-part="group" data-ui-owner="docs">
    <div data-ui-part="item" data-ui-key="readme">Readme</div>
  </div>
  <div data-ui-part="item" data-ui-key="remote" data-ui-has-children>Remote folder</div>
</ui-tree>
```

Group and item are siblings inside the parent's container. A group's `data-ui-owner` names the item that owns it. Expansion, selection and focus are kept by key, so the DOM can be replaced without losing them. Direct attachment: `attachTree(root, options)` with a connected root. Element form: `<ui-tree>` with attributes and `.options`.

## 3. Decisions

Each decision gives what Keel does, the source file and line it follows (or the brief line that overrides it), and the implementation status (**built** at 8e84940, or **pending** for pass 1, 2 or 3).

1. **Role and levels.** Root `role="treegrid"` (`useTree.ts` 55-57). Rows `role="row"`. Groups and sections `role="rowgroup"`. `aria-level` = depth + 1 (`useGridListItem.ts` 186). `aria-posinset` = index among siblings, and `aria-setsize` = the number of sibling items (`useGridListItem.ts` 168-182, 187-188). Keel keeps the nested DOM where React Aria flattens it. **Built.**
2. **Visible order.** Visible rows are the document-order rows whose every ancestor is present and expanded (`TreeCollection.ts` 28-30 includes children only of expanded nodes). A collapsed group gets the native `hidden` attribute. Rows under a missing owner or in a cycle are hidden. **Built.**
3. **Branches.** A row is a branch if it has a group naming it as owner, or `data-ui-has-children` (unloaded children, the brief's `hasChildItems`). Only branches get `aria-expanded` (`useGridListItem.ts` 150-167: `hasChildRows`; `isExpanded` is undefined otherwise). **Built.**
4. **Expansion channel.** `expandedKeys` (controlled) and `defaultExpandedKeys` (uncontrolled), independent of selection (`Tree.tsx` 444-448, `useTreeState.ts` 60-64). Control mode is fixed for an attachment; an update that switches it throws (conventions 4). **Built.**
5. **Expansion requests and notices.** A cancellable `ui-expanded-request` carries `{value: string[] (next expanded keys), key, reason, originalEvent}`, `reason` `pointer` or `keyboard`. `ui-expanded-change` (`{value, key, reason}`) follows only an accepted uncontrolled change (registry). **Built.**
6. **Expansion keys.** Right expands a collapsed branch and Left collapses an expanded one; both swap in RTL (`Tree.tsx` 390-399; `useGridListItem.ts` 480-505 `handleTreeExpansionKeys`). Brief override (decision 33): Right on an expanded branch moves focus to its first visible child. The source returns false there (`useGridListItem.ts` 494-499). **Built** (the Right-into-child behaviour is the recorded difference).
7. **Left on a leaf or a collapsed row** moves focus to its parent row, when the parent is an item (`useGridListItem.ts` 507-521). A top-level row does nothing. **Built.**
8. **Activation of a branch.** With no `actions` option, selection mode `none` and no link, activating a branch toggles its expansion: a click, or Enter (`useGridListItem.ts` 158-165: `onAction = toggleKey` when `onAction == null && !hasLink && selectionMode === 'none' && hasChildRows`; the press performs the action on Enter, `useSelectableItem.ts` 352-358). Space does nothing here, because selection is off (`useSelectableItem.ts` 338-341). **Built** for click and Enter; Space is pending decision 11.
9. **Toggle part.** A `data-ui-part="toggle"` inside a row toggles expansion on click, is excluded from the tab order and does not select the row (`useTreeItem.ts` 67-79: `excludeFromTabOrder`, `preventFocusOnPress`). **Built.** The accessible name comes from decision 31 (pending).
10. **Selection channel.** `selectionMode` default `none` (`Tree.tsx` 429), `selectionBehavior` default `toggle` (`Tree.tsx` 349-351), `disallowEmptySelection` (`useSelectableCollection.ts` 158). Controlled (`selectedKeys`) or uncontrolled (`defaultSelectedKeys`). `ui-value-request` `{value (collection order), reason, originalEvent}` is cancellable; `reason` is `pointer`, `keyboard` or `escape`. `ui-value-change` follows every accepted request. **Built.**
11. **Press interpretation (replaces revision 1 decisions 11 and 17).** Keel uses `interpretPress` and `resolveSelect` from `src/internal/collection-model.ts` (the shared port of the source rules), with the rules below. The source rules are:
    - Mouse press start selects unless the row has a primary action (`useSelectableItem.ts` 330-345: `(mouse && !hasPrimaryAction)`).
    - Keyboard press start selects when the row has no action, or when the key is Space (`useSelectableItem.ts` 338-341, `isSelectionKey`).
    - Enter performs the action on key up (`useSelectableItem.ts` 352-358, `isActionKey`). Space never performs the action.
    - Touch, pen and virtual presses perform the action when there is one, and otherwise select (`useSelectableItem.ts` 352-363).
    - A row has a primary action (`hasPrimaryAction`, `useSelectableItem.ts` 250-254): in `replace` mode when the row allows actions but not selection; in `toggle` mode when it allows actions and either does not allow selection or the selection is empty.
    - Selection gestures follow `resolveSelect` (`useSelectableItem.ts` 145-181): a keyboard non-contiguous modifier toggles; single mode replaces, or toggles when the row is already the only selection; Shift extends; `toggle` behaviour, Control or Meta, touch and virtual toggle; otherwise replace.
    Keel's pass-1 implementation takes its press decisions from `interpretPress` and its selection gestures from `resolveSelect`, with no second copy of the rules. **Pending** (the current code selects on click and performs actions on Enter and on click at the same time, which is wrong).
12. **Escape.** With selection mode not `none` and `disallowEmptySelection` false, Escape clears the selection (`useSelectableCollection.ts` 160 default `clearSelection`, and 363-373). `clearAfter` in `collection-model.ts` implements this. **Built.**
13. **Focus model and focus modes (replaces revision 1 decision 13).** Roving tabindex: the focused row is `tabindex="0"`, and every other row is `-1` (`useSelectableItem.ts` 217-225). A disabled row gets no tabindex, and a mouse-down on it is prevented (`useSelectableItem.ts` 226-231). Focus mode is `row` by default (`useGridListItem.ts` 105) or `child`. In `child` mode, the row focuses its first tabbable child when it takes focus (`useGridListItem.ts` 121-137, and 340-349 for focus that lands on the cell). The focus mode is a per-row option, `data-ui-focus-mode="child"`, that the element reads. **Built** for `row` mode; **pending** for `child` mode (pass 1).
14. **Navigation keys.** Up and Down move to the next and previous visible navigable row. Home and End go to the first and last (`useSelectableCollection.ts` 218-272 and 314-333). Keys do not wrap (`shouldFocusWrap` default false, line 157). Page keys use the layout extent and are pending pass 3 (`useSelectableCollection.ts` 335-353, `getKeyPageBelow`). **Built** for Up, Down, Home and End.
15. **Typeahead.** A printable key without Control, Meta or Alt searches the visible navigable rows with `createTypeahead`, labelled by `textLabel` (`data-ui-text` or the row text). Source: `useSelectableCollection.ts` 738-746 (typeahead unless disabled). **Built.**
16. **Arrow mode (replaces revision 1 decision 16).** `keyboardNavigationBehavior` defaults to `arrow` (`useGridList.ts` 144). Inside a row in arrow mode, Left and Right move focus across the row's focusable children, and at the end of the row they return focus to the row (`useGridListItem.ts` 233-298). Up and Down pressed on a child re-dispatch to the tree, so they move between rows (`useGridListItem.ts` 299-311). In `tab` mode, children keep their own keys and Tab moves within the row (`useGridListItem.ts` 362-400); Keel does not build `tab` mode in pass 1. The keys of a child are otherwise its own. **Pending** (revision 1 ignored every key from a child, which is wrong for arrow mode).
17. **Actions (replaces revision 1 decision 17).** `ui-action` is dispatched on the row with `{key, reason, element}` (D-046). It fires on the primary action of the press (decision 11) and on double-click in `replace` mode, which is the secondary action (`useSelectableItem.ts` 412-420). Enter with an action performs the action only, and Space selects only. **Pending.**
18. **Shift-click and Shift-arrow range selection (new).** In multiple mode, Shift extends the selection from the anchor to the pressed row (`useSelectableItem.ts` 171-172; `useSelectableCollection.ts` 206-208), using `extendSelection` in `collection.ts`. **Pending.**
19. **Select all (new).** Mod+A selects every visible selectable row in multiple mode (`useSelectableCollection.ts` 355-361 `aHandler`, and `disallowSelectAll` at 159). The set is the visible rows only, because `TreeCollection.ts` 28-30 includes children of expanded nodes only; `selectAllAfter` in `collection-model.ts` implements the selection. **Pending.**
20. **Selection on focus in replace mode (new).** With `selectionBehavior="replace"`, keyboard navigation to a row replaces the selection with that row unless a non-contiguous modifier is held (`useSelectableCollection.ts` 161, `selectOnFocus`; 173-216 `navigateToKey`). Entering the tree from outside also replaces the selection when the entered row is not selected (`useSelectableCollection.ts` 476-507, `onFocus`, `navigateToKey`). **Pending.**
21. **aria-selected only for selectable rows (corrects revision 1).** Rows get `aria-selected` only when the row can be selected (`useGridListItem.ts` 426-428: `canSelectItem ? isSelected : undefined`). Disabled rows get none. Revision 1 wrote `aria-selected` on every row in selection mode. **Pending.**
22. **Collection tab stop (new).** The tree itself is a tab stop only when no row is focused: `tabIndex = focusedKey == null ? 0 : -1` (`useSelectableCollection.ts` 748-753). A tree with no navigable row is therefore focusable. `useGridList.ts` 202 handles the empty case in the same way. **Pending.**
23. **Disabled rows.** A row is disabled when it has `disabled`, `aria-disabled="true"` or `data-ui-disabled` (conventions 3). `disabledBehavior` defaults to `all` (`Tree.tsx` 433). With `all`, disabled rows are skipped by navigation, cannot select, cannot expand and cannot act. With `selection`, they stay navigable and cannot select; expansion by arrow keys is still allowed (`useSelectableItem.ts` 212-231). **Built** (expansion by arrow under `selection` is the only detail not yet tested).
24. **Embedded controls (corrects revision 1).** A press whose target is inside a child interactive element is the child's own: the row does not select or act (`useSelectableItem.ts` 473-506, `isChildInteraction`). Under arrow mode (decision 16) the child's Left, Right, Up and Down keys are interpreted as described there, and its other keys are its own. **Built** for presses; the arrow-mode key behaviour is pending.
25. **Machine (revision 1 deviation rejected).** Every interaction and lifecycle runs through `defineMachine` and `createOwner` (`src/internal/machine.ts`), as conventions 5 requires and as the 29 other families do. Guards and transitions are pure; DOM reads happen in effects that report observations as events. Pass 1 moves expansion, selection, focus and press into one flat owner, following the pattern of `elements/base.ts` and `grid-list`. A separate owner is added only for an independent lifecycle. Pending pass 1.
26. **Lazy children and stale results.** An unloaded branch is `data-ui-has-children` with no group. Expansion sends the request; the host inserts the children, and the controller refreshes on the DOM mutation. A group for a collapsed, missing or cyclic owner stays hidden. The controller starts no timer. Retry and failure display belong to the host. **Built.** Pass 1 keeps this and gives the loading state to the host.
27. **Focus recovery on collapse.** If focus is in a group that is about to be hidden, focus moves first to the nearest visible owner, then the group is hidden. Selection stays, because it is keyed. Brief TREE-004 requires it; the source resets only a removed focused key (`useTreeState.ts` 79-84). The brief governs. **Built.**
28. **Keys, not DOM position.** Expansion, selection and the focused key are stored by key, so filtering out and in, or reordering, keeps them (brief TREE-008). A focused key that no longer exists falls back to the first selected, then the first navigable row. **Built.**
29. **Lifetime, attachment and projections.** Listeners go through `lifetime(root, 'tree')`. Destroy restores every owned attribute and token. `UiElement` (`elements/base.ts`) handles options precedence, `preserve()` for uncontrolled values, and readiness. Rows carry `data-ui-state` tokens `expanded`, `selected` and `disabled` through `projectTokens`. **Built.**
30. **Sections and headers (new).** `TreeSection` is a `role="rowgroup"` with the accessible name from `aria-label` (`Tree.tsx` 1273-1315, `useGridListSection`). `TreeHeader` is the section's heading row (`Tree.tsx` 1317-1325, `GridListHeader`). Items inside a section keep the section's level: the section is not an item. **Pending pass 1.**
31. **Localised expand and collapse names (new).** The toggle's accessible name is `Expand` when collapsed and `Collapse` when expanded (`useTreeItem.ts` 59-65; `packages/react-aria/intl/tree/en-US.json`, values `"Expand"` and `"Collapse"`). `de-DE.json` is the same file in German. The host may override the name. **Pending pass 1** (en-US at least).
32. **TreeLoadMoreItem (not built).** The source's loader row (`Tree.tsx` 1099-1170) renders a sentinel that calls `onLoadMore`. Keel has no loader row: lazy children use decision 26. Whether to add the loader row is an orchestrator decision.
33. **Brief line 57 difference (recorded).** The brief at `docs/component-kit/components/tree.md` line 57 reads: "Logical expand moves into the first child when already expanded; collapse moves to parent when already collapsed, following RTL policy." The pinned source does not do this for an already expanded row (`useGridListItem.ts` 494-499 returns false). The brief governs, so Keel moves into the first child (decision 6). This is a recorded difference, accepted by the orchestrator.
34. **Element and events.** Attributes `selection-mode`, `selection-behavior`, `disabled-behavior`, `disallow-empty-selection`, `actions` (boolean), and pass 1 adds `keyboard-navigation-behavior`, `focus-mode` (per row) and `selection-on-focus` if needed. Events come only from `UI_EVENTS`: `ui-value-request`, `ui-value-change`, `ui-expanded-request`, `ui-expanded-change`, `ui-action`. No new event, state token or extension. Commands: `focusKey(key)`, and the getters `selectedKeys` and `expandedKeys`. **Built.**

## 4. API mapping

| Source member | Keel |
| --- | --- |
| `selectionMode` (default `none`) | `selection-mode` / `selectionMode` |
| `selectionBehavior` (default `toggle`) | `selection-behavior` / `selectionBehavior` |
| `disabledBehavior` (default `all`) | `disabled-behavior` / `disabledBehavior` |
| `disallowEmptySelection` | `disallow-empty-selection` / `disallowEmptySelection` |
| `escapeKeyBehavior` (default `clearSelection`) | fixed to the source default (decision 12) |
| `keyboardNavigationBehavior` (default `arrow`) | `keyboard-navigation-behavior` (pass 1; decision 16) |
| `selectedKeys` / `defaultSelectedKeys` | options `selectedKeys` / `defaultSelectedKeys` |
| `expandedKeys` / `defaultExpandedKeys` | options `expandedKeys` / `defaultExpandedKeys` |
| `onSelectionChange` (source request) | `ui-value-request` (cancellable); callback `onSelectionChange` |
| `onExpandedChange` (source request) | `ui-expanded-request` (cancellable); callback `onExpandedChange` |
| committed selection | `ui-value-change`; callback `onSelectionCommit` |
| committed expansion (uncontrolled) | `ui-expanded-change`; callback `onExpandedCommit` |
| `onAction` on `TreeItem` | `actions` option; `ui-action` on the row (decision 17) |
| `data-ui-key` / `textValue` | `data-ui-key`; `data-ui-text` |
| `hasChildItems` | `data-ui-has-children` (host) |
| `isDisabled` / `disabledKeys` | `disabled`, `aria-disabled="true"` or `data-ui-disabled` (host) |
| `focusMode` (default `row`) | `data-ui-focus-mode` per row (decision 13) |
| `allowsArrowNavigation` | native to arrow mode (decision 16) |
| `expandButtonProps` | part `toggle` (decision 9) |
| `TreeSection`, `TreeHeader` | parts `section`, `header` (decision 30) |
| `TreeLoadMoreItem` | not built (decision 32) |
| `dragAndDropHooks`, `renderEmptyState` | pass 2 and pass 3 (sections 9.2 and 9.3) |
| `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded`, `aria-selected`, `role` | written by the controller (decisions 1, 3, 21) |

## 4a. Element and events

Attributes: `selection-mode`, `selection-behavior`, `disabled-behavior`, `disallow-empty-selection` (boolean), `actions` (boolean), and in pass 1 `keyboard-navigation-behavior`. Events, all from `UI_EVENTS`: `ui-value-request`, `ui-value-change`, `ui-expanded-request`, `ui-expanded-change`, `ui-action`. `ui-action` is dispatched on the row (decision 17). Commands: `focusKey(key)`, getters `selectedKeys` and `expandedKeys`.

## 5. State machines (target, pass 1)

Pass 1 implements one flat owner (decision 25) with these transition rows. The expansion row and the focus row exist in code today as guarded functions.

**Expansion (per key).** `collapsed --accepted expand--> expanded`; `expanded --accepted collapse--> collapsed`. A request is ignored when the row is not a branch, is disabled under `disabledBehavior=all`, or already has the requested state. A refused request changes nothing. Under control, an accepted request changes nothing until the host updates `expandedKeys`. A host update that collapses a branch with focus inside runs decision 27 first.

**Selection (gesture).** `selected --gesture--> selected'`, where the gesture is decided by `interpretPress` (decision 11) and the new set by `resolveSelect`, `selectAllAfter`, `clearAfter` or the extend path (decisions 18, 19, 12). A refused request changes nothing.

**Focus (roving).** `focused K --navigation--> focused K'`: the next or previous visible navigable row, the first or last, the parent (Left on a leaf or collapsed row), the first child (Right on an expanded branch, decision 6), or a typeahead match. Under arrow mode, a child's Left and Right move across the row's children (decision 16). Focus recovery (decision 27) and fallback (decision 28) apply first.

## 6. Ownership

The controller writes through `life.attr` (restored on destroy only if unchanged since): `role` on the root, rows, groups and sections; `aria-multiselectable` (multiple mode); `aria-level`, `aria-posinset`, `aria-setsize`; `aria-expanded` on branches; `aria-selected` on selectable rows only (decision 21); `tabindex` on rows, on toggle parts (`-1`), and on the root when no row is focused (decision 22); `hidden` on groups. Tokens go through `projectTokens`. No style is written. Host attributes (`data-ui-key`, `data-ui-owner`, `data-ui-has-children`, `data-ui-disabled`, `data-ui-text`, `data-ui-focus-mode`, `aria-disabled`, `disabled`) are read, never written.

## 7. Acceptance matrix (code at 8e84940, revision 1)

Every requirement built at 8e84940 has cases whose titles begin with its ID. Finite variants run as parameterised loops. The file has 41 cases; each engine runs all 41.

| ID | Requirement | Cases | Title prefixes |
| --- | --- | --- | --- |
| TREE-001 | Semantics and levels of leaf, branch, unloaded and empty trees | 3 | rows, levels and positions; an unloaded branch exposes expansion; an empty tree is a ready treegrid |
| TREE-002 | Visible-only navigation, Home and End, expand and collapse, RTL, typeahead | 6 | Down and Up visit visible rows; Home and End; Right expands and Left leaves; expand and collapse follow ltr and rtl (loop of 2); a printable key moves focus |
| TREE-003 | Selection modes, Enter and Space, Escape, controlled refusal, independence from expansion | 9 | single and multiple by pointer (loop of 2); multiple in collection order; controlled refusal; selecting a branch does not expand; branch toggles when selection is none; Enter and Space; Escape (loop of 2) |
| TREE-004 | Collapse with focus inside recovers focus; hidden selection kept | 2 | a host collapse moves focus to its branch; keyboard collapse keeps focus and hidden selection |
| TREE-005 | Lazy children; stale results rejected | 3 | unloaded branch requests expansion by pointer; by keyboard; children for a collapsed or missing branch stay hidden |
| TREE-006 | Disabled rows under each disabled behaviour | 3 | skipped under all; selection-only keeps navigation and blocks selection; disabled branch neither selects nor expands |
| TREE-007 | Embedded controls, toggle part, actions | 3 | embedded button keeps its clicks and keys; toggle part expands without selecting; actions fire once per activation (revision 1 wording; pass 1 replaces it, decision 17) |
| TREE-008 | Expansion and selection kept by key across removal and reorder | 2 | survive removal and reinsertion; reordering keeps selection by key |
| TREE-009 | Reparent and reorder by drag | 0 | not built (pass 2) |
| TREE-010 | Removal of the focused row repairs the roving stop | 2 | removing the focused row; removing the branch that holds focus |
| TREE-011 | Virtualised rendering | 0 | not built (pass 3) |
| TREE-012 | Attachment: options before connection, synchronous replacement, complete snapshots | 3 | options set before connection apply; replacement is synchronous and silent; an omitted field reverts |
| TREE-013 | Reconnect and duplicate attachment | 2 | reconnect keeps uncontrolled expansion; a duplicate attachment is refused |
| TREE-014 | Two instances isolated; destroy restores only owned writes | 2 | two instances are isolated; destroy removes owned attributes and keeps host ones |
| TREE-015 | Repeated mount returns to the baseline | 1 | a repeated mount starts from the baseline |

Totals at 8e84940: 41 cases over 13 requirements; TREE-009 and TREE-011 have none. Pass 1 rewrites the matrix to match revision 2 (section 9).

## 8. Source differences, evidence gaps and orchestrator issues

**Recorded differences.** Decision 6 (Right enters the first child, brief line 57 overrides the source, decision 33). Decision 1 (nested DOM instead of the flattened sibling model). Decision 25 (`defineMachine` is required; the revision 1 deviation is rejected).

**Not built.**
- **TREE-009 drag reparenting (pass 2).** Uses `drop-zone` and `dnd.ts`: `registerDragSource` and `registerDropTarget` (`src/internal/dnd.ts` lines 1586 and 2011), with grid-list's machine D (`grid-list/index.ts` 604-660) as the pattern. Keyboard and pointer reparent and reorder go out as requests. A drop into the item's own descendant is refused, a stale target is refused, and a host refusal leaves the DOM unchanged.
- **TREE-011 virtualised rendering (pass 3).** Uses `attachVirtualizer` (`src/behaviours/virtualizer/index.ts`, `VirtualizerOptions` and `VirtualizerHandle`). Retains `aria-level`, `aria-posinset`, `aria-setsize` and the identity of the selected or focused row while it is offscreen. Covers VIRTUALIZER-110 (five rows), -111 (two), -016 (one) and -010 (three) from `docs/implementation/contracts/virtualizer.md` lines 803-805, 827, 920-932; the mapping goes into the pass-3 report.
- **TreeLoadMoreItem (decision 32).** Orchestrator decision.

**Evidence gaps.** Unread: `useGridList.ts` lines 1-59 (option types only) and `useSelectableCollection.ts` lines 1-59 (option types only). Not read at all: `ListKeyboardDelegate`, which implements `getKeyBelow` and `getKeyPageBelow`, so Up, Down and page navigation rest on the `useSelectableCollection` call sites (`useSelectableCollection.ts` 218-353). Everything else cited in revision 2 was read raw, in full, at aadf9e27.

**Orchestrator issues.** (1) Accept revision 2 as the target for pass 1. (2) Decide decision 32 (loader row). (3) Confirm that `data-ui-has-children` and `data-ui-owner` are input markup (accepted by the coordinator).

## 9. Pass plan

**Source URLs (pinned at aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2).** Base `https://raw.githubusercontent.com/adobe/react-spectrum/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/`:
- `react-aria-components/src/Tree.tsx` (read in full)
- `react-aria/src/tree/useTree.ts`, `react-aria/src/tree/useTreeItem.ts` (read in full)
- `react-stately/src/tree/useTreeState.ts`, `react-stately/src/tree/TreeCollection.ts` (read in full)
- `react-aria/src/gridlist/useGridListItem.ts` (read in full); `react-aria/src/gridlist/useGridList.ts` (lines 60-216)
- `react-aria/src/selection/useSelectableItem.ts` (read in full); `react-aria/src/selection/useSelectableCollection.ts` (lines 60-763)
- `react-aria/intl/tree/en-US.json`, `react-aria/intl/tree/de-DE.json`

**Pass 1: controller (requirements TREE-001 to TREE-008, TREE-010, TREE-012 to TREE-015).**
- Move every transition to a flat `defineMachine` owner (decision 25).
- Child focus mode and arrow-mode in-row navigation (decisions 13, 16).
- Press through `interpretPress`, selection through `resolveSelect`, Shift range, Mod+A, replace-on-focus (decisions 11, 17, 18, 19, 20). Remove the revision 1 press and action behaviour.
- `aria-selected` on selectable rows only; root tabindex fallback (decisions 21, 22).
- Sections and headers (decision 30). Localised names (decision 31).
- Rewrite the matrix and spec cases to match revision 2. The 41 revision 1 cases are kept where their behaviour is unchanged.
- Verification: Chromium, then Firefox and WebKit once each, plus `tsc` and `biome` on the tree paths. Pass 1 does not claim TREE-009 or TREE-011.

**Pass 2: drag and drop (TREE-009).** Compose `drop-zone` and `dnd.ts` the way grid-list does (`grid-list/index.ts` 604-660, machine D, and 1470-1541, the drop adapter). Keyboard and pointer reparent and reorder go out as `ui-drop` requests. Covers the cycle, stale-target and host-refusal cases. Cases under TREE-009.

**Pass 3: virtualisation (TREE-011).** Compose `attachVirtualizer`. Covers VIRTUALIZER-110 (five rows), -111 (two), -016 (one) and -010 (three), each listed in the report with its case title. Cases under TREE-011. Page keys (decision 14) are pending here.

**Still unread at the time of this plan:** `useGridList.ts` 1-59, `useSelectableCollection.ts` 1-59, and `ListKeyboardDelegate`. Each pass reads them before changing the decisions it touches.
