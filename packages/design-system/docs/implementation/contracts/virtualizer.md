# Virtualizer implementation contract

**Status: DRAFT revision 0, written by the `virtualizer` worker (attempt `virtualizer-1`) for orchestrator review. It is not frozen.** Nothing here is approved until the orchestrator resolves the decisions in section 0, records the hash, and sets `contract-ready`. Everything the draft chooses that the brief, the shared rules or the conventions do not already settle is labelled **PROPOSAL (P-n)**, **SOURCE DIFFERENCE (SD-n)** or **ISSUE (CI-n)**. The worker has not approved any of its own omissions.

This contract covers the Virtualizer renderer: a light-DOM element and a direct-attachment controller that mount only the visible part of a long collection, the layout objects that compute where each item goes, and the adapter a collection family (listbox, grid list, table, tree) calls to ask for keys, reveal items, retain focus and hit-test drop targets. The layout objects are shared with `table` and `tree` through `src/internal/virtual.ts` (conventions section 1).

## 0. Decisions needed from the orchestrator

Each item says what the worker would do if the orchestrator says "go with the recommendation". Detail is in the section named in brackets.

| ID | Question | Recommendation | Section |
| --- | --- | --- | --- |
| CI-1 | **Which element is the scroll container?** The brief's anatomy puts `data-ui-part="viewport"` and `data-ui-root` on one element. A part is found by querying below the root, so a root cannot also be its own part. | The root element is the scroll viewport and carries `data-ui-root` (written by `lifetime`). Its only owned part is `render-region`. The brief's `data-ui-part="viewport"` is dropped. This is a deliberate deviation from the brief's illustrative markup. | 2.1 |
| CI-2 | **How is the viewport sized without CSS?** The unstyled boundary (browser-tests.md) forbids authored sizing. Without some height the viewport has no scroll range and no test can scroll. This is also G-2 in grid-list. | Approve two functional options, `viewportWidth` and `viewportHeight` (attributes `viewport-width` and `viewport-height`). When set they write `width` and `height` on the root. They are sanctioned functional geometry ("sizing a virtualised surface", browser-tests.md). When unset, CSS or the host sizes the root. | 3.5, 7.1 |
| CI-3 | **Is there an item wrapper?** The source wraps each item in `VirtualizerItem` (`role="presentation"`, with parent-relative coordinates). | No wrapper. The host's element returned by `render` is positioned directly and receives `data-ui-key`. Semantic roles stay with the host, which avoids an extra node between `listbox` and `option`. | 2.3, 4.2 |
| CI-4 | **Nested views.** Table cells are child views of table rows (`TableLayout`), and the table family needs them. Mounting them flat would break `role="cell"` ownership. | Child views mount inside their parent's element, in a host-supplied `[data-ui-part="virtual-children"]` (or directly in the parent element when absent). Positions are relative to the parent, as in the source. | 4.3 |
| CI-5 | **Adapter callback names.** The brief asks for render, update and dispose callbacks, plus an optional drop indicator renderer. | Approve `render(view, recycled)`, `update(view, element)`, `dispose(element, key)` and `renderDropIndicator(target)` as the complete callback set. | 4.2 |
| CI-6 | **Model type.** Listbox's `CollectionSourceEntry` has only key, text, disabled and section. Layouts also need type, parent, level and index. | Define `VirtualEntry extends CollectionSourceEntry` in `virtual.ts` with the extra fields. Listbox and grid list accept it unchanged, because the extra fields are optional for them. The orchestrator may move the extra fields into `collection.ts` as optional members. | 4.1 |
| CI-7 | **Anchor-to-end is not in the pinned source as the audit describes.** The audit (reference/react-aria-audit.md, Virtualizer chapter) says `ListLayout` has `anchorTo="end"` and `scrollEndThreshold`. The pinned `ListLayout.ts` has neither. The only anchoring hook is the internal `UNSTABLE_getScrollAnchorInfo(layoutOptions)` protocol, which no pinned layout implements. | Expose the source's own protocol shape as a Keel option `scrollAnchor` (`{edge, axis, threshold, isAnchorable?, isEdgeContent?}` or `null`). Record that the audit's `anchorTo` and `scrollEndThreshold` names are not present in the pinned commit. Correct the audit line. No default threshold is invented: `scrollAnchor` defaults to `null`. | 3.6, 5 |
| CI-8 | **Measurement bounds.** The source has no explicit cap on measure-relayout cycles, only the two-pass scrollbar rule in `ScrollView`. VIRTUALIZER-002 requires bounded passes. | Approve: at most 3 synchronous passes per frame, a continuation frame for the rest, and a per-key budget of 3 re-measurements per layout generation. After the budget the last measurement is kept. These are Keel additions and are labelled as such. | 10.3 |
| CI-9 | **A completion signal.** Tests and hosts need to know when measurement has settled. Playwright's controlled clock also freezes `requestAnimationFrame`, so a test cannot simply wait. | Register a non-cancelable `ui-layout-change` event `{contentSize, settled}` in `events.ts`, dispatched after each pass that changes content size or visible geometry and once when a pass settles. It is additive and needed by no other family. | 4.5 |
| CI-10 | **Window scrolling.** The source's `allowsWindowScrolling` (used by React Aria Components `Virtualizer`) virtualises against the page scroll. | Not supported. The renderer scrolls only its own root. Recorded as SD-3 and named as an unsupported case (VIRTUALIZER-012 row U-1). | 13.1 |
| CI-11 | **Direction source.** The source takes direction from the locale provider. Keel has `directionOf(el)` (computed `direction`). | Resolve direction as the root's computed `direction` (`directionOf`), copied into the layout's `direction` option when the host omitted it. Scroll offsets use the spec's negative `scrollLeft` for RTL, with no probe. The probe the source appends to `document.body` is rejected because it writes to the document. Each engine proves the RTL rows in VIRTUALIZER-006. | 3.7, 10.1 |
| CI-12 | **Edge auto-scroll during a native drag (G-6).** The renderer cannot know a drag is near its edge. | The drag session in `dnd.ts` owns auto-scroll timing and calls the renderer's `scrollBy(dx, dy)`. G-6 stays a named gap until the orchestrator assigns the timer to drop-zone. | 4.4, 11 (gap rows) |
| CI-13 | **Cross-family ownership.** Listbox (LISTBOX-011, LISTBOX-112), grid list (GRID-LIST-112) and the menu, combobox and select deferred rows (G-1 in each) name this spec as the owner of the virtualised scenario (listbox A-13). | This spec owns the listbox and grid-list scenarios (section 11.G). Menu, combobox and select stay deferred: they are not in this family's assignment and their interfaces (`source` on popups) are not yet exposed. | 11.G |
| CI-14 | **Source slice is incomplete.** `slices/virtualizer.json` has no record for the react-stately `Virtualizer` class, `VirtualizerState`, `useVirtualizerState`, `ReusableView`, `ScrollAnchor` or `OverscanManager`, and no react-aria `VirtualizerItem`, `ScrollView` or `useVirtualizerItem`. The API catalogue has `VirtualizerState` and `useVirtualizerState`. | This contract maps those members from the catalogue and the pinned source text (read in full). The orchestrator may regenerate the slice; the mapping here does not depend on the regeneration. | 5, 13.4 |
| CI-15 | **Scroll position across reconnect.** The source creates a new `ScrollView` each time. | Reset to offset 0 on reconnect (no preserved uncontrolled value). Confirm. | 8.4 |
| CI-16 | **Visibility of nothing.** A zero-area viewport or item never intersects (source `Rect.intersects`). | Confirm: with a zero-area viewport only retained, sticky, header and loader views are mounted. | 3.3 |

## 1. Identity and authority

- **Family ID:** `virtualizer`. **Public name:** Virtualizer. **Owned parts:** `Virtualizer`, `ListLayout`, `GridLayout`, `WaterfallLayout`, `TableLayout`, `Layout`, `LayoutInfo`, `Point`, `Rect`, `Size` (assignment file). **Tag:** `ui-virtualizer`. **Direct attachment:** `attachVirtualizer(root, options)` from `src/behaviours/virtualizer/index.ts`. **Test port:** 43254. **Browser file:** `tests/browser/virtualizer.spec.js`.
- **Contract revision:** 0 (draft). **Contract hash:** not set (assignment `contract.sha256` is `null`, state `drafting`).
- **Hashes checked against the worktree** (HEAD `e5afc202a4df24a1eda476375ee42ec14eaec95e`, which is the assignment base commit):
  - `conventions.md` `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (matches assignment)
  - `shared-rules.md` `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (matches)
  - `browser-tests.md` `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (matches)
  - brief `components/virtualizer.md` `7d8d768c23aa763b180d59b4c46085435bfca32bfefe8e3eb02b0c7d5059e632` (matches)
  - assignment `assignments-virtualizer.json` `cb5cc4e4fe4e7477f5b7bfcc9edaa9908ef44b7205ad837a04c7dfa43e4298fe`
  - source slice `slices/virtualizer.json` `179c1500ff3d596ee59953643412e67368a34a52498c4f3410f2c6fbf2480f14`
- **Pinned Adobe source commit:** `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`.
- **Source symbols and exact links.** The brief links two files. The worker also read the rest of the renderer, read in full at the pinned commit:
  - `packages/react-aria-components/src/Virtualizer.tsx` (`Virtualizer`, `VirtualizerProps`, `TableLayout` wrapper `src/TableLayout.ts`)
  - `packages/react-stately/src/virtualizer/Virtualizer.ts` (class `Virtualizer`), `Layout.ts`, `LayoutInfo.ts`, `Rect.ts`, `Size.ts`, `Point.ts`, `types.ts`, `ReusableView.ts`, `OverscanManager.ts`, `ScrollAnchor.ts`, `utils.ts`
  - `packages/react-stately/src/layout/ListLayout.ts`, `GridLayout.ts`, `WaterfallLayout.ts`, `TableLayout.ts`
  - `packages/react-aria/src/virtualizer/Virtualizer.tsx`, `VirtualizerItem.tsx`, `useVirtualizerItem.ts`, `ScrollView.tsx`, `utils.ts`
  - `packages/react-stately/src/virtualizer/useVirtualizerState.ts` (declarations only, from the API catalogue; not fetched)
  - The API catalogue (`reference/api-catalogue.json`) for `VirtualizerState`, `useVirtualizerState`, `Virtualizer`, `VirtualizerProps`.
  - No pinned file was executed. Every number quoted below was read from the text or worked out by hand.
- **Dependencies:**
  - `drop-zone` (verified, integration commit `2c4d0ca`, which is an ancestor of this branch; contract revision 1 frozen). The renderer consumes the `CollectionDropDelegate` interface (`targetAtPoint`, `reveal`, `targets`, `label`, `initialTarget`) and the registered drag events from `src/internal/dnd.ts`. It does not change `dnd.ts`.
  - Shared foundation, used through public interfaces only: `controller.ts` (`lifetime`, `attr`, `style`, `restoreStyles`, `restoreAttrs`, `part`, `optionalPart`, `owned`, `boundaryOf`, `generateId`), `scope.ts` (`listen`, `frame`, `timeout`, `observe`, `defer`, `child`), `machine.ts` (`defineMachine`, `createOwner`), `resources.ts`, `events.ts`, `state.ts` (`projectExtension`), `sentinel.ts` (`observeSentinel`), `collection.ts` (`CollectionSource`), `collection-model.ts` (consumer only), `list-delegate.ts` (`createListDelegate`, `itemRect`), `navigation.ts` (`directionOf`), `elements/base.ts` (`UiElement`, `register`).
  - Consumers that will use this family: listbox and grid list (virtualised `source` mode, section 11.G), table and tree (later, through section 4).
- **Implementation level:** level 5 (specialist renderer) for `ui-virtualizer`, per shared-rules section 2. The layout objects are pure functions over an entry model and carry no level of their own.
- **Shared capability owned:** `src/internal/virtual.ts` (assignment `allowedPaths`, conventions section 1): the geometry primitives, the `Layout` protocol and the four built-in layouts, shared with table and tree.

## 2. Public anatomy

### 2.1 Markup

The root is the scroll viewport. It carries `data-ui-root` (written by the controller) and contains one required part, the render region. The region is the only element the renderer sizes and fills. Everything inside the region that the renderer did not mount is a structural error (section 8.5).

```html
<ui-virtualizer aria-label="Results">
  <div data-ui-part="render-region" role="listbox" aria-label="Results"></div>
</ui-virtualizer>
```

The `role="listbox"` in this example belongs to a standalone virtualised list written by hand. In a collection family the collection writes its own roles on the region and on the items it renders. The renderer writes no ARIA roles and no labels.

Without the element, the same markup is attached directly:

```html
<div id="results" class="host">
  <div data-ui-part="render-region" role="listbox" aria-label="Results"></div>
</div>
```

```js
import { attachVirtualizer, ListLayout } from '/build/behaviours/virtualizer.js';

const root = document.getElementById('results');
const handle = attachVirtualizer(root, { layout: new ListLayout({ rowSize: 48 }), model, render, update, dispose, viewportHeight: 200 });
```

Where `model`, `render`, `update` and `dispose` are defined in section 2.3. `attachVirtualizer` requires a connected root with exactly one region, and throws `Error` when the root is already attached by the same behaviour (lifecycle rule, shared-rules section 5).

### 2.2 Element and initialisation

`ui-virtualizer` is registered by `/build/elements/virtualizer.js`. Its complete option snapshot is the `options` property. Structured values (layouts, the model, callbacks, `scrollAnchor`, `stickyColumns`, `columnWidths`) are properties in that snapshot and are never attributes (conventions section 4).

```js
import '/build/elements/virtualizer.js';

