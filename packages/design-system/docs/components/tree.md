# Tree

`ui-tree` turns a host-rendered, nested list of items into an accessible tree grid: arrow-key navigation over the rows that are visible, expansion and collapse by key, single or multiple selection, typeahead, row actions and disabled rows. The host owns the data and the markup. The tree owns the ARIA roles and states, the single tab stop, the visibility of each group and the three value channels (selection, expansion and actions). It never fetches children, reorders rows or reparents anything. Expanding a branch is a request the host may answer by inserting the children.

Only the behaviour listed here is built. Drag and drop reparenting and virtualised rendering are not built yet, and neither are section and header parts. Every example comes from a fixture in `tests/browser/tree.spec.js`, which runs in Chromium, Firefox and WebKit.

## Markup

```html
<ui-tree aria-label="Files" selection-mode="multiple">
  <div data-ui-part="item" data-ui-key="docs">
    Docs
    <button type="button" data-ui-part="toggle">+</button>
  </div>
  <div data-ui-part="group" data-ui-owner="docs">
    <div data-ui-part="item" data-ui-key="readme">Readme</div>
  </div>
  <div data-ui-part="item" data-ui-key="remote" data-ui-has-children>Remote folder</div>
  <div data-ui-part="item" data-ui-key="notes">Notes</div>
</ui-tree>
```

Each row is a `data-ui-part="item"` with a stable `data-ui-key`, and keys must be unique and non-empty. A group is a `data-ui-part="group"` whose `data-ui-owner` names the row that owns it. The group sits next to its owner, not inside it. A row with `data-ui-has-children` and no group is a branch whose children are not loaded yet. A row whose text differs from its label for typeahead can set `data-ui-text`. A row is disabled with `disabled`, `aria-disabled="true"` or `data-ui-disabled`. A `data-ui-part="toggle"` inside a row is the expand and collapse control, and it stays out of the tab order.

## Options and attributes

| Attribute | Option | Default |
| --- | --- | --- |
| `selection-mode` | `selectionMode`: `none`, `single`, `multiple` | `none` |
| `selection-behavior` | `selectionBehavior`: `toggle`, `replace` | `toggle` |
| `disabled-behavior` | `disabledBehavior`: `all`, `selection` | `all` |
| `disallow-empty-selection` | `disallowEmptySelection` | off |
| `actions` | `actions`: activation fires `ui-action` | off |

Selection and expansion are each either controlled or uncontrolled. `selectedKeys` and `expandedKeys` are controlled, and `defaultSelectedKeys` and `defaultExpandedKeys` are uncontrolled. Which mode applies is fixed when the tree attaches. Assigning `.options` replaces the whole snapshot, so an omitted field goes back to its default.

## Events

| Event | Detail | Cancelable |
| --- | --- | --- |
| `ui-value-request` | `{value, reason, originalEvent}`: the next selection in collection order, `reason` is `pointer`, `keyboard` or `escape` | yes |
| `ui-value-change` | `{value, reason}` after an accepted selection | no |
| `ui-expanded-request` | `{value, key, reason, originalEvent}`: the next expanded keys, `reason` is `pointer` or `keyboard` | yes |
| `ui-expanded-change` | `{value, key, reason}` after an accepted uncontrolled expansion only | no |
| `ui-action` | `{key, reason, element}`, dispatched on the row | no |

Calling `preventDefault()` on a request refuses it. A refused request changes nothing.

## Keyboard

Focus is on one row at a time, and that row is the only one with `tabindex="0"`. Down and Up move to the next and previous visible row, without wrapping. Home and End go to the first and last visible row. Right expands a collapsed branch, and on an expanded branch it moves into its first visible child. Left collapses an expanded branch, and otherwise moves to the parent row. These two keys swap in right-to-left text. Enter and Space select the focused row, or activate it when `actions` is set. Escape clears the selection unless `disallowEmptySelection` is set. A printable key moves focus to the next visible row whose label starts with it.

Keys go to the row only when the row itself has focus. A button, link or input inside a row keeps its own keys and clicks.

## Expansion and lazy children

Expanding a branch sends `ui-expanded-request`. The host may then insert the branch's children as a group. A group that arrives for a branch that is collapsed, or for an owner that is no longer in the tree, stays hidden. When a focused row is about to be hidden by a collapse, focus moves to its branch first. Selection and expansion are kept by key, so the host can remove a branch and put it back, or reorder rows, without losing them.

## Element and commands

The element exposes `focusKey(key)`, which returns `false` when the row is not visible or not focusable, and the getters `selectedKeys` and `expandedKeys`.

## What is not built

Drag and drop reparenting, virtualised rendering through the virtualizer, section and header parts, child focus mode, shift-click range selection, select-all, and the localised expand and collapse names are not built. The contract at `docs/implementation/contracts/tree.md` lists each of them.
