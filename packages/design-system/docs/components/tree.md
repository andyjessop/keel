# Tree

`ui-tree` turns a host-rendered, nested list of items into an accessible tree grid: arrow-key navigation over the rows that are visible, expansion and collapse by key, single or multiple selection with Shift and Mod+A, typeahead, row actions, sections with headers, and disabled rows. The host owns the data and the markup. The tree owns the ARIA roles and states, the single tab stop, the visibility of each group, and the three value channels (selection, expansion and actions). It never fetches children, reorders rows or reparents anything. Expanding a branch is a request the host may answer by inserting the children.

Only the behaviour listed here is built. Drag and drop reparenting, virtualised rendering, page keys and the loader row are not built yet. Every example comes from a fixture in `tests/browser/tree.spec.js`, which runs in Chromium, Firefox and WebKit.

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

## Options and attributes

| Attribute | Option | Default |
| --- | --- | --- |
| `selection-mode` | `selectionMode`: `none`, `single`, `multiple` | `none` |
| `selection-behavior` | `selectionBehavior`: `toggle`, `replace` | `toggle` |
| `disabled-behavior` | `disabledBehavior`: `all`, `selection` | `all` |
| `disallow-empty-selection` | `disallowEmptySelection` | off |
| `keyboard-navigation-behavior` | `keyboardNavigationBehavior`: `arrow`, `tab` | `arrow` |
| `actions` | `actions`: a primary action fires `ui-action` | off |

Selection and expansion are each either controlled or uncontrolled. `selectedKeys` and `expandedKeys` are controlled, and `defaultSelectedKeys` and `defaultExpandedKeys` are uncontrolled. Which mode applies is fixed when the tree attaches. Assigning `.options` replaces the whole snapshot, so an omitted field goes back to its default.

## Actions and selection on a press

With `actions` set, or with `selection-mode="none"` on a branch, a row can act as well as select. Which one a press does depends on the selection, and the rules are the same as the other collections.

- A click on a row that has a primary action, while nothing is selected, performs the action and does not select the row. Once something is selected, a click selects the row. A branch in `selection-mode="none"` with no `actions` has the action of toggling its expansion.
- Enter performs the primary action when the row has one. Space selects the row and never performs the action.
- In `selection-behavior="replace"` with `selection-mode="multiple"`, a double-click on a row performs its secondary action, and the action arrives as `ui-action` with reason `double-click`.

A touch press that the shared rules treat as an action is part of the rule set, but no browser test sends touch input yet.

## Events

| Event | Detail | Cancelable |
| --- | --- | --- |
| `ui-value-request` | `{value, reason, originalEvent}`: the next selection in collection order, `reason` is `pointer`, `keyboard` or `escape` | yes |
| `ui-value-change` | `{value, reason}` after an accepted selection | no |
| `ui-expanded-request` | `{value, key, reason, originalEvent}`: the next expanded keys, `reason` is `pointer` or `keyboard` | yes |
| `ui-expanded-change` | `{value, key, reason}` after an accepted uncontrolled expansion only | no |
| `ui-action` | `{key, reason, element}`, dispatched on the row; `reason` is `pointer`, `keyboard` or `double-click` | no |

Calling `preventDefault()` on a request refuses it. A refused request changes nothing.

## Keyboard

Focus is on one row at a time, and that row is the only one with `tabindex="0"`. The tree itself is a tab stop only when no row holds focus, so an empty tree can still take focus.

Down and Up move to the next and previous visible row, without wrapping. Home and End go to the first and last visible row. Right expands a collapsed branch, and on an expanded branch it moves into its first visible child. Left collapses an expanded branch, and otherwise moves to the parent row. These two keys swap in right-to-left text. Enter and Space act on the focused row as described above. Escape clears the selection unless `disallowEmptySelection` is set. Shift with a move, or Shift-click, extends the selection from the anchor in multiple mode. Mod+A selects every visible selectable row in multiple mode, and it leaves out hidden and disabled rows. A printable key moves focus to the next visible row whose label starts with it.

In `arrow` mode, Right and Left move across a row's own focusable content, such as buttons, and return to the row at the forward end. Up and Down pressed on that content move to the next or previous row. In `tab` mode the content keeps every key, including Tab, and the row keeps only its own keys.

With `selection-behavior="replace"`, a keyboard move selects the row it lands on, unless a non-contiguous modifier is held (Control elsewhere, Alt on Apple platforms). Entering the tree from outside, by keyboard, selects the row entered when that row is not selected.

## Expansion and lazy children

Expanding a branch sends `ui-expanded-request`. The host may then insert the branch's children as a group. A group that arrives for a branch that is collapsed, or for an owner that is no longer in the tree, stays hidden. When a focused row is about to be hidden by a collapse, focus moves to its branch first. Selection and expansion are kept by key, so the host can remove a branch and put it back, or reorder rows, without losing them.

## Names

The expand and collapse toggle is named `Expand` when its branch is collapsed and `Collapse` when it is expanded, in the language of the tree (`lang` on the tree or the nearest ancestor). The names are translated for every locale the pinned React Aria release ships. The toggle is also labelled by its row, so a screen reader reads the label followed by the row's text. A toggle with its own `aria-label` keeps it.

## Element and commands

The element exposes `focusKey(key)`, which returns `false` when the row is not visible or not focusable, and the getters `selectedKeys` and `expandedKeys`.

## What is not built

Drag and drop reparenting (pass 2), virtualised rendering through the virtualizer (pass 3), page keys, the loader row for lazy children, and touch long press to switch a row into selection mode are not built. The contract at `docs/implementation/contracts/tree.md` lists each of them and records how the built parts differ from the source.
