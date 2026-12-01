# Tree

`ui-tree` turns a host-rendered, nested list of items into an accessible tree grid: arrow-key navigation over the rows that are visible, expansion and collapse by key, single or multiple selection with Shift and Mod+A, typeahead, row actions, sections with headers, disabled rows, keyboard and pointer drag and drop, and a load-more part for lazily loaded children. The host owns the data and the markup. The tree owns the ARIA roles and states, the single tab stop, the visibility of each group, and the value channels (selection, expansion, actions and drops). It never fetches children and never moves a row itself. Expanding a branch, reaching the load-more part and dropping a row are all requests the host answers, and the host makes the change.

A long tree can be virtualised: the host mounts only the visible rows through a virtualizer, and the tree reads every row from a `source` (see Virtualised trees below). Page keys move focus by a page, measured from the layout. Every example comes from a fixture in `tests/browser/tree.spec.js`, which runs in Chromium, Firefox and WebKit.

## Markup

```html
<ui-tree aria-label="Files" selection-mode="multiple" lang="en-US">
  <div data-ui-part="section" data-ui-key="pinned" aria-label="Pinned">
    <div data-ui-part="header">Pinned files</div>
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

Each row is a `data-ui-part="item"` with a stable `data-ui-key`, and keys must be unique and non-empty. A group is a `data-ui-part="group"` whose `data-ui-owner` names the row that owns it. The group sits next to its owner, not inside it. A row with `data-ui-has-children` and no group is a branch whose children are not loaded yet. A row whose text differs from its label for typeahead can set `data-ui-text`. A row is disabled with `disabled`, `aria-disabled="true"` or `data-ui-disabled`. A `data-ui-part="toggle"` inside a row is the expand and collapse control: it stays out of the tab order, and a press on it does not select the row.

A section is a `data-ui-part="section"` that holds its own items. Put a `data-ui-part="header"` inside it for a heading row. The section is a row group named by its own `aria-label` (if it has one) and its header. Its items keep the level they would have without it, because a section is not a row.

A row with `data-ui-focus-mode="child"` passes focus to its first tabbable child when it takes focus, which suits a row that holds its own button or link.

A load-more part is `<div data-ui-part="load-more"><div data-ui-part="cell">Loading more</div></div>`. Put it in the group of the branch it extends, or at the top level of the tree. Each branch can have one, and the top of the tree can have one. It is not a row, so it takes no position in its set.

A status part is `<div data-ui-part="status"></div>`, placed anywhere inside the tree. The tree writes drag messages into it, so a screen reader hears them. The tree never creates a live region of its own, so without a status part a drag is silent.

## Options and attributes

| Attribute | Option | Default |
| --- | --- | --- |
| `selection-mode` | `selectionMode`: `none`, `single`, `multiple` | `none` |
| `selection-behavior` | `selectionBehavior`: `toggle`, `replace` | `toggle` |
| `disabled-behavior` | `disabledBehavior`: `all`, `selection` | `all` |
| `disallow-empty-selection` | `disallowEmptySelection` | off |
| `keyboard-navigation-behavior` | `keyboardNavigationBehavior`: `arrow`, `tab` | `arrow` |
| `actions` | `actions`: a primary action fires `ui-action` | off |
| `loading` | `loading`: the host's load is in flight, so the load-more part shows its row | off |
| `scroll-offset` | `scrollOffset`: how many viewport heights before the load-more part the load is requested | `1` |

Selection and expansion are each either controlled or uncontrolled. `selectedKeys` and `expandedKeys` are controlled, and `defaultSelectedKeys` and `defaultExpandedKeys` are uncontrolled. Which mode applies is fixed when the tree attaches. Assigning `.options` replaces the whole snapshot, so an omitted field goes back to its default. `dragAndDrop` is set through `.options` as well, since it holds functions.

## Actions and selection on a press

With `actions` set, or with `selection-mode="none"` on a branch, a row can act as well as select. Which one a press does depends on the selection, and the rules are the same as the other collections.

- A click on a row that has a primary action, while nothing is selected, performs the action and does not select the row. Once something is selected, a click selects the row. A branch in `selection-mode="none"` with no `actions` has the action of toggling its expansion.
- Enter performs the primary action when the row has one. Space selects the row and never performs the action.
- In `selection-behavior="replace"` with `selection-mode="multiple"`, a double-click on a row performs its secondary action, and the action arrives as `ui-action` with reason `double-click`.

A touch long press on a row that has an action and allows selection selects the row after 500 ms, as a toggle, and the request reports reason `touch`. From then on the tree selects by toggling, even in `replace` mode, until the committed selection is empty again. The click that ends the press does nothing. A native drag that starts from a long press is refused, so the press stays a selection. Only simulated touch presses exercise this in the test file, because no engine's Playwright API can hold a real touch.

## Drag and drop

Set `dragAndDrop` on the element, for example `tree.options = { ...tree.options, dragAndDrop: { getItems: (keys) => [...keys].map((key) => ({ 'text/plain': key })), routes: ['reorder', 'move'] } }`. `getItems(keys)` returns the data each dragged row carries. `routes` lists the requests this host handles: `reorder` (a row moves among its siblings), `move` (a row moves to be a child of another row), `insert`, `rootDrop`, `itemDrop` and `drop`. A drop with no handler for its route is refused.

A row can be dragged with the mouse, or from the keyboard. Enter starts a keyboard drag on a row with no action, and Alt+Enter starts one on a row with an action or a branch. Up and Down move the drop target, Enter drops and Escape cancels. A drag carries the whole selection when the dragged row is selected, and only that row otherwise.

A drop fires `ui-drop` on the tree with `{route, target, keys, isInternal, reason, dropOperation}`. `target` is `{type: 'item', key, dropPosition}` (`before`, `on` or `after`) or the root. The route is worked out from the drop: a drop next to a row whose parent is the same as the dragged row's is `reorder`, and a drop onto a row, or next to a row with a different parent, is `move`. Call `preventDefault()` to refuse the drop.

The tree never changes the DOM for a drop. The host moves the row, or leaves it where it is. Two drops are refused without an event reaching the host: a drop onto a row that has gone from the tree, and a drop that would put a row inside its own descendant. A keyboard drop that the host accepts leaves focus on the moved row.

Hovering a dragged item over a collapsed branch for a moment (the drop module's activate delay, 800 ms) sends `ui-expanded-request` with reason `pointer`, so the branch can load its children before the drop.

While a drag runs, the status part (if the tree has one) says what the drag has done: that it started, how many rows it carries, and where a drop would land. Nothing is announced through a live region the tree creates, and a drop does not select the rows it moved.

## Lazy children and the load-more part

A branch with `data-ui-has-children` and no group is loaded by the host. When the user expands it, `ui-expanded-request` tells the host, and the host inserts the group.

Each load-more part fires `ui-load-more` with `{reason: 'sentinel'}` when it scrolls into view, starting `scroll-offset` viewport heights early. The event is dispatched on that part, so `event.target` tells the host which branch asked: `event.target.parentElement.closest('[data-ui-owner]')` is the owning branch's key, and a part at the top of the tree has no owner. Two branches can each have a part, and each part requests its own page. A part in a collapsed branch does not request until the branch is expanded. It fires once per cycle. After it fires, it stays quiet until the list changes (rows are added or removed before it) or the host toggles `loading`, so a persistently visible part does not keep requesting. While `loading` is `true` and the part has content, the part shows as a row with `aria-level` and a gridcell, so a screen reader announces a loading row. The row goes when `loading` is `false`.

## Events

| Event | Detail | Cancelable |
| --- | --- | --- |
| `ui-value-request` | `{value, reason, originalEvent}`: the next selection in collection order, `reason` is `pointer`, `keyboard`, `escape` or `touch` (a touch long press) | yes |
| `ui-value-change` | `{value, reason}` after an accepted selection | no |
| `ui-expanded-request` | `{value, key, reason, originalEvent}`: the next expanded keys, `reason` is `pointer` or `keyboard` | yes |
| `ui-expanded-change` | `{value, key, reason}` after an accepted uncontrolled expansion only | no |
| `ui-action` | `{key, reason, element}`, dispatched on the row; `reason` is `pointer`, `keyboard` or `double-click` | no |
| `ui-load-more` | `{reason: 'sentinel'}`, dispatched on the load-more part that asked | no |
| `ui-drag-start` | `{key, element, keys, modality, x, y}`, dispatched on the row | yes |
| `ui-drag-end` | `{key, element, keys, dropOperation, reason, modality}`, dispatched on the row | no |
| `ui-drop` | `{route, target, keys, isInternal, reason, dropOperation, value}` | yes |
| `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate` | the drop target's position details | no |

Calling `preventDefault()` on a request, or on `ui-drop`, refuses it. A refused request changes nothing.

## Keyboard

Focus is on one row at a time, and that row is the only one with `tabindex="0"`. The tree itself is a tab stop only when no row holds focus, so an empty tree can still take focus.

Down and Up move to the next and previous visible row, without wrapping. Home and End go to the first and last visible row. Right expands a collapsed branch, and on an expanded branch it moves into its first visible child. Left collapses an expanded branch, and otherwise moves to the parent row. These two keys swap in right-to-left text. Enter and Space act on the focused row as described above. Escape clears the selection unless `disallowEmptySelection` is set. Shift with a move, or Shift-click, extends the selection from the anchor in multiple mode. PageDown and PageUp move focus by a page: one viewport less one row, measured from the layout, so a row far below the viewport is found without being mounted. A tree that does not scroll sends PageDown to its last visible row and PageUp to its first, as the source does. A page key extends or replaces the selection as an arrow does. Mod+A selects every visible selectable row in multiple mode, and it leaves out hidden and disabled rows. A printable key moves focus to the next visible row whose label starts with it, and it moves focus without changing the selection, even in `replace` mode.

In `arrow` mode, Right and Left move across a row's own focusable content, such as buttons, and return to the row at the forward end. Up and Down pressed on that content move to the next or previous row. In `tab` mode the content keeps every key, including Tab, and the row keeps only its own keys.

With `selection-behavior="replace"`, a keyboard move selects the row it lands on, unless a non-contiguous modifier is held (Control elsewhere, Alt on Apple platforms). Focus that comes back into the tree by Tab goes to the row it was on, and leaves the selection alone. Only the first keyboard entry into a tree, before any row has been focused, can change the selection: it selects the first selected row, or the first row when nothing is selected. Shift+Tab from after the tree enters on the last selected row instead.

## Expansion and focus

Expanding a branch sends `ui-expanded-request`. The host may then insert the branch's children as a group. A group that arrives for a branch that is collapsed, or for an owner that is no longer in the tree, stays hidden. When a focused row is about to be hidden by a collapse, focus moves to its branch first. Selection and expansion are kept by key, so the host can remove a branch and put it back, or reorder rows, without losing them.

## Names

The expand and collapse toggle is named `Expand` when its branch is collapsed and `Collapse` when it is expanded, in the language of the tree (`lang` on the tree or the nearest ancestor). The names are translated for every locale the pinned React Aria release ships. The toggle is also labelled by its row, so a screen reader reads the label followed by the row's text. A toggle with its own `aria-label` keeps it.

## Element and commands

The element exposes `focusKey(key)`, which returns `false` when the row is not visible or not focusable, and the getters `selectedKeys` and `expandedKeys`.

`setStop(key)` moves the roving tab stop to a visible, focusable row without focusing it and without emitting an event. It returns `false` for a missing, hidden or ineligible key. Focus stays where it was. The navigation tree uses it to put the stop on its current row (contract decision 39).

### Arrow keys from a child in tab mode

In `keyboard-navigation-behavior="tab"` a row's keys belong to its content, so a key pressed in a child control never reaches the rows. A row can opt back in with the presence attribute `data-ui-arrow-navigation`. When its child has focus, Up and Down then move to the row above or below, and Right and Left expand or collapse the row (Right and Left swap in right-to-left text). Left from a leaf child moves focus to its parent row. Other keys stay with the child. The default is off, so a row without the attribute behaves as before (contract decision 38). The navigation tree sets this attribute on every row, because its source sets `allowsArrowNavigation` on every item (`NavigationTree.tsx` 263).

## What is not built

Drag handles are not built: the row is the drag source. A drop does not select the moved rows. A loading message is not announced when a load-more part requests. `renderEmptyState` is not built. The contract at `docs/implementation/contracts/tree.md` lists each of these and records how the built parts differ from the source.

## Virtualised trees

For a list too long to mount, give the tree a `source` and mount its rows with a virtualizer on the same root. The tree's root holds one `render-region` part, which the virtualizer fills, and the tree never creates a row.

```js
import '/build/elements/tree.js';
import { attachVirtualizer, ListLayout } from '/build/behaviours/virtualizer.js';

