# NavigationTree implementation contract (attempt navigation-tree-1)

Status: **drafting, implementation not started.** This pass stopped after reading, because three items need an orchestrator decision (section 9). Nothing under `src/` or `tests/` has been written yet. Family `navigation-tree`, tag `ui-navigation-tree`, browser file `tests/browser/navigation-tree.spec.js`, test port 43229.

## 1. Identity

- **Tag:** `ui-navigation-tree`. The element is `src/elements/navigation-tree.ts`. The controller is `attachNavigationTree(root, options)` in `src/behaviours/navigation-tree/index.ts`, which composes the tree controller (`attachTree`) and the link controller (`attachLink`).
- **Owned parts:** `NavigationTree` (the `ui-navigation-tree` element), `NavigationTreeItem` (`data-ui-part="item"`), `NavigationTreeSection` (`data-ui-part="section"`), `NavigationTreeHeader` (`data-ui-part="header"`). `NavigationTreeItemContent` is not a separate part. As the tree contract decided for `TreeItemContent`, the row's own light DOM is its content. The navigable anchor is `data-ui-part="link"` inside that content.
- **Closest integrated family:** `tree`, which this family composes. Its link anchors follow `link`. Expansion follows the tree's rules, which themselves follow `disclosure`.
- **Dependencies:** `tree` (rows, expansion, tab-mode keyboard, roving focus) and `link` (each navigable anchor, D-071 `ui-navigate-request`). No new shared module.

## 2. Anatomy and initialisation

```html
<nav aria-label="Documentation">
  <ui-navigation-tree selected-route="/intro">
    <div data-ui-part="section" data-ui-key="start">
      <div data-ui-part="header">Getting started</div>
      <div data-ui-part="item" data-ui-key="intro">
        <a data-ui-part="link" href="/intro">Introduction</a>
      </div>
    </div>
    <div data-ui-part="item" data-ui-key="guides">
      Guides
      <button type="button" data-ui-part="toggle">+</button>
    </div>
    <div data-ui-part="group" data-ui-owner="guides">
      <div data-ui-part="item" data-ui-key="setup">
        <a data-ui-part="link" href="/setup">Setup</a>
      </div>
    </div>
  </ui-navigation-tree>
</nav>
```

The `<nav>` is host markup. The `ui-navigation-tree` root takes the tree's `treegrid` role, as the source's `Tree` does (`NavigationTree.tsx` 146 to 147). Direct attachment is `attachNavigationTree(root, options)` with a connected root. The element form takes `selected-route` as a string attribute, and the structured options (`expandedKeys`, `defaultExpandedKeys`) only through `.options`.

**Deviation from the brief's anatomy.** The brief shows `<a data-ui-part="item" href>`, which makes the row itself the anchor. Keel uses a child link instead. A branch row holds a toggle and a link, and an anchor cannot contain a button. The source makes the same choice: `NavigationTreeItem` passes `focusMode='child'` whenever the row has a link (line 262), and the link is a child rendered by `NavigationTreeItemContent` (lines 440 to 446).

## 3. Decisions

1. **Composition, not a copy.** The controller calls `attachTree` with `selectionMode: 'none'`, `keyboardNavigationBehavior: 'tab'`, `actions: false`, no `dragAndDrop`, no `source` and no load-more. Those four are the source's fixed values (`NavigationTree.tsx` 146 to 147), and the others are absent from the public type (lines 96 to 115). Expansion options pass through unchanged. *Source: lines 130 to 152.*

2. **Route value.** A row's route is the `href` attribute of its `data-ui-part="link"` part, read with `getAttribute`, so the comparison is on the string as written and not on the resolved URL. A row with no link, or an empty `href`, has no route and is never current. *Source: `hasLink = href != null && href.length > 0` (line 215), then `hasLink && href === selectedRoute` (line 216).*

