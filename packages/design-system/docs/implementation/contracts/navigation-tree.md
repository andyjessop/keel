# NavigationTree implementation contract (attempt navigation-tree-1)

Status: **implemented and tested in Chromium, Firefox and WebKit** (section 7 has the counts). The orchestrator approved D-NT-1, D-NT-2 and D-NT-3 (section 9); each is built as recorded there. Family `navigation-tree`, tag `ui-navigation-tree`, browser file `tests/browser/navigation-tree.spec.js`, test port 43229.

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

7. **Route focus sync (built, D-NT-2).** When the route changes to a value that matches a row, the controller moves the roving stop to the closest visible row above the first match (`closestVisibleKey`, source lines 325 to 340). It does this once per route value (`syncedRoute`, source `syncedRouteRef`, lines 351 and 358). It uses the tree's `setStop`, which moves the stop without focusing and without an event (tree decision 39). *Source: `useRouteFocusSync` (lines 344 to 362).*

8. **Route changes never steal focus.** The controller never calls `focus()` on a route change, and no route-change path writes to focus. This is the requirement of NAVIGATION-TREE-002, and it holds without decision 7.

9. **Reveal to current.** When the current row becomes current, or becomes rendered after being hidden, the controller scrolls the nearest scroll container of the row to centre it. The scroll happens only if that container is the tree's own root or lies inside it (`scrollParent` contained in `treeRoot`, line 237). It runs in the tree's own scroll container and never scrolls the document. *Source: lines 230 to 241, whose effect depends on `isCurrent`, and therefore also runs when a current row mounts after an expansion.* The explicit user-scroll policy is this: the reveal runs on the transition only, so an unrelated update does not scroll back a position the user has chosen.

10. **No auto-expansion.** A current route inside a collapsed branch does not expand the branch. The row stays unrendered, the current token stays on its link, and the nearest visible ancestor carries the ancestor marker. *Source: nothing in `NavigationTree.tsx` changes expansion, and the focus sync stops at the closest visible ancestor (line 357).*

11. **Expansion is independent of routes.** Route updates never toggle, expand or collapse. Expansion comes only from `expandedKeys` or `defaultExpandedKeys` and from the tree's own toggle or key requests. *Source: `useRouteFocusSync` only reads `expandedKeys` (line 346) and never writes it.* Expansion requests use `ui-expanded-request` (cancelable) and `ui-expanded-change` (commit), as the tree adapter already emits them.