const el = document.querySelector('ui-virtualizer');
el.options = {
  layout: new ListLayout({ rowSize: 48 }),
  model,
  render,
  update,
  dispose,
};
```

Scalar attributes map to option fields:

| Attribute | Option | Type and allowed values | Default when absent |
| --- | --- | --- | --- |
| `scroll-direction` | `scrollDirection` | enum `horizontal`, `vertical`, `both` | `both` (source default) |
| `viewport-width` | `viewportWidth` | finite non-negative number (px) | absent: width is not written (CI-2) |
| `viewport-height` | `viewportHeight` | finite non-negative number (px) | absent: height is not written (CI-2) |
| `should-observe-item-size` | `shouldObserveItemSize` | boolean (presence) | `false` (source default) |

A malformed numeric attribute parses to `undefined`, which means "absent" for that field. It does not refuse the update (section 9.3, row P-3).

### 2.3 The render adapter (what a host supplies)

The renderer never creates a node by itself. The host's callbacks create, update and remove the elements. The renderer decides which keys are mounted, where each element goes and when it leaves.

- `render(view, recycled)` returns the `HTMLElement` for `view.key`. `recycled` is `null`, or an element previously mounted for a key of the same `type` and the same parent that has since been removed. The host may update `recycled` in place and return it, or return a new element. The returned element is not yet connected. The renderer inserts it and writes `data-ui-key` on it.
- `update(view, element)` is called when a mounted key's entry content has changed identity (`view.entry` is a new object for the same key). The host updates the element in place. The renderer does not replace it.
- `dispose(element, key)` is called exactly once before an element leaves the region, whether it is removed, recycled or detached with the renderer. The host clears any state it attached to that element. The renderer then removes the element (or keeps it in the recycling pool, section 10.4) after restoring its own styles and attributes.
- `renderDropIndicator(target)` (optional) returns the element for the drop indicator of an `ItemDropTarget` (or `null` for none). The renderer positions it from `layout.getDropTargetLayoutInfo(target)`.

A minimal host, written in plain JavaScript:

```js
const labels = new Map(items.map((item) => [item.key, item.label]));
const model = {
  entries: () => items.map((item, index) => ({
    key: item.key,
    textValue: item.label,
    type: 'item',
    parentKey: null,
    level: 0,
    index,
  })),
};
function render(view, recycled) {
  const el = recycled ?? document.createElement('div');
  el.setAttribute('role', 'option');
  el.textContent = labels.get(view.key) ?? '';
  return el;
}
function update(view, element) {
  element.textContent = labels.get(view.key) ?? '';
}
function dispose(element) {
  element.textContent = '';
}
```

The host must look up content by `view.key` (or `view.entry`), never by position. `model.entries()` is called by the renderer on every pass that reads the model, so it must be cheap (it returns a shared array when nothing has changed).

### 2.4 Element structure rules

- The root holds exactly one `render-region`. A missing or duplicate region makes the element `data-ui-ready="false"` and reports the error through `reportError` (base lifecycle rule, shared-rules section 6).
- The region's children are renderer-owned views only. A foreign element inside the region is not positioned and is reported once per attachment (section 8.5). It is never removed.
- Nothing is rendered outside the region. The renderer does not touch the root's children other than the region.
- The renderer writes no `role`, `aria-*`, `id`, `tabindex` or label attribute. Every semantic attribute belongs to the host (CI-3).

## 3. Layout objects and geometry

### 3.1 What a layout does

A layout does not render anything. Given the visible rectangle, it returns `LayoutInfo` objects, one per key that should be mounted there, each with a rectangle in the region's coordinate space (the content coordinates the scroll offset refers to). The renderer then creates, positions or removes the host elements. Layouts also answer point queries (for drop targets and spatial keyboard navigation), accept measured item heights, and report the content size. This is the same split as the source: "layouts produce lightweight `LayoutInfo` objects ... the Virtualizer is then responsible for creating the actual views" (`Layout.ts`, class documentation).

### 3.2 Value units and invariants

- All lengths are CSS pixels as JavaScript numbers. Positions are relative to the region's top-left corner, before the scroll offset is applied (so the visible rectangle is `(scrollLeft, scrollTop, viewportWidth, viewportHeight)` in the same coordinate space).
- `Size` clamps negative arguments to `0` in its constructor (source `Size.ts`). `NaN` is not clamped; `updateItemSize` refuses non-finite sizes (section 10.3).
- `Rect` edges are inclusive for intersection: rectangles that only touch intersect (source `Rect.intersects`). A rectangle with zero width or height never intersects anything, so a zero-height item is not mounted by visibility alone (CI-16).
- `LayoutInfo.rect` is the single source of truth for position and size. The renderer never derives position from the DOM.
- Layouts return `null` for an unknown key from `getLayoutInfo` (SD-12, the source's `WaterfallLayout` returns `undefined`).

### 3.3 Public geometry classes

`Point`, `Rect` and `Size` keep the source's constructor signatures and member names so that consumers read the same API the audit describes:

| Class | Constructor | Fields and members (source names kept) |
| --- | --- | --- |
| `Point` | `(x = 0, y = 0)` | `x`, `y`, `copy()`, `equals(point)`, `isOrigin()` |
| `Size` | `(width = 0, height = 0)` (negative clamped to 0) | `width`, `height`, `area`, `copy()`, `equals(size)` |
| `Rect` | `(x = 0, y = 0, width = 0, height = 0)` | `x`, `y`, `width`, `height`, `maxX`, `maxY`, `area`, `topLeft`, `topRight`, `bottomLeft`, `bottomRight`, `intersects(rect)`, `containsRect(rect)`, `containsPoint(point)`, `getCornerInRect(rect)`, `equals(rect)`, `pointEquals(pointOrRect)`, `sizeEquals(sizeOrRect)`, `union(other)`, `intersection(other)` (all zero when disjoint), `copy()` |

`intersects` in the source has a test-environment branch (`process.env.NODE_ENV === 'test'`), which makes every rectangle intersect. Keel omits it (SD-10): visibility uses real geometry in every environment.

### 3.4 `LayoutInfo`

| Field | Default | Meaning |
| --- | --- | --- |
| `type` (string) | required | Element kind. Matches the entry's `type`. |
| `key` (`string`) | required | Stable key. Matches the entry's key. |
| `parentKey` (`string \| null`) | `null` | Parent view key (CI-4). |
| `content` (unknown) | `null` | Content supplied by the layout rather than the model (grid skeletons, table placeholders). |
| `rect` (`Rect`) | required | Position and size. |
| `estimatedSize` (boolean) | `false` | `true` until the first real measurement. Estimated items are measured as soon as they mount. |
| `isSticky` (boolean) | `false` | Sticks to the viewport while scrolling. Written as `position: sticky`. |
| `opacity` (number) | `1` | Written only when not `1` (section 7.2). |
| `transform` (`string \| null`) | `null` | Written only when not `null`. |
| `zIndex` (number) | `0` | Written only when not `0`. |
| `allowOverflow` (boolean) | `false` | `true` makes overflow visible instead of hidden. |
| `copy()` | | Returns an independent copy with every field above. |

The constructor is `(type, key, rect)`, as in the source. Built-in layouts set `allowOverflow = true` on their items (source `ListLayout.buildChild`, `GridLayout.update`, `WaterfallLayout.update`); this is copied through `copy()`.

### 3.5 The layout protocol

`abstract class Layout` (in `src/internal/virtual.ts`, exported from the behaviour entry) has the source's method names and semantics:

| Member | Required | Semantics |
| --- | --- | --- |
| `virtualizer` (read-only back reference) | | The renderer state the layout reads: `visibleRect`, `size`, `contentSize`, `model` entries, `isPersistedKey(key)`, `keyAtPoint(point)`. Set to `null` when the layout is replaced. |
| `getVisibleLayoutInfos(rect)` | yes | Layout infos that intersect `rect`, plus every persisted, sticky, header and loader info (source rule). |
| `getLayoutInfo(key)` | yes | The info for `key` or `null` (SD-12). Builds the layout on demand if `key` is outside the computed range (source `ListLayout.ensureLayoutInfo`). |
| `getContentSize()` | yes | `Size` of the scrollable content. |
| `update(context)` | no | Pre-computation before reads. The `context` is `{layoutOptions, sizeChanged, widthChanged, heightChanged, offsetChanged, itemSizeChanged, layoutOptionsChanged, contentChanged}`. |
| `shouldInvalidate(newRect, oldRect)` | no | Default: invalidate when the viewport size changes. Return `true` to relayout on every scroll (sticky headers). |
| `shouldInvalidateLayoutOptions(newOptions, oldOptions)` | no | Default: `newOptions !== oldOptions`. Built-in layouts compare fields. |
| `updateItemSize(key, size)` | no | Apply one measured size. Returns `true` only when the stored size changed. |
| `getDropTargetFromPoint(x, y, isValid)` | no | Drop target at a point in the region's space (section 4.4). |
| `getDropTargetLayoutInfo(target)` | no | Indicator rectangle for an item target. |
| `getKeyRightOf(key)`, `getKeyLeftOf(key)`, `getKeyRange(from, to)` | no | Spatial keyboard neighbours and range (waterfall, section 11.D). |
| `scrollAnchorInfo(layoutOptions)` | no | The source's `UNSTABLE_getScrollAnchorInfo` shape, used when the virtualizer option `scrollAnchor` is `null` and the layout offers one (no built-in layout does, SD-13). |

The `Layout` class does not hold the DOM and never writes styles. The renderer applies `LayoutInfo` to elements (section 7.2).

### 3.6 The built-in layouts

Each built-in layout is described in full in its matrix section. Summary of what is ported and what differs:

- **`ListLayout`** (source `layout/ListLayout.ts`). Arranges items in a stack along `orientation` (`vertical` default, or `horizontal`). Supports fixed `rowSize` (source default 48 when nothing is given), `estimatedRowSize`, `headingSize`, `estimatedHeadingSize`, `loaderSize`, `dropIndicatorThickness` (default 2), `gap` (default 0), `padding` (default 0). It builds the collection lazily (`requestedRect`, `validRect`, persisted-key ensure), follows the source's cache rules (`isValid`), and returns drop targets with the source's 10 px rule. Deprecated `rowHeight`, `estimatedRowHeight`, `headingHeight`, `estimatedHeadingHeight` and `loaderHeight` are **not adopted** (SD-11): the source keeps them only for subclassing.
- **`GridLayout`** (source `layout/GridLayout.ts`). Computes columns from `minItemSize`, `minSpace`, `maxColumns`, `maxItemSize`, `maxHorizontalSpace`, `preserveAspectRatio`, `loaderHeight` and `direction`. Builds all items on each update (no lazy build; source behaviour). Drop targets use the source's 5 px rule.
- **`WaterfallLayout`** (source `layout/WaterfallLayout.ts`). Masonry: each item goes into the shortest column, preserving the previous column when the column count is unchanged. Supports `minItemSize`, `maxItemSize`, `minSpace`, `maxHorizontalSpace`, `maxColumns`, `dropIndicatorThickness`, `loaderHeight`. Drop targets are `on` only. Spatial navigation methods are kept.
- **`TableLayout`** (source `layout/TableLayout.ts`, a `ListLayout` subclass). Header rows (`tableheader`, `headerrow`, `column`) and body row groups (`tablebody`, `tablefooter`) with rows and cells. Column widths come from `columnWidths` (a `Map<key, number>`, structured, options only). Sticky columns come from `stickyColumns` (a `Set<key>`, Keel's replacement for the source's protected `isStickyColumn` method). Persisted rows and their ancestors stay mounted.

### 3.7 Direction

Direction is resolved once per pass as `directionOf(root)` (computed `direction`, `navigation.ts`). The layout's `direction` option (grid) is set to the resolved value when the host did not supply one (CI-11). RTL positioning uses `right` in place of `left` (section 7.2). The offset convention is the spec's negative `scrollLeft` (section 10.1).

## 4. Adapter interface for collection families

This section is the interface table, table and tree will call. It is frozen with this contract so that those families can be built against it without a change to the renderer. Consumers import only what is listed here.

### 4.1 The model: `VirtualEntry` and `VirtualModel`

```ts
// src/internal/virtual.ts
import type { CollectionSourceEntry } from './collection';

export interface VirtualEntry extends CollectionSourceEntry {  // key, textValue, disabled?, section?
  readonly type: string;          // open vocabulary; see the list below
  readonly parentKey: string | null;
  readonly level: number;         // 0 at the root
  readonly index: number;         // position among siblings, from 0
  readonly isLoading?: boolean;   // loader entries only
  readonly colIndex?: number;     // cell entries: first column index
  readonly colSpan?: number;      // cell entries: columns spanned (default 1)
  readonly content?: unknown;     // host data, passed back as view.content
}