3. **Current matching.** Every row whose route is exactly `selectedRoute` is current. Comparison is case-sensitive, and `null` or `undefined` matches nothing. *Source: line 216 applies no de-duplication.* Keel adopts the source's policy and states it here, because the brief asks for an explicit duplicate policy.

4. **Ancestor marker (duplicates).** The ancestor marker is computed from the first matching row in document order only. *Source: `findKeyForRoute` returns the first match (lines 313 to 320), and `getSelectedAncestors` walks from that key (lines 377 to 383).* This is a recorded source quirk: with duplicate routes, only the first match's ancestors are marked.

5. **Current projection.** The current link receives `aria-current="page"`, written by the controller and restored when it stops being current. The link controller then projects the `current` token, as link contract LINK-005 requires. *Source: `aria-current` on the link context (line 442).* The source also sets `data-current` on the row (line 264). Keel does not port it, because the brief places the current token on the link.

6. **Ancestor marker, state.** Rows that are ancestors of the first match receive an ancestor marker whether they are expanded or collapsed. *Source: lines 163 to 168 and 224.* The marker needs a registered state extension, and none exists. See decision request D-NT-1 in section 9.

7. **Route focus sync (not built).** The source moves the tree's roving stop to the matched row when the route changes. It uses the closest visible ancestor when the row is hidden, and it sets the stop without moving DOM focus when focus is outside the tree (`useRouteFocusSync`, lines 344 to 362; `selectionManager.setFocusedKey` does not focus unless the collection is focused). The Keel tree has no public way to set the stop without focusing the row: `focusKey` focuses (tree source `FOCUS_KEY`, index.ts 496). See D-NT-2 in section 9.

8. **Route changes never steal focus.** The controller never calls `focus()` on a route change, and no route-change path writes to focus. This is the requirement of NAVIGATION-TREE-002, and it holds without decision 7.

9. **Reveal to current.** When the current row becomes current, or becomes rendered after being hidden, the controller scrolls the nearest scroll container of the row to centre it. The scroll happens only if that container is the tree's own root or lies inside it (`scrollParent` contained in `treeRoot`, line 237). It runs in the tree's own scroll container and never scrolls the document. *Source: lines 230 to 241, whose effect depends on `isCurrent`, and therefore also runs when a current row mounts after an expansion.* The explicit user-scroll policy is this: the reveal runs on the transition only, so an unrelated update does not scroll back a position the user has chosen.

10. **No auto-expansion.** A current route inside a collapsed branch does not expand the branch. The row stays unrendered, the current token stays on its link, and the nearest visible ancestor carries the ancestor marker. *Source: nothing in `NavigationTree.tsx` changes expansion, and the focus sync stops at the closest visible ancestor (line 357).*

11. **Expansion is independent of routes.** Route updates never toggle, expand or collapse. Expansion comes only from `expandedKeys` or `defaultExpandedKeys` and from the tree's own toggle or key requests. *Source: `useRouteFocusSync` only reads `expandedKeys` (line 346) and never writes it.* Expansion requests use `ui-expanded-request` (cancelable) and `ui-expanded-change` (commit), as the tree adapter already emits them.