12. **Focus mode.** A row with a link is `data-ui-focus-mode="child"`, so focus enters the link. A row without a link is a row-focus row (the tree's default). The controller writes the attribute and restores it on destroy. Any `focusMode` a caller passes is ignored, because the source overrides it on every row (line 262, placed after the spread of `rest`). The source-declared default `'row'` (brief table) therefore applies to link-less rows.

13. **Keyboard.** Tab mode is the source's keyboard model (line 147). In the Keel tree, tab mode leaves a row's keys to its content, except for a row that opts in to arrow navigation (tree decision 38). The source gives every navigation item `allowsArrowNavigation: true` (line 263), so the controller sets `data-ui-arrow-navigation` on every row. Two paths carry the keys:
    - A child that is not a link (a toggle button, for example) is a plain interactive child, so the tree handles it through decision 38.
    - A link child is a nested component to the tree, because the link controller marks its anchor as an instance root (`lifetime` writes `data-ui-root`, and `isInstanceRoot` reads it). The tree therefore ignores the link's keys. The controller re-dispatches them from the row instead (source `useGridListItem.ts` 299 to 311 for Up and Down, and 480 to 523 for Right and Left). A Right on an expanded branch is left alone (source 480 to 486).
    Tab moves between the row links, because the rows have tab index -1 (source line 437), so each link is a tab stop in document order.

14. **Link activation.** Each navigable anchor is attached with `attachLink`. Its `onNavigateRequest` callback emits `ui-navigate-request` on the link part, which is cancelable. Cancelling prevents the native navigation. A modified click, a middle click, a `target` other than `_self`, a `download` attribute, and a cross-origin link all keep native behaviour, because the link controller decides which activations raise a request (`navigationRequest`, link index.ts). *Source: `LinkContext` (lines 243 to 257 and 440 to 446), D-071.*

15. **Link-less branches (built).** Three presses toggle a branch without a link:
    - A press on a link without a destination inside the branch row toggles it (NavigationTree.tsx 444). The controller handles this, because the tree does not see a press on a nested link.
    - A press on the row body, or Enter on the focused row, toggles it (source 164, where the source's `onAction` toggles a row with no link and no action). The tree already does this through its own primary action, so the controller adds nothing, and a second toggle would run the action twice. Test TREE-006 (f) and (g) prove one toggle each.
    - Branch toggling needs a toggle part, a tree arrow key, or a synthetic key. A branch with no toggle part is expanded by dispatching the tree's own expand or collapse key from the row, so the reason reported is `keyboard`. This is a recorded gap (section 8).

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
| ready | UPDATE (route) | route differs from the last one | ready | Project current and ancestor markers, move the roving stop once per route value (`setStop`), and reveal when the current row newly appears. |
| ready | ROUTE_UPDATE | route unchanged | ready (ignored) | None. |
| ready | STRUCTURE | a mutation changed rows, links, sections or owners | ready | Refresh the tree, attach new links, release removed ones, project again. |
| ready | STRUCTURE | nothing relevant changed | ready (ignored) | None. |
| ready | EXPANSION | the tree committed an expansion change | ready | Project markers. Reveal only if the current row became rendered. |
| (not an owner event) | link activation | enabled link, native navigation eligible | ready | The link controller raises the request. The controller emits `ui-navigate-request` on the link, and a cancel prevents native navigation. A disabled link raises nothing. |
| any | DESTROY | always | stopped | Destroy the tree and each link, stop the observer, restore owned attributes. Idempotent. |

Keys, expansion requests and focus movement inside the tree are the tree machine's transitions, which this owner does not duplicate. The tree's own table governs them.

The built owner has four events: `INIT`, `UPDATE` (a complete options snapshot), `STRUCTURE` (from the MutationObserver or `refresh()`) and `DESTROY`. `EXPANDED` is listed for the expansion commit, and the controller reads that commit through the tree's `onExpandedCommit` callback. Link activation and the cancel decision live in the link controllers, as the table notes.

## 6. Ownership

- **Root:** `data-ui-root` (lifetime), plus the tree's `role`, `tabindex`, `aria-rowcount` and `aria-colcount` (tree-owned).
- **Current link:** `aria-current="page"` (owned while current, restored otherwise), and the link's `current` token (link-owned).
- **Every row:** `data-ui-arrow-navigation` (owned, restored on destroy; the tree reads it at attach and when it rescans).
- **Row with a link:** `data-ui-focus-mode="child"` (owned, restored on destroy unless the host set it first).
- **Ancestor rows:** `data-ui-current-ancestor="true"` (owned through `projectExtension`, restored on destroy; registered by D-NT-1).
- **Scroll position:** the reveal writes `scrollTop` on the tree's own scroll container. That is a scroll position, not a style, so it is not restored.
- **Listeners and observers:** a `MutationObserver` on the root for STRUCTURE, plus everything the tree and link controllers already own. Everything is attached through the lifetime, so `expectReleased` sees no leak.

No colours, fonts, borders or decorative styles. No `style` writes at all.

## 7. Acceptance matrix (built)

The cases are in `tests/browser/navigation-tree.spec.js`. Every title starts with its requirement ID. A case with a loop counts once per variant. The spec has **53 cases**. Each of Chromium, Firefox and WebKit ran all 53 on the final code, and all 53 passed in each engine. The WebKit run includes one engine-specific assertion (006 (a), described below).

| Requirement | Cases | What they prove |
| --- | --- | --- |
| 001 | 7 | (a) exact route: one link current, with `aria-current` and the `current` token. (b) null, empty string and a missing route mark nothing (3 cases). (c) duplicates: every match current, ancestors of the first only. (d) empty href or no link is never current. (e) every ancestor of a deep current row is marked, and an unrelated expanded sibling is not. |
| 002 | 2 | (a) one route change with focus on an outside button. (b) three route changes in a row. Focus never moves. |
| 003 | 2 | (a) a current row in a collapsed branch keeps its link and marks its ancestors, and does not expand. (b) expanding the branch reveals it, and it keeps the current token. |
| 004 | 4 | (a) controlled expansion is unchanged by a route change. (b) a refused expansion changes neither expansion nor route. (c) default expansion applies at attach. (d) an uncontrolled toggle commits without a route change. |
| 005 | 8 | (a) a plain press raises one cancelable `ui-navigate-request`, and cancelling stops the native navigation. (b) Control, Meta, Shift and Alt presses raise no request (4 cases, trusted keys). (c) `target="_blank"` raises no request. (d) `download` raises no request. (e) an empty href navigates natively and raises no request. |
| 006 | 7 | (a) Tab from outside enters the first link. In WebKit the case asserts the measured engine fact instead: Tab does not stop on the link, and the body takes focus. (b) Left and Right inside a leaf link leave focus on it. (c) Left from a leaf link moves focus to its parent row. (d) RTL swaps the row expand and collapse keys. (e) a press on a link-less link inside a branch toggles it once. (f) a press on a link-less branch row toggles it once. (g) Enter on the focused link-less branch row toggles it once. |
| 007 | 3 | (a) removing the branch of the current row leaves no marker and no error; putting it back marks the same row again. (b) reordering rows keeps the marker on the same row. (c) inserting a row keeps the keys and markers of existing rows. |
| 008 | 3 | (a) a route change to an off-screen row scrolls the tree's own container, and not the document. (b) an unrelated update after a user scroll does not scroll back. (c) a tree without its own scroll container scrolls nothing. |
| 009 | 3 | (a) rows report no `aria-selected`. (b) rows are not draggable and raise no drag events. (c) a `selectionMode` option is ignored. |
| 010 | 4 | (a) an options property set before connection applies on connect. (b) a row added later is marked. (c) a complete options replacement without a route clears the current row. (d) an attribute change is reconciled before any task runs. |
| 011 | 4 | (a) replacing the fixture leaves no marker or listener from the removed tree. (b) disconnect and reconnect keep the route and uncontrolled expansion. (c) a second attachment to one root is refused. (d) an obsolete handle after destroy changes nothing. |
| 012 | 3 | (a) two navigation trees hold independent routes. (b) a nested navigation tree inside a row keeps its own route, the outer tree does not count its rows, and Down from its link does not move the outer focus (a recorded difference, section 8). (c) destroy removes only the attributes the controller wrote, and keeps the host's own. |
| 013 | 3 | (a) sequences A (a route set on a fresh tree) and B (a plain tree, then a pointer toggle), run in the fixed order A, B, A, B. (b) the same two sequences in the reverse order, B, A, B, A. (c) the same markup mounted twice gives the same markers. |

**Total built: 53.** The first draft planned 54. Middle click (005 d) and the direct-attachment variant of 010 are recorded gaps (section 8), so 010 has 4 cases. The nested-component case is now 012 (b), and the reverse-order run is 013 (b), as the review asked. Branch-toggle cases were added to 006, which now has 7.

## 8. Source differences and evidence gaps

- **Row `data-current` not ported.** The source sets it (line 264). The brief places current on the link, and the link carries the `current` token.
- **Duplicate routes.** Decisions 3 and 4 follow the source. A reviewer might prefer the union of ancestors. That would be a separate proposal.
- **Reason for a link-press toggle.** A link-less branch with no toggle part is expanded by dispatching the tree's own arrow key from the row. The tree then reports `keyboard`, even for a pointer press, because the source's expansion callback has no reason. A tree `toggleKey(reason)` would report `pointer` correctly. This is not built, and it is not part of D-NT-2 or D-NT-3. Test 006 (e) asserts the `keyboard` reason and says why.
- **Middle click not tested.** Case 005 (d) was planned and not built. The link controller only cancels `auxclick` while the link is disabled, so an enabled middle click is native. That behaviour is not verified by this spec.
- **Direct attachment not tested for 010.** The 010 cases use the element only. The direct-attachment variant (`attachNavigationTree` on a plain div) is not covered, though 011 (c) and (d) and 012 (b) do use it.
- **Nested component inside a row: a difference from the source.** Case 012 (b) shows the tree's nested rule (`isInstanceRoot` and `boundaryOf`) at work. The outer tree does not own the nested tree's rows, and the nested tree keeps its own route. The source lets arrow keys move between rows from any focusable child (`useGridListItem.ts` 299 to 311), so Down from a nested control in a row would move to the next row there. In Keel the nested control keeps the key, and the outer tree does not move. The rule was not changed, as the review asked.
- **Tree classifies a link as nested.** `attachLink` marks its anchor with `data-ui-root` (lifetime). The tree's `isInstanceRoot` then treats the link as a nested component, so the tree ignores its keys. The controller works round this by re-dispatching them from the row (decision 13). A tree change that treats a link part as interactive would remove the need. That change was not requested, so I did not make it.
- **Virtualised navigation tree.** Excluded. The source's `NavigationTreeProps` does not name it (decision 16).
- **Scroll position.** The reveal runs when a current row becomes rendered. It does not run on every update. Test 008 (b) checks this after a user scroll.
- **Pinned sources.** `useGridListItem.ts` and `useSelectableCollection.ts` at aadf9e27 were fetched and read in full for D-NT-3 (`packages/react-aria/src/gridlist` and `.../selection`). Their line numbers are the ones cited in the tree amendment.

## 9. Orchestrator decisions (approved, built)

- **D-NT-1, state extension.** `'data-ui-current-ancestor': ['true']` is added to `STATE_EXTENSIONS` in `src/internal/state.ts`, with a doc comment that names navigation-tree as its owner. It is applied to rows that are ancestors of the first current row, through `projectExtension`. This is the only shared-file change in this pass. Tests: 001 (c), (e), 003 (a).
- **D-NT-2, tree `setStop`.** `TreeHandle.setStop(key): boolean` is added to the tree family (tree decision 39). It moves the roving stop without focus and without an event, and it returns false for a missing or ineligible key. The navigation tree calls it once per route value (decision 7). Test: TREE-101 (a) in `tests/browser/tree.spec.js`. The tree contract has an amendment and `docs/components/tree.md` documents it.
- **D-NT-3, per-row arrow navigation in tab mode.** I read `useGridListItem.ts` and `useSelectableCollection.ts` in full. The source's `allowsArrowNavigation` (set on every navigation item, line 263) keeps Up and Down, and expansion keys, working from a child in tab mode (`useGridListItem.ts` 299 to 311, 388 to 402, 437, 480 to 523). Keel's tree has no such flag. It is added as the tree's decision 38: a presence attribute `data-ui-arrow-navigation` on the row, default off. It is a row attribute and not a `TreeOptions` field, because the source's flag is per row. Tests: TREE-102 (a) and (b) in the tree spec.
- **Branch toggle on a link-less item (NavigationTree.tsx 444).** Built as described in decision 15. The tree already toggles on a row-body press and on Enter (source 164), so the controller adds only the link path, and the spec proves exactly one toggle each (006 (e) to (g)).

## Orchestrator review (revision 1)

- Approved shared changes: D-NT-1 (`data-ui-current-ancestor` in STATE_EXTENSIONS, brief: "globally registered"), D-NT-2 (tree decision 39, `TreeHandle.setStop`), D-NT-3 (tree decision 38, default-off `data-ui-arrow-navigation`, decided from useGridListItem.ts and useSelectableCollection.ts).
- Accepted: arrow keys re-dispatched from the row (useGridListItem 299-311, 480-523), reveal on the transition only, route sync to the closest visible ancestor once per route value, the duplicate-route quirk, reason `keyboard` for the link-press toggle, and the nested-row difference in 012 (b). Gaps: middle click (005 d) and the direct-attachment variant of 010.