const tree = document.getElementById('files');   // <ui-tree><div data-ui-part="render-region"></div></ui-tree>
// The host's own rule: a row is visible when every ancestor is expanded. The virtualizer wants flat entries with a type.
const visible = () => entries.filter(isVisible).map((entry, index) => ({ key: entry.key, textValue: entry.textValue, type: 'item', parentKey: null, level: 0, index }));
const virtual = attachVirtualizer(tree, {
  layout: new ListLayout({ rowSize: 32 }),
  model: { entries: visible },
  render: (view, recycled) => { const el = recycled ?? document.createElement('div'); el.setAttribute('data-ui-part', 'item'); el.textContent = view.entry.textValue; return el; },
  viewportHeight: 320,
});
tree.addEventListener('ui-expanded-change', () => virtual.refresh());
tree.options = {
  source: {
    entries: () => entries,                 // every row, mounted or not, in document order
    reveal: (key) => virtual.reveal(key),
    retain: (keys) => virtual.retain(keys), // keeps the focused row mounted
    layout: virtual,                        // rectangles for page keys
  },
};
```

Each entry has a `key`, a `textValue`, a `parentKey` (null at the top) and optionally `disabled` and `hasChildren`. The tree works out what is visible from `parentKey` and the expanded keys, so `entries()` lists every row, including the children of collapsed branches. The virtualizer's model is only the visible rows, and the host rebuilds it when the list or the expansion changes. Return the same array object while nothing has changed, because the virtualizer re-reads every entry when the array is new. The example above builds a new array on each call, for brevity. Expansion is the tree's, and the host refreshes the virtualizer when `ui-expanded-change` arrives.

A virtual tree positions every row from the whole list. `aria-level`, `aria-posinset` and `aria-setsize` are right for a row that is not mounted too, and a row that is recycled keeps the values for its own key. The root reports `aria-rowcount` as the number of visible rows. Selection is kept by key, so a range can cover rows that are not mounted, and `End` or an arrow key reveals the row it moves to. The focused row is retained while it is scrolled out of the window, so focus stays on it.

A virtual tree has no groups and no sections, because its rows are one flat list. A branch's children are rows with `parentKey` set to the branch. Drag and drop works on the rows that are mounted, and a drop onto a row that is not mounted is refused. Page keys use the virtualizer's layout, so they reach rows that are not mounted.
