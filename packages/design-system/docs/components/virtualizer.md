# Virtualizer

`ui-virtualizer` mounts only the part of a long collection that is visible, and recycles the elements as the user scrolls. The contract is `docs/implementation/contracts/virtualizer.md` (revision 1). This page describes what a host uses. Status and evidence are in `docs/implementation/reports/virtualizer.json`.

## Markup

The root element is the scroll viewport. It holds one `render-region` part, which the renderer sizes and fills. The renderer creates no element itself; your `render` callback does.

```html
<ui-virtualizer id="results" viewport-height="240">
  <div data-ui-part="render-region" role="listbox" aria-label="Results"></div>
</ui-virtualizer>
```

Attributes are scalars only: `scroll-direction` (`horizontal`, `vertical` or `both`), `viewport-width` and `viewport-height` (pixels), and `should-observe-item-size`. Without `viewport-*`, your CSS sizes the root.

## Initialisation

Structured values are options, set as a property before or after the element connects.

```js
import '/build/elements/virtualizer.js';
import { ListLayout } from '/build/behaviours/virtualizer.js';

const root = document.getElementById('results');
root.options = {
  layout: new ListLayout({ rowSize: 48 }),
  model: { entries: () => entries },
  render(view, recycled) {
    const el = recycled ?? document.createElement('div');
    el.textContent = labels.get(view.key) ?? '';
    el.setAttribute('role', 'option');
    return el;
  },
  update(view, element) {
    element.textContent = labels.get(view.key) ?? '';
  },
  dispose(element, key) {
    element.textContent = '';
  },
};
```

The model returns entries with a stable `key`, a `type` (`item`, `section`, `header`, `loader`, and for tables `row`, `cell` and so on), a `parentKey`, `level` and `index`. Return the same array object while nothing has changed; a new array makes the renderer re-read every entry.

## Layouts

- `ListLayout` stacks items along `orientation`. Options: `rowSize` (fixed) or `estimatedRowSize` (measured after mounting), `headingSize`, `loaderSize`, `gap`, `padding`, `dropIndicatorThickness`.
- `GridLayout` places items in columns between `minItemSize` and `maxItemSize`, with `minSpace`, `maxColumns`, `maxHorizontalSpace`, `preserveAspectRatio` and `direction`.
- `WaterfallLayout` places each item in the shortest column (masonry). Its drop targets are `on` only.
- `TableLayout` lays out a header row and body row groups with `columnWidths` (a `Map`) and `stickyColumns` (a `Set` of column keys).
- A custom layout extends `Layout` and implements `getVisibleLayoutInfos`, `getLayoutInfo` and `getContentSize`.

## Commands

`reveal(key)` mounts a key, scrolls the nearest edge into view and returns its element (or `null`). `retain(keys)` keeps keys mounted outside the visible range, which is how a collection keeps its focused key. `refresh()` re-reads the model. `elementFor(key)`, `mountedKeys()`, `layoutInfo(key)`, `rectOf(key)` (any key, mounted or not), `visibleRect()`, `contentSize()`, `keyAtPoint(x, y)`, `dropTargetAtPoint(x, y, isValid)` and `scrollViewportBy(dx, dy)` read or drive the viewport. The element proxies the first five; the drop and scroll helpers are on the direct handle.

## Limits

- The viewport is the scroll container only. Window scrolling is not supported.
- Edge auto-scroll during a native drag belongs to the drag session, not this component.
- Anchoring while content is prepended or streamed is available only through a custom layout that implements `UNSTABLE_getScrollAnchorInfo`.
- Nested views (table cells) mount inside `[data-ui-part="virtual-children"]` when the parent element has one.
