# Tree implementation contract

Revision 2, pass 1 built (family `tree`). Tag `ui-tree`. Browser file `tests/browser/tree.spec.js`. Port 43253.

**Status.** Revision 2 corrects the decisions against the pinned React Aria source and sets the pass plan (section 9). Pass 1 is built: the controller runs on `defineMachine` and `createOwner`, and every decision in section 3 that revision 2 listed as pending is now built, apart from the items named in section 8. Its 70 cases pass in Chromium, Firefox and WebKit. Passes 2 (drag reparenting, TREE-009) and 3 (virtualised rendering, TREE-011) are not started.

File shorthand: `Tree.tsx` is `packages/react-aria-components/src/Tree.tsx`; `useTree.ts`, `useTreeItem.ts`, `useGridList.ts`, `useGridListItem.ts`, `useGridListSection.ts`, `useSelectableCollection.ts`, `useSelectableItem.ts` are under `packages/react-aria/src/` (`tree/`, `gridlist/`, `selection/`); `useLabels.ts` is `packages/react-aria/src/utils/useLabels.ts` (the path the fetched copy came from); `useTreeState.ts` and `TreeCollection.ts` are under `packages/react-stately/src/tree/`; `en-US.json` and `de-DE.json` are `packages/react-aria/intl/tree/`. Keel files are shorthand for `packages/design-system/`.

## 1. Identity

- **Tag:** `ui-tree`, with the controller attached to the same element (`src/behaviours/tree/index.ts`, `attachTree`).
- **Owned parts:** `Tree` (the `ui-tree` element), `TreeItem` (`data-ui-part="item"`), `TreeSection` (`data-ui-part="section"`), `TreeHeader` (`data-ui-part="header"`), `TreeLoadMoreItem` (`data-ui-part="load-more"`, not built, decision 32). `TreeItemContent` is not a separate part: the row's own light DOM is its content. The toggle (`data-ui-part="toggle"`) is a part of the row.
- **Closest integrated family:** `grid-list`. It is the model for rows, arrow-mode navigation, child focus, selection, typeahead, actions, the single flat owner and the `ui-*` event vocabulary. Expanded state follows `disclosure` for the controlled and uncontrolled rules.
- **Dependencies:** `drop-zone` (pass 2) and `virtualizer` (pass 3). Neither is consumed yet.
- **Shared services:** `lifetime`, `projectTokens`, `createTypeahead`, `textLabel`, `directionOf`, `isControlModifier`, `isNonContiguousModifier`, `observeModality`, `attachPress`, `interpretPress`, `itemPolicy`, `resolveSelect`, `selectionAfter`, `selectAllAfter`, `clearAfter`, `isSelectable`, `isSelected`, `isInert` (`src/internal/collection-model.ts`), `generateId`, `owned`, `boundaryOf`, `isInstanceRoot`, `createOwner`, `defineMachine`, `UiElement`. No file under `src/internal/` changed.

## 2. Anatomy and initialisation