export interface VirtualModel {
  /** Every entry, mounted or not, in collection order. Keys are unique and non-empty. */
  entries(): readonly VirtualEntry[];
}
```

Entry types understood by the built-in layouts: `item`, `section`, `header`, `separator`, `submenutrigger`, `loader`, `skeleton`, `placeholder`, `tableheader`, `headerrow`, `column`, `tablebody`, `tablefooter`, `row`, `rowgroup`, `cell`. Collection families may use other types only with a custom layout (section 11.F). The renderer's own types are `dropIndicator`, and `root` for the root drop target. Keys must be strings, unique within a snapshot, and stable across snapshots for the same item. Keys are the collection's `data-ui-key` values, so the same key means the same item in listbox, grid list and the virtualiser.

Entry identity matters: an entry object that is the same object across snapshots is treated as unchanged content (its cached measurement is kept). A host that builds new entry objects for every call causes re-measurement on every pass. The renderer does not compare entry fields; it compares object identity (source `node !== previousLayoutNode.node`).

Compatibility with listbox and grid list: `CollectionSource` (`collection.ts`) declares `entries(): readonly CollectionSourceEntry[]` and `reveal(key)`. A `VirtualEntry` is assignable to `CollectionSourceEntry`, so a listbox `source` and the virtualiser model can be the same object. Listbox reads only the four `CollectionSourceEntry` fields.

### 4.2 Adapter callbacks

| Callback | Called when | Arguments | Returns | Notes |
| --- | --- | --- | --- | --- |
| `render(view, recycled)` | A key becomes mounted and no element for it exists | `view = {key, type, entry, content, layoutInfo, parentKey, level, index}`; `recycled` is an element from the pool or `null` | `HTMLElement` not yet connected | The renderer writes `data-ui-key` and geometry after the call. The host must not change `data-ui-key`. |
| `update(view, element)` | A mounted key's `entry` object changed identity (same key, new object) | as above, `element` is the mounted element | `void` | The host updates in place. The renderer does not re-create the element. |
| `dispose(element, key)` | A mounted element is about to leave the region (removed, recycled, or the attachment is destroyed) | `element` (still connected on the first call), `key` | `void` | Called exactly once per element. Child views are disposed before their parent. |
| `renderDropIndicator(target)` | The drop target changes and `getDropTargetLayoutInfo` exists | `target: ItemDropTarget` | `HTMLElement \| null` | `null` mounts nothing. Only the current target gets an indicator. |

Callback exceptions are reported with `reportError` after the renderer's own state is restored, so a throwing host cannot leave the attachment half-reconciled. A `render` that returns something other than an element is a host error: that key is not mounted and the error is reported (section 9.3, row P-6).

### 4.3 Nested views

A view with a `parentKey` is mounted inside its parent view's element, in the parent's `[data-ui-part="virtual-children"]` container if the parent element has one, and directly in the parent element otherwise. Child positions are relative to the parent's rectangle, as in the source (`layoutInfoToStyle(layoutInfo, dir, parent)`): `top` and `left` (or `right`) are the child's rectangle minus the parent's rectangle (section 7.2). A child is never mounted while its parent is not mounted. Retaining a child retains its ancestors (section 11.A, the VIRTUALIZER-004 ancestors case).

The table family uses nested views for cells, and tree may use it for children. Nesting is never implicit: a host that does not supply `virtual-children` still gets correct positions, but its child elements are siblings of the parent's content.

### 4.4 Handle commands and collection queries

Both the direct handle and the element proxy these methods. The element proxies them through `this.handle`, as base.ts requires.

| Method | Returns | Purpose | Notes |
| --- | --- | --- | --- |
| `update(options)` | `void` | Replace the complete option snapshot. | Refused updates throw and keep the previous snapshot (base rule, D-038). |
| `refresh()` | `void` | Re-read `model.entries()` and reconcile. | Keeps measured sizes of unchanged entry objects. |
| `reveal(key)` | `HTMLElement \| null` | Mount `key` if needed, scroll the nearest offset that brings its rectangle inside the viewport, and return its element. | Synchronous. `null` when the key is not an entry or its layout info is `null`. Section 10.5. |
| `retain(keys)` | `void` | Replace the retained set: keys that stay mounted (and their ancestors) even outside the visible range. | The focus policy (VIRTUALIZER-004). The set is a command, not an options field, so changing focus does not rebuild the snapshot (section 5.1, `persistedKeys`). |
| `elementFor(key)` | `HTMLElement \| null` | The mounted element for `key`. | Never creates a node. |
| `mountedKeys()` | `string[]` | Mounted keys in layout order. | Read-only. |
| `layoutInfo(key)` | `LayoutInfo \| null` | A copy of the layout info for `key`, mounted or not. | Read-only; the copy can be mutated safely. |
| `rectOf(key)` | `Rect \| null` | The rectangle of `key` in region coordinates, for any key (mounted or not). | Feeds `createListDelegate` (section 4.6): this is what makes PageUp and PageDown extents work for unmounted rows. |
| `visibleRect()` | `Rect` | The viewport's current visible rectangle (scroll offset and client size). | Region coordinates. |
| `contentSize()` | `Size` | The current content size. | |
| `keyAtPoint(clientX, clientY)` | `string \| null` | The key whose layout rectangle contains the viewport-relative point. | Uses layout, not the DOM, so an unmounted key can be returned. |
| `dropTargetAtPoint(clientX, clientY, isValid)` | `DropTarget \| null` | The drop target at a viewport point (section 4.6). | Implements `CollectionDropDelegate.targetAtPoint`. |
| `scrollBy(dx, dy)` | `void` | Scroll the root by a clamped offset. | Used by the drag session for edge scrolling (CI-12). |
| `destroy()` | `void` | Detach. Idempotent. | Section 8.1. |

### 4.5 Events

| Event | Cancelable | Detail | When | Status |
| --- | --- | --- | --- | --- |
| `ui-load-more` | no | `{reason}`, `reason` is `end` or `start` | A loader entry's sentinel becomes visible and no request is pending (section 8.3) | Registered. Reason values `end` and `start` are new (CI-9). |
| `ui-layout-change` | no | `{contentSize, settled}` | After each pass that changes the content size or the visible geometry, and once when measurement settles | **PROPOSAL, CI-9.** Needed by tests and hosts to await a settled layout. |

No other events are dispatched. `ui-view-change` is not used: the view is rendered by the host's callbacks, not by a descriptor the host acknowledges.

### 4.6 Drop-target geometry for `dnd.ts`

`dropTargetAtPoint(clientX, clientY, isValid)` converts the viewport point to the layout's space and asks the layout:

1. `x = clientX - rootRect.left - root.clientLeft`, `y = clientY - rootRect.top - root.clientTop` (the point relative to the padding box of the root, before the scroll offset). The layout adds `visibleRect().x` and `visibleRect().y` itself (source `ListLayout.getDropTargetFromPoint`).
2. `layout.getDropTargetFromPoint(x, y, isValid)` returns an `ItemDropTarget` (`dropPosition` `before`, `after` or `on`), a `RootDropTarget` (`{type: 'root'}`), or `null` when the layout cannot resolve a point. `isValid` is the collection's check, as in `dnd.ts`.
3. `null` from the layout is reported to the collection as "not targeted" (the drop-zone rule: no resolved target means not targeted, drop-zone section 7.8).

The target's indicator is positioned from `getDropTargetLayoutInfo(target)`. The same key keeps the same identity after recycling, because the target is a key, not an element (VIRTUALIZER-011).

### 4.7 Stable identity and recycling

- A mounted element is identified by its key while mounted. Recycling never gives an element a new key without first calling `dispose` for the old one, and the renderer writes the new `data-ui-key` only after `render` or `update` has returned.
- Retention, not the mount list, decides what keeps identity. A key that is retained or focused is never recycled while retained. The collection is responsible for calling `retain` with the focused key and its active descendant (grid-list section 6.13 describes the same rule for `source`).
- Nothing about selection, focus, expansion or drop position is inferred from which elements are mounted.

### 4.8 Compatibility with the listbox and grid-list `source`

Listbox (`ListBoxCollectionSource`) and grid list (`source`) both call `entries()` and `reveal(key)`, and both need `refresh()` after their entries or mounted set change. The virtualiser satisfies that interface as follows:

- `entries()` is the model's `entries()`.
- `reveal(key)` is the handle's `reveal(key)`, which returns the mounted element or `null`.
- Listbox calls `refresh()` on its own collection; the virtualiser's `refresh()` is called by the host, which owns both objects (section 11.G).
- Listbox sets `aria-posinset` and `aria-setsize` from `entries()`; the renderer does not write them.

## 5. API mapping

Every source member that affects behaviour, state, layout or the renderer has one row. Members are grouped by source symbol. Appearance and React-only members are listed in section 5.9 with the reason. Defaults marked `source` are read from the pinned declarations (section 1). Requirement IDs are from the brief (001 to 016) or from section 11 (101 and up).

Columns: source member, Keel surface, type and allowed values, default, initial/update/reset semantics, owner and reflection, requirement IDs.

### 5.1 `Virtualizer` (react-aria-components) and `VirtualizerProps`

| Source member | Keel surface | Type and allowed values | Default | Semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `children` (ReactNode, the virtualised collection) | `model` (`VirtualModel`) and the adapter callbacks (section 4.2) | object with `entries()`, plus four callbacks | required | Replaced by `update`. Changing identity triggers a relayout. | Host owns entries. Renderer owns mounting. | 001, 005 |
| `layout` (`LayoutClass<O> \| ILayout<O>`) | `layout` option | `Layout` instance, or a `Layout` subclass constructor that the renderer instantiates once per attachment | `undefined`: required | A change replaces the layout (generation advances, old measurements dropped). The previous layout's `virtualizer` is set to `null`. | Renderer owns. The layout instance itself is not mutated by the host. | 101, 106 |
| `layoutOptions` (`O`) | `layoutOptions` option | object, layout-specific fields | `{}` | Complete snapshot replacement. Fields a layout's `shouldInvalidateLayoutOptions` declares significant cause relayout. | Host owns the object. The renderer copies the `direction` default (CI-11) into its own copy. | 102 to 105 |
| `shouldObserveItemSize` | `shouldObserveItemSize` option (attribute `should-observe-item-size`) | boolean | `false` (source `undefined`, read as `false`) | `true` observes direct children of each mounted element with one `ResizeObserver` per attachment (section 10.3). | Renderer owns the observer. | 002 |
| `scrollDirection` (`ScrollView`, react-aria) | `scrollDirection` option (attribute `scroll-direction`) | `'horizontal' \| 'vertical' \| 'both'` | `'both'` (source `scrollDirection = 'both'`) | Chooses `overflow-x` and `overflow-y` longhands (section 7.1). | Renderer owns root overflow longhands. | 006, 112 |
| `isLoading` | no option. The loader entry's `isLoading` field (`VirtualEntry`) | boolean on loader entries | `false` | The loader's height uses `loaderSize`/`loaderHeight` only when `isLoading` is `true` (source `buildLoader`). The sentinel is armed when the loader is visible (section 8.3). | Host owns the flag. | 009 |
| `onLoadMore` | `ui-load-more` event (section 4.5) | `{reason}` | none | Emitted once per request while pending (section 8.3). | Renderer dispatches; host reacts. | 009 |
| `persistedKeys` (`Set<Key> \| null`) | `retain(keys)` command (section 4.4) | `Iterable<string>` | empty | Replaces the retained set. Ancestors of a retained key are retained too (source `isPersistedKey`). | Collection owns the policy; renderer owns mounting. | 004 |
| `renderWrapper` (`RenderWrapper`) | `attachVirtualizer` `render` callback and section 4.3 (`virtual-children`) | function | none | The source's render-prop wrapper is replaced by the host's element and nested children container (CI-3, CI-4). | Host owns wrappers. Renderer owns mounting. | 001, 004 |
| `onScroll` (`(e: Event) => void`) | native `scroll` event on the root (not a Keel event) | DOM event | none | Hosts listen on the root. The renderer's own listener is separate. | Native. | 012 |

### 5.2 `VirtualizerProps` (react-stately) and `VirtualizerState`

The stately hook is the React form of the same engine. `VirtualizerState` is the object a React adapter reads. Keel exposes the same information through handle commands, so no field is lost.

| Source member | Keel surface | Type | Default | Semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `VirtualizerProps.collection` | `model` (section 5.1) | | | | | 001 |
| `VirtualizerProps.renderView` | `render` / `update` / `dispose` | | | | | 001 |
| `VirtualizerProps.persistedKeys` | `retain(keys)` | | | | | 004 |
| `VirtualizerProps.layoutOptions` | `layoutOptions` | | | | | 102 to 105 |
| `VirtualizerProps.onVisibleRectChange(rect)` | `visibleRect()` readout (section 4.4) and the native scroll event | `Rect` | | No push callback. Hosts read the rectangle. | Renderer | 012 |
| `VirtualizerProps.allowsWindowScrolling` | not supported (SD-3, CI-10) | | `false` | | | 012 (row U-1) |
| `VirtualizerState.visibleViews` | `mountedKeys()` and `elementFor(key)` | | | Read-only. | Renderer | 001 |
| `VirtualizerState.setVisibleRect(rect)` | internal (native scroll) | | | Not public. | Renderer | 012 |
| `VirtualizerState.size`, `setSize(size)` | internal, from the viewport's client size (section 10.1) | `Size` | | Not public. | Renderer | 006 |
| `VirtualizerState.contentSize` | `contentSize()` and the region's width and height (section 7.1) | `Size` | | Read-only. | Renderer | 001, 006 |
| `VirtualizerState.virtualizer` | not exposed | | | Internal back reference. | | |
| `VirtualizerState.isScrolling` | not exposed. Internal state of section 8.2 | boolean | | | | 116 |
| `VirtualizerState.startScrolling()`, `endScrolling()` | internal events of section 8.2 | | | | | 116 |

### 5.3 The `Virtualizer` class (react-stately)

| Source member | Keel surface | Notes | Requirements |
| --- | --- | --- | --- |
| `delegate` (`VirtualizerDelegate`: `setVisibleRect`, `renderView`, `invalidate`) | adapter callbacks (section 4.2) and internal scrolling | Replaced by the callbacks. `setVisibleRect` is the renderer's own scroll writer. | 001, 012 |
| `collection` (readonly) | `model` | | 001 |
| `layout` (readonly) | `layout` option | | 101 |
| `contentSize` (readonly `Size`) | `contentSize()` | | 001 |
| `visibleRect` (readonly `Rect`) | `visibleRect()` | | 012 |
| `size` (readonly `Size`) | viewport client size (internal) | | 006 |
| `persistedKeys` (readonly `Set`) | `retain` (section 4.4) | | 004 |
| `isPersistedKey(key)` | internal, used by layouts | | 004 |
| `keyAtPoint(point)` | `keyAtPoint(clientX, clientY)` | Point is converted from viewport coordinates (section 4.6). | 011 |
| `getVisibleLayoutInfos()` | internal | Test-environment branch omitted (SD-10). | 101 |
| `render(opts)` | internal reconciliation pass (section 10) | | 001 to 010 |
| `getVisibleView(key)` | `elementFor(key)` | | 001 |
| `invalidate(context)` | `refresh()` | | 002, 010 |
| `updateItemSize(key, size)` | internal measurement write (section 10.3) | Non-finite sizes are refused. | 002 |
| `isScrolling` (protected behaviour) | internal state (section 8.2) | | 116 |

### 5.4 `Layout`, `LayoutInfo`, `Point`, `Rect`, `Size`

| Source member | Keel surface | Notes | Requirements |
| --- | --- | --- | --- |
| `Layout.virtualizer` | `virtualizer` back reference (section 3.5) | Read-only from the layout's side. | 101 |
| `Layout.getVisibleLayoutInfos`, `getLayoutInfo`, `getContentSize` | section 3.5 (required) | | 101 |
| `Layout.shouldInvalidate`, `shouldInvalidateLayoutOptions`, `update`, `updateItemSize`, `getDropTargetLayoutInfo` | section 3.5 | | 101, 106 |
| `Layout.getItemRect(key)` (private, `@private`) | `rectOf(key)` on the handle | Kept on the handle; the layout's own method delegates. | 011 |
| `Layout.getVisibleRect()` (private) | `visibleRect()` on the handle | | 012 |
| `LayoutInfo` fields and `copy()` | section 3.4 | Defaults identical to the source. | 101 |
| `Point`, `Rect`, `Size` (members) | section 3.3 | Names kept. `isOrigin`, `getCornerInRect` kept. | 101 |

### 5.5 `ListLayout` and `ListLayoutOptions`

| Source member | Keel option or method | Type and allowed values | Default | Semantics | Requirements |
| --- | --- | --- | --- | --- | --- |
| `orientation` | `orientation` | `'vertical' \| 'horizontal'` | `'vertical'` | Changing it invalidates everything. Reflected as `data-ui-orientation` on the root (section 9.1). | 102, 006 |
| `rowSize` | `rowSize` | finite number `>= 0` (px) | `48` (source default; applied when omitted) | Fixed size of an item along the orientation. Also the estimate when `estimatedRowSize` is absent. | 102 |
| `estimatedRowSize` | `estimatedRowSize` | finite number `>= 0` | absent: falls back to `rowSize`, then `48` | Initial size of an item not yet measured (`estimatedSize: true`). | 002, 102 |
| `headingSize` | `headingSize` | finite number `>= 0` | `48` | Fixed section header size. | 102 |
| `estimatedHeadingSize` | `estimatedHeadingSize` | finite number `>= 0` | absent: falls back to `headingSize`, then `48` | Initial size of an unmeasured header. | 002, 102 |
| `loaderSize` | `loaderSize` | finite number `>= 0` | `48` | Height of a loader while `isLoading` is `true`. | 009, 102 |
| `dropIndicatorThickness` | `dropIndicatorThickness` | finite number `> 0` | `2` | Thickness of the indicator (source uses `\|\| 2`, so `0` becomes `2`; Keel refuses `0` instead, section 9.3 row P-4). | 011 |
| `gap` | `gap` | finite number `>= 0` | `0` | Space between consecutive items. | 102 |
| `padding` | `padding` | finite number `>= 0` | `0` | Inset around the list on all sides. | 102 |
| `getLayoutInfo`, `getVisibleLayoutInfos`, `getContentSize`, `update`, `updateItemSize` | section 3.5 | | | | 101, 102 |
| `getDropTargetFromPoint(x, y, isValid)` | section 3.5 and 4.6 | DropTarget or null | | Source's 10 px rule for `on`. Returns `root` when the collection is empty. | 011 |
| `getDropTargetLayoutInfo(target)` | section 3.5 | LayoutInfo | | Before and after thickness rule, and the after-descendant rule (source). | 011 |
| Deprecated `rowHeight`, `estimatedRowHeight`, `headingHeight`, `estimatedHeadingHeight`, `loaderHeight` | not adopted (SD-11) | | | Ignored (section 9.3 row P-7). | 102 |

### 5.6 `GridLayout` and `GridLayoutOptions`

| Source member | Keel option | Type and allowed values | Default (source declaration) | Semantics | Requirements |
| --- | --- | --- | --- | --- | --- |
| `minItemSize` | `minItemSize` | `Size` | `200 x 200` | Smallest item; also sets column count with `minSpace`. | 103 |
| `maxItemSize` | `maxItemSize` | `Size` | `Infinity` | Largest item. Width is also capped at the viewport width. | 103 |
| `preserveAspectRatio` | `preserveAspectRatio` | boolean | `false` | Equal row heights when `true`. | 103 |
| `minSpace` | `minSpace` | `Size` | `18 x 18` | Minimum gap, both axes. | 103 |
| `maxHorizontalSpace` | `maxHorizontalSpace` | finite number or `Infinity` | `Infinity` | Largest horizontal gap (never below `minSpace.width`, source `Math.max`). | 103 |
| `maxColumns` | `maxColumns` | number `>= 1` or `Infinity` | `Infinity` | Column cap. | 103 |
| `dropIndicatorThickness` | `dropIndicatorThickness` | number `> 0` | `2` | As ListLayout. | 011, 103 |
| `loaderHeight` | `loaderHeight` | number `>= 0` | `48` | Loader height while `isLoading`. Set to `0` when the collection has skeletons or the loader is not loading (source). | 009, 103 |
| `direction` | `direction` | `'ltr' \| 'rtl'` | `'ltr'` (overridden by the root's direction when omitted, CI-11) | Mirrors columns and drop targets. | 006, 103 |
| `GridLayout` protected `gap`, `dropIndicatorThickness`, `numColumns`, `direction` | internal | | | | |
| `getDropTargetFromPoint` | section 3.5 (`numColumns === 1` path included). 5 px rule. | | | | 011, 103 |

### 5.7 `WaterfallLayout` and `WaterfallLayoutOptions`

| Source member | Keel option | Type and allowed values | Default | Semantics | Requirements |
| --- | --- | --- | --- | --- | --- |
| `minItemSize`, `maxItemSize`, `minSpace`, `maxHorizontalSpace`, `maxColumns`, `dropIndicatorThickness`, `loaderHeight` | same names | as GridLayout | as GridLayout (source `WaterfallLayoutOptions`) | Masonry placement uses the same column arithmetic. | 104 |
| `getKeyRightOf(key)`, `getKeyLeftOf(key)`, `getKeyRange(from, to)` | section 3.5 (spatial navigation) | `Key \| null`, `Key[]` | | Used by the collection's keyboard handling for two-dimensional moves (section 11.D). | 104 |
| `getDropTargetFromPoint(x, y)` | `on` only (source) | | | The source's waterfall has no reordering. | 011, 104 |
| `getLayoutInfo(key)` | returns `null`, not `undefined` (SD-12) | | | | 101, 104 |
| `numColumns`, `dropIndicatorThickness` (protected) | internal | | | | |

### 5.8 `TableLayout` and `TableLayoutProps`

| Source member | Keel option | Type and allowed values | Default | Semantics | Requirements |
| --- | --- | --- | --- | --- | --- |
| `TableLayoutProps` (extends `ListLayoutOptions` without `orientation`, `rowSize`, `estimatedRowSize`, `headingSize`, `estimatedHeadingSize`, `loaderSize`) | `gap`, `padding`, `dropIndicatorThickness`, `columnWidths`, `stickyColumns`, and the row and heading size options below | | | Table row and heading sizes use the source's `rowHeight` and `headingHeight` names in `TableLayoutProps`. | 105 |
| `rowHeight`, `estimatedRowHeight`, `headingHeight`, `estimatedHeadingHeight`, `loaderHeight` (table props) | `rowSize`, `estimatedRowSize`, `headingSize`, `estimatedHeadingSize`, `loaderSize` | as ListLayout | `48` for rows and headings | The deprecated table names are not adopted (SD-11), so table uses the same names as the list. | 105 |
| `columnWidths` (`Map<Key, number>`) | `columnWidths` option | `Map`, values finite `>= 0` | absent: widths computed from the collection's columns by the table family | Structured (options only). A changed map invalidates the layout. | 105 |
| `isStickyColumn(node)` (protected, overridden by subclasses) | `stickyColumns` option | `ReadonlySet<string>` of column keys | empty | Structured (options only). Sticky cells get `isSticky` and `zIndex` `2`. | 105 |
| `buildTableHeader`, `buildRowGroup`, `buildRow`, `buildCell` (protected) | not exposed; the host supplies entries of these types | | | | 105 |
| `getDropTargetFromPoint` | `row` targets only (source `candidate.type !== 'row'`) | | | | 011, 105 |

### 5.9 Appearance and React-only members (not mapped to behaviour)

| Source member | Disposition | Reason |
| --- | --- | --- |
| `VirtualizerItem` `className`, `style` props | appearance deferred | Host classes and styles. The renderer writes functional geometry only (section 7.2). |
| `ScrollView` `innerStyle` | appearance deferred | The source's inner style is used for padding reset and the content size, which the renderer writes itself. |
| `layoutInfoToStyle` (exported helper) | internal | Replaced by the renderer's longhand writer. The exact property list is in section 7.2. |
| `useVirtualizerItem` (hook, `ref`, `IVirtualizer`) | framework-integration | The renderer measures each element itself. |
| `ScrollView` `role="presentation"`, `VirtualizerItem` `role="presentation"` | host-owned (SD-16) | The host decides roles. The renderer adds no wrapper and no role. |
| `useVirtualizerState` (hook) | framework-integration | Keel has no hooks. The state is the handle (section 4.4). |
| `RenderWrapper` type, `LayoutOptionsDelegate` (`useLayoutOptions`) | framework-integration | A React context hook. The host supplies `layoutOptions` directly. The table family's column-resize state is a host option (`columnWidths`). |
| `TableColumnResizeStateContext` | framework-integration | The column-resize owner is the table family (`ui-column-resize`). |
| `renderDropIndicatorWrapper` | renderer owned (section 4.2) | Positioning is virtualiser geometry. The indicator's appearance is host content (G-7, appearance deferred). |

### 5.10 Source-to-Keel gaps the matrix cannot close

- The slice does not contain the stately `Virtualizer` class, `VirtualizerState`, `useVirtualizerState`, `ReusableView`, `ScrollAnchor`, `OverscanManager`, `utils` (`isSetEqual`), nor the react-aria `ScrollView`, `VirtualizerItem`, `useVirtualizerItem` (CI-14). Their behaviour is mapped above from the pinned source text read in full. The orchestrator may regenerate the slice; this table does not depend on it.
- `ScrollAnchor.ts` and `ScrollAnchorInfo` are internal to the pinned source. Keel's `scrollAnchor` option is the source's protocol shape (CI-7). The audit's `anchorTo` and `scrollEndThreshold` do not appear in the pinned code.

## 6. Value channels and form contract

The virtualiser has no value and participates in no form. It submits no data, has no `name`, and no `FormData` entry. Its structured inputs (`model`, `layout`, `layoutOptions`, callbacks, `scrollAnchor`, `columnWidths`, `stickyColumns`) are options. Its only scalar inputs are the four attributes in section 2.2.

Scroll offset is the only uncontrolled value. It is native state of the root (`scrollTop`, `scrollLeft`), owned by the browser. Its reset rule is section 8.4 (CI-15).

Selection, focus, expansion, sort and drop position are owned by the collection family. They are never values of this family.

## 7. DOM ownership and semantics

### 7.1 Root, region and host-owned fields

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root `ui-virtualizer` (or the attached host element) | `id`, `class`, `aria-*`, `role`, `hidden`, light-DOM children other than the region | `data-ui-root` (`lifetime`), `data-ui-ready` (base), `data-ui-orientation` (section 9.1), `overflow-x`, `overflow-y`, `padding-top`, `padding-right`, `padding-bottom`, `padding-left`, and when set: `width`, `height` | scroll offset (`scrollTop`, `scrollLeft`), client size (`clientWidth`, `clientHeight`) | `lifetime` restores each written style and attribute only if its current value is still the last value the controller wrote (shared-rules section 5). Padding longhands are restored to their original value and priority. |
| Region `[data-ui-part="render-region"]` | `id`, `role`, `aria-*`, `class`, and nothing else inside it | `position: relative`, `width`, `height` (section 7.2) | none | Same restore rule. |
| Mounted view element (host-created) | everything the host wrote: children, `role`, `aria-*`, text, classes | `data-ui-key`, and the geometry longhands of section 7.2 | none | On unmount the renderer restores its styles and attributes (`restoreStyles`, `restoreAttrs`) after `dispose`, then removes or pools the element. On destroy the same happens for every mounted element. |
| Drop indicator element (host-created) | host content | the same geometry longhands | none | As a view element. |
| Child container `[data-ui-part="virtual-children"]` | host children | none | none | Never written by the renderer. |

The region must contain no child that the renderer did not mount (section 8.5). The renderer never writes `role`, `aria-*`, `id`, `tabindex`, `hidden` or `disabled`.

### 7.2 Owned functional geometry (exact style ownership)

These are the only inline style properties the renderer writes. Each is listed in the harness `styleOwnership` allowlist (browser-tests.md, reference harness). No colour, font, border, background, decorative transform or animation is written. Every write goes through `life.style` with a longhand property (decision D-016). `inset`, `overflow` and `padding` shorthands are never written.

| Element | Property | Written when | Value | Restored by |
| --- | --- | --- | --- | --- |
| Root | `overflow-x` | Attachment, and on each `scrollDirection` change | `hidden` (`vertical` or `both` without horizontal overflow), `auto` (`horizontal` or `both`) | Destroy (conditional) |
| Root | `overflow-y` | Attachment, and on each `scrollDirection` change | `auto` (`vertical` or `both`), `hidden` (`horizontal`) | Destroy (conditional) |
| Root | `padding-top`, `padding-right`, `padding-bottom`, `padding-left` | Attachment | `0` (so the scroll origin is the border edge; source `padding: 0` in `ScrollView`) | Destroy, with original value and priority |
| Root | `width` | Only when `viewportWidth` is a number | px value (`viewportWidth`) | Destroy (conditional) |
| Root | `height` | Only when `viewportHeight` is a number | px value (`viewportHeight`) | Destroy (conditional) |
| Region | `position` | Attachment | `relative` (containing block for positioned views) | Destroy (conditional) |
| Region | `width` | Each pass, when the content width is finite | px value (content width) | Destroy (conditional); removed when not finite |
| Region | `height` | Each pass, when the content height is finite | px value (content height) | Destroy (conditional); removed when not finite |
| View (and drop indicator) | `position` | Each positioned view | `absolute`, or `sticky` for `isSticky` | Unmount (`restoreStyles`) |
| View | `display` | Only when `isSticky` | `inline-block` (source: sticky elements must not push others onto following rows) | Unmount |
| View | `top` | Each view | px value (rect `y`, relative to the parent view or the region) | Unmount |
| View | `left` | Each view in LTR | px value (rect `x`, relative to the parent or region) | Unmount |
| View | `right` | Each view in RTL, instead of `left` | px value (rect `x`, relative to the parent or region, measured from the right edge) | Unmount |
| View | `width` | Each view | px value (rect width) | Unmount |
| View | `height` | Each view | px value (rect height; during measurement the value is transiently cleared, section 10.3) | Unmount |
| View | `overflow-x`, `overflow-y` | Each view | `visible` when `allowOverflow`, else `hidden` | Unmount |
| View | `z-index` | Only when `zIndex` is not `0` | integer | Unmount |
| View | `opacity` | Only when `opacity` is not `1` | number | Unmount |
| View | `transform` | Only when `transform` is not `null` | the layout's string, copied verbatim | Unmount |
| View | `contain` | Each view (source `contain: size layout style`) | `size layout style` | Unmount |

Rules that follow from the table:

- A value of `NaN`, `Infinity` or any non-finite number is never written. The property is removed instead (source `layoutInfoToStyle` removes non-finite values). Section 9.3 row P-8.
- Only one of `left` and `right` is written for a view. Switching direction removes the other (`removeProperty`).
- `opacity`, `transform` and `z-index` are written only when they differ from their defaults, so a view with default values carries none of them.
- The renderer never writes a style on an element it did not mount, and never writes a property not in this table.

Attribute ownership: `data-ui-key` (each mounted view, written after `render` or `update` returns; removed on unmount), `data-ui-root` and `data-ui-ready` (base), `data-ui-orientation` (root, section 9.1).

The transient measurement write in section 10.3 (clearing and restoring `height` on a view to measure its intrinsic height) is not an ownership change. It happens between two reads, is restored before returning to the caller, and is not counted in the ledger. It is listed here so that the harness allowlist is complete.

### 7.3 Focus, keyboard and pointer

The renderer manages no focus and handles no keyboard or pointer input. It does not call `focus()` (the collection family owns focus). `reveal(key)` scrolls, so it may move the visible range, but it never focuses. Focus remains on the element the collection focused; a retained key keeps that element mounted (section 11.A, the VIRTUALIZER-004 cases).

The renderer adds no pointer handler. Scroll input is the native scroll of the root. `pointer-events` is not changed (SD-17).

### 7.4 Accessibility

- The renderer adds no semantics. A standalone region with no host role is an unnamed generic container, as the host wrote it.
- Assistive-technology order follows the DOM. Mounted elements are reordered to layout order only while the root is not scrolling (section 8.2), so the order of focusable items is correct once scrolling settles, and during scrolling the previous order is kept.
- A collection family provides `aria-rowcount`, `aria-setsize`, `aria-posinset` or `aria-rowindex` (listbox P-9, grid-list 6.13). The renderer does not write them.
- Physical and screen-reader behaviour of virtualised lists is not covered by Playwright (G-5 in grid-list). It is a named manual gap (section 11.K).

## 8. State machines

The renderer is built from four flat owners. Each is a small `defineMachine` table run by `createOwner` (shared-rules section 4, `machine.ts`). Independent lifecycles are separate owners that talk through explicit events. No owner has nested states.

| Owner | States | Purpose |
| --- | --- | --- |
| M1 `renderer` (section 8.1) | `detached`, `ready`, `measuring` | Attachment, reconciliation passes, measurement, reveal, retention, model and layout replacement. |
| M2 `scrolling` (section 8.2) | `idle`, `scrolling` | Scroll-end detection, which gates DOM reordering. |
| M3 `loader` (section 8.3), one per loader entry | `armed`, `requested` | Single pending `ui-load-more` per loader. |
| M4 element lifecycle (section 8.4) | `detached`, `waiting`, `attaching`, `ready`, `failed` | The existing `UiElement` owner (`elements/base.ts`). Unchanged; this section lists only the family's own rows. |

### 8.1 M1 `renderer`

Context: `options` (accepted complete snapshot), `generation` (integer, advanced when the model identity, the layout, its options or the size changes), `visibleRect` (last read), `size` (last client size), `retained` (set), `mounted` (ordered map key to view record), `pool` (per parent and type), `pending` (number of measurement items awaiting a pass), `passes` (count in the current frame), `anchorTracker` (section 10.2), `notified` (last `ui-layout-change` detail), `lastGood` (last accepted options, for refused updates).

Events: `ATTACH`, `DETACH`, `OPTIONS {value}`, `MODEL`, `REFRESH`, `VIEWPORT {width, height}` (from the viewport `ResizeObserver`, delivered in a frame), `SCROLL {x, y}`, `MEASURED {key, size, generation}`, `FRAME`, `REVEAL {key}`, `RETAIN {keys}`, `STRUCTURE {foreign}`.

| State | Event | Guard | Next state | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `detached` | `ATTACH` | Base attach precondition holds (root connected, one region) | `ready`, or `measuring` if the synchronous pass leaves pending measurements | `generation = 1`, options accepted, `visibleRect` from the root | Apply root and region functional style (7.2); observe the root `ResizeObserver` and root `scroll`; run the synchronous pass (section 10.1); dispatch `ui-layout-change` | accepted |
| `detached` | any other | | `detached` | none | none | ignored (not attached) |
| `detached` | `REVEAL` | | `detached` | none | none; returns `null` | ignored |
| `ready` | `OPTIONS` | Complete snapshot validates (section 9.3) | `ready` or `measuring` | `generation` advances when layout instance, layout options, model identity, `scrollAnchor` or `stickyColumns` changed; `lastGood` = new value | Replace the layout if the instance changed (old layout's `virtualizer` set to `null`); apply root style for `scrollDirection`, `viewportWidth` and `viewportHeight`; run the pass | accepted |
| `ready` | `OPTIONS` | Validation fails | `ready` | options restored to `lastGood` (base UPDATE_FAILED rule) | throw to the caller; nothing else | rejected |
| `measuring` | `OPTIONS` | as above | as above | as above | as above | as above |
| `ready` | `MODEL` | Model object identity changed | `ready` or `measuring` | `generation++`, layout invalidated everything | Run the pass: dispose removed keys child-first, reuse survivors, `update` changed entries | accepted |
| `ready` | `REFRESH` | | `ready` or `measuring` | none (entry objects compared by identity) | Run the pass | accepted |
| `ready` | `VIEWPORT` | Width or height differs from `size` | `measuring` if estimates remain, else `ready` | `size` updated; `sizeChanged` on the layout context | Run the pass; a second pass if the client size changed during the first (scrollbar rule, section 10.1) | accepted |
| `ready` | `VIEWPORT` | No change | `ready` | none | none | ignored |
| `ready`, `measuring` | `SCROLL` | Offset differs from `visibleRect` | same | `visibleRect` updated; overscan velocity updated (section 10.2) | Notify M2 (`scrollStart`); run the pass to mount or unmount; if the layout shows a new overscan window | accepted |
| `ready`, `measuring` | `SCROLL` | No change | same | none | none | ignored |
| `ready`, `measuring` | `MEASURED` | `generation` equals the current generation and the size is finite and non-negative | `measuring` if the change adds a pass, else `ready` | `pending` decremented; `updateItemSize` applied | Run the pass if the size changed | accepted |
| `ready`, `measuring` | `MEASURED` | `generation` is not current | same | none | `recordLateCallback` (ledger) | ignored (stale) |
| `ready`, `measuring` | `MEASURED` | Size not finite or negative | same | none | none | rejected (section 9.3 row P-9) |
| `measuring` | `FRAME` | `passes` under the frame budget (3) | `ready` when no pending measurements remain, else `measuring` | `passes` incremented | Run one pass (section 10.3) | accepted |
| `measuring` | `FRAME` | `passes` at the frame budget | `measuring` | `passes` reset to 0 | Schedule the next `FRAME` in the next animation frame (`scope.frame`) | accepted (deferred) |
| `ready`, `measuring` | `REVEAL` | Key is an entry and its layout info is non-null | `ready` or `measuring` | `visibleRect` and `retained` may change (the revealed key is retained until the next `RETAIN`) | Compute the target offset (section 10.5), set it, run up to 3 passes while the target rectangle moves, return the element | accepted; the call returns `elementFor(key)` |
| `ready`, `measuring` | `REVEAL` | Key is not an entry, or its layout info is `null` | same | none | none; returns `null` | ignored |
| `ready`, `measuring` | `RETAIN` | | same | `retained` replaced; ancestors of each retained key added | Run the pass (mounts retained keys that are outside the range) | accepted |
| `ready`, `measuring` | `STRUCTURE` | Foreign child in the region, first report for this attachment | same | `foreignReported = true` | `reportError` once (section 8.5) | accepted |
| `ready`, `measuring` | `DETACH` | | `detached` | `mounted`, `pool`, `retained`, `pending` cleared | Dispose every mounted view child-first (`dispose`), remove the elements, restore their styles and attributes; restore root and region styles and attributes (`lifetime`); destroy the scope (cancels frames, timers and observers) | accepted |
| `detached` | `DETACH` | | `detached` | none | none | ignored |

Ordering rules for M1:

- Events arriving while a pass runs (from host callbacks, `ResizeObserver` or the scroll listener of a reentrant call) are queued by `createOwner` and run after the current pass returns. A `MEASURED` event therefore never interrupts the pass that produced it.
- Every callback scheduled by M1 (frames, timers, observers) carries `generation` and the owner's `alive` flag. A callback that finds either stale does nothing and calls `recordLateCallback`.
- A pass always finishes committing its geometry before it dispatches `ui-layout-change`.

### 8.2 M2 `scrolling`

| State | Event | Guard | Next state | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `idle` | `scrollStart` (from M1 `SCROLL`) | | `scrolling` | `endAt = now + 300` | Start a 300 ms `timeout` (`scope.timeout`) | accepted |
| `scrolling` | `scrollStart` | | `scrolling` | `endAt` extended when `endAt <= now + 50` (source rule, so the timer is not reset on every event) | Replace the timer when extended | accepted |
| `scrolling` | `END` (timer) | `now >= endAt` | `idle` | none | Notify M1 `scrollEnd`: M1 reorders DOM children to layout order (section 10.4) and clears `isScrolling` | accepted |
| `idle` | `END` | | `idle` | none | none | ignored (stale timer) |
| any | `DETACH` | | `idle` | none | Timer released by the scope | accepted |

The 300 ms interval and the 50 ms extension threshold are the source's values (`ScrollView`). They are read through `scope.timeout` so the controlled clock can drive them (browser-tests.md, time and promises).

### 8.3 M3 `loader` (one per loader entry)

A loader entry is watched by `observeSentinel(scope, element, {scrollOffset: 1, onChange})`, the shared K18 service (`sentinel.ts`). `scrollOffset: 1` produces the source's `rootMargin` of 100% (source `useLoadMore` with `scrollOffset: 1`). The sentinel's root is the nearest scrolling ancestor, which is the root when it has `overflow` auto or scroll.

| State | Event | Guard | Next state | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `armed` | `VISIBLE` (`true`) | | `requested` | `requestedAt = generation` | Dispatch `ui-load-more` `{reason}` (`end` for the last loader, `start` for the first, when both exist the reason follows the entry's position) | accepted |
| `armed` | `VISIBLE` (`false`) | | `armed` | none | none | ignored |
| `requested` | `VISIBLE` (`true`) | | `requested` | none | none: no second request while pending | ignored (pending) |
| `requested` | `VISIBLE` (`false`) | | `requested` | none | none | ignored |
| `requested` | `REARM` (loader `isLoading` became `false`, or the model generation advanced) | | `armed` | `requestedAt` cleared | Re-observe on the next pass if still visible (`rebuild`) | accepted |
| any | `DETACH` | | `armed` | none | Sentinel released by its child scope | accepted |

The host decides whether pending means `isLoading`. `ui-load-more` is never dispatched while a request is pending, and a model replacement re-arms the loader so a result that still leaves the loader visible requests again (the VIRTUALIZER-009 cases).

### 8.4 M4 element lifecycle (existing owner, `elements/base.ts`)

The `UiElement` owner is unchanged. This family relies on these rows of its table and adds no rows:

| State | Event | Next state | Family notes |
| --- | --- | --- | --- |
| `detached` | `CONNECT` | `waiting` | The element's `options` are composed from attributes and the property snapshot. |
| `waiting` | `PROBED` complete | `attaching` | Complete means one region is present and no foreign child exists (section 8.5). |
| `attaching` | `ATTACHED` | `ready` | `data-ui-ready="true"` only after the first pass (section 8.1 `ATTACH`). |
| `attaching` | `FAILED` | `failed` | `reportError`; `data-ui-ready="false"`. |
| `ready` | `OPTIONS` or `ATTRIBUTE` | `ready` | Handled by M1 `OPTIONS`. An attribute that changes a field is composed into the snapshot first. |
| `failed` | `OPTIONS` or `ATTRIBUTE` | `failed` (probe) | A corrected snapshot retries attachment (base, D-025). |
| any | `DISCONNECT` | `detached` | Connected removal destroys the attachment (section 8.4 reconnect rule). |

Reconnect (CI-15): on disconnect the renderer destroys and the next connect attaches again with the snapshot's options. Scroll offset is not preserved; the root starts at offset `0`. No value is kept in `preserve()`.

Attributes observed by the element: `scroll-direction`, `viewport-width`, `viewport-height`, `should-observe-item-size`. Subtree attributes observed: none (the renderer owns the region's children, and the controller's own writes are ignored by the base; shared-rules section 6).

### 8.5 Structure

A structural error is any of: zero regions, two regions, or a child of the region that the renderer did not mount. Zero or two regions prevent attachment (base `partsComplete` is false, so the element is `waiting`), with no error reported until the structure is fixed. A foreign child is reported once per attachment with `reportError`. It is not removed and not positioned, and it does not change `data-ui-ready`. The foreign child is removed by the host when it is ready to.

## 9. Public projections and option validation

### 9.1 Projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root | `data-ui-ready="true"` | Attached, and the first synchronous pass has committed (region sized, views mounted) | Accepted M1 `ready` or `measuring` after `ATTACH` | none |
| Root | `data-ui-ready="false"` | Waiting for parts, failed, or structure invalid | Base lifecycle | none |
| Root | `data-ui-orientation` (`horizontal` or `vertical`) | Orientation of the layout (`ListLayout.orientation`; grid, waterfall and table are `vertical`) | Accepted layout options | none. Registry value `data-ui-orientation` (`state.ts`), written with `projectExtension`. |
| Root | `data-ui-activity`, `data-ui-result`, `data-ui-state` | **Not written.** The renderer owns no operation and no value. Loading uses the loader owner (M3). | | |
| View element | `data-ui-key` | The key the view represents | Mounted record | The element's identity for collection queries |

`data-ui-layout` is not written by the virtualiser. Its registry owner is the collection family (`state.ts`). A table or waterfall layout needs a new value there (section 13.2, row X-1).

### 9.2 Registered events

Section 4.5. Both events are registered in `events.ts`. `ui-layout-change` is a new registry name (CI-9), additive, and needs no change to any existing family.

### 9.3 Option validation

Options are validated on every complete snapshot before any state changes. A refused snapshot throws to the caller and the previous snapshot stays in force (base rule).

| Row | Input | Rule | Disposition |
| --- | --- | --- | --- |
| P-1 | `layout` missing or not an instance of `Layout` (or a subclass constructor) | Required | `rejected`: throws `TypeError` |
| P-2 | `model.entries` not a function, or returns a non-array | Required | `rejected`: throws `TypeError` |
| P-3 | Attribute value that does not parse (`viewport-width="abc"`, `should-observe-item-size` with a value) | Parses to `undefined`: field absent. Boolean attributes use presence only. | Accepted with the absent field |
| P-4 | Numeric layout option `< 0`, `NaN`, non-finite (except `maxHorizontalSpace`, `maxColumns`, `maxItemSize` which accept `Infinity`), or `dropIndicatorThickness === 0` | Refused | `rejected`: throws `RangeError` |
| P-5 | Entry key that is empty, duplicate, or not a string | Invalid input (section 4.1) | `rejected`: throws `CollectionError` (shared `collection.ts` class) at the pass that reads the model |
| P-6 | `render` returns a non-element | Host error | The key is not mounted; `reportError`; other keys continue |
| P-7 | Deprecated layout option names (`rowHeight`, `estimatedRowHeight`, `headingHeight`, `estimatedHeadingHeight`, `loaderHeight` on list and table) | Not adopted (SD-11) | Ignored silently and recorded as SD-11. Not counted as an error. |
| P-8 | Non-finite style value computed for a view or region | Not written | The property is removed; no error |
| P-9 | `MEASURED` size not finite or negative | Refused | Ignored with no state change; the estimate stays |
| P-10 | `reveal(key)` for a key not in `entries()` | Not an error | Returns `null` |
| P-11 | `viewportWidth` or `viewportHeight` negative or non-finite (from the option) | Refused | `rejected`: throws `RangeError`. From an attribute, see P-3. |

## 10. Runtime algorithms

These are the procedures M1 runs. They are ported from the pinned source, with the differences recorded in section 13.1. Every number is the source's unless marked **Keel**.

### 10.1 Viewport, direction and one pass

A pass runs in this order:

1. Read the client size of the root (`clientWidth`, `clientHeight`, which exclude scrollbars, source `ScrollView.updateSize`). If the size changed, set the layout context's `sizeChanged`.
2. Read the scroll offset (`scrollTop`, and `scrollLeft` normalised for direction: in RTL with the negative convention, `scrollLeft` is used as is; section 3.7, CI-11). Build `visibleRect = (x, y, width, height)` with the client size.
3. Resolve direction (`directionOf(root)`) and copy it into the layout's `direction` option when the host omitted it.
4. If the layout's `shouldInvalidate(newRect, oldRect)` is true (default: the size changed), or the generation advanced, or a layout option was significant, run `layout.update(context)` with the flags from the source's `render()`: `sizeChanged`, `widthChanged`, `heightChanged`, `offsetChanged`, `itemSizeChanged`, `layoutOptionsChanged`, and `contentChanged` (set only when the model identity changed, though the built-in layouts do not clamp on it; section 13.1 SD-14).
5. Read `contentSize` from the layout. If the anchor is configured, capture the anchor before step 4 and resolve it after (section 10.2).
6. Clamp the scroll offset to `[0, contentSize - visibleRect size]` on both axes (source `relayout`). If the clamped value differs, write it, read it back, and repeat this pass once (the pass counts toward the frame budget).
7. Compute the overscanned rectangle (section 10.2) and ask the layout for its visible infos. Mount missing keys, unmount keys that are no longer visible and not retained, reuse pool elements of the same type and parent, call `update` for changed entries, and position every mounted element (section 7.2).
8. Measure new estimated elements (section 10.3).
9. Reorder DOM children to layout order only when M2 is `idle` (section 10.4).
10. Write the region's `width` and `height` (section 7.2).
11. Dispatch `ui-layout-change` when the content size or visible geometry changed, with `settled` true when no measurement is pending.

### 10.2 Overscan, visibility and anchoring

- **Overscan (source `OverscanManager`).** The mounted window is the visible rectangle extended by one third of its height below, and one third of its height above when the scroll velocity is negative. Width is extended the same way to the right, and to the left for negative horizontal velocity. Velocity is the offset change divided by the time since the previous scroll sample, kept only when the previous sample was under 500 ms old. The time source is `performance.now()`. Under the controlled clock this time is controlled too (browser-tests.md).
- **Visibility.** The layout returns infos that intersect the overscanned rectangle, plus every persisted (retained), sticky, header and loader info (source `isVisible`). A zero-area rectangle intersects nothing (CI-16).
- **Anchoring (source `ScrollAnchorTracker` and `ScrollAnchor.ts`).** When the `scrollAnchor` option is set, the renderer captures the first visible item whose leading edge is in the viewport before layout (`captureScrollAnchor`), and after layout moves the offset so that item keeps its position (`computeScrollAnchorTarget`). With `edge: 'end'`, the viewport follows the end when it was within `threshold` of the end and the change was at the edge (`isEdgeContent`, default: any item). The first anchored layout always snaps to the edge (source behaviour). `threshold` is a required field of the option when the option is set (CI-7).

### 10.3 Measurement and its bounds

- A view's size is measured with `scrollWidth` and `scrollHeight` after its `height` is transiently cleared (source `VirtualizerItem.getSize`). The cleared value is restored in the same task. The measurement is skipped when the element has no client rectangles (not rendered), and the estimate is kept (source `isElementVisible`). Keel: `getClientRects().length === 0`.
- Measurement results go through `layout.updateItemSize(key, size)` with the size's main dimension (height for a vertical list or grid, width for a horizontal list). A `true` return adds one pending pass.
- **Keel bounds (CI-8).** At most 3 passes run synchronously in one frame; a continuation is scheduled with `scope.frame`. A key's measurement is re-applied at most 3 times in one generation; after that the last measured value is kept and the key's `estimatedSize` is cleared. A non-finite or negative size is refused (P-9).
- `shouldObserveItemSize: true` observes each element's direct children with one `ResizeObserver` (source `useVirtualizerItem`: the comment there explains that observing the element itself does not detect growth of its children, because the layout fixes its height). Mutations of the children are delivered through the same frame, through `MEASURED`.
- The root's size is observed with one `ResizeObserver` on the root border box. Its callback is delivered in a frame (`scope.frame`) before any read, so the read happens after layout.

### 10.4 Pooling and DOM order

- A removed element goes to the pool of its parent and type. The next `render` for the same parent and type receives it as `recycled`. The source clears a parent's pool whenever a view is removed without reuse (`reusableViews.clear()`); Keel does the same, so the pool cannot grow without bound.
- Pooled elements are disconnected, with their styles and attributes restored (section 7.2).
- DOM order follows the layout's topological order (parents first) and is reapplied only while M2 is `idle` (source: "reordering DOM nodes is costly, so we defer this until scrolling stops"). The pass that ends scrolling performs the reorder.

### 10.5 Reveal

`reveal(key)` (source has no `scrollToItem` in the pinned code; this is Keel behaviour built from the source's layout arithmetic, SD-18):

1. Take the layout info's `rect` for the key (`layout.getLayoutInfo`).
2. Compute the nearest offset: on each axis, if the rectangle starts before the visible start, the offset becomes the rectangle's start; if it ends after the visible end, the offset becomes the rectangle's end minus the viewport size; otherwise no change. Clamp to the content.
3. Write the offset, read it back, and run the pass (which mounts the key).
4. The rectangle may move when measurement settles (estimated sizes). Repeat steps 1 to 3 while the key's rectangle changed, at most 3 times.
5. Return `elementFor(key)`, which may be `null` if the key's rectangle has zero area (no mount is possible without retention; the collection can retain the key first).

## 11. Acceptance matrix

Requirement IDs come from the brief (001 to 016) or are resolved here (101 to 106, 110 to 112, 114 to 116). Each row is one independently observable Playwright case, titled with its ID, run in Chromium, Firefox and WebKit (`all 3`) unless the row says otherwise. Expected geometry is derived by hand with the source formulas (section 3.6). Each case's expected numbers are written in the test, and the test first asserts the layout guard: the viewport's `clientWidth` and `clientHeight` read back as the values the case set.

Labels: **real** (trusted input or native rendering), **geometry** (measured rectangles from the unstyled layout), **clock** (controlled clock), **unit** (pure function imported from the behaviour entry), **host** (the spec's own host, not a collection family), **deferred** (needs an integration this contract does not own), **gap** (named, not counted as passing), **simulation** (synthetic event, labelled). Rows with no label are real and geometry-free.

Columns: Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title.

### 11.A Renderer core (shared by every layout)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-001 | `Virtualizer.render`, `getVisibleLayoutInfos` | list vertical, 1,000 entries, offset 0 | `ListLayout({rowSize: 48})`, viewport height 200 | Mounted keys are exactly the layout infos intersecting the overscanned window (0 to 266.7 px, so rows 0 to 5); `entries()` length 1000 | all 3, geometry | VIRTUALIZER-001 list vertical mounts the overscanned window at offset 0 |
| VIRTUALIZER-001 | as above | list vertical, mid offset | Offset 24,000 px | Mounted keys match the window computed from 24,000 px, none outside it | all 3, geometry | VIRTUALIZER-001 list vertical mounts the overscanned window at the middle of the content |
| VIRTUALIZER-001 | as above | list vertical, end | Offset `contentSize - 200` | Last key mounted, first key not mounted, mounted count below 12 | all 3, geometry | VIRTUALIZER-001 list vertical mounts only the last window at the end |
| VIRTUALIZER-001 | empty model | zero entries | Any layout | Zero mounted; content 0 height; `data-ui-ready="true"` | all 3 | VIRTUALIZER-001 an empty model mounts nothing and is ready |
| VIRTUALIZER-001 | single entry | one entry | Any layout | One mounted view | all 3 | VIRTUALIZER-001 a single entry mounts one view |
| VIRTUALIZER-001 | entries grow and shrink | `refresh` after each change | Append 50, remove 30, `refresh()` | Mounted set follows the model; `entries().length` is the host's count | all 3 | VIRTUALIZER-001 refresh after append and removal reconciles the mounted set |
| VIRTUALIZER-001 | counts are not renderer state | full count | 1,000 entries, 20 mounted | `entries().length` remains 1000; `mountedKeys().length` is 20 | all 3 | VIRTUALIZER-001 the renderer keeps the full collection count while mounting a subset |
| VIRTUALIZER-002 | source `VirtualizerItem` measure | variable sizes, estimate 40, measured 30 or 60 | Items alternate 30 and 60 px images (`img` with `height` attribute) | After settle, content height equals the sum of measured heights; `ui-layout-change` with `settled: true` | all 3, real | VIRTUALIZER-002 estimated rows converge to their measured heights |
| VIRTUALIZER-002 | Keel bound (CI-8) | oscillating measurement | `render` alternates an image height between 30 and 40 on each call | Render count for one key stays at or below 4; ten frames later the count is unchanged | all 3, clock | VIRTUALIZER-002 an oscillating measurement stops after the per-key budget |
| VIRTUALIZER-002 | Keel bound (CI-8) | many items change in one frame | 50 items each change height | At most 3 passes in the frame; the rest settle in later frames | all 3, clock | VIRTUALIZER-002 a frame runs at most three passes and the rest continue next frame |
| VIRTUALIZER-002 | source `isElementVisible` | hidden root | Root has `hidden`, then removed | No measurement while hidden (estimates kept); measured after the attribute is removed | all 3 | VIRTUALIZER-002 a hidden root keeps its estimates and measures when shown |
| VIRTUALIZER-002 | refusal | non-finite measurement | Host forces `NaN` through `MEASURED` (simulation: direct handle call) | Size not applied; no NaN style written | all 3, simulation | VIRTUALIZER-002 a non-finite measurement is refused and writes no style |
| VIRTUALIZER-003 | `reveal` (section 10.5) | offscreen key, down | Key 80 from offset 0 | Key 80 lies fully inside the visible rectangle after the call; nearest offset (its end aligns with the viewport end) | all 3, geometry | VIRTUALIZER-003 reveal scrolls a far key to the nearest edge |
| VIRTUALIZER-003 | `reveal` | offscreen key, up | Key 2 from offset 2,000 | Start of key 2 aligns with the viewport start | all 3, geometry | VIRTUALIZER-003 reveal scrolls up to the nearest start edge |
| VIRTUALIZER-003 | `reveal` | visible key | Key 3 at offset 0 | Offset unchanged; returned element equals `elementFor('item-3')` | all 3 | VIRTUALIZER-003 reveal of a visible key does not scroll |
| VIRTUALIZER-003 | `reveal` | absent key | `reveal('missing')` | Returns `null`; offset unchanged; mounted keys unchanged | all 3 | VIRTUALIZER-003 reveal of an unknown key returns null |
| VIRTUALIZER-003 | `reveal` with estimates | far key, estimate differs from real | Estimate 40, real 60, key 300 | Converges within 3 passes; returned element is the mounted element for the key, and its rectangle is inside the viewport | all 3, geometry | VIRTUALIZER-003 reveal of an estimated far key settles within three passes |
| VIRTUALIZER-003 | focus policy | host focuses the revealed element | `reveal` then `.focus()` on the returned element | `document.activeElement` is the element; its `data-ui-key` equals the key | all 3, real | VIRTUALIZER-003 focusing the revealed element lands focus on the stable key |
| VIRTUALIZER-004 | retention | focused key scrolled out | `retain(['item-2'])`, focus `item-2`, scroll to end | `item-2` element still connected and focused, its rectangle outside the viewport, dispose count for it is 0 | all 3, real | VIRTUALIZER-004 a retained focused key stays mounted when scrolled out of view |
| VIRTUALIZER-004 | retention cleared | scrolled out, then `retain([])` | Same setup, then `retain([])` and a pass | Element disposed exactly once and disconnected; focus leaves the element (collection's fallback is out of scope) | all 3 | VIRTUALIZER-004 clearing retention recycles the element after the next pass |
| VIRTUALIZER-004 | ancestors | retained child keeps parent | Nested fixture: parent `p1` with child `c1` (type `cell`, parent `p1`), retain `c1`, scroll away | `p1` and `c1` both mounted; `c1` is inside `p1` | all 3 | VIRTUALIZER-004 retaining a child keeps its ancestors mounted |
| VIRTUALIZER-004 | removed retained key | key left `entries()` | Retain `item-2`, remove it from entries, `refresh()` | Element disposed; key not mounted afterwards; retention does not resurrect it | all 3 | VIRTUALIZER-004 a retained key removed from the model is disposed |
| VIRTUALIZER-005 | renderer owns no selection | host Set survives remount | Host `Set` with `item-40`; scroll away and back | `Set` unchanged; renderer reads no selection (render count only) | all 3, host | VIRTUALIZER-005 a host selection set survives the unmounting of its rows |
| VIRTUALIZER-005 | filtering | entries shrink, selected keys absent | Selected `item-900` not in filtered entries | Only present keys mounted; host `Set` still holds `item-900` | all 3, host | VIRTUALIZER-005 filtering keeps selected keys that are absent from the model |
| VIRTUALIZER-005 | unloaded page | entry with no content | Entry `content: undefined`; `render` receives `view.content === undefined` | Host receives the view and renders a placeholder; renderer mounts it | all 3, host | VIRTUALIZER-005 an unloaded entry is rendered from its view without content |
| VIRTUALIZER-006 | viewport resize | width narrower | `viewportWidth` attribute changed 600 to 300 | Item widths follow the new width (list items and grid recalculated) | all 3, geometry | VIRTUALIZER-006 a narrower viewport recalculates item widths |
| VIRTUALIZER-006 | viewport resize | grid column count change | Grid from 2 columns to 1 | Column count 1; rectangles recalculated | all 3, geometry | VIRTUALIZER-006 a grid viewport resize changes the column count |
| VIRTUALIZER-006 | RTL | list horizontal in RTL root | `dir="rtl"` on an ancestor, horizontal list | First item's `right` offset equals the layout's `x`; no `left` style written | all 3, geometry | VIRTUALIZER-006 a horizontal list in RTL places items from the right |
| VIRTUALIZER-006 | orientation change | vertical to horizontal | `layoutOptions.orientation` changed | Layout invalidated; `data-ui-orientation="horizontal"`; mounted keys follow | all 3, geometry | VIRTUALIZER-006 changing orientation at runtime reprojects the root |
| VIRTUALIZER-006 | sections | headers | Entries with `type` `header` and items | Header rectangles span the width; items follow below | all 3, geometry | VIRTUALIZER-006 section headers sit between their items |
| VIRTUALIZER-006 | sticky header | table | Table header with `isSticky` | Header stays at the top of the viewport while the body scrolls | all 3, geometry | VIRTUALIZER-006 a sticky table header stays at the top while scrolling |
| VIRTUALIZER-007 | scroll anchor (`edge: 'start'`) | prepend five items | Visible item at offset 40; insert five items above | The same item keeps its viewport position (its offset relative to the viewport is unchanged) | all 3, geometry | VIRTUALIZER-007 prepending items keeps the visible item in place with a start anchor |
| VIRTUALIZER-007 | scroll anchor | earlier item height changes | Item above the anchor grows by 20 | Anchored item keeps its viewport position | all 3, geometry | VIRTUALIZER-007 a height change above the anchor keeps the anchored item in place |
| VIRTUALIZER-007 | no anchor | prepend without `scrollAnchor` | Same as above, option `null` | Visible item moves by the inserted height (source parity, no anchoring) | all 3, geometry | VIRTUALIZER-007 without an anchor the visible items move with the inserted rows |
| VIRTUALIZER-008 | anchor end | append while at the end | `scrollAnchor: {edge: 'end', threshold: 40}`, offset at end, append 10 | Offset follows the new end | all 3, geometry | VIRTUALIZER-008 appended items are followed while the viewport is at the end |
| VIRTUALIZER-008 | anchor end | user scrolls away beyond the threshold | Scroll up 200 px (beyond 40 px), append 10 | Offset unchanged by the append | all 3, real | VIRTUALIZER-008 a deliberate scroll away from the end disables following |
| VIRTUALIZER-008 | anchor end, `isEdgeContent` false | mid-list resize while at end | `isEdgeContent: () => false`, resize item 5 | Offset does not follow | all 3, geometry | VIRTUALIZER-008 a resize that is not at the edge does not move a bottom-anchored viewport |
| VIRTUALIZER-009 | loader at end | pending request | Loader visible, `isLoading` true | One `ui-load-more` `{reason: 'end'}`; further scroll events emit none while pending | all 3, real | VIRTUALIZER-009 an end loader requests once while pending |
| VIRTUALIZER-009 | loader re-armed | results arrive | Host appends 20 items and sets `isLoading` false | Loader moves below new items; a second request only if it is visible again | all 3 | VIRTUALIZER-009 a loader re-arms after its results arrive |
| VIRTUALIZER-009 | start loader | loader at start | Entry `type: 'loader'` first; scroll to top | One `ui-load-more` `{reason: 'start'}` | all 3, real | VIRTUALIZER-009 a start loader requests with reason start |
| VIRTUALIZER-009 | stale completion | model replaced while request pending | Host resolves the old request after `update` with a new model | Only the new model's results are rendered; the stale result is not applied (host logic, renderer records the generation) | all 3, host | VIRTUALIZER-009 a stale load result does not reconcile into a newer model |
| VIRTUALIZER-010 | model replaced during measurement | pending frame | Model replaced while a measurement continuation is queued | Old measurement ignored (`lateCallbacks` increases); new model measured | all 3, clock | VIRTUALIZER-010 a measurement from a replaced model is ignored |
| VIRTUALIZER-010 | layout replaced during measurement | pending frame | `update({layout: new ListLayout(...)})` while queued | Old layout's `updateItemSize` never called after replacement; new layout applies | all 3, clock | VIRTUALIZER-010 a measurement from a replaced layout is ignored |
| VIRTUALIZER-010 | disconnect during measurement | removed while queued | Remove the root while a frame is queued | No `dispose` after the root is removed; `expectReleased` baseline holds | all 3, clock | VIRTUALIZER-010 disconnecting during measurement releases every resource |
| VIRTUALIZER-011 | list drop target | before, after, on | Pointer at the upper quarter, lower quarter, and centre of row 4 | Targets `before`, `after` and `on` for `item-4` (source 10 px rule for `on`) | all 3, geometry | VIRTUALIZER-011 a list drop target resolves before, after and on by pointer position |
| VIRTUALIZER-011 | recycling | key identity after scroll | Target `item-30` after scrolling; element recycled | Target key is `item-30`, not the recycled element's key | all 3, geometry | VIRTUALIZER-011 a drop target keeps its key after the element is recycled |
| VIRTUALIZER-011 | indicator for unmounted target | target outside mounted range | Target key not mounted | Indicator not mounted; `getDropTargetLayoutInfo` rectangle equals the layout's | all 3, geometry | VIRTUALIZER-011 an indicator for an unmounted target is positioned but not mounted |
| VIRTUALIZER-011 | grid RTL | before and after | RTL grid, pointer on the left edge of a column | Drop mapping mirrors the LTR case (`x = contentWidth - x`) | all 3, geometry | VIRTUALIZER-011 a grid in RTL maps drop positions to the mirrored columns |
| VIRTUALIZER-011 | table and tree row keys | `keyAtPoint` | Point over a row after recycling | Returns the row key | all 3, geometry | VIRTUALIZER-011 keyAtPoint returns row keys after recycling |
| VIRTUALIZER-012 | clipping | hit testing | `document.elementFromPoint` at a visible item's centre and a point outside the root | Visible item hit; point outside root returns an element outside the root | all 3, geometry | VIRTUALIZER-012 the root clips items to its client rectangle |
| VIRTUALIZER-012 | real wheel scroll | trusted input | `page.mouse.wheel(0, 2000)` over the root | Mounted set and `visibleRect()` change; `ui-layout-change` after settle | all 3, real | VIRTUALIZER-012 a real wheel scroll updates the mounted window |
| VIRTUALIZER-012 | layout guard | measured client size | Case reads `clientWidth` and `clientHeight` and derives expectations from them | Expectations match the layout guard; no scrollbar assumption | all 3, geometry | VIRTUALIZER-012 expectations derive from the measured client size |
| VIRTUALIZER-012 | window scrolling (U-1) | `allowsWindowScrolling` requested | Not an option | Not supported: only the root scrolls; the document scroll position is unchanged | all 3, gap (recorded as unsupported) | VIRTUALIZER-012 U-1 window scrolling is not supported |
| VIRTUALIZER-013 | property before upgrade | `options` and `layout` assigned before upgrade | Reserved tag, properties set, subclass registered | Both recovered; first pass mounts the window | all 3, real | VIRTUALIZER-013 options assigned before upgrade are recovered |
| VIRTUALIZER-013 | late region | region appended after the root | Root inserted without region, then region appended | `data-ui-ready` `false` first, then `true` | all 3 | VIRTUALIZER-013 a late region makes the element ready only when present |
| VIRTUALIZER-013 | complete replacement | omitted field | `layoutOptions.gap` removed by `update` | Gap defaults to 0 | all 3, geometry | VIRTUALIZER-013 a complete options replacement reverts omitted fields to defaults |
| VIRTUALIZER-013 | synchronous reconciliation | options then refresh in one task | `options = …; refresh()` | One `render` per key; no duplicate `render` | all 3 | VIRTUALIZER-013 options then refresh in one task render each key once |
| VIRTUALIZER-013 | both scripted variants | element and direct | Each variant runs the same assertions | Identical results | all 3 | VIRTUALIZER-013 the element and direct attachment agree on mounted keys |
| VIRTUALIZER-014 | fixture replacement | old instance removed | `suite.mount` a new fixture | Old `dispose` called; no scroll listener from the old instance fires | all 3 | VIRTUALIZER-014 replacing the fixture disposes the old instance |
| VIRTUALIZER-014 | reconnect | removed and re-added | Remove and re-insert the element | Mounted again; offset reset to 0 (CI-15); one scroll listener | all 3 | VIRTUALIZER-014 reconnecting remounts the window from offset zero |
| VIRTUALIZER-014 | duplicate attachment | direct attach twice | Second `attachVirtualizer` on the same root | Throws `Error` mentioning already attached | all 3, unit | VIRTUALIZER-014 a duplicate direct attachment throws |
| VIRTUALIZER-014 | obsolete handle | after destroy | Old handle `update`, `refresh`, `reveal`, `retain` | No-ops; the new attachment's state is unchanged | all 3 | VIRTUALIZER-014 an obsolete handle cannot change a newer attachment |
| VIRTUALIZER-015 | two instances | side by side | Two roots, scroll one | Only that root's mounted set changes | all 3 | VIRTUALIZER-015 two virtualisers on one page are independent |
| VIRTUALIZER-015 | nested component | virtualiser in a host item | Inner `ui-virtualizer` inside an outer view | Outer `owned()` excludes inner parts; both attach | all 3 | VIRTUALIZER-015 a nested virtualiser's parts do not belong to its ancestor |
| VIRTUALIZER-015 | destroy restores last-owned writes | host writes after attach | Host sets `overflow-y: scroll` after attach, then destroy | Host value survives; controller's value is removed | all 3 | VIRTUALIZER-015 destroy restores only controller writes the host has not changed |
| VIRTUALIZER-016 | leak regression | cases run twice and reversed | Every independent case runs twice, once in reverse order, same page | `expectReleased` baseline after each `innerHTML` replacement | all 3, clock | VIRTUALIZER-016 independent cases return to the resource baseline after each replacement |

### 11.B Layout protocol and value units (101)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-101 | `Rect.intersects` | touching edges | `Rect(0,0,10,10)` and `Rect(10,0,10,10)` | Intersect (inclusive) | all 3, unit | VIRTUALIZER-101 rectangles that only touch intersect |
| VIRTUALIZER-101 | `Rect.intersects` | zero area | Zero-width rectangle inside another | Does not intersect | all 3, unit | VIRTUALIZER-101 a zero-area rectangle intersects nothing |
| VIRTUALIZER-101 | `Rect.intersection` | disjoint | Two disjoint rectangles | All-zero rectangle | all 3, unit | VIRTUALIZER-101 the intersection of disjoint rectangles is all zero |
| VIRTUALIZER-101 | `Rect.union` | two rectangles | `(0,0,5,5)` and `(3,3,5,5)` | `(0,0,8,8)` | all 3, unit | VIRTUALIZER-101 the union covers both rectangles |
| VIRTUALIZER-101 | `Size` clamping | negative | `new Size(-5, 3)` | Width `0` | all 3, unit | VIRTUALIZER-101 a negative size clamps to zero |
| VIRTUALIZER-101 | `Point` and `Rect` members | corners and `isOrigin` | Known rectangle | `topRight`, `getCornerInRect`, `isOrigin` as source | all 3, unit | VIRTUALIZER-101 corner and origin helpers match the source |
| VIRTUALIZER-101 | `LayoutInfo` defaults | constructor | `new LayoutInfo('item','a',rect)` | Defaults as section 3.4 | all 3, unit | VIRTUALIZER-101 LayoutInfo defaults match the source |
| VIRTUALIZER-101 | `LayoutInfo.copy` | independence | Mutate the copy's rectangle | Original unchanged | all 3, unit | VIRTUALIZER-101 copy produces an independent layout info |
| VIRTUALIZER-101 | `getLayoutInfo` null | every built-in layout | Unknown key | `null` (SD-12) | all 3, unit | VIRTUALIZER-101 every built-in layout returns null for an unknown key |
| VIRTUALIZER-101 | `Layout` protocol | abstract base | Subclass omitting a required method | Construction-time or first-pass `TypeError` (P-1 rule) | all 3, unit | VIRTUALIZER-101 a layout missing a required method is refused |
| VIRTUALIZER-101 | import without DOM | behaviour entry | `import` of `/build/behaviours/virtualizer.js` | No registration; no `ui-virtualizer` defined by import | all 3 | VIRTUALIZER-101 importing the behaviour entry does not register the element |

### 11.C ListLayout (102)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-102 | `ListLayout.buildItem` | vertical fixed rows | `rowSize: 48`, gap 0, padding 0, 10 items, width 300 | Item i at `(0, 48i)`, size `300 x 48`; content `300 x 480` | all 3, geometry | VIRTUALIZER-102 vertical fixed rows are 48 px apart |
| VIRTUALIZER-102 | gap and padding | gap 8, padding 10 | As above with options | Item i at `(10, 10 + 56i)`, size `280 x 48`; content height `10 + 10·48 + 9·8 + 10` (= 572) | all 3, geometry | VIRTUALIZER-102 gap and padding place rows and size the content |
| VIRTUALIZER-102 | estimate then measure | `estimatedRowSize: 40`, real 30 | Items with 30 px images | First mount at estimate 40; after settle 30; positions reflow to 30 steps | all 3, geometry | VIRTUALIZER-102 estimated rows converge to real heights |
| VIRTUALIZER-102 | headings | `headingSize: 30` with sections | Section, three items, section | Header rectangles 30 tall; items below each header | all 3, geometry | VIRTUALIZER-102 section headers use the heading size |
| VIRTUALIZER-102 | loader | `isLoading` true, then false | Loader entry at end, `loaderSize: 20` | Height 20 while loading; height 0 when not loading, still mounted | all 3, geometry | VIRTUALIZER-102 a loader is 20 px while loading and 0 px when idle |
| VIRTUALIZER-102 | horizontal | `orientation: 'horizontal'` | `rowSize: 48`, height 200 | Item i at `x = 48i`, height 200; `data-ui-orientation="horizontal"` | all 3, geometry | VIRTUALIZER-102 horizontal orientation lays items along the x axis |
| VIRTUALIZER-102 | horizontal RTL | as above in RTL root | `dir="rtl"` | `right` written; `left` absent | all 3, geometry | VIRTUALIZER-102 horizontal orientation in RTL writes right offsets |
| VIRTUALIZER-102 | drop indicator | `dropIndicatorThickness: 4` | `before` target at item 2 | Indicator at `y = rect.y - 2` with height 4 | all 3, geometry | VIRTUALIZER-102 the drop indicator is centred on the boundary |
| VIRTUALIZER-102 | `updateItemSize` | same and changed | Same height, then 60 | First returns `false`; second `true` and following items shift by 12 | all 3, unit | VIRTUALIZER-102 updateItemSize reports whether the size changed |
| VIRTUALIZER-102 | unknown key | `updateItemSize` | Key not in layout | `false` | all 3, unit | VIRTUALIZER-102 updateItemSize ignores unknown keys |
| VIRTUALIZER-102 | option invalidation | `shouldInvalidateLayoutOptions` | Change `rowSize`; repeat identical | `true`, then `false` | all 3, unit | VIRTUALIZER-102 a changed row size invalidates and identical options do not |
| VIRTUALIZER-102 | removed entries | `getLayoutInfo` after removal | Remove item 3 and refresh | `getLayoutInfo('item-3')` is `null` | all 3, unit | VIRTUALIZER-102 removed entries leave no layout info |
| VIRTUALIZER-102 | deprecated names (P-7) | `rowHeight: 30` passed | Option present, `rowSize` absent | Ignored: row size 48 (SD-11) | all 3, unit | VIRTUALIZER-102 the deprecated rowHeight name is not adopted |
| VIRTUALIZER-102 | heading estimate | `estimatedHeadingSize` | Unmeasured header | Header uses the estimate, then measured height | all 3, geometry | VIRTUALIZER-102 unmeasured headers use the heading estimate |
| VIRTUALIZER-102 | zero-height rectangle | visible query | `getVisibleLayoutInfos` with zero height | Only persisted, header and loader infos | all 3, unit | VIRTUALIZER-102 a zero-height query returns only persisted, header and loader infos |

### 11.D GridLayout and WaterfallLayout (103, 104)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-103 | `GridLayout.update` worked example | 600 px, min `200 x 200`, min space 18 | Viewport 600 wide, 4 items | 2 columns; item 282 by 282; horizontal space 12; margin 0; rectangles `(12,18)`, `(306,18)`, `(12,318)`, `(306,318)` | all 3, geometry | VIRTUALIZER-103 a 600 px grid has two 282 px columns with 12 px spacing |
| VIRTUALIZER-103 | `maxColumns` | `maxColumns: 1` | Same viewport | One column, rows vertical; drop indicator horizontal | all 3, geometry | VIRTUALIZER-103 maxColumns caps the columns |
| VIRTUALIZER-103 | `maxItemSize` | width 300 | Same viewport | Item width 282 (max width 300 does not bind); height from the proportional rule | all 3, geometry | VIRTUALIZER-103 maxItemSize caps item width and scales height |
| VIRTUALIZER-103 | `preserveAspectRatio` | true | Rows of unequal measured heights | All row heights equal the tallest row | all 3, geometry | VIRTUALIZER-103 preserveAspectRatio equalises row heights |
| VIRTUALIZER-103 | `preserveAspectRatio` | false | Same content | Each row takes its own measured height | all 3, geometry | VIRTUALIZER-103 without preserveAspectRatio rows keep their own heights |
| VIRTUALIZER-103 | `maxHorizontalSpace` | 20 on a 1,000 px viewport | Columns 3 | Horizontal space `min(max(20,18), …) = 20` | all 3, geometry | VIRTUALIZER-103 maxHorizontalSpace caps the horizontal space |
| VIRTUALIZER-103 | `minSpace` | 10 | Same viewport | First row top at 10; spacing from 10 | all 3, geometry | VIRTUALIZER-103 minSpace sets the top and horizontal spacing |
| VIRTUALIZER-103 | loader | `isLoading` true, false | Loader at end, `loaderHeight` 48 | Width `contentWidth - 2·spacing`; height 48 while loading, 0 when idle | all 3, geometry | VIRTUALIZER-103 the grid loader spans the width less its spacing |
| VIRTUALIZER-103 | skeleton fill | skeleton entries | One skeleton type, viewport height 300 | Skeleton keys `${key}-n` mounted until the viewport is filled | all 3, geometry | VIRTUALIZER-103 skeletons repeat until the viewport is filled |
| VIRTUALIZER-103 | RTL | `direction: 'rtl'` | Grid in RTL root | Right offsets; drop targets mirror | all 3, geometry | VIRTUALIZER-103 an RTL grid mirrors columns |
| VIRTUALIZER-103 | loader visibility | any rectangle | `getVisibleLayoutInfos` with a rectangle away from the loader | Loader included regardless | all 3, unit | VIRTUALIZER-103 the grid always returns the loader |
| VIRTUALIZER-103 | option invalidation | `direction`, `maxColumns`, `loaderHeight` | Change each | `shouldInvalidateLayoutOptions` true for each | all 3, unit | VIRTUALIZER-103 grid options that change geometry invalidate the layout |
| VIRTUALIZER-103 | estimate reuse | unchanged content after relayout | Measure one item, relayout with the same content | Measured height kept; `estimatedSize` false | all 3, geometry | VIRTUALIZER-103 a measured grid row keeps its height across relayout |
| VIRTUALIZER-104 | masonry | three columns, mixed heights | Heights 100, 200, 150, 120 | Each item in the shortest column at the time of placement (expected column sequence stated in the test) | all 3, geometry | VIRTUALIZER-104 masonry places each item in the shortest column |
| VIRTUALIZER-104 | column preserved | width changed, same column count | Resize within the same count | Each item keeps its column (`prevColumn`) | all 3, geometry | VIRTUALIZER-104 a resize with the same column count keeps columns |
| VIRTUALIZER-104 | column count changed | count from 3 to 2 | Resize | All items reflow to the new column count | all 3, geometry | VIRTUALIZER-104 a column count change reflows every item |
| VIRTUALIZER-104 | caps | `maxColumns`, `maxHorizontalSpace` | Options set | Column count and spacing as source | all 3, geometry | VIRTUALIZER-104 maxColumns and maxHorizontalSpace cap the layout |
| VIRTUALIZER-104 | skeleton fill | skeletons | Viewport 300 tall | Every column has at least one skeleton and the columns reach the viewport height | all 3, geometry | VIRTUALIZER-104 skeleton cards fill every column to the viewport |
| VIRTUALIZER-104 | loader | loader at end | `isLoading` true | Loader under the first column at the tallest column's bottom; width `W - 2·spacing` | all 3, geometry | VIRTUALIZER-104 the waterfall loader sits under the first column |
| VIRTUALIZER-104 | spatial navigation | `getKeyRightOf`, `getKeyLeftOf` | Item in column 1 at row 2 | Right neighbour is the overlapping item in column 2 with the most overlap; left neighbour likewise | all 3, unit | VIRTUALIZER-104 right and left neighbours prefer the most overlapping item |
| VIRTUALIZER-104 | range | `getKeyRange` | Two corner items | Keys whose rectangle has more than half its area inside the union rectangle | all 3, unit | VIRTUALIZER-104 the spatial range selects items more than half inside the rectangle |
| VIRTUALIZER-104 | drop targets | only `on` | Pointer over the top edge of an item | Target `on` (never `before` or `after`); `root` on empty space | all 3, geometry | VIRTUALIZER-104 the waterfall offers only on-drop targets |
| VIRTUALIZER-104 | unknown key | `getLayoutInfo` | Missing key | `null` (SD-12) | all 3, unit | VIRTUALIZER-104 an unknown key returns null |

### 11.E TableLayout (105)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-105 | header sticky | `isSticky`, `zIndex` 1 | Scroll down 500 px | Header rectangle `y` in the viewport stays at `padding` | all 3, geometry | VIRTUALIZER-105 the header stays at the top of the viewport |
| VIRTUALIZER-105 | column widths | `columnWidths` map | Columns 100, 150 | Cell widths equal the map values | all 3, geometry | VIRTUALIZER-105 explicit column widths set cell widths |
| VIRTUALIZER-105 | sticky column | `stickyColumns` `{'name'}` | Horizontal scroll past the first column | Sticky cell stays visible, `zIndex` 2 | all 3, geometry | VIRTUALIZER-105 a sticky column stays visible when scrolled horizontally |
| VIRTUALIZER-105 | row heights | estimate 40, measured 56 | Rows with 56 px images | Body height equals the sum of measured rows | all 3, geometry | VIRTUALIZER-105 measured rows set the body height |
| VIRTUALIZER-105 | empty body | zero rows | Empty table | Body height equals the viewport height; no rows mounted | all 3, geometry | VIRTUALIZER-105 an empty body is as tall as the viewport |
| VIRTUALIZER-105 | loader width | loader row | Loader at end | Loader width equals the header width | all 3, geometry | VIRTUALIZER-105 the table loader matches the header width |
| VIRTUALIZER-105 | retained row | retained row outside range | `retain(['row-900'])` | Row 900 and its body mounted | all 3 | VIRTUALIZER-105 a retained row outside the window stays mounted |
| VIRTUALIZER-105 | row groups | `tablebody` and `tablefooter` | Both present | Footer below body with `gap` between | all 3, geometry | VIRTUALIZER-105 table row groups stack with the gap |
| VIRTUALIZER-105 | horizontal cells | cell virtualisation (CI-4) | Table wider than the viewport, cells beyond it | Cells beyond the viewport not mounted except sticky ones | all 3, geometry | VIRTUALIZER-105 cells outside the horizontal window are not mounted |
| VIRTUALIZER-105 | drop targets | row only | Pointer over a cell | Target is a `row` key, not a cell | all 3, geometry | VIRTUALIZER-105 table drop targets are rows |

### 11.F Custom layouts (106)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-106 | custom protocol | diagonal staircase layout | Host `Layout` subclass with three required methods | Mounted keys and positions as the host computed | all 3, geometry | VIRTUALIZER-106 a host layout mounts the keys it reports |
| VIRTUALIZER-106 | `shouldInvalidate` | true on scroll | Override returns `true` | Layout `update` called on every scroll; default does not | all 3, clock | VIRTUALIZER-106 shouldInvalidate true relayouts on each scroll |
| VIRTUALIZER-106 | optional `updateItemSize` absent | measurement | Layout lacks the method | Measurement ignored; no error | all 3 | VIRTUALIZER-106 a layout without updateItemSize ignores measurements |
| VIRTUALIZER-106 | layout replaced | runtime swap | `update({layout})` with a second layout | Old `virtualizer` is `null`; new layout's infos used; old measurements dropped | all 3 | VIRTUALIZER-106 replacing the layout detaches the previous one |
| VIRTUALIZER-106 | no drop protocol | `getDropTargetLayoutInfo` absent | `renderDropIndicator` supplied | `renderDropIndicator` never called | all 3 | VIRTUALIZER-106 a layout without drop geometry mounts no indicator |
| VIRTUALIZER-106 | invalid rectangle | `NaN` width | Layout returns `NaN` | No style written for that property; `reportError` once | all 3 | VIRTUALIZER-106 a non-finite rectangle writes no style and reports once |
| VIRTUALIZER-106 | nested positions | `parentKey` children | Child infos with `parentKey` | Child `left`/`top` relative to parent | all 3, geometry | VIRTUALIZER-106 child layout infos are positioned relative to their parent |

### 11.G Cross-family scenarios owned by this spec (110, 111)

The virtualised collection scenarios that listbox and grid list defer to the virtualiser (LISTBOX-011 and LISTBOX-112, GRID-LIST-112, listbox A-13) are owned here. Each uses the real listbox or grid-list behaviour and element through their public `source` option. The test imports `/build/behaviours/listbox.js` and `/build/behaviours/grid-list.js`. Menu, combobox and select (G-1 in each) are **deferred** and have no rows (CI-13).

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-110 | LISTBOX-011 | recycling keeps key meaning | Listbox `source` over 1,000 entries, 20 mounted; scroll | `aria-posinset` from entries index; key meaning kept for recycled elements | all 3, real | VIRTUALIZER-110 a virtualised listbox keeps key meaning under recycling (LISTBOX-011) |
| VIRTUALIZER-110 | LISTBOX-112 | select all and range across unloaded rows | Select `item-5`, shift-select `item-600` with `reveal` | Selection covers 5 to 600 from entries; unmounted rows selected | all 3, real | VIRTUALIZER-110 a range across unloaded rows selects by key (LISTBOX-112) |
| VIRTUALIZER-110 | keyboard reveal | End key | Focus first item, press End | Last entry revealed (`reveal`), focused, `aria-posinset` equals entries length | all 3, real | VIRTUALIZER-110 End reveals and focuses the last unmounted entry |
| VIRTUALIZER-110 | PageDown extents | `rectOf` for unmounted rows | PageDown from first item | Target is the item one viewport below, from layout rectangles | all 3, geometry | VIRTUALIZER-110 PageDown uses layout extents for unmounted rows |
| VIRTUALIZER-110 | unloaded pages | loader entries | Loader at end, request | `ui-load-more` once; selection survives appended entries | all 3, real | VIRTUALIZER-110 loading more keeps the selection of earlier entries |
| VIRTUALIZER-111 | GRID-LIST-112 | virtualised grid list | Grid-list `source`, arrow navigation across unmounted rows | `aria-rowcount` equals entries; `aria-rowindex` on mounted rows; navigation reveals | all 3, real | VIRTUALIZER-111 a virtualised grid list reports row counts and reveals across rows (GRID-LIST-112) |
| VIRTUALIZER-111 | retained focus | focused row retained | Focus a row, scroll with keyboard | Focused row stays mounted and focused | all 3, real | VIRTUALIZER-111 the focused grid row stays mounted while navigation moves on |

### 11.H Viewport sizing, styles and projections (112, 114)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-112 | CI-2 viewport sizing | attributes set | `viewport-width="300" viewport-height="200"` | Root `width: 300px`, `height: 200px` written | all 3, geometry | VIRTUALIZER-112 viewport attributes write functional width and height |
| VIRTUALIZER-112 | CI-2 conditional restore | attribute removed | Remove `viewport-height` | `height` restored to the host's value (absent) | all 3 | VIRTUALIZER-112 removing a viewport attribute restores the host height |
| VIRTUALIZER-112 | CSS-only host | no options | Root sized by host | No `width` or `height` written by the renderer | all 3 | VIRTUALIZER-112 a host-sized root receives no size from the renderer |
| VIRTUALIZER-112 | overflow both | `scrollDirection: 'both'` | Option | `overflow-x: auto`, `overflow-y: auto` | all 3 | VIRTUALIZER-112 both directions set both overflow longhands to auto |
| VIRTUALIZER-112 | overflow vertical | `'vertical'` | Option | `overflow-x: hidden`, `overflow-y: auto` | all 3 | VIRTUALIZER-112 vertical scrolling hides horizontal overflow |
| VIRTUALIZER-112 | overflow horizontal | `'horizontal'` | Option | `overflow-x: auto`, `overflow-y: hidden` | all 3 | VIRTUALIZER-112 horizontal scrolling hides vertical overflow |
| VIRTUALIZER-112 | padding reset | host padding | Root with host padding longhands | Padding longhands `0` while attached; original restored on destroy | all 3 | VIRTUALIZER-112 padding is reset while attached and restored on destroy |
| VIRTUALIZER-112 | non-finite content | `Infinity` size | `contentSize` infinite (layout test) | Region width and height removed, never `Infinity` written | all 3, unit | VIRTUALIZER-112 a non-finite content size writes no region size |
| VIRTUALIZER-114 | projection | orientation | Default list | `data-ui-orientation="vertical"` | all 3 | VIRTUALIZER-114 data-ui-orientation tracks the layout |
| VIRTUALIZER-114 | refused option | `rowSize: -1` | `options = {…}` | Throws `RangeError`; previous snapshot stays (P-4) | all 3 | VIRTUALIZER-114 a negative row size is refused and keeps the previous snapshot |
| VIRTUALIZER-114 | malformed attribute | `viewport-width="abc"` | Attribute set | Field absent; no size written; no throw (P-3) | all 3 | VIRTUALIZER-114 a malformed viewport attribute is ignored |
| VIRTUALIZER-114 | negative projection | no activity or result | Attach | `data-ui-activity`, `data-ui-result`, `data-ui-state` absent | all 3 | VIRTUALIZER-114 the renderer writes no activity, result or state projection |

### 11.I Scroll mechanics and DOM order (116)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-116 | scroll end (M2) | 300 ms | Scroll, advance 299 ms, then 1 ms (controlled clock) | Still `scrolling` at 299; `idle` at 300 | all 3, clock | VIRTUALIZER-116 scrolling ends 300 ms after the last scroll event |
| VIRTUALIZER-116 | scroll end extension | events inside 50 ms | Scroll at 0, 200, 250 ms | Timer extended, end at 550 ms, not 300 | all 3, clock | VIRTUALIZER-116 scroll events near the end extend the timer |
| VIRTUALIZER-116 | DOM order during scroll | order held | Scroll several windows | DOM order unchanged while `scrolling` | all 3, clock | VIRTUALIZER-116 DOM order is held while scrolling |
| VIRTUALIZER-116 | DOM order after scroll | settled | Scroll then end | DOM children equal layout order | all 3, clock | VIRTUALIZER-116 DOM order is restored to layout order once scrolling ends |
| VIRTUALIZER-116 | overscan | downward velocity | Scroll down twice | Window extended below; not above | all 3, clock | VIRTUALIZER-116 overscan extends the window in the direction of travel |

### 11.J Lifecycle ledger (115)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| VIRTUALIZER-115 | ledger | after detach | Attach, mount, remove | `expectReleased` baseline (attachments, observers, listeners, frames, timers, operations) | all 3, clock | VIRTUALIZER-115 a removed virtualiser releases every counted resource |
| VIRTUALIZER-115 | late frame | frame from old attachment | Detach with a frame queued, then reattach | Old frame dropped; `lateCallbacks` increases; new attachment unaffected | all 3, clock | VIRTUALIZER-115 a frame queued by a removed attachment is dropped |
| VIRTUALIZER-115 | observer | root and item observers | Attach with `shouldObserveItemSize`, remove | Observer count returns to baseline | all 3, clock | VIRTUALIZER-115 item observers are disconnected on removal |

### 11.K Named gaps (not counted)

| Row | Gap | What it would need |
| --- | --- | --- |
| U-1 | Window scrolling (`allowsWindowScrolling`) | A decision to support document scrolling (CI-10). Recorded as unsupported in VIRTUALIZER-012. |
| G-6 | Edge auto-scroll during a native drag | The drag session timer in `dnd.ts` calling `scrollBy` (CI-12), and a native drag. |
| G-5 | Screen-reader order and announcements of virtualised lists | Manual validation with a screen reader. |
| G-4 | Physical touch scrolling and OS long press | A physical device. |
| G-7 | Drop indicator appearance | Visual phase. |
| G-1-menu | Virtualised menu | Menu's own deferred row (CI-13). |
| G-1-combobox | Mounted-subset popups | Combobox's deferred row (CI-13). |
| G-1-select | Mounted-subset popups | Select's deferred row (CI-13). |

### 11.L Counts

Rows in 11.A to 11.J: 159 rows across 28 requirement IDs. Each row runs in three projects, so a full run is three times the case count. Rows marked `clock` use `controlledClock: true`, which the file sets for every case (browser-tests.md), and advance it explicitly. No row is `skip`, `fixme`, `fail` or `serial` (conventions section 9).

## 12. Assignment boundary

### 12.1 Allowed and forbidden paths

Allowed (assignment `allowedPaths`):

- `packages/design-system/src/behaviours/virtualizer/` (the controller `index.ts` and any helper files, including the layouts if placed there)
- `packages/design-system/src/elements/virtualizer.ts`
- `packages/design-system/tests/browser/virtualizer.spec.js`
- `packages/design-system/docs/components/virtualizer.md`
- `packages/design-system/docs/implementation/contracts/virtualizer.md` (this file)
- `packages/design-system/docs/implementation/reports/virtualizer.json`
- `packages/design-system/src/internal/virtual.ts` (the shared layout module, conventions section 1)

Forbidden shared paths (assignment `forbiddenSharedPaths`): root and package manifests, lockfile, `src/internal/` apart from `virtual.ts`, `src/elements/base.ts`, `tests/browser/support/`, Vite and Playwright configuration, `biome.json`, `src/index.ts`, and every `docs/implementation/` file except this contract and the report.

The worker does not edit `collection.ts`, `events.ts`, `state.ts`, `listbox`, `grid-list`, `dnd.ts`, or any other family. Every change those need is a proposal in section 13.2, for the orchestrator to make.

### 12.2 Browser test file and entries

- One file: `tests/browser/virtualizer.spec.js`, plain JavaScript, using `componentFile` from `./support/component-file.js` and `expectReleased` from `./support/diagnostics.js`, with `controlledClock: true` (section 11.A intro), `scripted: true`, and `tags: ['ui-virtualizer']`.
- Imports: `/build/elements/virtualizer.js` (element), `/build/behaviours/virtualizer.js` (direct attachment, layouts, geometry classes), `/build/behaviours/listbox.js` and `/build/behaviours/grid-list.js` (section 11.G only), `/build/testing/dnd.js` (section 11.A rows for drop targets, drop-zone A-1).
- The harness `styleOwnership` allowlist is the exact selector and property pairs of section 7.2:
  - `ui-virtualizer` (and `[data-ui-root]` for a directly attached root): `overflow-x`, `overflow-y`, `padding-top`, `padding-right`, `padding-bottom`, `padding-left`, `width`, `height`.
  - `[data-ui-part="render-region"]`: `position`, `width`, `height`.
  - `[data-ui-key]`: `position`, `display`, `top`, `left`, `right`, `width`, `height`, `overflow-x`, `overflow-y`, `z-index`, `opacity`, `transform`, `contain`.
- Listeners and globals the spec adds outside the fixture go through `trackHostCleanup`. Host listeners on fixture elements are preferred.
- `verifyReleased` is `expectReleased`.

### 12.3 Test port, commands and projects

- Port: `43254`. Output: `test-results/virtualizer`.
- Commands (conventions section 10): `npm run build:browser`, then the three-engine Playwright run with `--workers=1`, then `npx tsc -p tsconfig.json --noEmit`, then `npx biome check --error-on-warnings --no-errors-on-unmatched` on the allowed paths.
- Projects: `chromium`, `firefox`, `webkit` (`requiredProjects`). A missing engine is a blocker, not a pass.

### 12.4 Required outputs

- This contract, with the hash recorded after freeze.
- `docs/components/virtualizer.md` (consumer documentation of the element, the direct API, the layouts and the adapter in section 4).
- `docs/implementation/reports/virtualizer.json` in the worker-report format: requirement results by ID, case counts per engine, commands with exit statuses, changed paths, source differences, blockers.

### 12.5 Blockers for dispatch

None block the assigned implementation directly. Dispatch needs the orchestrator decisions in section 0, in particular CI-1 (root element), CI-2 (viewport sizing), CI-3 (no wrapper), CI-4 (nested views), CI-5 (callbacks), CI-6 (model type) and CI-9 (completion event). Without CI-2 the matrix cannot scroll a fixture and VIRTUALIZER-001 to 003 cannot be proved; without CI-4 the table cases in section 11.E cannot be proved.

## 13. Differences, proposals and approval

No difference in this section is approved. Each is orchestrator-classified until the orchestrator says otherwise.

### 13.1 Source differences (SD)

| ID | Source behaviour | Keel behaviour | Why | Affected rows |
| --- | --- | --- | --- | --- |
| SD-1 | React render props (`renderView`, `renderWrapper`, `useVirtualizerState`) | Plain callbacks (section 4.2) and a handle | No React in the tested graph (shared-rules section 1) | 001 to 006 |
| SD-2 | `VirtualizerItem` wrapper with `role="presentation"` and parent-relative style | No wrapper; the host element is positioned | Keeps roles on host elements (CI-3) | 001, 011 |
| SD-3 | `allowsWindowScrolling` virtualises against the page | Element viewport only | Window scrolling is outside the unstyled element boundary; recorded as unsupported (CI-10) | 012 (U-1) |
| SD-4 | Document-level capturing `scroll` listener so scrolling ancestors update `viewportOffset` | Only the root's own scroll listener; `viewportOffset` is not tracked | No window scrolling (SD-3) | 012 |
| SD-5 | Appends a probe to `document.body` to detect RTL scroll offsets | No probe; the spec's negative convention is used | A probe writes to the document (CI-11). Each engine proves RTL in VIRTUALIZER-006 | 006, 102, 103 |
| SD-6 | Two-pass scrollbar rule in `ScrollView.updateSize` | Same rule, bounded by the frame budget (section 10.1 step 6) | Parity, with the frame bound (CI-8) | 001, 012 |
| SD-7 | Observes direct children with `ResizeObserver` | Same | Parity (section 10.3) | 002 |
| SD-8 | DOM reorder deferred while scrolling | Same | Parity (section 10.4) | 116 |
| SD-9 | Non-finite sizes accepted into the layout | Refused (P-9) | A `NaN` height would produce `NaN` positions and styles | 002 |
| SD-10 | Test-environment branches (`process.env.NODE_ENV === 'test'`) in `Rect.intersects`, `getVisibleLayoutInfos`, `ScrollView.updateSize` | Omitted | Keel has no mocked-geometry mode; the measurements are real | 101, 001 |
| SD-11 | Deprecated `rowHeight`, `estimatedRowHeight`, `headingHeight`, `estimatedHeadingHeight`, `loaderHeight` | Not adopted; ignored (P-7) | New names only; nothing depends on the old ones | 102, 105 |
| SD-12 | `WaterfallLayout.getLayoutInfo` returns `undefined` for an unknown key | `null` | Consistent return type with the other layouts | 101, 104 |
| SD-13 | `UNSTABLE_getScrollAnchorInfo` is the only anchor hook and no pinned layout implements it | Same protocol shape, exposed as the `scrollAnchor` option (CI-7) | The audit's `anchorTo` and `scrollEndThreshold` names are not in the pinned code | 007, 008 |
| SD-14 | `contentChanged` is a context flag; the pinned React path never sets it | Set only when the model identity changes; no scroll reset | The pinned React path does not reset the offset; Keel keeps the same behaviour | 001, 007 |
| SD-15 | `ScrollView` writes the `overflow` shorthand and `padding: 0` | Longhands only (D-016) | A shorthand cannot be restored conditionally once a longhand changes | 112 |
| SD-16 | `role="presentation"` on `ScrollView` and `VirtualizerItem` | Not written | Roles are host-owned (CI-3) | 001 |
| SD-17 | `pointer-events: none` on the content while scrolling | Not written | An interaction suppression, not geometry; not in the functional geometry boundary | 116 |
| SD-18 | No `scrollToItem` in the pinned code (focus scrolls natively) | `reveal(key)` with nearest alignment (section 10.5) | Needed for listbox and grid-list `reveal` (section 4.8) | 003, 110, 111 |
| SD-19 | Refused React updates surface as render errors | Refused options throw and keep the previous snapshot (base rule, D-038) | Shared element behaviour | 114 |
| SD-20 | `_renderedContent` (`WeakMap` from content to rendered node) reuses a node for the same content | No cache; hosts receive `recycled` elements and `update` | A DOM element cannot be shared by two keys | 001, 005 |
| SD-21 | `opacity`, `transform` and `zIndex` are always written | Written only when not default | Fewer style writes; restoration stays exact | 112 |
| SD-22 | Scroll offset survives a React remount only through the parent | Reset on reconnect (CI-15) | A new attachment is a new scroll view | 014 |
| SD-23 | `persistedKeys` is a prop | `retain(keys)` is a command, not an option | Focus changes must not rebuild the option snapshot | 004 |
| SD-24 | Tables use `div` rows and cells, the React Aria `Table` is a `table` element | Same: rows and cells are `div`s with ARIA roles (native `table` cannot be absolutely positioned) | Native-first limit: the element cannot be virtualised as a native table. Recorded for the table family. | 105 |
| SD-25 | `TableLayout` reads `isStickyColumn` through a protected method | `stickyColumns` option (structured) | Subclassing is not a Keel extension point | 105 |

### 13.2 Proposals and issues needing orchestrator decisions

| ID | Proposal | Change needed | Owner of the change |
| --- | --- | --- | --- |
| X-1 | `data-ui-layout` values `waterfall`, `table` and `custom` | `state.ts` `STATE_EXTENSIONS['data-ui-layout']` gains values (additive). The virtualiser does not write `data-ui-layout` (section 9.1). | Orchestrator (`state.ts`) |
| X-2 | `ui-layout-change` event (CI-9) | `events.ts` gains `'ui-layout-change': { cancelable: false }` (additive) | Orchestrator (`events.ts`) |
| X-3 | `ui-load-more` reason values `end` and `start` | Documentation of the existing `{reason}` detail in `events.ts` (additive, no change of name) | Orchestrator (`events.ts` comment) |
| X-4 | `VirtualEntry` fields (CI-6) | Optional fields may be moved into `collection.ts` as `CollectionSourceEntry` extensions (additive) | Orchestrator (`collection.ts`), or stays in `virtual.ts` |
| X-5 | Package exports `./behaviours/virtualizer` and `./elements/virtualizer` | `package.json` entries at integration (conventions section 2) | Orchestrator |
| X-6 | Edge auto-scroll (CI-12) | The drag session owns the timer and calls `scrollBy` on the handle; no change to the renderer | drop-zone or orchestrator (`dnd.ts`) |
| X-7 | Drop-indicator element is host content, its positions are virtualiser geometry (section 5.9) | Confirm ownership: the collection family writes the indicator's markup, the renderer its geometry | Orchestrator |

### 13.3 Breaking changes

None. No existing family changes behaviour, API or DOM. The additions above are additive. The listbox and grid-list `source` option keeps its type, because `VirtualEntry` is assignable to `CollectionSourceEntry` (section 4.1). `dnd.ts` is not changed: the renderer consumes its existing `CollectionDropDelegate`.

### 13.4 Source gaps and corrections

- The slice gap (CI-14) and the audit correction (CI-7) are recorded here so that the freeze can close them. The audit chapter `Virtualizer and layouts` should read that `anchorTo` and `scrollEndThreshold` are not present in the pinned commit, and that anchoring is available through the source protocol. The orchestrator decides whether to edit the audit (it is not an allowed path for this worker).
- The API catalogue is the source of `VirtualizerState` and `useVirtualizerState` declarations (section 5.2), since the slice omits them.

### 13.5 Approval state

- Every CI, X, SD and P item above is unapproved. The worker cannot approve its own omissions (decision D-021).
- The matrix counts in section 11 are the worker's count, not a verified result. They change when the orchestrator resolves the decisions.
- The contract is ready for review, not for implementation, until the orchestrator sets `contract-ready`, records the hash and resolves at least CI-1 to CI-6, CI-8 and CI-9.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 2805fde. These amendments override anything above that conflicts with them.

- **A-1 (CI-1, CI-3, CI-4).** Accepted: the root is the scroll viewport (no `viewport` part); no wrapper element and no roles are added; nested views mount into `[data-ui-part="virtual-children"]`.
- **A-2 (CI-2).** Accepted. `viewportWidth` and `viewportHeight` are functional geometry options (CSS lengths), written by the component as owned inline `width`/`height` on the root and listed in the style ownership table and the harness `styleOwnership` allowlist. The browser-test rules name "sizing a virtualised surface" as permitted functional geometry. Unset, the host's CSS sizes the viewport, as in the source.
- **A-3 (CI-7, audit correction).** Recorded: the pinned `ListLayout` has neither `anchorTo` nor `scrollEndThreshold`, and no pinned layout implements `UNSTABLE_getScrollAnchorInfo`; the audit chapter is wrong on this. No `scrollAnchor` option is added. The `Layout` protocol keeps the source's optional anchor method, so a custom layout can implement it, and the renderer calls it exactly where the source's `Virtualizer` does.
- **A-4 (CI-9 rejected).** No `ui-layout-change` event. A frozen animation-frame clock is a test concern: tests advance the controlled clock and read `contentSize()`, `layoutInfo()` and `visibleRect()` from the handle. Public API is not added to make a test possible. If the pinned source exposes a host-facing callback for content-size or visible-rect changes, map that member instead and cite it; otherwise record no event.
- **A-5 (CI-6).** Accepted as additive, but `VirtualEntry` (extending `CollectionSourceEntry` with `type`, `parentKey`, `level`, `index`) lives in the family-owned `src/internal/virtual.ts` with the layouts; `src/internal/collection.ts` is not edited.
- **A-6 (CI-13).** Accepted. Listbox revision A-13 assigns the virtualised-listbox scenario to this spec. Build it by composing the existing listbox and grid-list `source` interface (mounted subsets) with the virtualizer, without changing listbox or grid-list code. If a scenario cannot be built without changing them, stop and return a contract issue.
- **A-7.** CI-8 (measurement bounds, with a case at the bound), CI-10 (no window scrolling, a recorded SD), CI-11 (direction from computed style), CI-12 (edge auto-scroll stays with the drag session in `dnd.ts`, a follow-up), CI-14 (members mapped from the catalogue and pinned source) and CI-15 are accepted.
- **A-8 (section 13.2 proposals).** `ui-load-more` detail reasons `end` and `start` are accepted (detail values, no registry change). New `data-ui-layout` values are rejected: the host chose the layout, so there is nothing to project. The drop-indicator ownership stays with the renderer (`renderDropIndicator`), as proposed. Package exports are added by the orchestrator at integration.
- **A-9.** SD-1 to SD-25 are recorded compatibility differences, not user-approved deviations. Every matrix row (159, adjusted for A-4 and A-8; state the final total) gets a case whose title starts with its requirement ID, with geometry asserted as measured rectangles against numbers derived from the source formulas. Raw `requestAnimationFrame` is not used; batching goes through the lifetime's `frame`. Run engines one at a time with one worker (D-048) on port 43254.
- **A-10.** Before implementing: delete your untracked draft, merge `components/implementation` into `comp/virtualizer`, and confirm the frozen hash.

## Orchestrator correction (revision 2)

Recorded at integration of `9d0fd3a` (first implementation `2748c69`).

- **A-R2-1 (matrix, process revision 2).** The consolidated matrix in `reports/virtualizer.json` (51 parameterised cases over all 28 requirements, none at zero) supersedes section 11. Partly covered rows are recorded as follow-ups for table and tree, which exercise them for real: 110 and 111 (selection across unloaded rows, PageDown extents, arrows, retained focus through a virtualised listbox and grid list), 010 (a model or layout replacement racing a measurement frame), 016 (full same-page rerun), 104, 105, 012 and 002 (more DOM geometry: spatial navigation, sticky columns, clipping, the oscillation bound). 116 uses a labelled synthetic scroll event.
- **A-R2-2.** C-1 (`display: block` on an inline root, SD-28), C-2 (source RTL negation, SD-27), C-3 (`rowSize` null, estimated 48), C-4 (the layout's `UNSTABLE_getScrollAnchorInfo` called where the source relayout calls it), C-5 (a foreign child in the region is reported once and left alone), C-7 and C-8 are implemented.
- **A-R2-3 (C-6, new command).** `renderDropIndicator` is mounted and positioned from `getDropTargetLayoutInfo`; the handle and element gain `setDropTarget(target | null)` for the drag session to drive it.
- **A-R2-4 (C-9).** The renderer does not refresh the composing collection after a mount change; the host calls the collection's `refresh()` after reveal and scroll (grid-list section 6.13), otherwise a recycled element's `aria-posinset` goes stale. Table and tree own this in their composition.
