# Navigation tree

`<ui-navigation-tree>` is a hierarchy of links. Each row holds a link, and a branch can be expanded and collapsed. It is the navigation form of a tree: one current page, its ancestors marked, and the usual tree keys. It is not a selection control. Selection, drag and drop and row actions are left out on purpose.

## Markup

Wrap the element in a `<nav>` with a label. The element itself is the tree.

```html
<nav aria-label="Documentation">
  <ui-navigation-tree>
    <div data-ui-part="item" data-ui-key="intro">
      <a data-ui-part="link" href="/intro">Introduction</a>
    </div>
    <div data-ui-part="item" data-ui-key="guides">
      Guides <button type="button" data-ui-part="toggle">+</button>
    </div>
    <div data-ui-part="group" data-ui-owner="guides">
      <div data-ui-part="item" data-ui-key="setup">
        <a data-ui-part="link" href="/setup">Setup</a>
      </div>
    </div>
  </ui-navigation-tree>
</nav>
```

Rows are `data-ui-part="item"` with a unique `data-ui-key`. A row's link is a `data-ui-part="link"` anchor with an `href`. A row's children sit in a `data-ui-part="group"` whose `data-ui-owner` names the row. Sections and headers use the tree's `section` and `header` parts. The toggle is a `toggle` part inside the row.

## Options

| Option | Attribute | Meaning |
| --- | --- | --- |
| `selectedRoute` | `selected-route` | The route the page is on. A row whose link `href` equals it is current. `null`, an empty string, or a route no row has, marks nothing. |
| `expandedKeys` | (options only) | Controlled expansion. Fixed for the attachment. |
| `defaultExpandedKeys` | (options only) | Uncontrolled expansion at attach. |

A route change marks the rows. It never changes expansion, and it never moves focus. The route is the host's value: the element does not read the URL.

## Current and ancestor markers

The link of the matched row gets `aria-current="page"` and the `current` state token. When two rows match the same route, both are current, and the ancestors marked belong to the first match in document order. Every row above the current row gets `data-ui-current-ancestor="true"`, whether it is expanded or collapsed.

A current row inside a collapsed branch is not expanded for you. Its link keeps its current marker, and the nearest visible ancestor carries the ancestor marker. Expanding the branch shows the row, and the marker stays.

When the current row becomes rendered, the element scrolls it to the centre of the tree's own scroll container. It does not scroll the document, and it does nothing when the tree has no scroll container of its own. It runs on the change, not on every update, so a user's scroll position is not overridden.

## Events

| Event | When | Cancelable |
| --- | --- | --- |
| `ui-expanded-request` | A branch is about to expand or collapse. `detail.value` is the next expanded keys. | Yes |
| `ui-expanded-change` | An uncontrolled expansion was accepted. | No |
| `ui-navigate-request` | An enabled link press that the browser would navigate to the same origin. It is dispatched on the link. | Yes |

Cancelling `ui-navigate-request` stops the browser's own navigation, so a router can take the navigation itself. A press with a modifier key, a middle click, a `target` other than `_self`, or a `download` link raises no request, and the browser handles it as it would for any link.

## Keyboard

Focus is on each row's link, and Tab moves between the links in document order. Up and Down, from a row or from its link, move to the row above or below. Right expands a collapsed branch, and Left collapses an expanded one or moves to the parent row. These are reversed in right-to-left text. Other keys belong to the link.

## Scope and limits

- The element has no selection, drag and drop, row actions, empty-state rendering or virtualised source. The source's `NavigationTreeProps` leaves those out.
- A branch with no toggle part, expanded by a press on a link-less link inside it, reports the expansion with the `keyboard` reason. A toggle part reports `pointer` correctly.
- Tab stops on the links only on engines where Tab reaches anchors. WebKit on macOS does not, by default.