```html
<ui-tree aria-label="Files" selection-mode="multiple" lang="en-US">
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

Each decision gives what Keel does, the source file and line it follows (or the brief line that overrides it), and its implementation status. Every decision revision 2 marked pending is **built** now.

1. **Role and levels.** Root `role="treegrid"` (`useTree.ts` 55-57). Rows `role="row"`. Groups and sections `role="rowgroup"`. `aria-level` = depth + 1 (`useGridListItem.ts` 186). `aria-posinset` and `aria-setsize` count the item's siblings within its container (tree, group or section), and a section is not a row (`useGridListItem.ts` 168-182, 187-188). Keel keeps the nested DOM where React Aria flattens it. **Built.**
2. **Visible order.** Visible rows are the document-order rows whose every ancestor is present and expanded (`TreeCollection.ts` 28-30). A collapsed group gets the native `hidden` attribute. Rows under a missing owner or in a cycle are hidden. **Built.**
3. **Branches.** A row is a branch if it has a group naming it as owner, or `data-ui-has-children`. Only branches get `aria-expanded` (`useGridListItem.ts` 150-167). **Built.**
4. **Expansion channel.** `expandedKeys` (controlled) and `defaultExpandedKeys` (uncontrolled), independent of selection (`Tree.tsx` 444-448, `useTreeState.ts` 60-64). Control mode is fixed for an attachment; an update that switches it throws (conventions 4). **Built.**
5. **Expansion requests and notices.** A cancellable `ui-expanded-request` carries `{value, key, reason, originalEvent}`, `reason` `pointer` or `keyboard`. `ui-expanded-change` follows only an accepted uncontrolled change. **Built.**
6. **Expansion keys.** Right expands a collapsed branch and Left collapses an expanded one; both swap in RTL (`Tree.tsx` 390-399; `useGridListItem.ts` 480-505 `handleTreeExpansionKeys`). Brief override (decision 33): Right on an expanded branch moves focus to its first visible child. **Built.**
7. **Left on a leaf or a collapsed row** moves focus to its parent row, when the parent is an item (`useGridListItem.ts` 507-521). A top-level row with no content does nothing. **Built.**
8. **Activation of a branch.** With no `actions` option, selection mode `none` and no link, activating a branch toggles its expansion: a click, or Enter (`useGridListItem.ts` 158-165, the `onAction = toggleKey` rule; the press performs the action on Enter, `useSelectableItem.ts` 352-358). Space does nothing here (`useSelectableItem.ts` 338-341). The controller treats such a branch as having a primary action (`model.ts`, `modelSnapshot`). **Built.**
9. **Toggle part.** A `data-ui-part="toggle"` inside a row toggles expansion on click, is excluded from the tab order, does not select the row, and does not take focus on press (`useTreeItem.ts` 67-79: `excludeFromTabOrder`, `preventFocusOnPress`). Its name is decision 31. **Built.**
10. **Selection channel.** `selectionMode` default `none` (`Tree.tsx` 429), `selectionBehavior` default `toggle` (`Tree.tsx` 349-351), `disallowEmptySelection` (`useSelectableCollection.ts` 158). Controlled (`selectedKeys`) or uncontrolled (`defaultSelectedKeys`). `ui-value-request` `{value (collection order), reason, originalEvent}` is cancellable; `reason` is `pointer`, `keyboard` or `escape`. `ui-value-change` follows every accepted request. **Built.**
11. **Press interpretation.** `interpretPress` (press intent) and `resolveSelect` (gesture) from `src/internal/collection-model.ts`, with no second copy of the rules. Mouse press start selects unless the row has a primary action (`useSelectableItem.ts` 330-345). Keyboard press start selects when the row has no action or the key is Space (338-341). Enter performs the action on key release (352-358). Space never performs the action. Touch, pen and virtual presses perform the action when there is one, and otherwise select (352-363). A row has a primary action (`hasPrimaryAction`, `useSelectableItem.ts` 250-254). Selection gestures follow `resolveSelect` (145-181). **Built** (the touch branch is not exercised; section 8).
12. **Escape.** With selection mode not `none` and `disallowEmptySelection` false, Escape clears the selection (`useSelectableCollection.ts` 160 and 363-373). `clearAfter` implements this. **Built.**
13. **Focus model and focus modes.** Roving tabindex: the focused row is `tabindex="0"`, and every other navigable row is `-1` (`useSelectableItem.ts` 217-225). A disabled row gets no tabindex, and a mouse-down on it is prevented (226-231). Focus mode is `row` by default (`useGridListItem.ts` 105) or `child`, set per row with `data-ui-focus-mode="child"`. In `child` mode a row that takes focus passes it to its first tabbable child (`useGridListItem.ts` 121-137, 340-349). **Built.**
14. **Navigation keys.** Up and Down move to the next and previous visible navigable row. Home and End go to the first and last (`useSelectableCollection.ts` 218-272, 314-333). Keys do not wrap (`shouldFocusWrap` default false, line 157). Page keys use the layout extent and are **not built** (pass 3, `useSelectableCollection.ts` 335-353).
15. **Typeahead.** A printable key without Control, Meta or Alt searches the visible navigable rows with `createTypeahead`, labelled by `textLabel` (`data-ui-text` or the row text). Source: `useSelectableCollection.ts` 738-746. **Built.**
16. **Arrow mode (and tab mode).** `keyboardNavigationBehavior` defaults to `arrow` (`useGridList.ts` 144). In arrow mode, Left and Right inside a row move across the row's focusable content, and the ring follows the source's ends: forward from the last item returns to the row, backward from the first wraps to the last item (`useGridListItem.ts` 233-298). Up and Down pressed on content move between rows (299-311). In tab mode the content keeps every key, Tab included, and the row keeps its own keys (362-400). **Built** (both modes; the toggle is left out of the ring, section 8).
17. **Actions.** `ui-action` is dispatched on the row with `{key, reason, element}` (D-046). A primary action fires on the press (decision 11). A secondary action fires on double-click with a mouse in `replace` mode (`useSelectableItem.ts` 408-420), with reason `double-click`. Enter with an action performs the action only, and Space selects only. **Built.**
18. **Shift range selection.** In multiple mode, Shift extends the selection from the anchor to the pressed row or to the moved-to row (`useSelectableItem.ts` 171-172; `useSelectableCollection.ts` 206-208), using `extendSelection` in `collection.ts`. **Built.**
19. **Select all.** Mod+A selects every visible selectable row in multiple mode (`useSelectableCollection.ts` 355-361, `aHandler`). The set is the visible rows only (`TreeCollection.ts` 28-30). The shared rule answers `all`, and the tree stores the concrete visible keys, so the reported value is an ordered array (`model.ts`, `SELECT_ALL` in `index.ts`). **Built.**
20. **Selection on focus in replace mode.** With `selectionBehavior="replace"`, keyboard navigation to a row replaces the selection with that row unless a non-contiguous modifier is held (`useSelectableCollection.ts` 161 and 173-216). Entering the tree from outside, by keyboard, replaces the selection when the row entered is not selected (`useSelectableCollection.ts` 476-507; see section 8 on the citation). **Built.**
21. **aria-selected only for selectable rows.** Rows get `aria-selected` only when the row can be selected (`useGridListItem.ts` 426-428). Disabled rows and rows in selection mode `none` get none. **Built.**
22. **Collection tab stop.** The tree is a tab stop only when no row holds the roving stop: `tabindex` is `0` when `focusedKey` is null, and `-1` otherwise (`useSelectableCollection.ts` 748-753). An empty tree is therefore focusable. **Built.**
23. **Disabled rows.** A row is disabled when it has `disabled`, `aria-disabled="true"` or `data-ui-disabled` (conventions 3). `disabledBehavior` defaults to `all` (`Tree.tsx` 433). With `all`, disabled rows are skipped by navigation, cannot select, cannot expand and cannot act. With `selection`, they stay navigable and cannot select, and expansion by arrow keys is still allowed (`useSelectableItem.ts` 212-231). **Built.**
24. **Embedded controls.** A press that starts inside a child interactive element is the child's own: the row does not select or act (`useSelectableItem.ts` 473-506, `isChildInteraction`). The child's keys follow decision 16. **Built.**
25. **Machine.** Every interaction runs through `defineMachine` and `createOwner` (`src/internal/machine.ts`), as conventions 5 requires. One flat owner, `tree`, has the states `idle` (focus outside the tree), `focused` (focus inside) and `destroyed`. Guards and transitions are pure. The DOM listeners and the projection read the page and report observations as events. A separate owner would be added only for an independent lifecycle; none is needed. **Built.** (This is the pattern of `grid-list`'s owner L, without its gesture, loader, drop and announcer owners.)
26. **Lazy children and stale results.** An unloaded branch is `data-ui-has-children` with no group. Expansion sends the request; the host inserts the children, and the controller refreshes on the DOM mutation. A group for a collapsed, missing or cyclic owner stays hidden. The controller starts no timer. Retry and failure display belong to the host. **Built.**
27. **Focus recovery on collapse.** If focus is in a row that is about to be hidden, focus moves to the nearest visible owner, and that move happens before the hide is written (`handOffFocus` in the commit). Brief TREE-004 requires it; the source resets only a removed focused key (`useTreeState.ts` 79-84). The brief governs. **Built.**
28. **Keys, not DOM position.** Expansion, selection and the focused key are stored by key, so filtering out and in, or reordering, keeps them (brief TREE-008). A focused key that no longer exists falls back to the first selected visible row, then the first navigable row (`reconcileFocus`). **Built.**
29. **Lifetime, attachment and projections.** Listeners go through `lifetime(root, 'tree')`. Destroy restores every owned attribute and token, and stops the owner (ledger). `UiElement` (`elements/base.ts`) handles options precedence, `preserve()` for uncontrolled values, and readiness. Rows carry `data-ui-state` tokens `expanded`, `selected` and `disabled` through `projectTokens`. **Built.**
30. **Sections and headers.** `TreeSection` is a `role="rowgroup"`. Its name combines its own `aria-label` (when present) with its header, as `useLabels` does (`useGridListSection.ts`; `useLabels.ts`): `aria-labelledby` holds the section's id and its header's id. A section without a label is named by its header alone. `TreeHeader` is `role="row"` with an id. Items inside a section keep the section's level, and the section is not a row. **Built** (section 8 records the header difference).
31. **Localised expand and collapse names.** The toggle's `aria-label` is `Expand` when collapsed and `Collapse` when expanded (`useTreeItem.ts` 59-65), from `packages/react-aria/intl/tree/*.json` (34 locales, ported unchanged to `src/behaviours/tree/strings.ts`; `en-US` and `de-DE` checked). Because the source's `useLabels` combines the label with the toggle's own id and the row's id, the toggle also carries `aria-labelledby="<toggle id> <row id>"`, so its computed name is the label followed by the row's text. A host-given `aria-label` or `aria-labelledby` on the toggle is never overwritten. **Built.**
32. **TreeLoadMoreItem (not built).** The source's loader row (`Tree.tsx` 1099-1170) renders a sentinel that calls `onLoadMore`. Keel has no loader row: lazy children use decision 26. Whether to add the loader row is an orchestrator decision.
33. **Brief line 57 difference (recorded).** The brief at `docs/component-kit/components/tree.md` line 57 reads: "Logical expand moves into the first child when already expanded; collapse moves to parent when already collapsed, following RTL policy." The pinned source does not do this for an already expanded row (`useGridListItem.ts` 494-499 returns false). The brief governs, so Keel moves into the first visible child (decision 6). Accepted by the orchestrator.
34. **Element and events.** Attributes `selection-mode`, `selection-behavior`, `disabled-behavior`, `disallow-empty-selection` (boolean), `keyboard-navigation-behavior` (`arrow` or `tab`), and `actions` (boolean). Per-row `data-ui-focus-mode`. Events, all from `UI_EVENTS`: `ui-value-request`, `ui-value-change`, `ui-expanded-request`, `ui-expanded-change`, `ui-action`. The only new value is the action reason `double-click`, on the existing event. No new event, state token or extension. Commands: `focusKey(key)`, and the getters `selectedKeys` and `expandedKeys`. **Built.**

## 4. API mapping

| Source member | Keel |
| --- | --- |
| `selectionMode` (default `none`) | `selection-mode` / `selectionMode` |
| `selectionBehavior` (default `toggle`) | `selection-behavior` / `selectionBehavior` |
| `disabledBehavior` (default `all`) | `disabled-behavior` / `disabledBehavior` |
| `disallowEmptySelection` | `disallow-empty-selection` / `disallowEmptySelection` |
| `escapeKeyBehavior` (default `clearSelection`) | fixed to the source default (decision 12) |
| `keyboardNavigationBehavior` (default `arrow`) | `keyboard-navigation-behavior` / `keyboardNavigationBehavior` (decision 16) |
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
| `expandButtonProps` | part `toggle` (decisions 9 and 31) |
| `TreeSection`, `TreeHeader` | parts `section`, `header` (decision 30) |
| `TreeLoadMoreItem` | not built (decision 32) |
| `dragAndDropHooks`, `renderEmptyState` | pass 2 and pass 3 (section 9) |
| `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded`, `aria-selected`, `role` | written by the controller (decisions 1, 3, 21) |

## 5. State machine (built)

One flat owner, `tree` (decision 25). Its states:

- `idle`: focus is outside the tree.
- `focused`: focus is inside the tree.
- `destroyed`: the attachment has ended and the owner has stopped.

The transitions that change state are these. Every other event is ignored with a reason, and a refused request changes nothing.

| From | Event | Guard | To | Effect |
| --- | --- | --- | --- | --- |
| any | `COLLECTION` (structure scanned) | none | `focused` if focus is inside, else `idle` | recompute visibility and focus (decisions 2, 27, 28); bind presses |
| `idle` | `FOCUS_IN` root | none | `focused` | focus the entry row; replace on keyboard entry (decision 20) |
| `idle` or `focused` | `FOCUS_IN` row or child | none | `focused` | focused key set to the row |
| `focused` | `FOCUS_OUT` leaving | none | `idle` | none |
| any | `PRESS_START` | row pressable | unchanged | select by gesture if the press intent is select |
| any | `PRESS_KEY` (keyboard release) | none | unchanged | primary action when the intent is action |
| any | `PRESS_CLICK` | none | unchanged | select or action, by intent |
| any | `NAVIGATE`, `TYPE`, `FOCUS_KEY` | target navigable | `focused` | focus the target; replace selection by rule |
| any | `SELECT_ALL`, `ESCAPE` | multiple, or selection not empty | unchanged | selection request |
| any | `EXPAND`, `TOGGLE`, `DOUBLE_CLICK` | branch, not disabled, state changes | unchanged | expansion request or secondary action |
| any | `REQUEST_DONE` / `EXPAND_DONE` | matching serial | unchanged | commit when accepted and uncontrolled |
| any | `UPDATE` | options replaced | unchanged | rederive visibility and focus; scan |
| any | `DESTROY` | none | `destroyed` | release bindings, stop the owner, release the attachment |

Requests are two-step. The transition records a pending request with a serial and emits an effect. The effect calls the host, and its verdict returns as `REQUEST_DONE` or `EXPAND_DONE`. A refused request changes nothing. An accepted uncontrolled request commits the selection or expansion, and an accepted controlled request waits for the host's `update`.

## 6. Ownership

The controller writes through `life.attr` (restored on destroy only if unchanged since): `role` on the root, rows, groups, sections and headers; `aria-multiselectable` (multiple mode); `tabindex` on the root (decision 22), on rows (roving; none on disabled rows) and on toggle parts (`-1`); `aria-level`, `aria-posinset`, `aria-setsize`; `aria-expanded` on branches; `aria-selected` on selectable rows only (decision 21); `aria-label` on toggles (decision 31, not when the host names them); `hidden` on groups; `aria-label` never on sections. It writes `id` on a toggle, row, section or header only when a reference needs one and the element has none. Space-separated reference lists (`aria-labelledby` on toggles and sections) go through `life.tokens` (lesson 9). Tokens go through `projectTokens`. No style is written. Host attributes (`data-ui-key`, `data-ui-owner`, `data-ui-has-children`, `data-ui-disabled`, `data-ui-text`, `data-ui-focus-mode`, `aria-disabled`, `disabled`, `aria-label` on sections) are read, never written.

## 7. Acceptance matrix (pass 1)

Every requirement has cases whose titles begin with its ID. Variants (ltr and rtl; single and multiple; Escape with and without `disallowEmptySelection`; Mod+A in modes `none` and `single`) run as parameterised loops of cases. The file has 70 cases, and each of Chromium, Firefox and WebKit ran all 70 and passed them.

| ID | Requirement | Cases | What the cases cover |
| --- | --- | --- | --- |
| TREE-001 | Semantics, levels, names and sections | 8 | rows, levels and positions; an unloaded branch; an empty tree; a section as a labelled rowgroup with its level; `aria-selected` on selectable rows only; toggle names in en-US and de-DE with the row label; a host-given toggle name kept |
| TREE-002 | Visible-only navigation, arrow mode, tab stop, RTL, typeahead | 12 | Down and Up; Home and End; Right and Left; expand and collapse in ltr and rtl (loop of 2); typeahead; an empty tree as a tab stop; the roving row yields the tab stop; Up and Down and Home and End from an embedded control; tab mode; Right on an expanded branch enters the child, not the toggle |
| TREE-003 | Selection, presses, Shift, Mod+A, replace on focus, actions | 19 | single and multiple by pointer (loop of 2); collection order; controlled refusal; a branch does not expand when selected; a branch toggles when selection is none; Enter and Space; Escape (loop of 2); Shift-click range; Shift with an arrow; Mod+A, with disabled and hidden rows excluded; Mod+A in modes none and single (loop of 2); replace on keyboard move; a non-contiguous move keeps the selection; entering from outside selects; Space never acts and Enter does; double-click secondary action |
| TREE-004 | Collapse with focus inside recovers focus; hidden selection kept | 2 | a host collapse moves focus to the branch; keyboard collapse keeps focus and the hidden selection |
| TREE-005 | Lazy children; stale results rejected | 3 | unloaded branch requests expansion by pointer; by keyboard; children for a collapsed or missing branch stay hidden |
| TREE-006 | Disabled rows under each disabled behaviour | 4 | skipped under all; selection-only keeps navigation and blocks selection; disabled branch neither selects nor expands; a disabled row has no tab stop and a press on it does not move focus |
| TREE-007 | Embedded controls, child focus, toggle part, actions | 9 | embedded button keeps clicks and keys; arrow ring across embedded controls and back to the row; child focus mode; toggle expands without selecting; a toggle press does not move focus; Enter on the toggle; a primary action while nothing is selected; a click selects once something is; Enter performs the action on key release |
| TREE-008 | Expansion and selection kept by key across removal and reorder | 2 | survive removal and reinsertion; reordering keeps selection by key |
| TREE-009 | Reparent and reorder by drag | 0 | not built (pass 2) |
| TREE-010 | Removal of the focused row repairs the roving stop | 3 | removing the focused row; removing the branch that holds focus; removing the focused row moves the stop to the first selected row |
| TREE-011 | Virtualised rendering | 0 | not built (pass 3) |
| TREE-012 | Attachment: options before connection, synchronous replacement, complete snapshots | 3 | options before connection apply; replacement is synchronous and silent; an omitted field reverts |
| TREE-013 | Reconnect and duplicate attachment | 2 | reconnect keeps uncontrolled expansion; a duplicate attachment is refused |
| TREE-014 | Two instances isolated; destroy restores only owned writes | 2 | two instances are isolated; destroy removes owned attributes and keeps host attributes |
| TREE-015 | Repeated mount returns to the baseline | 1 | a repeated mount starts from the baseline |

**Total: 70 cases over 13 requirements.** TREE-009 and TREE-011 have none, because they are not built. Before pass 1 the matrix had 41 cases. Of those, 40 kept their behaviour and their titles, and the one superseded case (revision 1 TREE-007 "actions fire once per activation") was replaced by cases that prove the revision 2 press rules.

The requirement check (`scripts/check-suite.mjs`) fails for the other families, because only the tree spec was run. It reports no tree problem. The tree is still `drafting` in the suite status, so TREE-009 and TREE-011 are not yet gated.

## 8. Source differences, evidence gaps and orchestrator issues

**Recorded differences.**
- Decision 6 and 33: Right on an expanded branch enters its first child. The brief overrides the source.
- Decision 1: the nested DOM is kept, where React Aria flattens it.
- Decision 16: the toggle part is left out of the arrow ring. The source's ring includes the chevron, so Right on an expanded branch would land on it, and decision 33 needs it to land on the first child.
- Decision 30: a section's header is one `role="row"` element, named by the section. The source splits it into a row with a `rowheader` inside. The Keel header has no inner `rowheader`.
- Decision 1: sibling positions are counted within the element that holds the row (tree, group or section). The source's flattened model counts a section's items separately from the top level, so this matches the source for items and differs only in how a section is counted.
- Decision 31: the toggle's computed name includes its row's text, because of the source's `useLabels` combination. The contract's earlier wording ("the name is Expand") was incomplete.
- Decision 30: a section's name includes its heading text, for the same reason. The brief's "name from aria-label" is kept as the first half of that name.

**Not built (recorded here, not decisions).**
- Decision 14: page keys (pass 3).
- Decision 32: the loader row (orchestrator decision).
- Long press for touch in replace mode (the grid list builds it; the tree contract does not list it, so it is not built). The orchestrator should decide whether the tree needs it.
- Touch, pen and virtual press intents (decision 11, the touch branch): built in the shared rules and in the press path, but no browser case sends touch input. Those intents are not proved in any engine.

**Evidence gaps.**
- `useGridList.ts` 1-59 and `useSelectableCollection.ts` 1-59 are option types only and were not read. `ListKeyboardDelegate` was not read, so Up, Down and page navigation rest on the `useSelectableCollection` call sites.
- Decision 20 cites `useSelectableCollection.ts` 476-507. That range was not re-read in this pass. The implementation follows the contract text and grid-list's entry rule; the difference (grid-list applies replace only when the focused key is null, while the contract says "not selected") is not settled by a read of the source.
- Typeahead in replace mode moves focus without replacing the selection, which matches grid-list. The source's typeahead path was not checked for this.
- The pinned files cited above were fetched in full at the pinned commit, and every range this contract cites was read. `useLabels.ts` was read in full, and it is the source of the combined toggle and section names.

**Orchestrator issues.**
1. Accept revision 2 pass 1 as built, with the differences above recorded.
2. Decide decision 32 (the loader row) and whether touch long press is needed.
3. Confirm the decision 16 toggle exclusion and the decision 30 header shape.
4. Decide the scope of TREE-009 (drag reparenting, needs `drop-zone`) and TREE-011 (virtualizer composition, covers VIRTUALIZER 110, 111, 016 and 010).
5. Confirm that `data-ui-has-children`, `data-ui-owner` and `data-ui-focus-mode` are input markup.

## 9. Pass plan

**Source URLs (pinned at aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2).** Base `https://raw.githubusercontent.com/adobe/react-spectrum/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/`:
- `react-aria-components/src/Tree.tsx` (fetched in full; cited ranges read)
- `react-aria/src/tree/useTree.ts`, `react-aria/src/tree/useTreeItem.ts` (fetched in full; cited ranges read)
- `react-stately/src/tree/useTreeState.ts`, `react-stately/src/tree/TreeCollection.ts` (cited ranges read)
- `react-aria/src/gridlist/useGridListItem.ts` (fetched in full; cited ranges read); `react-aria/src/gridlist/useGridList.ts` (lines 60-216); `react-aria/src/gridlist/useGridListSection.ts` (fetched in full)
- `react-aria/src/selection/useSelectableItem.ts` (fetched in full; cited ranges read); `react-aria/src/selection/useSelectableCollection.ts` (lines 60-763)
- `react-aria/src/utils/useLabels.ts` (fetched in full)
- `react-aria/intl/tree/*.json` (34 locales; `en-US` and `de-DE` checked by hand)

**Pass 1: controller (requirements TREE-001 to TREE-008, TREE-010, TREE-012 to TREE-015). Built.** One flat `defineMachine` owner; child focus mode and arrow-mode ring; presses through `interpretPress` and selection through `resolveSelect`; Shift range, Mod+A, replace on focus; `aria-selected` on selectable rows; the root tab stop; sections and headers; localised names. The 41 revision 1 cases were kept where their behaviour is unchanged, and the superseded press case was rewritten. Verification: Chromium, Firefox and WebKit each ran all 70 cases; `tsc` and `biome` pass on the tree paths.

**Pass 2: drag and drop (TREE-009). Not started.** Compose `drop-zone` and `dnd.ts` the way grid-list does (`grid-list/index.ts`, machine D, and the drop adapter). Keyboard and pointer reparent and reorder go out as `ui-drop` requests. Covers the cycle, stale-target and host-refusal cases.

**Pass 3: virtualisation (TREE-011). Not started.** Compose `attachVirtualizer`. Covers VIRTUALIZER-110 (five rows), -111 (two), -016 (one) and -010 (three), each listed in the report with its case title. Page keys (decision 14) are built here.