12. **Focus mode.** A row with a link is `data-ui-focus-mode="child"`, so focus enters the link. A row without a link is a row-focus row (the tree's default). The controller writes the attribute and restores it on destroy. Any `focusMode` a caller passes is ignored, because the source overrides it on every row (line 262, placed after the spread of `rest`). The source-declared default `'row'` (brief table) therefore applies to link-less rows.

13. **Keyboard.** Tab mode is the source's keyboard model (line 147). In the Keel tree, tab mode leaves every key from a child to that child (`index.ts` 1466 to 1468), so Tab and Shift+Tab move between row links and the tree's own roving stop. Row-level arrow keys work only when focus is on the row itself, as the tree does. The source's per-row `allowsArrowNavigation: true` (line 263) has no Keel equivalent. See D-NT-3.

14. **Link activation.** Each navigable anchor is attached with `attachLink`. Its `onNavigateRequest` callback emits `ui-navigate-request` on the link part, which is cancelable. Cancelling prevents the native navigation. A modified click, a middle click, a `target` other than `_self`, a `download` attribute, and a cross-origin link all keep native behaviour, because the link controller decides which activations raise a request (`navigationRequest`, link index.ts). *Source: `LinkContext` (lines 243 to 257 and 440 to 446), D-071.*

15. **Link-less branches.** The source toggles a branch when a link-less `Link` inside its content is pressed (line 444, `onPress: ... state.toggleKey(id)`). Keel does not add a press-to-toggle on a link-less row. Branches toggle through the tree's toggle part, as the tree decided. This is recorded as an open difference (section 8).

16. **Excluded public members.** The controller does not expose `selectionMode`, `selectedKeys`, `defaultSelectedKeys`, `onSelectionChange`, `disallowEmptySelection`, `disabledBehavior`, `escapeKeyBehavior`, `shouldSelectOnPressUp`, `dragAndDropHooks`, `renderEmptyState`, `onAction`, `actions`, `dragAndDrop`, `source`, `loading` or `onLoadMore`. The source's `NavigationTreeProps` omits the first group (lines 96 to 115), so the element refuses those attributes as unknown and ignores them as options. Attribute names are the kebab-case form of options the element declares; no other attribute is read.

17. **Current route is a host value.** `selectedRoute` is a host value and not a selection, so it never writes `aria-selected`, `selected`, or any selection state. The controller never adds `selected` as a synonym for `current` (brief, public state projections).

18. **Route-change notification.** No new event. Route changes are reflected in the DOM; the router owns the route. This matches D-071, which keeps routing with the host.

## 4. API mapping

| Source member | Keel | Mapping |
| --- | --- | --- |
| `NavigationTree.selectedRoute` | `selected-route` attribute, `options.selectedRoute` | Attribute, string or absent. Decision 3. |
| `NavigationTree.expandedKeys` / `defaultExpandedKeys` | `.options.expandedKeys` / `.options.defaultExpandedKeys` | Structured, options only. Controlled when defined. |
| `NavigationTree` expansion callbacks (inherited) | `ui-expanded-request` / `ui-expanded-change` | Events on the element. |
| `NavigationTree.className`, `style`, `render` | native | Host markup. |
| `NavigationTree.isEmpty` / `isFocused` / `isFocusVisible` | native | `:empty`, `:focus-within`, `:focus-visible`. |
| `NavigationTreeItem.href` | the link's native `href` | Native attribute. Decision 2. |
| `hrefLang`, `target`, `rel`, `download`, `ping`, `referrerPolicy` | the link's native attributes | Native. The controller never writes them. |
| `routerOptions` | host | The host reads `ui-navigate-request` and routes. |
| `NavigationTreeItem.focusMode` | derived | `data-ui-focus-mode="child"` when the row has a link. Decision 12. |
| `NavigationTreeItem.allowsArrowNavigation` | none | Gap, D-NT-3. |
| `NavigationTreeItemRenderProps.isCurrent` | `current` token on the link, `aria-current="page"` | Decision 5. |
| `NavigationTreeItemRenderProps.isCurrentAncestor` | row ancestor marker | Pending extension, D-NT-1. |
| `NavigationTreeItem` `data-current` | none | Not ported; the brief places current on the link. |
| `NavigationTreeSection` / `NavigationTreeHeader` | `data-ui-part="section"` / `"header"` | Tree parts. |
| `NavigationTreeItemContent` | the row's light DOM | No separate part. Decision 1 of the tree contract. |
| `selectionMode`, `onAction`, `dragAndDropHooks`, and the other excluded members | none | Decision 16. |

## 5. State machines

**Owner `navigation-tree`** (one flat `defineMachine` per attachment, created by `createOwner`).

| State | Event | Guard | Next | Effects |
| --- | --- | --- | --- | --- |
| attaching | INIT | structure readable | ready | Attach the tree and each link, project current and ancestors, reveal the current row if it is rendered. |
| attaching | INIT | structure unreadable | stopped | Release everything, rethrow the error. |
| ready | ROUTE_UPDATE | route differs from the last one | ready | Project current and ancestor markers, and reveal when the current row newly appears. (Focus sync is pending D-NT-2.) |
| ready | ROUTE_UPDATE | route unchanged | ready (ignored) | None. |
| ready | STRUCTURE | a mutation changed rows, links, sections or owners | ready | Refresh the tree, attach new links, release removed ones, project again. |
| ready | STRUCTURE | nothing relevant changed | ready (ignored) | None. |
| ready | EXPANSION | the tree committed an expansion change | ready | Project markers. Reveal only if the current row became rendered. |
| ready | LINK_ACTIVATE | enabled link, native navigation eligible | ready | Emit `ui-navigate-request` on the link. A cancel prevents native navigation (link controller). |
| ready | LINK_ACTIVATE | link disabled | ready (rejected) | None. |
| any | DESTROY | always | stopped | Destroy the tree and each link, stop the observer, restore owned attributes. Idempotent. |

Keys, expansion requests and focus movement inside the tree are the tree machine's transitions, which this owner does not duplicate. The tree's own table governs them.

## 6. Ownership

- **Root:** `data-ui-root` (lifetime), plus the tree's `role`, `tabindex`, `aria-rowcount` and `aria-colcount` (tree-owned).
- **Current link:** `aria-current="page"` (owned while current, restored otherwise), and the link's `current` token (link-owned).
- **Row with a link:** `data-ui-focus-mode="child"` (owned, restored on destroy unless the host set it first).
- **Ancestor rows:** the ancestor marker (pending D-NT-1; owned, restored on destroy).
- **Scroll position:** the reveal writes `scrollTop` on the tree's own scroll container. That is a scroll position, not a style, so it is not restored.
- **Listeners and observers:** a `MutationObserver` on the root for STRUCTURE, plus everything the tree and link controllers already own. Everything is attached through the lifetime, so `expectReleased` sees no leak.

No colours, fonts, borders or decorative styles. No `style` writes at all.

## 7. Acceptance matrix (planned, not built)

Case titles start with the requirement ID and a space, for example `NAVIGATION-TREE-001 (a) ...`. Loops count as one case per variant. Total planned: **54 cases**.

| Requirement | Cases | Planned coverage |
| --- | --- | --- |
| 001 | 7 | (a) exact route: one current link. (b) null, empty and `/missing` routes: nothing current, three cases. (c) duplicates: every match current, ancestors of the first only. (d) empty or missing href never current. (e) depth-three ancestor chain marked, unrelated expanded sibling not marked. |
| 002 | 2 | (a) one route change with focus on an outside button. (b) three route changes in a row, focus never moves. |
| 003 | 2 | (a) current route in a collapsed branch: branch stays collapsed, current stays on the link, ancestor marker on the collapsed branch. (b) expanding the branch reveals and keeps the current token. |
| 004 | 4 | (a) controlled expansion unaffected by a route change. (b) controlled refusal (`preventDefault` on `ui-expanded-request`) leaves expansion and route unchanged. (c) default expansion applied at attach. (d) uncontrolled toggle commits without a route change. |
| 005 | 9 | (a) plain click: request raised, cancel prevents navigation. (b) Ctrl, Meta, Shift and Alt click: no request, four cases. (c) `target="_blank"`: no request. (d) middle click: no request. (e) `download`: no request. (f) empty `href`: native, no request. |
| 006 | 4 | (a) Tab from outside enters the row link. (b) Left and Right inside a link belong to the link (tab mode). (c) collapsing a branch whose link has focus moves focus to the branch row. (d) RTL: row-level expand and collapse keys swap. |
| 007 | 3 | (a) removing the current row's branch leaves no current marker and no error. (b) reordering rows keeps keys and the current marker. (c) inserting a section header keeps the keys of rows that were already there. |
| 008 | 3 | (a) route change to an off-screen row scrolls only the tree's container, not the document. (b) an unrelated update after a user scroll does not scroll back. (c) a row whose scroll parent is outside the tree is not scrolled. |
| 009 | 3 | (a) no selection state on rows (`aria-selected` absent). (b) rows are not draggable and have no drag handlers. (c) `selectionMode: 'multiple'` passed as an option is ignored. |
| 010 | 8 | Attachment contract, in each of two scripted variants (element and direct attach): (a) property set before upgrade. (b) rows added after attach. (c) complete options replacement. (d) synchronous reconciliation, no duplicate events. Four cases each, eight in all. |
| 011 | 4 | (a) fixture replacement leaves no listener or observer behind. (b) disconnect and reconnect keep the route and uncontrolled expansion. (c) duplicate attachment is refused. (d) an obsolete handle is a no-op. |
| 012 | 3 | (a) two instances hold independent routes. (b) a nested tree inside a row content does not take the outer route. (c) destroy restores only the attributes it wrote and keeps later host writes. |
| 013 | 2 | (a) the independent cases run twice on one page. (b) the same cases run in reverse order, with the shared baseline checked after each `innerHTML` replacement. |

## 8. Source differences and evidence gaps

- **Row `data-current` not ported.** Source line 264. Brief governs: current is on the link.
- **Duplicate routes.** Decisions 3 and 4 follow the source. A reviewer may prefer the union of ancestors; that is a separate proposal.
- **Link-less branch press.** Source line 444 toggles a branch when its link-less content is pressed. Not ported (decision 15). Open: confirm the tree's row press does not already toggle branches in Keel; if it does not, this is a recorded difference.
- **Per-row arrow navigation.** Source line 263 sets `allowsArrowNavigation: true` on every navigation item. The Keel tree has no per-row flag, and in tab mode it leaves child keys alone (decision 13). Open, D-NT-3.
- **Route focus sync.** Source lines 344 to 362. Not built (decision 7), D-NT-2.
- **Pinned files not read.** The brief links only `NavigationTree.tsx`. The tab-mode key rules in `useSelectableCollection` and `useGridListItem` are not in the linked files and were not read. Decision 13 rests on Keel's tree contract, not on the pinned source. Recommended before D-NT-3 is decided.
- **Virtualised navigation tree.** Not part of the source's `NavigationTreeProps`, so it is excluded (decision 16).

## 9. Orchestrator decisions requested

- **D-NT-1 (state extension).** Add `data-ui-current-ancestor: ['true']` to `STATE_EXTENSIONS` in `src/internal/state.ts`, with owner `navigation-tree`, applied to the row (`data-ui-part="item"`). *Recommendation: approve.* No existing extension or token expresses "contains the current route" without overloading `selected`, which the brief forbids. Without approval, the ancestor marker is not built and NAVIGATION-TREE-001 (d) and (e) cannot pass.

- **D-NT-2 (tree change).** Add a non-focusing method to `TreeHandle`, for example `setStop(key: string): boolean`. It would set `focusedKey` and `remembered`, project the roving `tabindex`, and emit no event and move no focus. It returns false for a key that is absent or not navigable. *Recommendation: approve.* This is a change to the tree family's file, so it needs your sign-off. Without it, decision 7 is a recorded difference: a route change does not move the tab stop to the current row.

- **D-NT-3 (tab-mode arrows).** Either confirm the source's tab-mode arrow rule for rows with `allowsArrowNavigation` (fetch `useGridListItem.ts` and `useSelectableCollection.ts` at aadf9e27, which the brief does not link), then decide whether the tree gets a per-row option. *Recommendation: fetch the two files first, then decide.* Until then, the difference stays recorded.

I will not proceed past this point until these are answered, because D-NT-1 and D-NT-2 touch shared or other-family files.
