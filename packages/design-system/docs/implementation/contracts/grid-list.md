# GridList implementation contract

Status: **DRAFT revision 0, written by the assigned worker (attempt `grid-list-1`). Not frozen.** The orchestrator freezes this file, records its hash in `status.json` and then tells the worker to implement. Everything marked **PROPOSAL (P-n)**, **SIMULATION**, **ISSUE (GL-nn)**, **source difference (SD-n)** or **observation (OB-n)** needs an orchestrator decision; the worker cannot approve its own omissions (section 13).

Reading order: sections 1 to 4 describe GridList as a component: what it is, the markup, the options and events, and how every source member maps. Section 5 defines the value channels. Section 6 is the interaction contract (focus, navigation, press, keys, links, actions, checkbox, loading, drag and drop), written as decision tables so the machines of section 8 can be checked against it. Section 7 gives DOM ownership, section 8 the state machines, sections 9 and 10 the public projections and resources. Section 11 is the acceptance matrix. Sections 12 and 13 are the assignment boundary and the register of differences, proposals and issues.

GridList is the same collection model as the integrated `listbox` family (contract revision 1, decisions D-045 and D-046) with grid semantics. This contract therefore does not restate what is identical. Where it says "as listbox 6.n" it means that section of `contracts/listbox.md` with the amendments of its orchestrator freeze (A-1 to A-15) applied, and the implementation uses the shared services those amendments name. What differs, and everything that exists only because rows may contain interactive descendants, is written out in full.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `grid-list`, GridList |
| Owned parts | `GridList`, `GridListItem`, `GridListSection`, `GridListHeader`, `GridListLoadMoreItem` (one custom element, markup parts: root, `item` (the row) with its `cell`, `section` with its `header`, `empty`, `load-more`, `status`; slots inside a cell: `label`, `description`, `selection-checkbox`, `drag-handle`, `link`) |
| Capabilities | K04 (modality), K05 (roving focus and child traversal), K06 (keyboard policy, typeahead), K07 (controlled and uncontrolled value channel), K08 (stable collection identity), K09 (selection policies), K17 (announcements), K18 (host-owned async loading), K22 (drag and drop), K28 (attachment lifecycle), K29 (public state projection) |
| Tag, entries | `ui-grid-list`; browser entry `/build/elements/grid-list.js`; direct attachment `/build/behaviours/grid-list.js` |
| Implementation level | 4 (composite interaction). Level 5 virtualisation is out of scope; section 6.13 states what GridList needs from a renderer (the same `source` interface as listbox) |
| Contract revision, hash | revision 0, hash `null` (`assignments-grid-list.json` has `sha256: null`, state `drafting`) |
| Target repository base | `601efb22d92b659222e08d88f24f8b3ebc9b3171`, branch `comp/grid-list`, worktree `/Users/andy/dev/keel/.worktrees/grid-list` |
| Integrated dependencies | `drop-zone` and the shared module `src/internal/dnd.ts` (with D-045 `DropSessionInfo` and `initialTarget`, D-053 keyboard-drop fixes) at the base commit; the integrated `listbox` family as the reference collection (its `source`, drag and drop adapter and loader are mirrored, not imported) |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Shared rules hash | `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract hash | `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions hash | `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief hash | `b2ebc4444f8b9b69f1c97d3c4a643555048819b5ab06d4cf872fdb2e9ae83835` |
| Source slice | `packages/design-system/docs/implementation/slices/grid-list.json` (180 records) |
| Test port, output | 43222, `test-results/grid-list` |

Source files read for this contract (all at the pinned commit, under `packages/`): `react-aria-components/src/GridList.tsx`, `Collection.tsx`, `DragAndDrop.tsx`, `useDragAndDrop.tsx`; `react-aria/src/gridlist/useGridList.ts`, `useGridListItem.ts`, `useGridListSection.ts`, `useGridListSelectionCheckbox.ts`; `react-aria/src/grid/useGridSelectionCheckbox.ts`, `useGridSelectionAnnouncement.ts`, `useHighlightSelectionDescription.ts`; `react-aria/src/selection/useSelectableItem.ts`, `useSelectableCollection.ts`, `useSelectableList.ts`, `ListKeyboardDelegate.ts`, `useTypeSelect.ts`; `react-aria/src/utils/openLink.tsx`, `useLoadMoreSentinel.ts`, `react-aria/src/interactions/useLongPress.ts`; `react-aria/src/dnd/useDraggableItem.ts`, `useDroppableCollection.ts`; `react-stately/src/list/useListState.ts`, `react-stately/src/selection/SelectionManager.ts`; the `react-aria/intl/grid/en-US.json` strings. Audit chapters: "Shared collection contract", "GridList" and "Drag and drop" of `docs/component-kit/reference/react-aria-audit.md`.

Nothing in this contract relies on the Adobe source beyond what those files state. Where Keel differs, section 13 says so.

### 1.1 What is being built, in one paragraph

GridList is a light-DOM enhancement of a host-rendered list of rows (optionally grouped in sections, optionally ending in a load-more sentinel). It is the collection to use when a row contains buttons, links, checkboxes, text fields or a drag handle, which a listbox option may not (listbox 2.5). The host owns the data, the markup and each row's stable `data-ui-key`. The controller owns the ARIA roles and states on the grid, rows and cells, one roving tab stop over the rows, the traversal of focusable children inside a row, the selection value channel, row press interpretation, typeahead, load-more signalling, selection announcements and the drag and drop integration. Child controls keep their own activation and editing; the controller handles only the keys that belong to the grid and never turns a child's activation into a row action. It never fetches, sorts, deletes or moves data: a selection change is a request, an action is a notification, a drop is a request whose outcome the host performs.

### 1.2 Evidence kinds used in this contract

Identical to listbox 1.2: `real` (trusted Playwright input), `sim-pointer`, `sim-ime`, `sim-dt` (constructed events, labelled SIMULATION), `geometry` (expectations derived from the measured unstyled layout, with the fixture asserting its own layout guard first), `host-subset` (a spec-defined renderer implements `source`), `clock` (controlled clock), `unit` (a pure exported function), `deferred` (needs the not-yet-integrated virtualizer). Playwright cannot produce physical touch, an operating-system IME or assistive technology; those are named gaps (11.4), not passes. A row whose real input cannot run in an engine lists the labelled twin that runs there.

## 2. Public anatomy

### 2.1 Element form

```html
<ui-grid-list id="files" aria-label="Files" selection-mode="multiple" selection-behavior="toggle" actions>
  <div data-ui-part="item" data-ui-key="report" data-ui-text="Quarterly report" data-ui-action>
    <div data-ui-part="cell">
      <input type="checkbox" data-ui-part="selection-checkbox">
      <span data-ui-part="label">Quarterly report</span>
      <span data-ui-part="description">12 pages</span>
      <button type="button">Share</button>
      <button type="button" data-ui-part="drag-handle">Drag</button>
    </div>
  </div>
  <section data-ui-part="section" data-ui-key="archive" aria-label="Archive">
    <div data-ui-part="header">Archive</div>
    <div data-ui-part="item" data-ui-key="old" data-ui-focus-mode="child" data-ui-arrow-navigation>
      <div data-ui-part="cell"><a data-ui-part="link" href="#old">Old notes</a><input type="text" aria-label="Rename"></div>
    </div>
  </section>
  <div data-ui-part="empty" hidden><div data-ui-part="cell">No files.</div></div>
  <div data-ui-part="load-more"><div data-ui-part="cell">Loading more files</div></div>
  <div data-ui-part="status"></div>
</ui-grid-list>
```

The element itself is the grid: the controller writes `role="grid"` on it, `role="row"` on every `item`, `role="gridcell"` on every `cell`, `role="rowgroup"` on every `section` and `role="presentation"` on every `header`. A host-written role is left alone only where this contract says so (7); otherwise it is overwritten and restored on destroy.

```js
import '/build/elements/grid-list.js';

const list = document.getElementById('files');
list.options = {
  selectedKeys: new Set(['report']),          // controlled; omit it (undefined) for uncontrolled
  disabledKeys: ['old'],
  dragAndDrop: { getItems: (keys) => [...keys].map((k) => ({ type: 'text/plain', data: k })), routes: ['reorder'], pointerDragSource: 'item' },
};
list.addEventListener('ui-value-request', (event) => {
  // event.detail.value is 'all' or an array of keys in collection order
  list.options = { ...list.options, selectedKeys: new Set(event.detail.value === 'all' ? allKeys : event.detail.value) }; // accept
});
list.addEventListener('ui-action', (event) => open(event.detail.key));   // dispatched on the row
list.addEventListener('ui-load-more', () => loadNextPage());
list.addEventListener('ui-drop', (event) => reorder(event.detail));
```

Host rendering of a dynamic list needs no descriptor protocol: the host adds, removes, reorders or hides `item` and `section` elements with ordinary DOM operations. The element base batches the mutations and calls `refresh()`, which rescans keys, repairs focus and projects. `box.refresh()` reconciles synchronously.

### 2.2 Direct attachment form

```js
import { attachGridList } from '/build/behaviours/grid-list.js';

const handle = attachGridList(document.querySelector('#plain-root'), {
  selectionMode: 'single',
  defaultSelectedKeys: ['report'],
  keyboardNavigationBehavior: 'arrow',
  onSelectionChange: (request) => request.value !== 'all' && request.value.length <= 1,   // false refuses (uncontrolled only)
  onAction: (detail) => open(detail.key),
});
handle.update({ selectionMode: 'multiple' });   // a complete snapshot; omitted fields revert to defaults
handle.focusKey('old');                          // command
handle.refresh();
handle.destroy();                                // idempotent
```

`attachGridList` requires a connected root and rejects a second attachment of the same behaviour on the same root (`Error: GridList is already attached`). The behaviour module has no top-level `window`, `document` or `HTMLElement` use and no registration.

### 2.3 Parts and selectors

All selectors are instance-scoped (`owned`, `part`, `optionalPart` from `controller.ts`): a part inside a nested instance root (`[data-ui-root]` or any `ui-*` descendant) belongs to that nested instance and is invisible to this grid list.

| Part | Selector | Required | Repeated | Rules |
| --- | --- | --- | --- | --- |
| Root | the `ui-grid-list` element, or the connected element passed to `attachGridList` | yes | no | Receives roles, the roving tab stop, keyboard, focus and typeahead listeners, the drop target registration and all root projections. `data-ui-root="grid-list"` is written by the lifetime. |
| `item` (row) | `[data-ui-part="item"]` | no | any number (zero is valid: the empty state) | `data-ui-key` required, non-empty, unique among items and sections (K08). Host element is a `div` or `li`. Label: `data-ui-text` if present, else the text of the `label` part, else normalised text content. Inert/disabled sources: `data-ui-disabled`, host `aria-disabled="true"`, `disabledKeys` (6.1). Optional per-row host attributes: `data-ui-action` (the row has an action, P-2 of listbox), `data-ui-focus-mode="row\|child"` (source `focusMode`, default `row`), `data-ui-arrow-navigation` (presence, source `allowsArrowNavigation`). Must contain exactly one `cell`. |
| `cell` | `[data-ui-part="cell"]` | yes, one per `item`, one inside `empty`, one inside an active `load-more` when it has content | one per owning part | Receives `role="gridcell"`. It is the host's content container (the source's `display: contents` cell). The controller creates no element, so the host supplies it (ISSUE GL-04, part vocabulary). |
| `label`, `description` | `[data-ui-part="label"]`, `[data-ui-part="description"]` inside a cell | no | at most one each per item | Name and description text slots. The controller generates an id for a missing one (`ui-grid-list-<n>`). |
| `selection-checkbox` | `[data-ui-part="selection-checkbox"]` inside a cell, on a native `<input type="checkbox">` | no | at most one per item | The source's `selection` checkbox slot (6.8). The controller owns its `checked`, `disabled` (only to add), `aria-label` and `aria-labelledby`. A checkbox inside a nested `ui-*` element is not found (instance boundary); use the native input. |
| `drag-handle` | `[data-ui-part="drag-handle"]` inside a cell, a native `<button type="button">` | no | at most one per item | The source's `drag` button slot (6.11). Present means keyboard and virtual drags start from it. Absent is allowed (SD-6). |
| `link` | `[data-ui-part="link"]` inside a cell, an `<a href>` | no | at most one per item | Makes the row a link row (6.9, ISSUE GL-05). The anchor is host content: focusable, a child of the row, navigates natively when used directly. The row action opens it. |
| `section` | `[data-ui-part="section"]` | no | any number | Groups items, `data-ui-key` required, unique among items and sections. Sections do not nest. A section may contain zero items. A section's items form one parent for reorder (6.11). |
| `header` | `[data-ui-part="header"]` | no | at most one per section | Visible heading of its section. Not focusable, not a row, not selectable. |
| `empty` | `[data-ui-part="empty"]` | no | at most one | Host content shown when the grid has no rows. The controller owns its `hidden`, its `role="row"`, `aria-rowindex="1"` and, through its `cell`, the gridcell. |
| `load-more` | `[data-ui-part="load-more"]` | no | at most one | The sentinel and optional progress content (6.12). Not a row while idle. |
| `status` | `[data-ui-part="status"]` | no | at most one | Persistent empty container for live announcements (D-005): drag and drop messages, selection announcements and, if enabled, loading and no-results messages. Missing means silent; nothing is injected. |

### 2.4 Invalid structure, identity and what happens

- **Missing, empty or duplicate `data-ui-key`** on an item or section, an item key equal to a section key: `CollectionError` naming the key. Direct attachment throws and leaves no lifetime behind. The element reports it with `reportError`, stays `data-ui-ready="false"` and retries on any subtree change, `.options` assignment or attribute change (D-025).
- **An item without exactly one `cell`**, an `empty` part without one `cell`, two `load-more`, `empty` or `status` parts, two `header` parts in one section, a section inside a section, an item inside an item, two `selection-checkbox`, `drag-handle`, `link`, `label` or `description` parts in one item, a `selection-checkbox` that is not an `input[type=checkbox]`, a `drag-handle` that is not a `button`, a `link` that is not an `a[href]`: `GridListStructureError` (a subclass of `CollectionError`), same handling.
- **Interactive descendants are not invalid** (contrast listbox 2.5). Their meaning for presses and keys is 6.6.
- **Dynamic invalidity** (a key becomes duplicate or empty, a cell disappears after a successful attach): not thrown out of the element's microtask. Reported once per distinct message with `reportError`, the last valid snapshot is kept (focus, selection and the tab stop stay coherent), the invalid elements' projections are skipped and the controller recovers on the first refresh that finds valid input. `data-ui-ready` stays `true` (SD-12 of listbox).
- **Keys are strings** (listbox SD-1). Numbers in options are coerced with `String(key)` and de-duplicated; any other type is a `TypeError`.
- **No required part exists.** An element with no rows is ready and shows its empty state. Optional parts are discovered by `refresh()`; adding or removing one never reattaches the controller (`structure()` returns `[]`).

### 2.5 Accessible names

The host names the grid with `aria-label` or `aria-labelledby` (host-owned, never written). The source warns when neither exists; Keel does not warn (no console output). A section is named by its `header` or its host `aria-label`. A row's name is described in 7.3. The selection checkbox and drag handle names are controller-written because the source writes them (7.3).

## 3. Public options, attributes, commands and events

### 3.1 Options (`GridListOptions`)

All options are optional. `update(options)` replaces the complete snapshot; an omitted field reverts to its default. Notification callbacks exist only on direct attachment; the element replaces them with the events in 3.4.

| Option | Attribute | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `selectionMode` | `selection-mode` | `'none' \| 'single' \| 'multiple'` | `'none'` | Invalid value: `TypeError` (direct) or ignored attribute (element). |
| `selectedKeys` | none | `Iterable<string \| number> \| 'all' \| undefined` | `undefined` | Defined at first attachment selects controlled mode, fixed per attachment. |
| `defaultSelectedKeys` | none | `Iterable<string \| number> \| 'all'` | empty | Applied once per attachment (also after reconnect, via `preserve`), never by `update()`. |
| `disallowEmptySelection` | `disallow-empty-selection` | boolean | `false` | |
| `selectionBehavior` | `selection-behavior` | `'toggle' \| 'replace'` | `'toggle'` | Source default. The runtime behaviour can switch to `toggle` after a touch long press (6.7). |
| `disabledKeys` | none | `Iterable<string \| number>` | empty | Plus host-marked rows (2.3). |
| `disabledBehavior` | `disabled-behavior` | `'all' \| 'selection'` | `'all'` | Source default (`GridListProps.disabledBehavior`). Unlike listbox this is a source member, so it is not a proposal here. |
| `layout` | `layout` | `'stack' \| 'grid'` | `'stack'` | Source default. `'grid'` forces the Tab navigation strategy (6.4). |
| `orientation` | `orientation` | `'vertical' \| 'horizontal'` | `'vertical'` | Source default. |
| `keyboardNavigationBehavior` | `keyboard-navigation-behavior` | `'arrow' \| 'tab'` | `'arrow'` | Source default. How focusable children inside a row are reached. |
| `disallowTypeAhead` | `disallow-type-ahead` | boolean | `false` | Source default. |
| `escapeKeyBehavior` | `escape-key-behavior` | `'clearSelection' \| 'none'` | `'clearSelection'` | Source default. |
| `shouldSelectOnPressUp` | `select-on-press-up` | boolean | `false` | Forced `true` while rows are draggable from the row (`dragAndDrop.getItems` set and `pointerDragSource` not `'handle'`; source: `!!dragState && pointerDragSource !== 'handle'`). |
| `autoFocus` | `auto-focus` | `boolean \| 'first' \| 'last'` | `false` | Attribute values `true`, `first`, `last`. Applied once per attachment (6.3). |
| `actions` | `actions` | boolean | direct: `Boolean(onAction)`; element: `false` | Every row has an action. With the per-row `data-ui-action` it replaces the source's presence test on `onAction` (listbox P-2, accepted by A-12). |
| `loading` | `loading` | boolean | `false` | Source `GridListLoadMoreItemProps.isLoading`. Host-owned. |
| `scrollOffset` | `scroll-offset` | number >= 0, finite | `1` | Source default (`GridListLoadMoreItemProps.scrollOffset`). |
| `dragAndDrop` | none | `GridListDragAndDrop \| undefined` | `undefined` | 6.11. |
| `source` | none | `ListBoxCollectionSource \| undefined` | `undefined` | Mounted-subset renderers (6.13), the same interface as listbox 6.12 (ISSUE GL-08). |
| `messages` | none | `Partial<GridListMessages>` | English (or the locale table of GL-03) | Selection, loading and no-results messages (6.14). Drag and drop strings come from `dnd.ts`. |
| `onSelectionChange(request)` | element: `ui-value-request` | `(request: SelectionRequest) => boolean \| void` | none | Returning `false` refuses an uncontrolled commit. |
| `onSelectionCommit(change)` | element: `ui-value-change` | `(change: SelectionChange) => void` | none | After an accepted change only. |
| `onAction(detail)` | element: `ui-action` | `(detail: ActionDetail) => void` | none | |
| `onLoadMore(detail)` | element: `ui-load-more` | `(detail: { reason: 'sentinel' }) => void` | none | |
| `onDragStart`, `onDragMove`, `onDragEnd`, `onDropEnter`, `onDropMove`, `onDropExit`, `onDropActivate`, `onDrop` | `ui-drag-start` (cancelable), `ui-drag-move`, `ui-drag-end`, `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate`, `ui-drop` (cancelable) | as listbox 3.1 and 3.4 | none | Flat callbacks, as listbox. |

```ts
interface GridListDragAndDrop {            // = ListBoxDragAndDrop plus one field
  getItems?(keys: ReadonlySet<string>): readonly DragItem[];
  getAllowedDropOperations?(): readonly DropOperation[];
  routes?: readonly DropRoute[];
  acceptedDragTypes?: 'all' | readonly DragType[];
  getDropOperation?(types: DragTypes, allowed: readonly DropOperation[], target: DropTarget): DropOperation;
  shouldAcceptItemDrop?(target: ItemDropTarget, types: DragTypes): boolean;
  dropActivateDelay?: number;               // default 800
  disabled?: boolean;                       // default false
  pointerDragSource?: 'item' | 'handle';    // source useDragAndDrop, default 'item'
}
interface GridListMessages {                // English defaults; see GL-03 for locale tables
  loadingMore: string; noResults: string;
  selectedItem: string;                     // "{item} selected."
  deselectedItem: string;                   // "{item} not selected."
  selectedCount: string;                    // "{count, plural, =0 {No items selected} one {# item selected} other {# items selected}}."
  selectedAll: string;                      // "All items selected."
  longPressToSelect: string;                // "Long press to enter selection mode."
  selectLabel: string;                      // "Select" (the selection checkbox name)
}
```

Not adopted as options, with the reason in 4.1 and 4.2: `shouldFocusWrap` and `shouldFocusOnHover` (not `GridListProps` members; the hook accepts `shouldFocusWrap` but the component never passes it), `UNSTABLE_focusOnEntry`, `keyboardDelegate`, `layoutDelegate`, `linkBehavior` (fixed `action`), `isVirtualized` (derived from `source`), `shouldUseVirtualFocus` and `filter` (autocomplete composition, not adopted).

Validation (identical for `attachGridList` and `update`): an invalid enum value, a non-finite or negative `scrollOffset`, `selectedKeys`/`defaultSelectedKeys`/`disabledKeys` that is neither `'all'` (for the first two) nor an iterable of strings and numbers, a `dragAndDrop.routes` entry outside `DropRoute`, a `pointerDragSource` outside its enum, or a control-mode switch throws `TypeError` and leaves state unchanged (disposition `rejected`). An element reports the same error through `reportError` and restores the last accepted snapshot (D-038).

### 3.2 Attributes and precedence

As listbox 3.2. The element declares `static attributeOptions` for the enum and boolean and number attributes in the table and `observedSubtreeAttributes = ['data-ui-text', 'data-ui-action', 'data-ui-disabled', 'data-ui-focus-mode', 'data-ui-arrow-navigation', 'aria-disabled', 'hidden', 'href']` so a host changing a row's label, action, disabled, focus mode, arrow navigation or hidden state, or a link target, is reconciled. The controller does not observe attributes it writes (`role`, `aria-selected`, `tabindex`, `inert`, `data-ui-state`, ...) except `aria-disabled` and `inert` through the ownership rule of 7.2.

### 3.3 Commands and readouts

| Name | Where | Meaning |
| --- | --- | --- |
| `update(options)`, `refresh()`, `destroy()` | handle | Standard shape. `refresh()` takes no argument (no view descriptor exists). |
| `focusKey(key, { preventScroll? })` | handle and element | Moves the focused row to `key` if it exists and is not inert; returns `true` on success. Does not change selection. It focuses the row element, or, for a row whose focus mode is `child`, its first focusable child. `focusKey(null)` clears the focused key and focuses the root. |
| `focusedKey`, `selectedKeys`, `selectionBehavior`, `isEmpty` | readouts | As listbox 3.3. `selectionBehavior` is the runtime behaviour. |

```ts
interface GridListHandle extends Controller<GridListOptions> {
  focusKey(key: string | null, options?: { preventScroll?: boolean }): boolean;
  readonly focusedKey: string | null;
  readonly selectedKeys: 'all' | ReadonlySet<string>;
  readonly selectionBehavior: 'toggle' | 'replace';
  readonly isEmpty: boolean;
}
```

A command on a destroyed handle returns `false` and does nothing; a readout keeps its last value. There is no `highlight` or `activateHighlighted` (virtual focus is not adopted, SD-2). Native `HTMLElement.focus()` on the root applies the entry rule of 6.3.

### 3.4 Events (exact)

All events bubble, are composed, use only names registered in `UI_EVENTS`, and are dispatched on the root unless stated. No new event name is needed. The detail types are those of listbox 3.4 (`SelectionRequest`, `SelectionChange`, `ActionDetail`, `LoadMoreDetail`, the three drag details, `DropRequest` with `route`), renamed `GridList*` where they carry the item.

| Event | Cancelable | Detail | Dispatched on |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `SelectionRequest` `{value, reason, originalEvent?}` | root |
| `ui-value-change` | no | `SelectionChange` `{value, reason}` | root |
| `ui-action` | no | `ActionDetail` `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey, originalEvent?}`; `element` is the row; `href` is the `link` part's `href` or `null` | the **row** (bubbles to the root; one dispatch) |
| `ui-load-more` | no | `{ reason: 'sentinel' }` | root |
| `ui-drag-start` | yes | `GridListDragStart` (`DragStartDetail` plus `key`, `element`, `keys`) | the dragged row |
| `ui-drag-move`, `ui-drag-end` | no | as above | the dragged row |
| `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate` | no | `dnd.ts` details | root |
| `ui-drop` | yes | `GridListDropRequest` | root |

`SelectionReason` is `'pointer' \| 'touch' \| 'pen' \| 'keyboard' \| 'virtual' \| 'select-all' \| 'escape' \| 'focus' \| 'drop'` (D-046). A selection made through the selection checkbox carries the reason of its input modality (`pointer`, `keyboard`, `virtual`). `ActionDetail.reason` is `'pointer' \| 'touch' \| 'pen' \| 'keyboard' \| 'virtual' \| 'double-click'`.

**Ordering and counts.** Exactly as listbox 3.4: one `ui-value-request` per eligible gesture, then one `ui-value-change` after acceptance; nothing for an unchanged result; `ui-action` after any request of the same gesture; `update()`, `refresh()` and reconnect never emit a request; `ui-drag-end` is last in a drag and a drop is `ui-drop`, `ui-drop-exit`, `ui-drag-end`. A child control's own events (a button `click`, an input `input`) are never suppressed or replaced by the controller.

## 4. API mapping (source member to Keel)

Classifications: `behaviour`, `native-platform`, `host-rendering`, `framework-integration`, `appearance`, `compatibility`, `internal-extension`. Dispositions: **implement**, **native equivalent**, **integration deferred**, **appearance deferred**, **difference** (an SD-n, P-n or OB-n in section 13), **other family** (4.5), **not adopted**. Requirement columns give the numeric part of `GRID-LIST-nnn`.

### 4.1 `GridList` component, contexts and `GridListProps`

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `GridList` | Grid of rows with interactive descendants; also rendered inside Autocomplete | behaviour | `ui-grid-list` element and `attachGridList` | Canonical controller plus thin element | 014, 111 | implement; autocomplete composition not adopted (SD-2) |
| `GridListContext` | React context supplying props | framework-integration | none: the explicit `.options` or direct options | | none | integration deferred |
| `ListStateContext` (supplied to items) | `ListState` for descendants | framework-integration | handle readouts `selectedKeys`, `focusedKey`, `isEmpty`, `selectionBehavior` | Read-only | 111 | difference (listbox SD-2) |
| `selectionMode` | `none` \| `single` \| `multiple`; default none | behaviour | option, attribute `selection-mode` | `aria-multiselectable`, `aria-selected` projected | 001 | implement |
| `selectedKeys`, `defaultSelectedKeys` | Controlled and uncontrolled `'all'` or iterable | behaviour | options | Defined at first attach selects controlled mode, fixed per attachment | 001, 006 | implement |
| `onSelectionChange` | Called with `Selection` when it changes | behaviour | `ui-value-request` then `ui-value-change` (3.4) | Request first, commit after; equal results emit nothing | 001, 006 | implement; cancelable request (listbox SD-3) |
| `disallowEmptySelection` | Blocks an empty result | behaviour | option, attribute | Pure policy (5.3) | 001, 103 | implement |
| `selectionBehavior` | `toggle` default; `replace` selects on focus and uses modifiers | behaviour | option, attribute | Base value; runtime value may switch (6.7) | 001, 104 | implement |
| `disabledKeys` | Rows that cannot be selected, focused or interacted with (per `disabledBehavior`) | behaviour | option | Plus host-marked rows (2.3) | 005 | implement |
| `disabledBehavior` | `all` default \| `selection` | behaviour | option, attribute | 6.1, 6.10 | 005, 115 | implement |
| `layout` | `stack` default \| `grid`; `grid` forces tab navigation (`keyboardNavigationBehavior: layout === 'grid' ? 'tab' : keyboardNavigationBehavior`) | behaviour | option, attribute | `data-ui-layout` projected | 012, 013, 110 | implement; forced rule kept (OB-1) |
| `orientation` | `vertical` default \| `horizontal` | behaviour | option, attribute | `data-ui-orientation` | 012, 110 | implement |
| `keyboardNavigationBehavior` | `arrow` default \| `tab`: how children inside rows are reached | behaviour | option, attribute `keyboard-navigation-behavior` | 6.4 | 002, 013 | implement |
| `disallowTypeAhead` | Disables typeahead; default false (`GridListProps`, passed to the hook) | behaviour | option, attribute `disallow-type-ahead` | 6.4 | 103 | implement |
| `escapeKeyBehavior` | `clearSelection` default \| `none` | behaviour | option, attribute | 6.4 | 103 | implement |
| `shouldSelectOnPressUp` | Select on release rather than press; the item forces it while draggable from the row | behaviour | option, attribute `select-on-press-up` | Forced true while rows are draggable from the row | 104, 106 | implement |
| `autoFocus` | `boolean \| 'first' \| 'last'` | behaviour | option, attribute `auto-focus` | Once per attachment, after rows exist | 102 | implement |
| `onAction` | Called with the key on an action; its presence decides primary or secondary action semantics | behaviour | `ui-action` on the row (3.4); option `actions`, row `data-ui-action` | One dispatch serves the grid-level and row-level handler | 004, 104, 009 | implement (listbox P-2) |
| `dragAndDropHooks` | Hooks object from `useDragAndDrop` | behaviour | option `dragAndDrop` plus flat drag and drop callbacks | 6.11 | 010, 106, 107 | implement; shape is a difference (listbox SD-8) |
| `renderEmptyState` | Render prop shown when empty, wrapped in a row and gridcell | host-rendering | host `[data-ui-part="empty"]` with its `cell` | The controller owns `hidden`, `role`, `aria-rowindex` | 007 | implement |
| `UNSTABLE_focusOnEntry` | Experimental: focus first or last row on keyboard entry | internal-extension | none | | none | not adopted (SD-3) |
| `items`, `children`, `dependencies` | Static children or dynamic items with a render function and cache invalidation | host-rendering | the host renders `item` and `section` elements; `refresh()` reconciles | Identity is `data-ui-key` | 008, 011 | native equivalent (host rendering) |
| `id` | Grid element id; row ids derive from it | native-platform | host `id` on the root | Host-owned. Row ids are controller-generated only when needed (7.1) | 101 | native equivalent |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | Names and describes the grid | native-platform | the same host attributes on the root | Host-owned, never written | 101 | native equivalent |
| `className`, `style`, `render`, `slot` | Class, inline style, DOM render function, slot name | appearance, framework-integration | none: host classes and selectors on the projections (9) | The controller writes no class or style | none | appearance deferred / integration deferred |
| `dir`, `lang`, `hidden`, `inert`, `translate` | Global attributes | native-platform | the same attributes; `dir` and `lang` drive RTL and the typeahead locale; `hidden` and `inert` on a row exclude it from navigation | Host-owned | 012, 103 | native equivalent |
| `suppressHydrationWarning` | React hydration flag | framework-integration | none | | none | integration deferred |
| `GlobalDOMAttributes<HTMLDivElement>` event props: `onClick`, `onAuxClick`, `onContextMenu`, `onDoubleClick`, `onMouseDown`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseOut`, `onMouseOver`, `onMouseUp`, `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart`, `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerEnter`, `onPointerLeave`, `onPointerOver`, `onPointerOut`, `onScroll`, `onWheel`, `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration`, `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart`, each with the `Capture` variant | React synthetic handlers | native-platform | `addEventListener` with `capture` true or false on the root | Host listeners. The controller's own listeners stop propagation only where 6.4 and 6.11 say so | none | native equivalent (the complete group; no other member exists in the slice) |

### 4.2 `AriaGridListProps`, hook options and hook-level behaviour used by the component

| Source member | Source behaviour or default | Classification | Keel surface | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `AriaGridListProps.keyboardNavigationBehavior`, `escapeKeyBehavior`, `autoFocus`, `onAction`, `disabledBehavior`, `shouldSelectOnPressUp`, `items`, `disabledKeys`, `selectionMode`, `disallowEmptySelection`, `selectedKeys`, `defaultSelectedKeys`, `onSelectionChange`, `id`, `aria-*` | The same members as 4.1 reached through the hook type | behaviour, native-platform | as 4.1 | | as 4.1 | as 4.1 |
| `isVirtualized` | Writes `aria-rowcount`, `aria-colcount="1"` on the grid and `aria-rowindex` on rows | behaviour | derived: true when `source` is set | 6.13 | 112 | implement |
| `keyboardDelegate`, `layoutDelegate` | Pluggable navigation and geometry | internal-extension | none public. The default delegate semantics are 6.4 via the shared `createListDelegate` | | 012 | implement (default only) |
| `shouldFocusWrap` | Hook option; `GridList` never passes it | behaviour | none | | none | not adopted: navigation never wraps (SD-3) |
| `linkBehavior` | Hook option, default `action`; `GridList` never passes it | behaviour | fixed `action` (not an option) | 6.1, 6.9 | 009 | implement |
| `disallowTypeAhead` (hook) | See 4.1 | behaviour | option | | 103 | implement |
| `UNSTABLE_focusOnEntry` | See 4.1 | internal-extension | none | | none | not adopted |
| `allowsTabNavigation` (derived `collection.size === 0`), `disallowSelectAll` (derived `size === 0`), `selectOnFocus` (derived `selectionBehavior === 'replace'`), `scrollRef`, `linkBehavior` | `useSelectableCollection` options with source values | internal-extension | derived, not options: empty grid is a normal tab stop (6.3); select all is not offered when empty (6.4); select on focus follows the runtime behaviour (6.2) | | 007, 102, 103 | implement (derived values) |
| `useHasTabbableChild` | The empty grid is tabbable unless its empty state holds a tabbable element | behaviour | root `tabindex` rule (6.3) | | 007, 102 | implement |
| `useHighlightSelectionDescription` | Describes "Long press to enter selection mode." on touch when replace behaviour has actions | behaviour | root `aria-description`, 6.14 | | 109 | implement (ISSUE GL-03 for the string) |
| `useGridSelectionAnnouncement` | Announces selection changes through a global live region | behaviour | the `status` part, 6.14 | The source's global live region is not allowed (D-005) | 109 | implement; difference (SD-8) |
| `useGridList` console warning without `aria-label` | Developer warning | framework-integration | none | | none | not adopted |

### 4.3 `GridListRenderProps` and item render props (public state)

| Source member | Source selector | Classification | Keel projection | Source of truth | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `GridListRenderProps.isEmpty` | `[data-empty]` | behaviour | root `data-ui-state="empty"` and the `empty` part shown | collection snapshot (zero rows) | 007, 110 | implement; definition as listbox P-6 |
| `isFocused` | `[data-focused]` | native-platform | `:focus-within` on the root | browser | 102 | native equivalent |
| `isFocusVisible` | `[data-focus-visible]` | native-platform | `:has(:focus-visible)` on the root | browser | 102 | native equivalent |
| `isDropTarget` | `[data-drop-target]` | behaviour | root `data-ui-drop-target="root"` | shared module | 107 | implement |
| `layout`, `orientation` | `[data-layout]`, `[data-orientation]` | behaviour | root `data-ui-layout`, `data-ui-orientation` | options | 110 | implement |
| `state` (`ListState`) | none | framework-integration | handle readouts (3.3) | | 111 | difference (listbox SD-2) |
| `GridListItemRenderProps.isHovered` | `[data-hovered]` | native-platform | `:hover` | browser | none | native equivalent (listbox SD-9) |
| `isPressed` | `[data-pressed]` | behaviour | row token `pressed` | gesture machine | 104, 110 | implement |
| `isSelected` | `[data-selected]` | behaviour | row token `selected`, `aria-selected` | selection | 001, 110 | implement |
| `isFocused` | `[data-focused]` | native-platform | `:focus` on the row | browser | 102 | native equivalent |
| `isFocusVisible` | `[data-focus-visible]` | native-platform | `:focus-visible` on the row | browser | 102 | native equivalent |
| `isFocusVisibleWithin` | `[data-focus-visible-within]` | native-platform | `:has(:focus-visible)` on the row (a child control holds focus) | browser | 003 | native equivalent; no new extension (OB-4) |
| `isDisabled` | `[data-disabled]` | behaviour | row token `disabled` and `aria-disabled="true"`; `data-ui-unavailable="true"` when only selection is disabled | policy | 005, 110 | implement |
| `selectionMode` | `[data-selection-mode]` | appearance | none: the host owns its `selection-mode` attribute; the root has `aria-multiselectable` | | none | appearance deferred (listbox SD-10) |
| `selectionBehavior` | none | behaviour | readout (3.3) | | 104, 111 | implement |
| `allowsDragging`, `isDragging`, `isDropTarget` | `[data-allows-dragging]`, `[data-dragging]`, `[data-drop-target]` | behaviour | `draggable` on the row (shared module), `data-ui-dragging="true"`, `data-ui-drop-target` (`on`, `before`, `after`) | shared module | 106, 107, 110 | implement |
| `id` | none | behaviour | `data-ui-key` | host | 101 | native equivalent |
| `state` (item) | none | framework-integration | handle readouts | | 111 | difference |

### 4.4 `GridListItem`, `GridListSection`, `GridListHeader`, `GridListLoadMoreItem`, item hook

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `GridListItem` | Row with a gridcell; `role="row"`; link row when `href` | behaviour | `[data-ui-part="item"]` with its `cell` | Host element, controller attributes | 001 to 009 | implement |
| `GridListItemProps.id` | Item key | behaviour | `data-ui-key` | Host; unique, non-empty | 008, 114 | implement; key is a string (listbox SD-1) |
| `value` | Source object | host-rendering | none | | none | native equivalent |
| `textValue` | Typeahead text and the row's `aria-label` | behaviour | `data-ui-text`, else the `label` part's text, else text content | Host | 101, 103 | implement |
| `isDisabled` | Row disabled | behaviour | `data-ui-disabled` or host `aria-disabled="true"` on the row (or `disabledKeys`) | Host-owned | 005 | implement |
| `onAction` | Row action; also decides primary or secondary action semantics by presence | behaviour | `ui-action` on the row; `data-ui-action` declares an action (listbox P-2) | Host | 004, 104 | implement |
| `focusMode` | `row` default \| `child`: focusing the row moves focus into its first tabbable child | behaviour | row attribute `data-ui-focus-mode` | Host-owned, observed | 003 | implement |
| `allowsArrowNavigation` | Rows support ArrowUp and ArrowDown from a child even under tab navigation | behaviour | row attribute `data-ui-arrow-navigation` (presence) | Host-owned, observed | 003 | implement |
| `href`, `hrefLang`, `target`, `rel`, `download`, `ping`, `referrerPolicy` (`LinkDOMProps`) | Synthetic link attributes on the row (`data-href`, ...) | native-platform | the same native attributes on the row's `link` part anchor | Host-owned | 009 | native equivalent; form is ISSUE GL-05 |
| `routerOptions` | Options for the configured client router | framework-integration | none: client routing is the host's `click` listener (6.9) | | 009 | integration deferred (listbox SD-5) |
| `onHoverStart`, `onHoverEnd`, `onHoverChange` | Hover callbacks | native-platform | native `pointerenter`, `pointerleave`, `:hover` | Host listeners | none | native equivalent |
| `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp`, `onClick` | Press phases | native-platform | native pointer, key and click events; host-visible results are `ui-value-request` and `ui-action` | | 004, 104 | native equivalent (listbox SD-4) |
| `onFocus`, `onBlur`, `onFocusChange` (item) | Row focus | native-platform | native `focusin`, `focusout` on the row | | 102 | native equivalent |
| `onKeyDown`, `onKeyUp` | Key handlers | native-platform | native listeners | Host | 003 | native equivalent |
| `className`, `style`, `children`, `render` (item) | | appearance, host-rendering, framework-integration | none | | none | appearance deferred |
| `GlobalDOMAttributes` (item, without `onClick`) | | native-platform | same native group as 4.1 on the row | | none | native equivalent |
| `useGridListItem` / `AriaGridListItemOptions.node`, `isVirtualized`, `shouldSelectOnPressUp`, `hasChildItems` | Hook inputs | framework-integration, behaviour | `node` is the row element; `isVirtualized` is `source`; `shouldSelectOnPressUp` is the option; `hasChildItems` is tree-only | | 112 | implement; `hasChildItems` not applicable |
| `GridListItemAria.rowProps` | `role="row"`, `aria-label`, `aria-labelledby`, `aria-selected`, `aria-disabled`, `id`, `tabIndex`, focus and key handlers, `aria-rowindex` when virtualised | behaviour | the roles and ARIA of section 7 | controller | 101 | implement |
| `gridCellProps` | `role="gridcell"`, `aria-colindex="1"` | behaviour | on the `cell` part (`aria-colindex` only with `source`) | controller | 101, 112 | implement |
| `descriptionProps` | slot id for `Text slot="description"` | behaviour | the `description` part id | controller | 101 | implement |
| `SelectableItemStates.isPressed`, `isSelected`, `isFocused`, `isDisabled`, `allowsSelection`, `hasAction` | Derived interactivity | behaviour | internal policy (6.1); not public | | 004, 005 | implement |
| `useGridListSelectionCheckbox` | Checkbox `id`, `aria-label` "Select", `aria-labelledby` checkbox id plus row id, `isSelected`, `isDisabled = !canSelectItem`, `onChange = toggleSelection` (always toggle) | behaviour | `selection-checkbox` part (6.8) | controller | 105 | implement |
| `getDraggableItemSlotProps`, `useDraggableItem(hasDragButton)` | The drag `Button slot="drag"` gets the label "Drag {item}" or "Drag {count} selected items"; pointer drag from the row (`item`) or from the handle (`handle`); `pointer-events: none` on the button in item mode | behaviour | `drag-handle` part (6.11) | controller, shared module | 106 | implement; the style write is not allowed (OB-3) |
| `GridListSection` | `role="rowgroup"` with `aria-label` or `aria-labelledby` the header's row header | behaviour | `[data-ui-part="section"]` | Host element, controller attributes | 007, 101 | implement |
| `GridListSectionProps.id` | Section key | behaviour | `data-ui-key`, required | Host | 007 | difference (listbox SD-11) |
| `GridListSectionProps.value`, `children`, `dependencies`, `items`, `aria-label` | Dynamic rendering, group name | host-rendering, native-platform | none, host `aria-label` on the section | Host-owned | 007 | native equivalent |
| `className`, `style`, `render` (section, header, loader) | | appearance, framework-integration | none | | none | appearance deferred |
| `GridListHeader` | A `role="row"` header whose children sit in a `role="rowheader"` wrapper, `id` generated | behaviour | `[data-ui-part="header"]` | controller writes `role="presentation"` and an id; the section's `aria-labelledby` points at it | 007, 101 | difference (SD-5) |
| `GridListHeaderContext` | Context for the header | framework-integration | none | | none | integration deferred |
| `GridListHeaderProps` (`DOMProps`, `id`, global attributes) | | native-platform | host attributes on the header | Host | none | native equivalent |
| `GridListLoadMoreItem` | Zero-size inert sentinel always rendered; a loading row only while `isLoading` and it has children | behaviour | `[data-ui-part="load-more"]` | Host element; controller observes it and, while loading and with content, writes `role="row"` | 011, 108 | implement |
| `GridListLoadMoreItemProps.onLoadMore` | Called on every intersecting report | behaviour | `ui-load-more`, single-flight | 6.12 | 108 | implement; difference (listbox SD-14, P-3) |
| `isLoading` | Renders the loading row | behaviour | option `loading`; `data-ui-activity` on the part | Host-owned | 108 | implement |
| `scrollOffset` | Default 1 | behaviour | option, attribute | 6.12 | 108 | implement |
| `children` (loader) | Spinner content | host-rendering | host content of the part | | 108 | native equivalent |
| `LoadMoreSentinelProps.direction`, `collection` | Omitted by `Omit<..., 'collection' \| 'direction'>` | | none | | none | not applicable |

### 4.5 Slice records that belong to other families or are vocabulary

| Records | Disposition |
| --- | --- |
| `Button`, `ButtonProps`, `ButtonRenderProps`, `AriaButtonProps`, `AriaBaseButtonProps`, `LinkButtonProps` | other family: `button`. Buttons inside rows are host content (an interactive descendant, 6.6); the `drag-handle` is a native button. |
| `ComboBox`, `ComboBoxProps`, `ComboBoxRenderProps`, `AriaComboBoxProps`, `ComboBoxValidationValue`, `MenuTrigger`, `MenuTriggerProps` (both), `MenuTriggerAction`, `MenuTriggerType`, `OverlayTriggerProps` | other families: `combobox`, `menu`, `popover`. Any of them may be a child of a row; their parts are a nested instance (6.6). |
| `NumberField`, `NumberFieldProps`, `NumberFieldRenderProps`, `NumberFieldState`, `AriaNumberFieldProps`, `ChangeValueType`, `ValueType`, `ValidationResult`, `ValidationState` | other family: `number-field`, `form`. A number input in a row follows the editable-child policy (6.6). |
| `TreeState` | other family: `tree` (the item hook accepts a tree state; GridList uses `ListState`). |
| `Filter`, `useFilter`, `Collection` (function), `CollectionProps`, `ContextValue`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderFunction`, `DOMRenderProps`, `RenderProps`, `StyleRenderProps`, `SlotProps`, `Keyboard` (RAC part) | framework-integration, appearance or other family (`autocomplete` owns `useFilter`; `keyboard` shared part). |
| `FocusableElement`, `FocusableOptions`, `FocusableProps`, `FocusEvents`, `HoverEvent`, `HoverEvents`, `KeyboardEvent`, `KeyboardEvents`, `KeyboardProps`, `KeyboardShortcutBindings`, `PressEvent`, `PressEvents`, `LongPressEvent` | native event shapes (`PressEvent.continuePropagation` has no counterpart, D-022). |
| `Key`, `Selection`, `SelectionMode`, `SelectionBehavior`, `DisabledBehavior`, `Orientation`, `Node`, `Collection` (stately), `MultipleSelectionManager`, `FocusState`, `ListState`, `Item`, `ItemProps`, `SectionProps` (both), `AriaOptionProps`, `OptionAria`, `useOption` | vocabulary and hook-level members, mapped in 4.1 to 4.4 and section 5. `Selection` is `'all' \| ReadonlySet<string>` (`collection.ts`). |
| `DragAndDrop`, `DragAndDropHooks`, `DragAndDropOptions`, `useDragAndDrop`, `DraggableCollection{Start,Move,End}Event`, `DragStartEvent`, `DragMoveEvent`, `DragEndEvent`, `DroppableCollection{Drop,Enter,Exit,InsertDrop,OnItemDrop,Reorder,RootDrop}Event`, `DropEnterEvent`, `DropExitEvent`, `DropEvent`, `DroppableCollectionOptions`, `DroppableCollectionResult`, `DroppableItemOptions`, `DroppableItemResult`, `DraggableCollectionOptions`, `DraggableItemProps`, `DraggableItemResult`, `DragItem`, `DragTypes`, `DropItem`, `TextDropItem`, `FileDropItem`, `DirectoryDropItem`, `DropOperation`, `DropPosition`, `DropTarget`, `ItemDropTarget`, `RootDropTarget`, `DropTargetDelegate`, `ListDropTargetDelegate`, `DraggableCollectionState`, `DroppableCollectionState`, `DroppableCollectionStateOptions` | implement through `dnd.ts` (6.11). Keel's detail types are the `dnd.ts` ones; the source events' `type` field has no counterpart. |
| `DropIndicator`, `DropIndicatorProps`, `DropIndicatorRenderProps`, `DropIndicatorAria`, `DragPreviewRenderer`, `DragPreviewProps` | host-rendering and appearance: no indicator row or preview element is created (the source renders hidden `role="row"` drop indicator buttons for assistive technology; Keel's keyboard sessions are announced through `dnd.ts`, SD-7). |

## 5. Value channels, selection algebra and the form contract

### 5.1 Channels

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Selection (committed keys) | `selectedKeys` (not `undefined`) at first attachment, fixed for the attachment | `defaultSelectedKeys`, applied once per attachment (also after reconnect, through `preserve`) | `ui-value-request` (cancelable) | Controlled: the host assigns `.options` or calls `update()` with a changed `selectedKeys`; that is the only acceptance, no timeout. Uncontrolled: not cancelling the request commits it. `ui-value-change` follows an accepted request | A new attachment re-applies the default. No form reset participates | none (5.5) |
| Focus (focused row key) | none | none | none | Controller-owned: moved by user input, commands and recovery (6.3). Which element holds DOM focus (the row or one of its children) is a native observation, not a channel | New attachment starts with no focused key | none |
| Runtime selection behaviour | none | the `selectionBehavior` option | none | Controller-owned: switches `replace` to `toggle` on a touch long press and back when the selection empties or the option changes (6.7) | New attachment starts from the option | none |
| Loading intent | `loading` | `false` | none (host input only) | Host sets it; the controller reflects it (6.12) | New attachment | none |
| Drag keys, drop target | none | none | `ui-drag-*`, `ui-drop*` | Shared module owned | Session end | none |
| Announced selection | none | the selection at attach | none | Controller-owned memory of the last announced selection, used only to word announcements (6.14) | New attachment | none |

Selection and focus are independent. A refused or pending selection request never blocks focus movement, and a focus movement never changes selection except through the `replace`-mode rule of 6.2 (select on focus), which is itself a request. Selection of a row never moves focus into the row or its children.

### 5.2 Representation, algebra and request protocol

Identical to listbox 5.2, 5.3 and 5.4, using the shared `extendSelection`, `applySelection`, `selectAll`, `clearSelection`, `selectionDetail` and `toSelection` of `collection.ts` (A-1): committed selection is `'all'` or a set of string keys; supplied keys absent from the DOM or on disabled rows are kept and never pruned; `aria-selected` is projected on present rows that can be selected (6.1); `'all'` is a policy over present selectable rows, including rows loaded later; hidden (filtered) rows stay in the full collection for `'all'` and are not navigable (listbox P-7); request and change `value` is `'all'` or an array in collection order; `extend` replaces only the previous range and keeps non-contiguous keys; controlled acceptance, silent commits of a different accepted value, obsolete pending requests, uncontrolled veto and the synchronous-accept ordering are as listbox 5.4. `ui-value-change` is emitted only for a change that began as a request in this attachment.

The selection checkbox (6.8) and the keyboard, press, escape and select-all gestures all create requests through this one path. The checkbox always requests `toggle` (source `useGridSelectionCheckbox`), whatever the selection behaviour.

### 5.3 Form contract

GridList is not a form control. It writes no `name`, no hidden input and no `ElementInternals` value, and takes no part in `FormData`, validity, reset or disabled-fieldset behaviour. Controls inside rows are the host's native controls and keep their native form behaviour: a named text input in a row submits its value, a named checkbox submits when checked, a row's `disabled` control is excluded. The `selection-checkbox` is a UI control for selection, not a form field: the controller writes only its `checked` and `disabled` state, so a host that gives it a `name` gets exactly the native result for that state (documented, tested by GRID-LIST-113). Under `disabledBehavior: 'all'` an inert row's cell is `inert`, which makes its controls non-interactive but does not exclude them from `FormData` (native fields are excluded by `disabled`, not `inert`).

## 6. Interaction contract

### 6.1 Row policy (pure, derived on every use)

For a row with key `k`, options `o`, runtime behaviour `b` and committed selection `S`:

| Name | Definition |
| --- | --- |
| `hostDisabled(k)` | `data-ui-disabled`, or host-authored `aria-disabled="true"` (not one the controller wrote, 7.2) on the row |
| `disabledSet(k)` | `k` in `disabledKeys` or `hostDisabled(k)` |
| `inert(k)` (source `manager.isDisabled`) | `disabledBehavior === 'all' && disabledSet(k)`: not focusable, no press, no action, no selection, no drag, content inert (6.10) |
| `selectable(k)` (source `canSelectItem`) | `selectionMode !== 'none'`, the row is present, `k` not in `disabledKeys`, not `hostDisabled`. Independent of `disabledBehavior` |
| `isLink(k)` | the row contains a `link` part (6.9) |
| `linkBehavior` | fixed `'action'` (the source default; `GridList` never passes another). A link row is selectable **and** has a link action; there is no `override` mode (contrast listbox) |
| `allowsSelection(k)` | `!inert(k) && selectable(k)` |
| `allowsActions(k)` | `(o.actions \|\| hasActionAttribute(k) \|\| isLink(k)) && !inert(k)` |
| `hasPrimaryAction(k)` | `allowsActions(k) && (b === 'replace' ? !allowsSelection(k) : (!allowsSelection(k) \|\| S is the empty set))` (`'all'` is not empty) |
| `hasSecondaryAction(k)` | `allowsActions(k) && allowsSelection(k) && b === 'replace'` |
| `hasAction(k)` | `hasPrimaryAction(k) \|\| hasSecondaryAction(k)` |
| `longPressEnabled(k)` | `hasAction(k) && allowsSelection(k)` |
| `pressable(k)` | `present && !inert(k) && (allowsSelection(k) \|\| hasPrimaryAction(k))` |
| `focusable(k)` | `present && rendered && !inert(k)` |
| `unavailable(k)` | `disabledBehavior === 'selection' && disabledSet(k)` (projected as `data-ui-unavailable`) |

Consequence worth stating: with `toggle` behaviour and an action, the first click on a row acts while nothing is selected and selects once something is; with `replace`, a click selects and a double click, Enter or a touch tap acts; a link row in `toggle` mode opens on the first click and selects afterwards, exactly like any other row with an action. With `disabledBehavior: 'selection'` a disabled row stays focusable, navigable and actionable but is never selectable.

### 6.2 Selection gestures and press interpretation

`SELECT(key, event, pointerType)` resolves as listbox 6.2 with one change: rule 3 (link item in `override` mode does nothing) does not exist because there is no `override` mode. In order: keyboard with the non-contiguous modifier toggles; mode `none` does nothing; `single` toggles a selected key (unless `disallowEmptySelection`) or replaces; `multiple` with Shift extends; `multiple` with `toggle` behaviour, the control modifier, or touch or virtual input toggles; otherwise replace. **Select on focus** (runtime behaviour `replace`): arrow, Home, End and Page moves and the entry focus request `replace(newKey)` (reason `keyboard`, or `focus` for entry); Shift in `multiple` extends instead; the non-contiguous modifier suppresses it; typeahead never selects.

The press service attaches one `attachPress` handle per pressable row, owned by a per-row child scope, with the new `accepts` filter (ISSUE GL-02) so that only events whose target is the row or non-interactive content inside it reach it (6.6). Phases and intents are those of listbox 6.3 with `allowsDifferentPressOrigin` always false (GridList has no `shouldFocusOnHover`):

| Phase | Kind | Condition (default mode, `shouldSelectOnPressUp` false) | Intent |
| --- | --- | --- | --- |
| `start` | mouse | `allowsSelection && !hasPrimaryAction` | `SELECT` (reason `pointer`) |
| `start` | pen, touch, virtual | none | remember `longEnabled`; touch with `longPressEnabled` arms the long press (6.7) |
| `start` | keyboard (row is the target) | `allowsSelection && (!allowsActions \|\| key === ' ')` | `SELECT` (reason `keyboard`) |
| `press` | touch, pen, virtual | always | `hasAction ? ACTION : (allowsSelection ? SELECT : nothing)` |
| `press` | keyboard | `hasAction && key === 'Enter'` | `ACTION` |
| `press` | mouse | `hadPrimary` (as of `start`) | `ACTION` |
| `dblclick` | mouse | `hasSecondaryAction` | `ACTION` (reason `double-click`); the double click's default and propagation are stopped |

In select-on-press-up mode (`shouldSelectOnPressUp`, or forced by 3.1) the rows are: `start` keyboard `!hasAction \|\| key === ' '` selects; `press` with `hasPrimaryAction` or (`hasSecondaryAction` and not mouse) acts (keyboard only for Enter); otherwise `press` of a non-keyboard kind with `allowsSelection` selects. The pure function is the shared `interpretPress` (ISSUE GL-01).

**Cancellation, key defaults, focus guards.** As listbox 6.3: a pointer leaving the row in press-up mode, `pointercancel`, a blur during a keyboard press, the row becoming inert, or destroy ends the press without a `press`; touch selection happens only at `press`, so a scroll never selects. The controller calls `preventDefault()` on `keydown` of Space on a pressable row when the row itself is the target (the default would scroll), and on Enter when the row itself is the target and `hasAction`; keys whose target is a child are never prevented here. A primary `pointerdown` on non-interactive content focuses the row natively (rows are `tabindex="-1"` focusable). A `mousedown` whose target is the root element itself, an inert row or a `header` is default-prevented so focus does not fall to `body`. `selectstart` is cancelled for the duration of a pointer press that started on non-interactive row content, so Shift-click and double-click leave no text selection (listbox SD-7); a press that started on an interactive descendant never cancels it, so text can still be selected in a field. While a long press is armed or fired `dragstart` on the row is prevented (6.7).

### 6.3 Focus model

- **Tab stop.** Non-empty grid: the focused row has `tabindex="0"`, every other focusable row `-1`, inert rows none, and the root has `0` while no key is focused and `-1` otherwise (source `collectionProps.tabIndex`). One exception, from the source: a row with `data-ui-focus-mode="child"` and `data-ui-arrow-navigation` under the Tab strategy has `tabindex="-1"` always. Empty grid: the root has `tabindex="0"` unless the `empty` part contains a tabbable element, then `-1` (source `useHasTabbableChild`); observed on every refresh. The controller never writes `tabindex` on a child control (6.5 keeps the grid a single stop with the Tab rules instead).
- **Entry.** Applies when the grid is `idle` and a `focusin` arrives (as listbox 6.5, extended for children): (1) target is the root: if no key is focused, focus goes to `lastSelectedKey ?? lastNavigableKey` when `relatedTarget` follows the root in document order, otherwise `firstSelectedKey ?? firstNavigableKey`, and in `replace` behaviour that key is selected if it was not (reason `focus`); if a key is focused, focus returns to its row. (2) target is a row element: that row becomes the focused key, no redirect. (3) target is a descendant of a row: if the input modality is `keyboard` (focus arrived by Tab, Shift+Tab or a script after a key), the entry rule of (1) applies and focus is redirected to the chosen row (or its first child for focus mode `child`) unless the focused key is already this row; in any other modality that row becomes the focused key. This is the source's collection `onFocus`, which bounces focus that enters the collection to the focused row (OB-6). While the grid is `focused`, a `focusin` on a row or descendant just sets the focused key to that row (SD-4).
- **Moving focus (`focusRow(key)`).** Focus mode `row`: focus the row element, unless the active element is already a descendant of that row and the focused key did not change. Focus mode `child`: if focus is already on a descendant of the row (not the row), do nothing; otherwise focus the row's first **tabbable** descendant (tabindex not negative, visible, enabled); with none, focus the row. Keyboard-originated moves scroll the target into view; pointer-originated and recovery moves use `preventScroll`.
- **Row focused in `child` mode.** When the row element itself receives focus and `relatedTarget` is not inside that row, L moves focus on to its first tabbable child in the same step. When focus returns to the row from one of its own children (ArrowLeft or Shift+Tab inside the row) it stays on the row (the source's anti-trap rule).
- **`autoFocus`.** As listbox 6.5: once per attachment, once the collection has rows; mark focused; choose the first selected selectable key, else (`'first'`) the first focusable row, (`'last'`) the last, else none; in `replace` behaviour with nothing selected and a key chosen select it; with no key focus the root. `true` with nothing selected focuses the root.
- **Recovery (GRID-LIST-008).** On every refresh and option update the controller checks the focused key. (1) Row present, rendered, focusable: unchanged; a re-created element with the same key is the same row, and if DOM focus was lost with the old node and the grid was focused, focus returns to the new row. (2) Removed or hidden: the next surviving focusable key in the previous order, else the previous one, else none; if the grid was focused (or `lostFocus` is set) and DOM focus is now on `body` or outside, focus moves to that row (or the root when none). (3) Became inert but still present: no key, focus to the root (source parity: no neighbour search). (4) Only a **child** of the focused row was removed or disabled while it held focus: the focused key stays and focus moves to the row (`focusRow`, which in `child` mode lands on the next tabbable child if one remains). The tab stop is rewritten in the same pass. Selection is never changed by recovery.
- **Modality.** `observeModality(life, document)` is subscribed while attached. It supplies the entry rule (3) above and the long-press description (6.14).
- **Scroll position.** A focus entry with a focused key restores the scroll position remembered on `scroll`, as the source does.

### 6.4 Keyboard and navigation strategy

**Effective strategy.** `nav = layout === 'grid' ? 'tab' : keyboardNavigationBehavior` (OB-1: the source forces Tab navigation in grid layout; an explicit `arrow` option is ignored in that combination, and the grid never mixes the two). A row has `rowArrows = nav === 'arrow' || data-ui-arrow-navigation`. The strategy is re-read on every key, so changing `layout` at runtime switches it at once.

**Key classes.** Every keydown is classified once: `row` (target is the row), `child` (target inside a row but not inside a nested instance root), `nested` (inside a nested instance root: not handled, the nested component owns it), `outside` (target not in a row: the root, a header, the empty part). A key whose control owns it under 6.6 is `owned` and not handled. Handled keys call `preventDefault()` and `stopPropagation()`; unhandled keys propagate untouched (so Escape still reaches an enclosing dialog). Events with `isComposing`, `key === 'Process'` or `keyCode === 229` are never handled.

| Key (modifiers) | Target class and condition | Effect |
| --- | --- | --- |
| ArrowDown, ArrowUp (no Alt) | `row`, `outside`; `child` when `rowArrows` | `NAVIGATE` below or above (6.4.1), or the first or last key when nothing is focused; no wrap. Replaces the source's re-dispatch of the event from the row's parent |
| ArrowLeft, ArrowRight | `row` or `child`, `nav === 'arrow'` | `RING` (6.5). Consumed even on a row without children, in every orientation (OB-2) |
| ArrowLeft, ArrowRight | `row`, `nav === 'tab'`, layout `grid` or orientation `horizontal` | `NAVIGATE` left or right (6.4.1); not handled for a vertical stack |
| ArrowLeft, ArrowRight | `child`, `nav === 'tab'` | not handled (grid-level interactions never fire for children under Tab navigation) |
| Home, End | `row`, `outside`; `child` when `nav === 'arrow'` | focus first or last focusable key; control modifier with Shift in `multiple`: `extend`; else in `replace` behaviour `replace`; else focus only. Not handled when no key is focused and Shift is held |
| PageDown, PageUp | a key is focused; same target classes | `getKeyPageBelow`, `getKeyPageAbove` |
| Space, Enter | `row` | the press service (6.2). Never from a child |
| Mod+A (Meta on Apple, Ctrl elsewhere) | same classes as Home; `multiple`, rows exist | `selectAll` (reason `select-all`), handled even when nothing changes. Empty grid: not handled (source `disallowSelectAll`). Otherwise not handled |
| Escape | same classes; `escapeKeyBehavior === 'clearSelection'`, `!disallowEmptySelection`, selection non-empty | `clear` (reason `escape`), handled. Otherwise not handled |
| Tab, Shift+Tab | any class | the Tab rules of 6.5; never prevented, propagation continues |
| printable character | `row`, `outside`; `child` when `nav === 'arrow'` and the control does not own it; not when `disallowTypeAhead` | typeahead (6.4.2) |
| any other | | not handled |

#### 6.4.1 Navigation delegate (what "next" means)

The shared `createListDelegate` (A-2) with `entries()` = focusable rendered rows in document order (sections, headers, `empty` and `load-more` are never navigable; ArrowDown from the last row of a section reaches the first row of the next), `layout`, `orientation`, `direction` read at the time of the key (`directionOf(root)`), `disabledBehavior`, `startsWith` from the typeahead collator and `rect` from `itemRect(root, row)`. Stack vertical: Up and Down move to the previous and next row, Left and Right are undefined. Stack horizontal: the four arrows move along order (right is previous in RTL). Grid vertical: Up and Down move to the next or previous row key with the same `x` and a different `y`, Left and Right along order (reversed in RTL). Grid horizontal: Up and Down along order, Left and Right to the next key with the same `y` and a different `x` (reversed in RTL). A non-scrollable grid answers PageDown with the last and PageUp with the first key. Geometry equality is exact, as in the source; a layout guard is asserted by every geometry case (11.1).

#### 6.4.2 Typeahead

As listbox 6.4.2, `createTypeahead(life, 1000, { locale: () => localeOf(root) })` over labels (`data-ui-text`, else the `label` part's text, else normalised text content) of navigable rows: prefix match, case- and accent-insensitive by collator, wrapping regardless of navigation wrap, repeating one character cycles, no match clears the buffer, the buffer resets after 1000 ms (controlled clock), Space extends an active search in the capture phase, composing input is ignored, a match moves focus only and never selection (`focusRow`, so a `child`-mode row lands on its first child). It is a grid-level key: it does not fire from a control that owns the character (6.6), nor from any child under `nav === 'tab'`.

### 6.5 Child traversal and Tab rules

These two rules are what coordinates row focus and child focus under one strategy (6.4).

**RING (arrow strategy).** The ring of a row is `[row, ...focusable descendants in document order]`, where focusable means visible, enabled, with a non-negative or negative `tabindex` attribute or natively focusable, outside nested instance roots (a nested widget is reached by pointer or Tab; SD-9). The source's walker is a focusable walker, not a tabbable one. In LTR, ArrowRight moves to the next element of the ring and wraps from the last child to the row; ArrowLeft moves to the previous and wraps from the row to the last child. In RTL the two keys swap. The move changes no selection and not the focused key, scrolls the target into view and never leaves the row.

**Tab rules.** (a) Under `nav === 'tab'`, with the target in a row: if another **tabbable** descendant of that row exists in the direction of travel, the key is left to the browser (not handled). (b) Otherwise, in a non-empty grid: Tab moves focus to the last tabbable element in the grid unless focus is already within it and the active element is tabbable, and the browser's default then leaves the grid; Shift+Tab focuses the root and the browser's default then leaves backwards (OB-2: this includes Shift+Tab from the first child in Tab mode, which leaves the grid instead of returning to the row). (c) In an empty grid Tab and Shift+Tab are not handled (native order). Entering by Tab is the redirect of 6.3.

### 6.6 Interactive descendants: press guard and key ownership

Rows contain interactive descendants by design. This section is what keeps them working.

- **Interactive** means a descendant of a row (excluding the row itself and excluding anything inside a nested instance root) that matches the shared selector `a[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], iframe, embed, object, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="link"], [role="menuitem"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="tab"], [role="radio"]`, or an ancestor of the event target that does (the "interactive ancestor"). A `tabindex` the controller wrote is not counted.
- **Pointer.** A `pointerdown`, `pointerup`, `mousedown`, `click`, `dblclick` or `contextmenu` whose target has an interactive ancestor inside the row is not a row press: no press phase, no selection, no action, no `mousedown` prevention, no `selectstart` cancellation, no focus change by the controller. This is what makes a child button, the selection checkbox, the drag handle and a text field work and is the GRID-LIST-004 guarantee. It requires the press service to filter events (ISSUE GL-02). A click on non-interactive text inside the row is a normal row press.
- **Keyboard.** Space and Enter from a child are never row presses. Which other keys a child keeps is the **editable-child policy** (P-1), applied before the table of 6.4:

| Control (the event target, or its nearest owning ancestor) | Keys it owns (not handled by the grid, defaults untouched) | Keys the grid still handles |
| --- | --- | --- |
| text-like `input` (`text`, `search`, `email`, `url`, `tel`, `password`, no `type`), `textarea` | printable characters, Space, Home, End, Mod+A, Mod+C, Mod+V, Mod+X, Mod+Z, Mod+Y, composition, Escape (propagates, no `clearSelection`); ArrowLeft and ArrowRight unless the caret is collapsed at that edge (ArrowLeft at offset 0, ArrowRight at the end of the value) and `nav === 'arrow'`, in which case the ring moves; for `textarea`, ArrowUp and ArrowDown unless the caret is collapsed at offset 0 or at the end respectively | ArrowUp and ArrowDown (single-line input always, `textarea` at its boundary), PageUp, PageDown, Tab |
| `[contenteditable]` | every arrow key, Home, End, PageUp, PageDown, printable keys, Mod+A, Escape | Tab |
| `select`, `input` of type `number`, `range`, `radio`, `date`, `time`, `datetime-local`, `month`, `week`, `color`, and `[role=slider]`, `[role=spinbutton]`, `[role=combobox]`, `[role=textbox]`, `[role=radio]` | every arrow key, Home, End, PageUp, PageDown, printable keys | Tab |
| `button`, `input` of type `checkbox`, `button`, `submit`, `reset`, `image`, `file`, `a[href]`, `summary`, `[role=button]`, `[role=checkbox]`, `[role=switch]`, `[role=link]`, `[role=menuitem]` | Space, Enter (their own activation) | all arrows, Home, End, Page keys, Mod+A, Escape and printable characters (arrow strategy only) |

  The caret test reads `selectionStart` and `selectionEnd` of the control at the time of the key; a control that cannot report a selection (`email`, `number` in some engines) owns its arrows. A control that owns every arrow cannot be left with the arrow keys; Tab leaves it (a documented limit, SD-10, with P-1 as the proposal that makes text fields usable).
- **Nested components.** A target inside a nested instance root (`ui-*` or `[data-ui-root]`) is never a grid event (key class `nested`, pointer not handled); that component's own parts are excluded from this instance's scans. The nested component's trigger button is reached by Tab or by pointer, not by the ring (SD-9).
- **Synthetic opening click.** The click the controller dispatches to open a link (6.9) carries an internal marker, passes through every guard above untouched and is never treated as a row press.

### 6.7 Touch long press and the runtime selection behaviour

As listbox 6.8, with the long press supplied by the shared `PressOptions.longPress` (A-8): when a touch press starts on a non-interactive part of a row with `longPressEnabled(k)` a 500 ms timer (controlled clock) is armed; if the touch ends, is cancelled or the row stops being enabled first it is cancelled; when it fires `SELECT` runs with pointer kind `touch` (toggle), the runtime behaviour becomes `toggle` (even if the request is refused), the following `click` is prevented once and the `press` is ignored, `contextmenu` is prevented for this touch, and `dragstart` on the row is prevented while the long press is armed or fired. The runtime behaviour returns to `replace` when the option is `replace`, the runtime value is `toggle` and the committed selection becomes the empty set, and resets to the option when the option changes. A long press on an interactive descendant is not a row long press.

### 6.8 Selection checkbox

`[data-ui-part="selection-checkbox"]` (a native `input[type=checkbox]` inside the cell) is the source's `Checkbox slot="selection"`.

- **Projection.** The controller writes the `checked` property to `isSelected(k)` (only when it differs), `disabled` (`""`) when `!allowsSelection(k)` or the row is inert (it never removes a `disabled` the host authored, 7.2), and, only when the host authored neither `aria-label` nor `aria-labelledby` on it, `aria-label` = `messages.selectLabel` (source `select`: "Select") and `aria-labelledby` = `"<checkbox id> <row id>"`, so its name reads "Select" followed by the row's name. Ids are host-owned or generated (`ui-grid-list-<n>`, removed on destroy). `indeterminate` is never touched.
- **Gesture.** A native `change` on the checkbox (pointer, Space, virtual click) sends `CHECKBOX{key, event}`: `SELECT` with gesture `toggle` whatever the behaviour and whatever the modifiers (source: `onChange = toggleSelection(key)`), reason by input modality (`pointer`, `touch`, `pen`, `keyboard`, `virtual`). It creates no action, no focus change and no row press. After the request settles (accepted, refused or pending) the controller re-projects `checked` from the **committed** selection, so a refused or controlled-pending toggle snaps back and an accepted one stays; the native `input` and `change` events are never suppressed.
- **Modes.** `selectionMode: 'none'` leaves every checkbox `disabled` and unchecked; `single` and `multiple` behave identically (a single-mode checkbox replaces).
- **Focus.** The checkbox is an ordinary child for the ring and Tab rules. Clicking it moves DOM focus to the checkbox natively and L records its row as the focused key.

### 6.9 Links and actions

- An action intent (`ACTION(key, reason, event)`) emits one `ui-action` on the row (direct attachment: one `onAction(detail)`), carrying the modifier keys of the originating press and `href` of the `link` part or `null`.
- **Row link (ISSUE GL-05).** A row with a `link` part (an `<a href>` in its cell) is a link row. After `ui-action`, if the row is not inert, the controller dispatches one synthetic `click` (`bubbles`, `cancelable`, `composed`, `detail: 1`, `button: 0`, the originating modifier keys) on that anchor with an internal `opening` flag set for the dispatch; the browser's activation behaviour follows `href` and `target` and honours the modifiers. A client router listens for that `click` on the anchor or an ancestor like any link; there is no router object (listbox SD-5). Focus is not moved (the source focuses its temporary anchor).
- **The anchor used directly** (a mouse click on it, Enter while it holds focus, an assistive-technology click on it) is an interactive descendant: it navigates natively, the controller neither prevents it nor treats it as a row press, and no `ui-action` or selection results from it.
- A row gets its link action only if `hasLinkAction` (`isLink`); with `toggle` behaviour that makes a click open while the selection is empty and toggle once it is not (6.1). In `replace` behaviour a click selects and Enter, a double click or a touch tap opens. Space selects whenever the row allows selection and never opens.
- A non-link row has an action only by declaration (listbox P-2): its action emits `ui-action` and nothing else.
- A disabled (`inert`) row never acts. With `disabledBehavior: 'selection'` a disabled row still acts, as the source.
- One gesture produces at most one `ui-action`: the press and the click or double click of the same gesture are de-duplicated by the gesture machine (`acted`).
- Activating a child control (a button, the checkbox, the handle) never produces `ui-action` (6.6).

### 6.10 Sections, headers, empty state, name slots, disabled content

- `section`: `role="rowgroup"`. With a `header`, the header gets `role="presentation"` and an id, the section `aria-labelledby` set to it (replacing a host `aria-label`, which is restored on destroy); without one the section keeps the host's `aria-label`. A `mousedown` on a header is default-prevented. A section is never a row: no `aria-selected`, no tab stop, no navigation, no press. A section with no rows is valid. The source's header is a `row` containing a `rowheader`; Keel writes a presentational header (SD-5).
- `item`: `role="row"`, with one `cell` (`role="gridcell"`). 7.3 gives the name and relationships.
- `empty`: shown only when there are no rows. `hidden` (empty string) is written while rows exist and removed while none; while shown the part has `role="row"`, `aria-rowindex="1"` (the source always writes it) and its `cell` has `role="gridcell"`. The part is outside the collection: not focusable, not selectable, not typeahead, but a tabbable element inside it is a normal tab stop (6.3). A grid containing only sections, or only a `load-more` part, is empty (listbox P-6).
- `load-more`: outside the collection (6.12).
- **Disabled row content.** While `inert(k)` the controller writes `inert` on that row's `cell` (and removes only its own write when the row stops being inert), so embedded buttons, links, the checkbox and the drag handle cannot be focused or activated and the row cannot be focused; the row keeps `aria-disabled="true"` and its name. The source disables only its own Button slot (P-3, SD-10). Under `disabledBehavior: 'selection'` the cell is not inert: embedded controls and actions keep working, only the selection checkbox is `disabled` and the row is not selectable (GRID-LIST-005).

### 6.11 Drag and drop (K22) through `dnd.ts`

The grid list is a consumer of the integrated shared module (`registerDragSource`, `registerDropTarget`, `observeDragSession`, `routeDrop`, `dispatchDrop`, `dndMessagesFor`, `createAnnouncer`), exactly as listbox 6.10, with the differences below. It writes no `draggable`, `data-ui-dragging`, `data-ui-drop-target` or `aria-description` itself except the handle label.

**Draggable rows.** When `dragAndDrop.getItems` is a function and `!dragAndDrop.disabled`, every non-`inert` row has one source registration in its own child scope. Spec fields as listbox 6.10 (`element` the row, `getItems`, `getAllowedDropOperations`, `keys` = `keysForDrag(key)` (the selected present keys in order when the row is selected, else just the row), `collection` the root, `draggedElements`, `announcer` the `status` announcer with its region, `onDragStart` cancelable emitting `ui-drag-start` on the row, `onDragMove`, `onDragEnd`) plus:

| Spec field | Value |
| --- | --- |
| `affordance` | the row's `drag-handle` part, when it has one |
| `pointerSource` | `'affordance'` when `dragAndDrop.pointerDragSource === 'handle'` and the row has a handle, else `'element'` |
| `startKeys` | with a handle none is used (the module starts a keyboard or virtual drag from a virtual click on the affordance, so Enter and Space on the handle button); without a handle `'Alt+Enter'` when `hasAction(key)` else `'Enter'` (SD-6) |
| `messages` | the `dnd.ts` messages for the locale; without a handle the keyboard descriptions are replaced by `dragSelectedKeyboard`/`dragSelectedKeyboardAlt` formatted with the count when `keysForDrag` has more than one key |

The handle's name: unless the host authored `aria-label` or `aria-labelledby` on it, the controller writes `aria-label` = the `dragItem` message formatted with `itemText` (the row label), or, when the row is selected and `keysForDrag` has more than one key, `dragSelectedItems` formatted with the count (source `useDraggableItem` with `hasDragButton`). While a drag source exists `shouldSelectOnPressUp` is treated as true unless the pointer source is the handle (source: `!!dragState && pointerDragSource !== 'handle'`). In item mode the source styles the button `pointer-events: none`; Keel writes no style (OB-3): a pointer press on the handle is a press on an interactive descendant (no row press, 6.6) and starts the row's native drag where the engine does that for a button inside a draggable element, which is an engine-dependent platform observation with a labelled twin (G-3). A `dragstart` whose target is inside an editable child control (text selection drag from an input) is stopped in the capture phase on the root without `preventDefault()`, so the native text drag proceeds and no row drag starts.

**Drop target and eligibility.** When at least one route is declared the root has one target registration with a `CollectionDropDelegate`, exactly as listbox 6.10 (`targets()` = root, before the first row, then on and after each row; `has`, `reveal` (the row, or `source.reveal`), `label` (`dropOnRoot`, `dropOnItem`, `insertBefore`, `insertAfter`, `insertBetween`), `targetAtPoint` by the source `ListDropTargetDelegate` algorithm over rendered row rectangles, now passing the real `layout` and `orientation` options and the resolved direction, `acceptedDragTypes`, `acceptsItemDrop`, `dropActivateDelay`, the enter, move, exit, activate events on the root) with `initialTarget(types, isValid)` = after the focused key, else after the last selected key, else null (A-7). `DropRoute` is `'drop' | 'reorder' | 'move' | 'insert' | 'itemDrop' | 'rootDrop'`. Eligibility (`getDropOperation` with the `DropSessionInfo` argument), `sameParent` (same section or all top level), the `ui-drop` delivery and the post-drop feedback (listbox P-10: select new keys with reason `drop`, focus the first new row, or keep the dragged row focused after a reorder) are as listbox 6.10, through the shared `eligibleDropOperation`, `dropTargetAtPoint`, `dropTargets` and `sameParent` (ISSUE GL-01).

**Not done by GridList**: building the data change, drop indicator rows or elements (SD-7), drag previews (the browser's drag image or `dragImage`, not exposed), edge auto-scroll (platform; G-6).

### 6.12 Loading (K18, `GridListLoadMoreItem`)

As listbox 6.11 with `observeSentinel` (A-4) and the single-flight rule: at most one `[data-ui-part="load-more"]`, observed as the sentinel even when `loading` is true or it has no content; one IntersectionObserver in a child scope with the nearest scroll ancestor as root and margin `0px M% M% M%`, `M = 100 * scrollOffset`; rebuilt when the ordered key list changes, when `scrollOffset` changes and when the part is replaced; `ui-load-more` is emitted at most once per request cycle (a cycle ends when `loading` goes `true` then `false`, when the ordered key list changes, or when the sentinel is reported not intersecting while `loading` is false); ending because `loading` fell without the key list changing does not rebuild the observer, so a persistently visible sentinel does not loop. There is no failure state and no `data-ui-result` (listbox SD-14). **Projection.** `data-ui-activity` on the part is `loading` while the option `loading` is true and `idle` otherwise. While `loading` is true and the part has content the controller writes `role="row"` on the part (its `cell` gets `role="gridcell"`); the loading row is never selectable, never focusable and not part of the collection (the source adds no `aria-posinset` or `aria-setsize` to it). A host promise that resolves after the grid was removed calls `update()` or mutates a detached element; the destroyed handle ignores it and a replacement with the same ids and keys is unaffected.

### 6.13 Mounted subsets and virtualisation

The optional `source` option is the listbox interface (`entries()`, `reveal(key)`; ISSUE GL-08 asks to lift the type into `collection.ts` as `CollectionSource` so listbox, grid list, tree and table share one declaration). With `source` set: the collection model (order, labels, disabled, sections, size) comes from `entries()`; mounted rows are matched to entries by `data-ui-key` (a mounted key absent from `entries()` is a `CollectionError`); navigation, typeahead, range selection and `'all'` operate on entries; moving focus to a key calls `reveal(key)` and focuses the returned row; unmounting a row changes neither collection nor selection and a focused key still in `entries()` but unmounted stays focused (the root becomes the tab stop until it is mounted). **Positions (source `isVirtualized`):** the root gets `aria-rowcount` = `entries().length` and `aria-colcount="1"`, each mounted row `aria-rowindex` = its index among the entries that are rows (sections are not rows) plus one, each mounted `cell` `aria-colindex="1"`. The renderer calls `refresh()` after any change to `entries()` or to what is mounted and never reuses an element for another key without changing `data-ui-key` first. The real virtualizer is a named gap (G-1); cases with a spec-defined host subset are labelled `host-subset`.

### 6.14 Announcements and descriptions (K17)

All announcements go to the optional `status` part through `createAnnouncer`; without it nothing is announced and nothing is injected (D-005).

- **Selection (source `useGridSelectionAnnouncement`; ISSUE GL-03 for strings).** The committed selection is compared with the last announced one when the committed selection changes while the grid is `focused`, or, if it is not, when it becomes `focused` within one animation frame of the change (machine S). Added and removed keys are computed (`'all'` expands to every selectable present key). Messages: in `replace` behaviour with exactly one key selected, `selectedItem {item}`; else exactly one added and none removed, `selectedItem {item}`; exactly one removed and none added and the row present, `deselectedItem {item}`; where `item` is the row label. In `multiple` mode a count message is appended (`selectedAll` for `'all'`, else `selectedCount {count}`) when no single-row message was produced, or the selection is `'all'`, or has more than one key, or the previous selection was `'all'` or had more than one key. The messages are joined with a space and announced once. Nothing is announced at attach, by `update()` that does not change the committed selection, or for a selection change made while the grid is not and does not become focused.
- **Loading and no results (listbox P-4).** `messages.loadingMore` once when `loading` becomes true; `messages.noResults` once when the collection becomes empty after having had rows. Neither at attach.
- **Long-press hint (source `useHighlightSelectionDescription`).** The root gets `aria-description` = `messages.longPressToSelect` while the runtime behaviour is `replace`, `selectionMode !== 'none'`, any action exists (`o.actions`, a `data-ui-action` row or a link row), the modality is not `keyboard` and the window is touch-capable (`'ontouchstart' in window`); otherwise it is removed. It is written only when the host authored no `aria-description` on the root.
- Drag and drop messages are the shared module's.

## 7. DOM ownership and semantics

### 7.1 Ownership table

Every controller write goes through `life.attr` (restored on destroy only if the current value still equals the last write; a later host write is kept), `life.restoreAttrs` for early release, or, for the shared module, its own lifetime child. The `checked` property of the selection checkbox is written through a controller-owned property write that records the original value and restores it on destroy only if it still equals the last write. The controller creates no element, moves no element, replaces no host content, writes no inline style and no class, and never writes an attribute on a child control other than the three named below (selection checkbox, drag handle, and `inert` on cells).

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root | `id`, `class`, `dir`, `lang`, `hidden`, `inert`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, a host `aria-description`, children, option attributes | `data-ui-root`, `data-ui-ready` (element only), `role="grid"`, `aria-multiselectable="true"` (only in `multiple`), `tabindex` (`0` or `-1`, 6.3), `data-ui-state` (`empty`), `data-ui-orientation`, `data-ui-layout`, `data-ui-drop-target="root"` (shared module), `aria-rowcount` and `aria-colcount` (only with `source`), `aria-description` (long-press hint, only when the host wrote none) | Focus, text selection, scrolling, drag events | Conditional restore of each. A host `role` is overwritten and restored; a host `tabindex` is overwritten and restored |
| `item` (row) | `data-ui-key`, `data-ui-text`, `data-ui-disabled`, `data-ui-action`, `data-ui-focus-mode`, `data-ui-arrow-navigation`, host `aria-disabled`, `aria-label`, `aria-labelledby`, `id`, content | `role="row"`, `aria-selected` (rows that can be selected, mode not `none`), `aria-disabled="true"` (when `inert` and the host did not author it), `aria-label` (7.3, only when the host authored no `aria-label` or `aria-labelledby`), `aria-labelledby` (7.3, same condition), `id` (generated when a relationship needs one and the host gave none), `tabindex`, `aria-rowindex` (only with `source`), `data-ui-state` (`selected`, `disabled`, `pressed`), `data-ui-unavailable`; shared module: `draggable`, `data-ui-dragging`, `data-ui-drop-target`, `aria-description` (the keyboard drag description when the row has no handle) | Focus, clicks, drag | Conditional restore. Generated ids are removed on destroy |
| `cell` | content | `role="gridcell"`, `aria-colindex="1"` (only with `source`), `inert` (only while its row is `inert`, 6.10) | none | Conditional restore. A host `inert` on the cell is preserved and never removed |
| `label`, `description` | text, `id` | `id` (generated if missing) | none | Conditional restore |
| `selection-checkbox` | `id`, `name`, `value`, `form`, `required`, host `disabled`, `aria-label`, `aria-labelledby` | `checked` property, `disabled` (added only when needed; never removed if the host authored it), `aria-label`, `aria-labelledby` (only when the host authored neither), `id` (generated) | The checkbox's own toggle, focus, form participation | Property and attributes restored conditionally |
| `drag-handle` | everything | `aria-label` (only when the host authored neither `aria-label` nor `aria-labelledby`); shared module: `draggable` restoration, `aria-description` | Focus, click, native drag | Conditional restore |
| `link` | everything | none (the controller only dispatches a click on it) | Navigation | none |
| Other interactive descendants | everything | none | Everything | none |
| `section` | `data-ui-key`, `aria-label`, content | `role="rowgroup"`, `aria-labelledby` (when a `header` exists) | none | Conditional restore |
| `header` | text, `id` | `role="presentation"`, `id` (generated if missing) | none | Conditional restore |
| `empty` | content | `hidden` (present while rows exist), `role="row"` and `aria-rowindex="1"` (while shown); its `cell` gets `role="gridcell"` | none | Conditional restore |
| `load-more` | content, `id` | `role="row"` (only while `loading` and it has content; its `cell` gets `role="gridcell"`), `data-ui-activity` | IntersectionObserver reports | Conditional restore |
| `status` | the empty container | `role="status"`, `aria-live`, `aria-atomic`, text (current announcement) | Live-region behaviour | Attributes restored, text cleared on destroy |

### 7.2 The disabled-state loops and how they are broken

The controller writes `aria-disabled="true"` on inert rows, `inert` on their cells and `disabled` on selection checkboxes, and the host may author the same attributes as its own signals. Reading them back would turn the controller's write into a host signal. The controller keeps the sets of elements on which it wrote each of the three (context `ownedDisabled`, `ownedInert`, `ownedCheckboxDisabled`) and classifies a row as host-disabled only if `aria-disabled="true"` is present **and the controller did not write it** (or the host rewrote it after the controller's last write). `scanCollection` is called with `{ isDisabled }` so `CollectionItem.disabled` ignores the controller's own write (A-11). A host `inert` or `disabled` is never removed by the controller.

### 7.3 Semantics, names, focus and input

- **Roles.** Root `grid`; rows `row`; cells `gridcell`; sections `rowgroup`; headers `presentation`; the empty and loading parts `row` while shown.
- **Row name (P-5).** If the host authored `aria-label` or `aria-labelledby` on the row, nothing is written. Otherwise the controller writes `aria-label` = the row's label (`data-ui-text`, else the `label` part's text, else normalised text content, source `node.textValue`) when it is non-empty, and, when a `description` part exists as well, `aria-labelledby` = `"<row id> <description id>"` so the row's name is its label followed by its description (source parity).
- **Selection checkbox and drag handle names** are 6.8 and 6.11.
- **Focus.** One tab stop over rows with the Tab rules of 6.5, child traversal by the ring (arrow strategy) or the browser (Tab strategy), `focusMode` and entry redirect of 6.3.
- **Pointer, touch.** 6.2 and 6.7; interactive descendants are never row presses (6.6).
- **IME and editing.** Composing keys never trigger typeahead or traversal; editable controls keep their editing keys (6.6).
- **RTL.** Left and right keys, the ring, grid navigation and drop-target hit testing use the resolved direction of the root (`directionOf`), read at the time of the event. Home and End keep their meaning.

### 7.4 Style ownership

GridList and the shared module write **no inline styles and no geometry**. The spec's `styleOwnership` is `[]`. Scrolling a focused row into view is performed by the browser, which changes scroll offsets, not styles. `inert` is an attribute, not a style.

## 8. State machines

Flat machines only, one serial queue per owner, effects through the shared runner, no state outside a machine. Pure parsing, the selection algebra, the row policy, key classification, the editable-child ownership test, the ring, the navigation delegate, hit testing, eligibility and the announcement wording are ordinary functions called by guards and effects. DOM reads (scanning, geometry, `activeElement`, caret offsets, tabbable walks) happen in effects that report an observation as an event. Owners:

| Owner | Scope | Defined in | Resources |
| --- | --- | --- | --- |
| Element lifecycle (`detached`, `waiting`, `attaching`, `ready`, `failed`) | one per `ui-grid-list` | `src/elements/base.ts` (reused unchanged) | observer, scope |
| **L**, the grid owner (`idle`, `focused`, `destroyed`) | one per attachment | 8.1 | listeners on the root, modality subscription, announcer |
| **G**, the gesture owner (`idle`, `pressing`, `long`, `destroyed`) | one per attachment | 8.2 | per-row press handles (shared press machines), long-press timer, one-shot listeners |
| **M**, the loader owner (`off`, `armed`, `requested`, `destroyed`) | one per attachment | 8.3 | one IntersectionObserver |
| **D**, the drop adapter (`off`, `on`, `settling`, `destroyed`) | one per attachment | 8.4 | per-row source registrations, one target registration, settle timer |
| **S**, the selection announcer (`quiet`, `waiting`, `destroyed`) | one per attachment | 8.5 | one animation frame |
| Press, drag session, drag target, clipboard machines | per pressable row, per document, per registration | `press.ts`, `dnd.ts` (existing) | as there |

Messages between owners (all through `send`, never shared flags): L to G `POLICY`; L to M `KEYS`, `OPTIONS`, `PART`; L to D `CONFIG`, `COLLECTION`; L to S `SELECTION`, `FOCUS`; G to L `SELECT`, `ACTION`, `FOCUS_KEY`; D to L `FEEDBACK`; the root's `change` listener to L `CHECKBOX`; the drop target's `onDrop` to D `DROP_DELIVERED`. Child-focus traversal, Tab handling and key ownership are not separate owners: they are L events whose guards are pure functions of the observation sent with them.

### 8.1 Machine L (grid)

Context: `options` (complete normalised snapshot), `controlled` (fixed), `selection`, `anchor`, `current`, `pending` (`{serial, value, anchor, current, reason}` or null), `serial`, `behavior` (runtime selection behaviour), `collection` (immutable snapshot: ordered entries `{key, element, cell, text, disabledHost, section, rendered, isLink, hasActionAttribute, focusMode, arrowNavigation}`, sections, `signature`, `empty`), `focusedKey`, `lostFocus`, `ownedDisabled`, `ownedInert`, `ownedCheckboxDisabled`, `reported`, `autoFocusDone`, `emptyTabbable`.

Events: `UPDATE{options}`, `REFRESH`, `COLLECTION{snapshot | error, dom}` (`dom` = `{activeInside, activeIsBodyOrOutside, activeInRow, emptyTabbable}` from the `scan` effect), `FOCUS_IN{target: 'root' | 'row' | 'child', key, related, modality}`, `FOCUS_OUT{leaving}`, `NAVIGATE{move, mods, event, from: 'row' | 'child' | 'outside'}`, `RING{key, dir, event}`, `TAB{shift, key | null, event, nav}`, `TYPE{char, event}`, `SELECT_ALL{event}`, `ESCAPE{event}`, `SELECT{key, gesture, pointerType, mods, reason, event, long?}`, `CHECKBOX{key, pointerType, event}`, `ACTION{key, reason, mods, event}`, `FOCUS_KEY{key, origin}`, `REQUEST_DONE{serial, cancelled}`, `FEEDBACK{select?, focus?}`, `DESTROY`.

Effects: `scan`, `project` (every owned attribute, token and property, only on change), `focusDom{key, strategy: 'row' | 'child' | 'root', preventScroll}`, `ringFocus{element}`, `tabOut{shift}`, `scroll{key}`, `request{serial, request}`, `change{value, reason}`, `action{detail}` (emit then open a link row, 6.9), `search{char}`, `announce{text}`, `reportError{error}`, `notify{G, M, D, S}`.

Invariants: `focusedKey` is null or the key of a present, rendered, focusable row (after each commit); at most one row has `tabindex="0"`; `selection` is never changed by focus recovery; `pending` is non-null only when `controlled`; `serial` strictly increases; L never holds a flag for "a child has focus": that is read from the DOM in the effect that needs it.

| ID | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | (attach) | initial `UPDATE`, then `scan` | options valid | `idle` | options, `controlled`, `selection` (controlled: `selectedKeys`; else `defaultSelectedKeys`), `behavior` = option | `project`, `scan`; autofocus per 6.3 after the first non-empty scan | accepted |
| L2 | `idle`, `focused` | `UPDATE` | options valid, control mode unchanged | same | options replaced; controlled `selectedKeys` defined: equals `pending.value` commit with the pending anchors and one change, else if it differs from `selection` set it silently and clear anchors; `behavior` = option when `selectionBehavior` changed; replace-to-toggle reset; `selectionMode` change clears anchors | `project`, `scan`, notify G `POLICY`, M `OPTIONS`, D `CONFIG`, S `SELECTION`; `change` if accepted | accepted |
| L3 | `idle`, `focused` | `UPDATE` | control mode differs | same | none | none (the handle throws `TypeError`) | rejected: control mode cannot change |
| L4 | `idle`, `focused` | `UPDATE` | an option is invalid | same | none | none (`TypeError` before sending) | rejected: invalid options |
| L5 | `idle`, `focused` | `UPDATE` | uncontrolled and `selectedKeys` or `defaultSelectedKeys` changed | same | selection untouched | as L2 without `change` | accepted (defaults are not re-applied) |
| L6 | `idle`, `focused` | `REFRESH` | none | same | none | `scan` | accepted |
| L7 | `idle`, `focused` | `COLLECTION{snapshot}` | valid | `focused` if `dom.activeInside`, else `idle` | `collection` replaced; `focusedKey` recovered by 6.3 (null when the focused row became inert); `empty` recomputed; anchors kept; `emptyTabbable` | `project` (tab stops, roles, `aria-selected`, tokens, inert cells, checkbox state), notify G `POLICY`, M `KEYS` and `PART`, D `COLLECTION`, S `SELECTION`; `announce` noResults on transition to empty | accepted |
| L8 | `idle`, `focused` | `COLLECTION{snapshot}` | the focused row was removed or hidden, the grid was `focused` or `lostFocus` is set, and `dom.activeIsBodyOrOutside` | `focused` | as L7 | `focusDom` to the survivor's row (or the root when none) | accepted |
| L9 | `idle`, `focused` | `COLLECTION{snapshot}` | the focused row survives but focus was on a child that was removed or became unavailable (`dom.activeIsBodyOrOutside`, grid was `focused`) | `focused` | as L7 | `focusDom` strategy per the row's focus mode | accepted |
| L10 | `idle`, `focused` | `COLLECTION{error}` | message differs from `reported` | same | `reported` = message; collection unchanged | `reportError` | accepted (dynamic invalid input) |
| L11 | `idle`, `focused` | `COLLECTION{error}` | message equals `reported` | same | none | none | ignored: already reported |
| L12 | `idle`, `focused` | `COLLECTION{snapshot}` | `reported` non-null | same | `reported` = null | as L7 | accepted (recovered) |
| L13 | `idle` | `FOCUS_IN{root}` | none | `focused` | `focusedKey` = entry key (6.3 (1)) if none | `project`, `focusDom`; `request` replace with reason `focus` in `replace` behaviour when the entry key is not selected | accepted |
| L14 | `idle` | `FOCUS_IN{row}` | row present and focusable | `focused` | `focusedKey` = key | `project`; for focus mode `child` and `related` outside the row, `focusDom` strategy `child` | accepted |
| L15 | `idle` | `FOCUS_IN{child}` | `modality === 'keyboard'` and the entry key differs from the child's row | `focused` | `focusedKey` = entry key (6.3 (3)) | `project`, `focusDom` to the entry row | accepted (redirect) |
| L16 | `idle` | `FOCUS_IN{child}` | otherwise, row focusable | `focused` | `focusedKey` = the row's key | `project` | accepted |
| L17 | `focused` | `FOCUS_IN{root}` | none | `focused` | none | none | ignored: already focused |
| L18 | `focused` | `FOCUS_IN{row \| child}` | the row's key differs from `focusedKey` | `focused` | `focusedKey` = key | `project` (tab stop); focus mode `child` and the row element itself focused from outside the row: `focusDom` strategy `child` | accepted |
| L19 | `focused` | `FOCUS_IN{row \| child}` | the row's key equals `focusedKey` | `focused` | none | none (the child focus observation is read from the DOM) | ignored: unchanged |
| L20 | `focused` | `FOCUS_OUT{leaving: true}` | none | `idle` | focused key kept; `lostFocus` = `focusedKey` when `relatedTarget` is null | `project`; a `scope.task` clears `lostFocus` if no reconcile did | accepted |
| L21 | `focused` | `FOCUS_OUT{leaving: false}` | none | `focused` | none | none | ignored: focus stayed inside |
| L22 | `idle` | `FOCUS_OUT` | any | `idle` | none | none | ignored: not focused |
| L23 | `focused` | `NAVIGATE{move, mods, from}` | a target key exists (6.4.1) | `focused` | `focusedKey` = target; selection result by 6.2 (extend with Shift in `multiple`; replace in `replace` behaviour unless the non-contiguous modifier; Home and End rules of 6.4) | `project`, `focusDom` (row or first child), `request` if the selection result changed | accepted; the adapter prevents the key |
| L24 | `focused` | `NAVIGATE` | no target | `focused` | none | none | ignored: no target (key not prevented) |
| L25 | `idle` | `NAVIGATE`, `RING`, `TYPE`, `SELECT_ALL`, `ESCAPE` | any | `idle` | none | none | ignored: not focused |
| L26 | `focused` | `RING{key, dir}` | the row exists; the ring has more than one element or only the row | `focused` | none | `ringFocus{next element}`; no selection change | accepted (a row without children stays on the row and the key is still consumed) |
| L27 | `focused` | `RING` | the key's row is not the focused row, or the row is gone | `focused` | none | none | ignored: stale target |
| L28 | `focused` | `TAB{shift, nav}` | non-empty grid and rule (a) of 6.5 does not apply | `focused` | none | `tabOut{shift}` (focus the last tabbable or the root); the key is not prevented | accepted |
| L29 | `focused`, `idle` | `TAB` | empty grid, or rule (a) applies (left to the browser) | same | none | none | ignored: left to the browser |
| L30 | `focused` | `TYPE{char}` | a match exists (not `disallowTypeAhead`) | `focused` | `focusedKey` = match | `search`, `project`, `focusDom` (row or first child) | accepted |
| L31 | `focused` | `TYPE{char}` | no match, or `disallowTypeAhead` | `focused` | none | `search` clears the buffer | ignored: no match |
| L32 | `focused` | `SELECT_ALL` | `multiple`, rows exist, not every selectable key selected | `focused` | none | `request` (`'all'`, reason `select-all`) | accepted |
| L33 | `focused` | `SELECT_ALL` | `multiple`, already all selected | `focused` | none | none | accepted (handled, no request) |
| L34 | `focused` | `SELECT_ALL` | not `multiple`, or the grid is empty | `focused` | none | none | ignored: not available (key not prevented) |
| L35 | `focused` | `ESCAPE` | `clearSelection`, `!disallowEmptySelection`, selection non-empty | `focused` | none | `request` (empty set, reason `escape`) | accepted |
| L36 | `focused` | `ESCAPE` | any other | `focused` | none | none | ignored (key not prevented) |
| L37 | `idle`, `focused` | `SELECT{key, ...}` | row not `selectable`, or mode `none` | same | none | none | ignored: not selectable |
| L38 | `idle`, `focused` | `SELECT{...}` | result equals `selection` | same | none | none | ignored: unchanged |
| L39 | `idle`, `focused` | `SELECT{...}` | result differs, uncontrolled | same | `serial` + 1; outstanding = `{serial, result}` | `request` | accepted |
| L40 | `idle`, `focused` | `SELECT{...}` | result differs, controlled | same | `serial` + 1; `pending` replaced | `request` | accepted |
| L41 | `idle`, `focused` | `SELECT{long: true}` | any | same | `behavior` = `toggle` after L39 or L40 (even if refused) | as above, notify G `POLICY` | accepted |
| L42 | `idle`, `focused` | `CHECKBOX{key, ...}` | row `selectable` | same | as `SELECT` with gesture `toggle` | as L39 or L40, then `project` re-writes `checked` from the committed selection | accepted |
| L43 | `idle`, `focused` | `CHECKBOX{key, ...}` | row not `selectable` | same | none | `project` (undo the native toggle) | rejected: not selectable |
| L44 | `idle`, `focused` | `REQUEST_DONE{serial, cancelled: false}` | uncontrolled, serial is the outstanding one | same | `selection`, anchors committed; replace-to-toggle reset | `project`, `change`, notify G, M, D, S | accepted |
| L45 | `idle`, `focused` | `REQUEST_DONE{serial, cancelled: true}` | uncontrolled, serial current | same | outstanding cleared | `project` (re-write `checked`) | rejected: the host cancelled |
| L46 | `idle`, `focused` | `REQUEST_DONE{serial}` | controlled, serial equals `pending.serial` | same | none | `project` (re-write `checked` from the committed selection) | ignored: waiting for the host |
| L47 | `idle`, `focused` | `REQUEST_DONE{serial}` | serial not current | same | none | none | ignored: stale request |
| L48 | `idle`, `focused` | `ACTION{key, ...}` | row present and not inert | same | none | `action` (emit once, then open a link row) | accepted |
| L49 | `idle`, `focused` | `ACTION` | row inert or absent | same | none | none | rejected: not actionable |
| L50 | `idle`, `focused` | `FOCUS_KEY{key, origin}` | present, rendered, focusable | `focused` for a press or command origin | `focusedKey` = key | `project`, `focusDom` (not for origin `dom`) | accepted |
| L51 | `idle`, `focused` | `FOCUS_KEY{key}` | otherwise | same | none | none | rejected: not focusable |
| L52 | `idle`, `focused` | `FEEDBACK{select}` | selection unchanged since the drop | same | as a `SELECT` of those keys with reason `drop` | `request` | accepted |
| L53 | `idle`, `focused` | `FEEDBACK{focus: key}` | key present, focus unchanged since the drop | `focused` | `focusedKey` = key | `project`, `focusDom` | accepted |
| L54 | `idle`, `focused` | `DESTROY` | none | `destroyed` | cleared | stop owners G, M, D, S (their registrations, handles, frames), `life.destroy()` | accepted |
| L55 | `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed (a late callback is counted by the stopped owner) |

**Effect ordering for a selection change.** Exactly as listbox 8.1: `SELECT` is committed (serial, pending) before its `request` effect runs; a synchronous host `update()` inside the listener is queued behind the running step and runs before `REQUEST_DONE`, whose stale serial is then ignored. Commit order inside `REQUEST_DONE` or an accepting `UPDATE`: write the state, `project` (which also re-writes the selection checkbox), then `change` (`ui-value-change`), then notify G, M, D, S. A host handler that calls `update()`, `refresh()` or `destroy()` from inside any event enqueues behind the running step.

**Native observations, not duplicated.** Which element holds focus (row or child) is read from `document.activeElement`; L has no second focus flag. Caret position, tabbability, rectangles and link activation are read when needed and never cached across events. The checkbox's `checked` is a native state that the controller observes (the `change`), forwards as a request and then overwrites from the committed value.

### 8.2 Machine G (gesture: press, long press, double click)

Context: `key`, `pointerType`, `hadPrimary`, `longEnabled`, `acted`, `gen`, `last`. Events: `START{key, pointerType, keyName, mods, policy, event}`, `UP`, `PRESS`, `END{key}`, `DBLCLICK`, `LONG{gen}`, `CANCEL{reason}`, `POLICY`, `DESTROY`. `policy` is the pure row policy of 6.1 computed by the event adapter from L's committed context. The press service's `accepts` filter (ISSUE GL-02) runs before an event can become `START`, `UP` or `PRESS`: an event with an interactive ancestor inside the row never reaches G (row G0, covered by GRID-LIST-004).

| ID | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G1 | `idle` | `START` | row pressable | `pressing` | key, pointerType, `hadPrimary`, `longEnabled`, `acted` = false | project `pressed` on the row; intents of the 6.2 `start` rows (`SELECT`, `FOCUS_KEY`); `armLong` when touch and `longEnabled`; `cancelSelectStart` listener for pointer presses | accepted |
| G2 | `idle` | `START` | not pressable | `idle` | none | none | rejected: not pressable |
| G3 | `pressing`, `long` | `START` | any | same | none | none | ignored: a press is in progress |
| G4 | `pressing` | `UP{key}` | press-up mode, mouse, `!hasPrimaryAction`, `allowsSelection` | `pressing` | `acted` | intent `SELECT` | accepted |
| G5 | `pressing` | `UP` | otherwise | `pressing` | none | none | ignored: no intent for this phase |
| G6 | `pressing` | `LONG{gen}` | `gen` current | `long` | `acted` = true | `SELECT{long: true, pointerType: 'touch'}`, one-shot click and `contextmenu` prevention | accepted |
| G7 | `pressing`, `long`, `idle` | `LONG{gen}` | `gen` stale | same | none | none | ignored: stale timer (counted) |
| G8 | `pressing` | `END{key}` | none | `idle` | `last` = summary; `gen` + 1 | `cancelLong`, clear `pressed`, release `selectstart` | accepted |
| G9 | `long` | `END{key}` | none | `idle` | `last` = summary with `long` | clear `pressed`, release listeners | accepted |
| G10 | `idle` | `PRESS` | `last` matches key and kind, not `long` | `idle` | `last.acted` | intent of the 6.2 `press` rows | accepted |
| G11 | `idle` | `PRESS` | `last` is `long`, or an action was already produced | `idle` | none | `preventDefault` the click | ignored: consumed or duplicate |
| G12 | `idle` | `PRESS` | no `last` for the key (assistive-technology click, keyboard `press` without phases) | `idle` | none | intent from the current policy with `hadPrimary` = `hasPrimaryAction` | accepted |
| G13 | `pressing` | `PRESS` | keyboard `up` or a click before `END` | `pressing` | `acted` | intent of the 6.2 `press` rows | accepted |
| G14 | `idle`, `pressing` | `DBLCLICK{key}` | mouse and `hasSecondaryAction` | same | none | intent `ACTION{reason: 'double-click'}`, stop the event | accepted |
| G15 | `idle`, `pressing` | `DBLCLICK{key}` | otherwise | same | none | none | ignored: not a secondary action |
| G16 | `pressing`, `long` | `CANCEL{reason}` | `pointercancel`, blur, native `dragstart`, row became inert or removed | `idle` | `last` = null | `cancelLong`, clear `pressed`, release listeners | accepted |
| G17 | any | `POLICY` | none | same | none | re-evaluate `pressable` for every row: attach a press handle to newly pressable rows, destroy handles of the others; end an in-flight press whose row stopped being pressable | accepted |
| G18 | any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | `cancelLong`, destroy every press handle, release listeners | accepted |
| G19 | `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

### 8.3 Machine M (load-more sentinel)

Context `loading`, `scrollOffset`, `epoch`, `visible`, `element`. Events `PART{element | null}`, `OPTIONS{loading, scrollOffset}`, `KEYS{changed}`, `INTERSECT{visible, epoch}`, `DESTROY`. Identical to listbox 8.3, restated:

| ID | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | `off` | `PART{element}` | element present | `armed` | `element`, `epoch` + 1, `visible` = false | `observe(epoch)`, `project` | accepted |
| M2 | `off` | any other | none | `off` | none | none | ignored: no sentinel |
| M3 | `armed`, `requested` | `PART{element}` | a different element | `armed` | `element`, `epoch` + 1 | `unobserve`, `observe`, `project` (an open cycle ends) | accepted |
| M4 | `armed`, `requested` | `PART{null}` | none | `off` | `element` = null | `unobserve`, `project` | accepted |
| M5 | `armed` | `INTERSECT{true, epoch}` | epoch current, `!loading` | `requested` | `visible` = true | emit `ui-load-more {reason: 'sentinel'}` | accepted |
| M6 | `armed` | `INTERSECT{true, epoch}` | epoch current, `loading` | `armed` | `visible` = true | none | ignored: the host load is in flight |
| M7 | `armed` | `INTERSECT{false, epoch}` | epoch current | `armed` | `visible` = false | none | accepted |
| M8 | `requested` | `INTERSECT{true, epoch}` | epoch current | `requested` | `visible` = true | none | ignored: a cycle is open |
| M9 | `requested` | `INTERSECT{false, epoch}` | epoch current, `!loading` | `armed` | `visible` = false | none | accepted (the cycle ends) |
| M10 | `requested` | `INTERSECT{false, epoch}` | epoch current, `loading` | `requested` | `visible` = false | none | ignored: load in flight |
| M11 | any but `destroyed` | `INTERSECT{epoch}` | epoch stale | same | none | none | ignored: stale report (counted) |
| M12 | `armed`, `requested` | `OPTIONS{loading: false}` after `true` | none | `armed` | `loading` = false | `project`; no rebuild | accepted (the cycle ends) |
| M13 | `armed`, `requested` | `OPTIONS{loading: true}` after `false` | none | same | `loading` = true | `project`, `announce loadingMore` | accepted |
| M14 | `armed`, `requested` | `OPTIONS{scrollOffset}` | value changed | same | `epoch` + 1 | `unobserve`, `observe` | accepted |
| M15 | `armed`, `requested` | `KEYS{changed: true}` | none | `armed` | `epoch` + 1 | `unobserve`, `observe` | accepted (rows arrived: the cycle ends) |
| M16 | `armed`, `requested` | `KEYS{changed: false}`, `OPTIONS` unchanged | none | same | none | none | ignored: nothing changed |
| M17 | any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | `unobserve` | accepted |
| M18 | `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

### 8.4 Machine D (drop adapter)

Context `config`, `sources` (row key to registration), `target`, `settle` (`{keys, selection, focusedKey, dropTarget, gen}` or null), `gen`. Events `CONFIG{dnd, collection, policy}`, `COLLECTION{keys, selection, focusedKey}`, `DROP_DELIVERED{request, route}`, `TIMER{gen}`, `DESTROY`. As listbox 8.4, with the handle added to the source reconcile:

| ID | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | `off` | `CONFIG` | draggable or droppable | `on` | config | register the target; register a source per non-inert row with its handle as `affordance` | accepted |
| D2 | `off` | `CONFIG` | neither | `off` | config | none | ignored: no drag and drop configured |
| D3 | `on`, `settling` | `CONFIG` or `COLLECTION` | still draggable or droppable | same | config | reconcile: create sources for new rows, destroy sources of removed or inert rows, update a source whose handle appeared or disappeared (`affordance`, `pointerSource`, `startKeys`), update the target spec, refresh messages and handle labels | accepted |
| D4 | `on`, `settling` | `CONFIG` | neither | `off` | cleared | destroy every registration (the shared module ends an active session as its contract says) | accepted |
| D5 | `on` | `DROP_DELIVERED{request, route}` | verdict accepted | `settling` | `settle` recorded, `gen` + 1 | start a 50 ms timer | accepted |
| D6 | `on` | `DROP_DELIVERED` | verdict refused | `on` | none | none | ignored: refused drops give no feedback |
| D7 | `settling` | `DROP_DELIVERED` | accepted | `settling` | `settle` replaced, `gen` + 1 | restart the timer (the latest drop wins) | accepted |
| D8 | `settling` | `COLLECTION{...}` | the key list differs from `settle.keys` | `on` | `settle` cleared | `feedback` (listbox P-10) | accepted |
| D9 | `settling` | `TIMER{gen}` | `gen` current | `on` | `settle` cleared | `feedback` | accepted |
| D10 | `settling` | `TIMER{gen}` | stale | `settling` | none | none | ignored: stale timer (counted) |
| D11 | `on` | `TIMER`, `COLLECTION` | none | `on` | none | none | ignored: not settling |
| D12 | any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | destroy registrations, cancel the timer | accepted |
| D13 | `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

`feedback` evaluates the rules of 6.11 and sends L `FEEDBACK`. The drag session, target and clipboard machines belong to the shared module.

### 8.5 Machine S (selection announcer)

Context `last` (the last announced or acknowledged selection, initially the selection at attach), `next` (a selection waiting for focus), `gen`. Events `SELECTION{selection, focused, wording}`, `FOCUS{focused}`, `FRAME{gen}`, `DESTROY`. `wording` carries the labels the pure wording function needs, so no DOM is read in a guard.

| ID | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | `quiet` | `SELECTION` | selection equals `last` | `quiet` | none | none | ignored: unchanged |
| S2 | `quiet` | `SELECTION` | differs, `focused` | `quiet` | `last` = selection | `announce` (6.14), if the wording is non-empty | accepted |
| S3 | `quiet` | `SELECTION` | differs, not `focused` | `waiting` | `next` = selection, `gen` + 1 | `frame(gen)` | accepted |
| S4 | `waiting` | `SELECTION` | a newer selection | `waiting` | `next` replaced, `gen` + 1 | cancel and re-arm the frame | accepted |
| S5 | `waiting` | `FOCUS{focused: true}` | none | `quiet` | `last` = `next` | cancel the frame, `announce` | accepted |
| S6 | `waiting` | `FRAME{gen}` | `gen` current and `focused` now | `quiet` | `last` = `next` | `announce` | accepted |
| S7 | `waiting` | `FRAME{gen}` | `gen` current and still not focused | `quiet` | `last` = `next` | none (silent update, source parity) | accepted |
| S8 | `waiting` | `FRAME{gen}` | stale | same | none | none | ignored: stale frame (counted) |
| S9 | any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | cancel the frame, clear the region | accepted |
| S10 | `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

### 8.6 Element adapter

`GridListElement extends UiElement<GridListOptions, GridListHandle>`:

- `family = 'grid-list'`; `attributeOptions`: `selection-mode`, `selection-behavior`, `disabled-behavior`, `layout`, `orientation`, `keyboard-navigation-behavior`, `escape-key-behavior`, `auto-focus` (enums, `auto-focus` accepts `true`, `first`, `last`), `disallow-empty-selection`, `disallow-type-ahead`, `select-on-press-up`, `actions`, `loading` (booleans), `scroll-offset` (number).
- `observedSubtreeAttributes` as 3.2. The base already observes `id`, `disabled`, `data-ui-part`, `data-ui-key`.
- `partsComplete()`: `true` (no required part). `structure()`: `[]` (optional parts never reattach, 2.4).
- `attachController(options)`: `attachGridList(this, options)`; a `CollectionError` or `GridListStructureError` from attach is what the base reports.
- `eventOptions()`: callbacks that `emit` (3.4): `actions` derived from the attribute or option (the DOM cannot see listeners), `onSelectionChange` (returns `emit(...)` so `preventDefault()` refuses), `onSelectionCommit`, `onAction` (on `detail.element`), `onLoadMore`, `onDragStart` (returns `emit(...)` on `detail.element`), `onDragMove`, `onDragEnd`, `onDropEnter`, `onDropMove`, `onDropExit`, `onDropActivate`, `onDrop` (returns `emit(...)`).
- `preserve(handle, options)`: uncontrolled only: `{ defaultSelectedKeys: committed selection }`. Focus, anchors, runtime behaviour, loader cycle, announcer memory and any drag are not preserved.
- Commands proxy to the handle: `focusKey`; readouts `focusedKey`, `selectedKeys`, `selectionBehavior`, `isEmpty`.
- Registered once with `register('ui-grid-list', GridListElement)`. The module imports nothing that touches React, Redux or CSS.

### 8.7 Initialisation, update, disconnect and stale work

`attachGridList(root, options)`: validate options (throw `TypeError`); `lifetime(root, 'grid-list')`; scan the DOM (throws `CollectionError` or `GridListStructureError` after destroying the lifetime); subscribe to modality; create the announcer from `status`; create owners G, M, D, S then L; register root listeners (`focusin`, `focusout`, `keydown` capture and bubble, `mousedown`, `selectstart`, `dragstart` capture, `change` for the selection checkbox, `click` capture for the synthetic opening click marker, `scroll`) as counted listeners and, per row, the press handle, `dblclick` and any other row listener in the row's child scope; send L the initial `UPDATE` (autofocus after the first non-empty scan). Everything is acquired through the lifetime or a child scope.

Disconnect destroys the attachment (the base sends `DESTROY` through `release`): L stops G, M, D and S, destroys every press handle, registration, observer, frame and modality subscription, and the lifetime restores its writes (including `inert` on cells and the `checked` property). Reconnect creates a new attachment with a new serial space, new owners, no pending request, no open load cycle, no drag, no announcer memory and the preserved uncontrolled selection. A completion, timer, frame, observer report or event that arrives for a destroyed attachment reaches a stopped owner or an `ignored` row and is counted as a late callback; it cannot change a replacement attachment on the same element or with the same ids or keys.

## 9. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root (element) | `data-ui-ready="true\|false"` | Attachment readiness | element lifecycle | none |
| Root | `data-ui-state="empty"` | No rows | L `collection.empty` | the `empty` part is shown |
| Root | `data-ui-orientation="vertical\|horizontal"` | The orientation option | options | none (`aria-orientation` is not valid on `grid`) |
| Root | `data-ui-layout="stack\|grid"` | The layout option | options | none |
| Root | `data-ui-drop-target="root"` | The root is the current drop target | shared module | none |
| Row | `data-ui-state` tokens `selected`, `disabled`, `pressed` | selected: `isSelected`; disabled: `inert`; pressed: an active press on that row | L, G | `aria-selected`, `aria-disabled` |
| Row | `data-ui-unavailable="true"` | Disabled only for selection and not selectable | policy | none |
| Row | `data-ui-dragging="true"` | The row is part of an active drag | shared module | none |
| Row | `data-ui-drop-target="on\|before\|after"` | The current drop position on that row | shared module | none |
| `load-more` part | `data-ui-activity="idle\|loading"` | `loading` while the `loading` option is true | M | `role="row"` while loading |

Not projected, by decision: hover (`:hover`), focus (`:focus`, `:focus-within`, `:focus-visible`, and `:has(:focus-visible)` for a focused child), the runtime selection behaviour (A-5), `data-ui-result` anywhere (listbox SD-14), `data-ui-focus-visible`, `highlighted` (virtual focus is not adopted), the source's `data-hovered`, `data-focused`, `data-focus-visible`, `data-focus-visible-within`, `data-selection-mode`, `data-layout`, `data-orientation`, `data-empty`, `data-allows-dragging`. Every extension named here (`data-ui-orientation`, `data-ui-layout`, `data-ui-unavailable`, `data-ui-dragging`, `data-ui-drop-target`) is already registered in `STATE_EXTENSIONS`; no new registration is needed.

## 10. Resource ownership and cleanup

| Resource | Owner | Ends on |
| --- | --- | --- |
| Root listeners (`focusin`, `focusout`, `keydown` capture and bubble, `mousedown`, `selectstart`, `dragstart` capture, `change`, `scroll`) | lifetime | destroy |
| Per-row press handles (shared `attachPress`: listeners plus one press machine) | the row's child scope | row removed or not pressable, destroy |
| Per-row `dblclick` listener | the row's child scope | row removed, destroy |
| Modality subscription | lifetime | destroy |
| Typeahead buffer timer (1000 ms) | the attachment scope | reset, destroy |
| Long-press timer (500 ms) and one-shot `click`, `contextmenu` listeners | G child scope | press end, fire, cancel, destroy |
| IntersectionObserver | M child scope | rebuilt on keys, offset or part change; destroy |
| Drag source registrations (one per draggable row), drop target registration | the row's or the attachment's child scope | row removed or inert, config off, destroy |
| Settle timer (50 ms) | D child scope | fires, superseded, destroy |
| Announcement frame | S child scope | fires, superseded, destroy |
| `ui-*` announcer | `status` part | destroy (text cleared) |
| `inert` on cells, `checked` property, `aria-*`, `tabindex` | lifetime | destroy (conditional restore) |

A leak is a failure of `expectReleased` (every count zero after the fixture is cleared) and of the explicit black-box regressions of GRID-LIST-015, which prove that after removal: typeahead timers do not fire, document key and pointer events are not suppressed, the load-more observer reports nothing, no `ui-drop`, `ui-action` or `ui-value-request` reaches a removed instance, a pending announcement frame announces nothing, and a replacement grid with the same ids and keys receives nothing from the old one.

## 11. Acceptance matrix

### 11.1 Spec conventions

One file, `tests/browser/grid-list.spec.js`, plain JavaScript, using `componentFile` with `entry: '/build/elements/grid-list.js'`, `tags: ['ui-grid-list']`, `controlledClock: true` (typeahead, long press, settle and hold timers), `styleOwnership: []`, `verifyReleased: expectReleased` and `contextOptions: { hasTouch: true }` (as the listbox spec). Test port 43222, output `test-results/grid-list`. Direct-attachment cases import `/build/behaviours/grid-list.js` and may call `destroy()`; they are separate from the element cases that rely on disconnection. Drag cases import `/build/testing/dnd.js`. Cases are named tests whose titles start with the requirement ID; `n` is the number of generated cases a row stands for, each with a distinct title. Pointer input uses `pointerPress`/`pointerPressAt` from `tests/browser/support/input.js` (D-047); keyboard input is preferred wherever a requirement is not about the pointer (A-14).

**Fixtures** (strings built in the spec; none touches private state). All contain only content and attributes: no `style`, no `<style>`, no scripts. Rows are `div[data-ui-part=item]` each with one `div[data-ui-part=cell]`.

| Name | Content |
| --- | --- |
| `F-basic` | `<ui-grid-list aria-label="Files">` with five rows `alpha`, `beta`, `gamma`, `delta`, `epsilon` (text `Alpha` and so on), text content only |
| `F-children` | `F-basic` where `alpha` has no focusable child, `beta` has one `button`, `gamma` has three `button`s, `delta` and `epsilon` have text only |
| `F-rich` | rows with a `selection-checkbox`, a `label` and a `description` part, a `Share` button, a `Rename` text input and a `drag-handle` button |
| `F-fields` | rows holding a text input, a `textarea`, a `select`, a number input, a `contenteditable` span, a checkbox and an `a[href]` |
| `F-sections` | two sections `mammals` (`cat`, `dog`) and `birds` (`owl`, `hawk`), each with a `header`, plus a zero-row section `fish-section` |
| `F-links` | rows with a `link` part (`a href="#alpha"` and so on, hash targets only) plus a text-only row |
| `F-actions` | `F-basic` with `data-ui-action` on every row |
| `F-grid` | `ui-grid-list layout="grid"` inside `<table><tr><td width="N">` with twelve rows (two-character text, `display` left to the engine) so rows wrap into equal-width cells. The case first asserts the layout guard: at least three distinct `x` and two distinct `y` among row rectangles; `N` is chosen at run time from the measured width of one row |
| `F-inline` | direct-attachment root with inline-block rows, so the root has clickable area of its own and a horizontal flow for `orientation="horizontal"` |
| `F-loader` | `F-basic` plus a `load-more` part and a `status` part; the case grows the list until the sentinel is below the fold and asserts that geometry first |
| `F-dnd` | `F-rich` or `F-sections` plus a `status` part and an external `ui-test-drag-source` |
| `F-nested` | `F-basic` where one row's cell holds a spec-defined `ui-test-nested` element with its own `[data-ui-part="item"]` markup and a button, and another row's cell holds a nested `ui-grid-list` |
| `F-form` | a `<form>` around `F-rich` with named fields (`rename-alpha`, `agree`) and a submit button |

**Page-side helpers.** An event log: the `initialise` hook adds listeners for every `ui-*` event of 3.4 on the element while detached and pushes `{type, detail, defaultPrevented, targetKey}` to `element.__log`. Host patterns `accept`, `refuse`, `delayed`, `sync` written in the page. A platform probe `apple` chooses the control modifier (`Meta` on Apple, `Control` elsewhere) and the non-contiguous modifier (`Alt` on Apple, `Control` elsewhere). A caret helper sets `selectionStart` and `selectionEnd` of a field before a key.

**Spec-defined elements** (registered once per file attempt): `ui-test-upgrade` (a subclass of the production class defined after properties were set), `ui-test-nested` (a plain `ui-*` element), `ui-test-subset` (a host-mounted subset implementing `source`) and `ui-test-drag-source` (an external drag source built with `attachDragSource`).

**Input spike.** At the start of implementation a spike reports per engine whether `touchscreen.tap` and native mouse drags (including a drag that starts on a `button` inside a draggable row) run; Firefox is known to deliver no trusted drag events (D-036). An engine that cannot run a `real` row runs its labelled twin and the report says so.

Browser projects: `all` means Chromium, Firefox and WebKit, one first-run pass each, zero retries.

### 11.2 Matrix

Columns: Requirement ID, source or rationale, variant (state, transition), setup and input, observable result, projects and evidence, case title, `n`.

**GRID-LIST-001 Selection modes, toggle and replace behaviour, keyboard, pointer, modifiers**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-001 | mode `none` | none | `F-basic`, no `selection-mode`; click, Space, Enter, Mod+A | no `aria-selected`, no `aria-multiselectable`, no request, no `selected` token | all, real | GRID-LIST-001 mode none has no selection state and ignores selection input | 1 |
| GRID-LIST-001 | `single`, toggle | select then deselect | `selection-mode="single"`; click alpha twice | requests `["alpha"]` then `[]`; `aria-selected` follows; one change each | all, real | GRID-LIST-001 single toggle selects and deselects | 1 |
| GRID-LIST-001 | `single`, `disallowEmptySelection` | refused deselect | alpha selected; click alpha | no request; alpha stays selected | all, real | GRID-LIST-001 single with disallowEmptySelection keeps the last key | 1 |
| GRID-LIST-001 | `single` replaces | other row | alpha selected; click beta | request `["beta"]` | all, real | GRID-LIST-001 single selecting another row replaces | 1 |
| GRID-LIST-001 | `multiple`, toggle | add, add, remove | click beta, alpha, gamma, then beta | requests `["beta"]`, `["alpha","beta"]`, `["alpha","beta","gamma"]` in collection order, then `["alpha","gamma"]`; `aria-multiselectable="true"` | all, real | GRID-LIST-001 multiple toggle reports keys in collection order | 1 |
| GRID-LIST-001 | `multiple` + `disallowEmptySelection` | last key refused | one selected; click it | refused only for the last key | all, real | GRID-LIST-001 multiple with disallowEmptySelection refuses the last removal | 1 |
| GRID-LIST-001 | `multiple`, `replace` behaviour | click replaces; control modifier toggles | `selection-behavior="replace"`; click alpha, click beta; click gamma with the control modifier | `["alpha"]`, `["beta"]`, `["beta","gamma"]` | all, real | GRID-LIST-001 multiple replace mode with plain and control-modifier clicks | 2 |
| GRID-LIST-001 | range extension | Shift range, non-contiguous kept | multiple, replace; click alpha, control-click gamma, Shift-click epsilon | range anchored at gamma replaces only its own range; alpha stays (source `extendSelection`) | all, real | GRID-LIST-001 shift extends from the anchor and keeps non-contiguous keys | 2 |
| GRID-LIST-001 | keyboard selection | Space; select on focus; non-contiguous modifier | toggle: focus alpha, Space; replace: ArrowDown from alpha; replace: non-contiguous modifier plus ArrowDown | Space requests a toggle (reason `keyboard`); ArrowDown requests `replace(beta)`; the modifier moves focus with no request | all, real | GRID-LIST-001 keyboard selects with Space, on focus in replace mode, and not with the non-contiguous modifier | 3 |
| GRID-LIST-001 | `'all'` | enabled rows selected; collapse on toggle | `defaultSelectedKeys: 'all'`, delta disabled; read; click beta | enabled rows `aria-selected="true"`, delta not selectable and unselected; request is every enabled key except beta in order | all, real | GRID-LIST-001 selected all marks enabled rows and collapses to keys on toggle | 2 |
| GRID-LIST-001 | boundaries: empty, one, several, absent keys | none | `defaultSelectedKeys` `[]`, `["beta"]`, `["beta","gamma","zzz"]`; click alpha in multiple | request keeps `zzz` after the present keys | all, real | GRID-LIST-001 default selections of zero, one, several and absent keys | 3 |
| GRID-LIST-001 | `single` with two supplied keys | source parity | `["alpha","beta"]`; read; click gamma | both selected until the click, then only gamma | all, real | GRID-LIST-001 single mode keeps supplied keys until the next gesture | 1 |
| GRID-LIST-001 | mode update | multiple to none and back | `update({selectionMode: 'none'})` then multiple | `aria-selected` and `aria-multiselectable` removed and restored; selection kept | all, real | GRID-LIST-001 changing selectionMode keeps the committed selection | 1 |
| GRID-LIST-001 | numeric keys | `1` equals `'1'` | `selectedKeys: [1]`, rows keyed `"1"`, `"2"`; `[1,"1"]`; an object | row 1 selected; duplicate collapses; object throws `TypeError` | all, unit | GRID-LIST-001 numeric keys are strings | 1 |

**GRID-LIST-002 Arrow and Tab navigation over rows with zero, one and several focusable descendants**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-002 | `useSelectableCollection` arrows | `arrow` and `tab` x 0, 1, 3 children | `F-children`; focus the row, ArrowDown then ArrowUp | rows move in order and focus lands on rows, in all six combinations | all, real | GRID-LIST-002 up and down move between rows in {mode} mode with {n} children | 6 |
| GRID-LIST-002 | `useGridListItem` ring, LTR | arrow, 0, 1, 3 children | focus the row, ArrowRight repeatedly | the ring is row, child 1 .. child n, back to the row (a row with none stays on the row and the key is consumed) | all, real | GRID-LIST-002 arrow mode ring through {n} children | 3 |
| GRID-LIST-002 | ring backwards | arrow, 3 children | focus the row, ArrowLeft | focus goes to the last child, then back through the children to the row | all, real | GRID-LIST-002 ArrowLeft from the row enters the last child | 1 |
| GRID-LIST-002 | `tab` strategy, Tab | 0, 1, 3 children | focus the row, Tab | with 0 children focus leaves the grid; with 1 and 3 it moves child by child, then leaves | all, real | GRID-LIST-002 tab mode Tab walks the children then leaves with {n} children | 3 |
| GRID-LIST-002 | OB-2, Shift+Tab | tab mode, first child | focus the first child, Shift+Tab | focus leaves the grid backwards (source parity), not to the row | all, real | GRID-LIST-002 Shift+Tab from the first child leaves the grid | 1 |
| GRID-LIST-002 | `tab` strategy, arrows | children not traversed | tab mode, focus a row with children, ArrowRight and ArrowLeft | no child focus; vertical stack: not handled (no default prevented) | all, real | GRID-LIST-002 tab mode arrows do not traverse children | 1 |
| GRID-LIST-002 | arrow strategy, Tab | single step out | focus a row, Tab | focus leaves the grid in one step; no other row's child receives focus | all, real | GRID-LIST-002 arrow mode Tab leaves the grid in one step | 1 |
| GRID-LIST-002 | entry redirect | Tab from before the grid | focused key beta; Tab from the sentinel before the grid | focus lands on beta, not on alpha's first button (6.3 (3)) | all, real | GRID-LIST-002 Tab entry is redirected to the focused row | 1 |
| GRID-LIST-002 | entry redirect, reverse | Shift+Tab from after the grid | focused key beta | focus lands on beta, not on the last row's child | all, real | GRID-LIST-002 Shift+Tab entry is redirected to the focused row | 1 |
| GRID-LIST-002 | single tab stop | invariant | after each move over a sequence | exactly one row has `tabindex="0"`, the root `-1` (or the root `0` before any focus) | all, real | GRID-LIST-002 the grid keeps exactly one tab stop | 1 |

**GRID-LIST-003 `focusMode`, `allowsArrowNavigation` and native editing keys inside children**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-003 | `focusMode` row (default) | arrow to a row with children | ArrowDown onto a row with buttons | the row element holds focus | all, real | GRID-LIST-003 focus mode row focuses the row | 1 |
| GRID-LIST-003 | `focusMode` child | arrow, with and without a tabbable child | `data-ui-focus-mode="child"`; ArrowDown onto a row with a button; onto one without | focus lands on the first tabbable child; with none, on the row | all, real | GRID-LIST-003 focus mode child focuses the first tabbable child or the row | 2 |
| GRID-LIST-003 | anti-trap | child back to row | from the child press ArrowLeft | focus returns to the row and stays there | all, real | GRID-LIST-003 focus mode child does not trap focus on the row | 1 |
| GRID-LIST-003 | pointer on the row | click padding | click non-interactive text in a `child` row | row focused key set; focus moves to the first child | all, real | GRID-LIST-003 clicking a child-mode row moves focus into it | 1 |
| GRID-LIST-003 | `allowsArrowNavigation`, tab mode | Up and Down from a child | tab mode, `data-ui-arrow-navigation`; focus a button, ArrowDown, ArrowUp | rows move; ArrowLeft and ArrowRight do not traverse | all, real | GRID-LIST-003 allowsArrowNavigation lets Up and Down leave a child under tab mode | 2 |
| GRID-LIST-003 | without it | Up and Down from a child | tab mode, no attribute; ArrowDown on a focused button | nothing moves | all, real | GRID-LIST-003 tab mode children keep arrows without allowsArrowNavigation | 1 |
| GRID-LIST-003 | grid-level keys from children | typeahead | focus a button, press `g`: arrow mode and tab mode | arrow mode moves to the row starting with `g`; tab mode does nothing | all, real | GRID-LIST-003 typeahead from a child follows the strategy | 2 |
| GRID-LIST-003 | P-1 text input, caret | mid-text | text input holding `abc`, caret at 1; ArrowLeft, ArrowRight | the caret moves; focus stays in the input; no ring move | all, real | GRID-LIST-003 text input arrows move the caret | 1 |
| GRID-LIST-003 | P-1 caret boundary | hand-off | caret at 0, ArrowLeft; caret at the end, ArrowRight (arrow mode); then in tab mode | arrow mode: ring moves; tab mode: nothing moves | all, real | GRID-LIST-003 arrows hand off at the caret boundary in arrow mode only | 3 |
| GRID-LIST-003 | P-1 typing | characters, Space | type `a g space b` in the input | the input holds the text; no typeahead; no selection request | all, real | GRID-LIST-003 typing in an input is not typeahead or selection | 1 |
| GRID-LIST-003 | P-1 Home, End | caret keys | Home and End in the input | caret moves; the focused row does not change | all, real | GRID-LIST-003 Home and End stay with the input | 1 |
| GRID-LIST-003 | P-1 select all | Mod+A | Mod+A in the input | the text is selected; no `select-all` request | all, real | GRID-LIST-003 Mod+A in an input selects its text | 1 |
| GRID-LIST-003 | P-1 vertical | single-line input; textarea | ArrowDown in the input; ArrowDown mid-text and at the end in a `textarea` | the row moves for the input; the textarea moves only at its boundary | all, real | GRID-LIST-003 vertical arrows move rows from inputs and at textarea boundaries | 3 |
| GRID-LIST-003 | P-1 owners | select, number, contenteditable | ArrowDown, ArrowLeft in each | the control keeps the key; no row or ring move | all, real | GRID-LIST-003 select, number and contenteditable keep their arrows | 3 |
| GRID-LIST-003 | P-1 Escape | clear selection not triggered | selection non-empty; Escape in a text input; a host listener on an ancestor | selection unchanged; the key propagates to the host | all, real | GRID-LIST-003 Escape in an input does not clear selection | 1 |
| GRID-LIST-003 | IME | composition | `sim-ime` keys with `isComposing` in the input | no ring move, no typeahead, no request | all, sim-ime | GRID-LIST-003 composition keys in an input are ignored | 1 |

**GRID-LIST-004 Child, checkbox and drag-handle activation do not fire the row action**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-004 | 6.6 pointer guard | button click | `F-actions` with a button; click it | the button's own click handler runs once; no `ui-action`, no request | all, real | GRID-LIST-004 a child button click does not act or select | 1 |
| GRID-LIST-004 | 6.6 keyboard guard | Enter and Space on a child | focus the button, Enter, Space | button activations only; no `ui-action`, no request | all, real | GRID-LIST-004 Enter and Space on a child button are not row presses | 2 |
| GRID-LIST-004 | touch | tap a child button | `sim-pointer` touch sequence on the button | no row press, no selection | all, sim-pointer | GRID-LIST-004 a touch tap on a child button is not a row press | 1 |
| GRID-LIST-004 | text field | click in an input | click into `Rename` | input focused; no selection; no `mousedown` prevention | all, real | GRID-LIST-004 clicking a text field does not select the row | 1 |
| GRID-LIST-004 | selection checkbox | click | `F-rich`; click the checkbox | one toggle request for that row; no `ui-action`; no row press | all, real | GRID-LIST-004 the selection checkbox toggles only and does not act | 1 |
| GRID-LIST-004 | selection checkbox | Space | focus the checkbox, Space | one toggle request; no action | all, real | GRID-LIST-004 the selection checkbox toggles with Space | 1 |
| GRID-LIST-004 | drag handle | click and Enter | click the handle; focus it, Enter | a click does nothing to the row; Enter starts a keyboard drag session (no `ui-action`, no selection) | all, real | GRID-LIST-004 the drag handle does not act or select | 2 |
| GRID-LIST-004 | positive control | click text | click the label text of a row with an action | exactly one `ui-action` | all, real | GRID-LIST-004 clicking row text still acts | 1 |
| GRID-LIST-004 | row Enter | row and child | Enter on the row; Enter on a child button | one action for the row; none for the child | all, real | GRID-LIST-004 Enter acts on the row once and not from a child | 1 |
| GRID-LIST-004 | double click | child | double-click a child button in replace behaviour | no `ui-action` | all, real | GRID-LIST-004 a double click on a child is not a secondary action | 1 |
| GRID-LIST-004 | nested component | control inside a `ui-test-nested` | press its button and keys | no row press; the nested control receives them | all, real | GRID-LIST-004 a nested component control is not a row press | 1 |
| GRID-LIST-004 | opening click | link row | open a link row; observe | one `ui-action`, no second request from the synthetic click | all, real | GRID-LIST-004 the synthetic opening click is not a second press | 1 |

**GRID-LIST-005 `disabledBehavior`: all versus selection**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-005 | `all`, three sources | `disabledKeys`, `data-ui-disabled`, host `aria-disabled` | disable beta each way; navigate over it | beta has `aria-disabled="true"`, `disabled` token, no `tabindex`, is skipped by arrows | all, real | GRID-LIST-005 disabled row with behaviour all via {source} is skipped and marked | 3 |
| GRID-LIST-005 | `all`, interaction | press, action, select | click beta, Enter when focused programmatically, Mod+A | no request, no action; Mod+A skips it | all, real | GRID-LIST-005 a disabled row ignores press, action and select all | 3 |
| GRID-LIST-005 | `selection` | focus, navigate, act | `disabled-behavior="selection"`, beta disabled; arrow onto it; Enter with `data-ui-action` | beta focusable and navigable; one `ui-action`; `data-ui-unavailable`, no `aria-disabled` | all, real | GRID-LIST-005 selection-only disabled row stays focusable and actionable | 2 |
| GRID-LIST-005 | `selection`, selection | click, Space | click and Space on beta | no request; beta not `aria-selected`-able (attribute absent) | all, real | GRID-LIST-005 selection-only disabled row cannot be selected | 1 |
| GRID-LIST-005 | switching | update | toggle the option while focus is on beta | with `all` the focused key clears and focus goes to the root; with `selection` it stays | all, real | GRID-LIST-005 switching disabledBehavior re-evaluates the focused row | 1 |

**GRID-LIST-006 Controlled acceptance and refusal; `'all'` across unloaded rows**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-006 | controlled refusal | host ignores the request | controlled `selectedKeys: []`; click beta twice | one request per click; DOM unchanged; no change event; beta focused | all, real | GRID-LIST-006 controlled refusal leaves selection and still moves focus | 1 |
| GRID-LIST-006 | acceptance, delayed | host assigns later | click beta; later assign `["beta"]` | commit once; one `ui-value-change` with the same value and reason | all, real | GRID-LIST-006 controlled acceptance after a delay | 1 |
| GRID-LIST-006 | acceptance, synchronous | inside the listener | assign inside `ui-value-request` | one commit, one change, no second request | all, real | GRID-LIST-006 controlled acceptance inside the listener | 1 |
| GRID-LIST-006 | unchanged assignment | equal keys | assign equal `selectedKeys` | no request, no change event | all, real | GRID-LIST-006 an unchanged controlled assignment does nothing | 1 |
| GRID-LIST-006 | different accepted value | host changes its mind | request `["beta"]`, host assigns `["alpha"]` | commit `["alpha"]` silently; a following Shift-click extends from the new anchor | all, real | GRID-LIST-006 a different accepted value commits silently and resets the anchor | 1 |
| GRID-LIST-006 | obsolete pending | newer request replaces older | two clicks, host accepts the first value late | silent commit of that value, no stale effect | all, real | GRID-LIST-006 an obsolete pending request is not confused with the newer one | 1 |
| GRID-LIST-006 | uncontrolled veto | `preventDefault` | cancel the request | no commit, no change; focus still moves | all, real | GRID-LIST-006 cancelling an uncontrolled request vetoes the commit | 1 |
| GRID-LIST-006 | commit order | request then change | not cancelled | request then change, one each, identical values | all, real | GRID-LIST-006 uncontrolled commit follows its request | 1 |
| GRID-LIST-006 | control mode | switch rejected | `update` from controlled to uncontrolled and back | `TypeError`, state unchanged; element reports it | all, real | GRID-LIST-006 switching control mode is rejected | 2 |
| GRID-LIST-006 | invalid input | wrong types | `selectedKeys: 5`, `{}`, a Map | `TypeError`, state unchanged | all, unit | GRID-LIST-006 invalid selectedKeys is rejected | 1 |
| GRID-LIST-006 | `'all'` unloaded | rows appended | controlled `'all'`; append rows later | appended enabled rows are selected; request values stay `'all'` | all, real | GRID-LIST-006 all-selection covers rows loaded later | 1 |
| GRID-LIST-006 | absent keys survive | filtering | select beta; hide beta (`hidden`) then show | keys kept as supplied; `aria-selected` only on present rows | all, real | GRID-LIST-006 selected keys outside the visible rows are kept | 1 |
| GRID-LIST-006 | hidden and `'all'` | filtered rows | select all, hide gamma, toggle delta | gamma stays counted for `'all'` and is not navigable | all, real | GRID-LIST-006 hidden rows stay in the collection for all-selection | 1 |
| GRID-LIST-006 | select all with a loader | Mod+A | `F-loader`, Mod+A | request `'all'` although more rows are unloaded | all, real | GRID-LIST-006 select all with a load-more sentinel requests all | 1 |

**GRID-LIST-007 Sections, empty content and load-more are never data rows**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-007 | `useGridListSection` | section with and without a header | `F-sections`; read roles | sections are `rowgroup`, labelled by the header or the host `aria-label`; headers `presentation` | all, real | GRID-LIST-007 sections are labelled row groups | 2 |
| GRID-LIST-007 | header inertness | focus, select, navigate | click a header; Tab; arrows | headers never take focus, are not selected, are skipped; `mousedown` on a header is prevented | all, real | GRID-LIST-007 headers are never rows | 2 |
| GRID-LIST-007 | section crossing | order | ArrowDown over the last row of a section | focus reaches the first row of the next section | all, real | GRID-LIST-007 navigation crosses section boundaries | 1 |
| GRID-LIST-007 | zero-row section | none | read and navigate | no effect on navigation or count | all, real | GRID-LIST-007 a section without rows has no effect | 1 |
| GRID-LIST-007 | `empty` part | shown and hidden | no rows, then add a row | `hidden` removed while empty, `role="row"`, `aria-rowindex="1"`, cell `gridcell`; `data-ui-state="empty"`; restored when a row arrives | all, real | GRID-LIST-007 the empty part follows the collection | 2 |
| GRID-LIST-007 | empty tab stop | with and without a tabbable child | empty grid; then a button in `empty` | the root has `tabindex="0"`; with a tabbable button inside the root has `-1` | all, real | GRID-LIST-007 an empty grid is one tab stop unless its empty state has one | 2 |
| GRID-LIST-007 | `load-more` | not a row | `F-loader`; arrows, Space, typeahead, Mod+A | never focused, selected, typeahead-matched | all, real | GRID-LIST-007 the load-more part is not a data row | 1 |
| GRID-LIST-007 | select all | sections excluded | Mod+A in `F-sections` | `'all'` request; no `aria-selected` on sections | all, real | GRID-LIST-007 select all never counts sections | 1 |
| GRID-LIST-007 | only sections | empty definition | a grid whose rows are all removed but sections remain | `data-ui-state="empty"` and the empty part shown | all, real | GRID-LIST-007 a grid with only sections is empty | 1 |
| GRID-LIST-007 | select all, empty | not handled | Mod+A in an empty grid | key not prevented, no request | all, real | GRID-LIST-007 select all is not offered when empty | 1 |

**GRID-LIST-008 Focus recovery by stable identity**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-008 | 6.3 recovery (2) | remove the focused row | focus gamma; remove it in the page | focus moves to delta (the next surviving row); selection unchanged | all, real | GRID-LIST-008 removing the focused row focuses the next row | 1 |
| GRID-LIST-008 | last row | previous survivor | focus epsilon; remove it | focus moves to delta | all, real | GRID-LIST-008 removing the last focused row focuses the previous row | 1 |
| GRID-LIST-008 | only row | root | one row, focused; remove it | focus on the root | all, real | GRID-LIST-008 removing the only row focuses the root | 1 |
| GRID-LIST-008 | focus inside the row | child focused | focus a button in gamma; remove gamma | focus moves to delta | all, real | GRID-LIST-008 removing a row whose child holds focus focuses the next row | 1 |
| GRID-LIST-008 | removed child | row survives | focus a button; remove it; in a `child`-mode row with a second button | focus returns to the row; in `child` mode lands on the remaining child | all, real | GRID-LIST-008 removing the focused child keeps the row focused | 2 |
| GRID-LIST-008 | row becomes inert | all and selection | disable the focused row both ways | `all`: focused key none, focus on the root; `selection`: unchanged | all, real | GRID-LIST-008 disabling the focused row follows disabledBehavior | 2 |
| GRID-LIST-008 | hidden | focused row hidden | set `hidden` on the focused row | next row focused | all, real | GRID-LIST-008 hiding the focused row recovers focus | 1 |
| GRID-LIST-008 | reorder | same keys, new order | move rows in the DOM | the focused key follows its row and DOM focus is restored if the browser dropped it | all, real | GRID-LIST-008 reordering keeps focus on the same key | 1 |
| GRID-LIST-008 | between sections | move a row | move the focused row to another section | focus kept on the key | all, real | GRID-LIST-008 moving a row between sections keeps focus | 1 |
| GRID-LIST-008 | replaced element | same key, new node | replace the focused row with a clone | focus returns to the new element | all, real | GRID-LIST-008 a re-rendered focused row regains focus | 1 |
| GRID-LIST-008 | engines | focusout with null `relatedTarget` | remove the focused row; assert in each engine | the same outcome whether or not the engine fires `focusout` | all, real | GRID-LIST-008 recovery works with or without a focusout on removal | 1 |
| GRID-LIST-008 | selection untouched | none | replace-mode grid; recover | no request is made by recovery | all, real | GRID-LIST-008 recovery never changes selection | 1 |

**GRID-LIST-009 Links**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-009 | toggle, empty selection | click opens | `F-links`, multiple; click row text | one `ui-action` (`href` set), then navigation (hash changes) | all, real | GRID-LIST-009 a link row opens on click while nothing is selected | 1 |
| GRID-LIST-009 | toggle, non-empty | click selects | select another row first; click the link row | selection request, no action, no navigation | all, real | GRID-LIST-009 a link row selects once something is selected | 1 |
| GRID-LIST-009 | Enter | row focus | Enter on the focused row | action and navigation | all, real | GRID-LIST-009 Enter opens a link row | 1 |
| GRID-LIST-009 | modifiers | ctrl, meta, shift, alt | Enter with each modifier; observe the opening `click` | the synthetic click carries that modifier (WebKit new-tab is a recorded engine difference, G-8) | all, real | GRID-LIST-009 the opening click carries the {modifier} key | 4 |
| GRID-LIST-009 | Space | selects only | Space on a link row | selection request, no action, no navigation | all, real | GRID-LIST-009 Space selects a link row and never opens it | 1 |
| GRID-LIST-009 | replace behaviour | click selects; dblclick and Enter act | `replace`; click, double click, Enter | click selects; double click and Enter each act once | all, real | GRID-LIST-009 replace behaviour separates select and open on a link row | 2 |
| GRID-LIST-009 | the anchor itself | direct use | click the `link` anchor; Enter on it | native navigation; no `ui-action`; no selection | all, real | GRID-LIST-009 using the anchor directly navigates natively | 1 |
| GRID-LIST-009 | detail and order | request, action, click | multiple, replace; double click | `ui-value-request` first for a select, `ui-action` carries `href` and modifiers | all, real | GRID-LIST-009 action detail and ordering for a link row | 1 |
| GRID-LIST-009 | disabled | all and selection | disable the link row both ways; Enter | `all`: nothing; `selection`: opens | all, real | GRID-LIST-009 disabled link rows follow disabledBehavior | 2 |
| GRID-LIST-009 | virtual click | detail 0 | `row.click()` from page code | selects or acts by the policy with reason `virtual` | all, real | GRID-LIST-009 a virtual click on a link row acts by policy | 1 |

**GRID-LIST-010 Keyboard and pointer drag satisfy the shared drag contract**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-010 | keyboard from the handle | reorder | `F-dnd`, route `reorder`; focus the handle, Enter, arrows, Enter | `ui-drag-start`, `ui-drop` with route `reorder`, `ui-drop-exit`, `ui-drag-end` in that order; the controller leaves the DOM unchanged until the host reorders | all, real | GRID-LIST-010 keyboard drag from the handle reorders through ui-drop | 1 |
| GRID-LIST-010 | keyboard without a handle | Enter and Alt+Enter | rows without handles; `data-ui-action` on one | Enter starts a drag; with an action Alt+Enter does and Enter acts | all, real | GRID-LIST-010 a row without a handle starts a keyboard drag with Enter or Alt+Enter | 2 |
| GRID-LIST-010 | cancel | Escape | start, Escape | `ui-drag-end` reason `cancel`, no `ui-drop` | all, real | GRID-LIST-010 Escape cancels a keyboard drag | 1 |
| GRID-LIST-010 | pointer, item mode | native drag reorder | drag a row onto another | `ui-drag-start`, `ui-drop` (route `reorder`), `ui-drag-end`; `data-ui-dragging` while dragging | chromium, webkit real; firefox sim-dt twin | GRID-LIST-010 pointer drag from the row reorders | 2 |
| GRID-LIST-010 | pointer, handle mode | `pointerDragSource: 'handle'` | drag the handle; drag the row | only the handle starts a drag | chromium, webkit real; firefox sim-dt twin | GRID-LIST-010 handle mode starts drags only from the handle | 2 |
| GRID-LIST-010 | selected group | keys | select alpha, beta; drag alpha | `keys` = `{alpha, beta}`; unselected row drags alone | all, real | GRID-LIST-010 dragging a selected row carries the selection | 1 |
| GRID-LIST-010 | data preserved | no controller change | read the DOM before and after a drop the host ignores | rows unchanged, order unchanged | all, real | GRID-LIST-010 the controller never moves rows | 1 |
| GRID-LIST-010 | refusal | `preventDefault` on `ui-drop` | drop; refuse | `ui-drag-end` reason `refused`; no feedback request | all, real | GRID-LIST-010 refusing a drop leaves selection and focus alone | 1 |
| GRID-LIST-010 | external drop | text from another source | `ui-test-drag-source`, route `insert`; drop between rows | `ui-drop` with route `insert`, `isInternal` false | all, sim-dt | GRID-LIST-010 an external drop inserts through ui-drop | 1 |
| GRID-LIST-010 | unsupported type | `acceptedDragTypes` | drop an unaccepted type | the operation is `cancel`; no `ui-drop` | all, sim-dt | GRID-LIST-010 unsupported drag types are not accepted | 1 |
| GRID-LIST-010 | disabled | inert row; `disabled: true` | `all` disabled row; dnd disabled | no registration; `draggable` absent | all, real | GRID-LIST-010 inert rows and a disabled dnd config are not draggable | 1 |
| GRID-LIST-010 | announcements | status | keyboard drag with a `status` part | the module's messages in the region; none without it | all, real | GRID-LIST-010 drag messages go to the status part | 1 |

**GRID-LIST-011 Loading while navigating; row replacement during pending work; single-flight**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-011 | navigate while loading | rows appended | `F-loader`; hold ArrowDown at the end while the host appends | focus stays on a real row; ArrowDown then reaches appended rows | all, real | GRID-LIST-011 navigating while rows load never uses a stale row | 1 |
| GRID-LIST-011 | single flight | one emission | scroll the sentinel into view; host sets `loading` true then false and appends | one `ui-load-more` per cycle | all, real, geometry | GRID-LIST-011 load-more emits once per cycle | 1 |
| GRID-LIST-011 | scroll away and back | second cycle | after a cycle ends scroll away and back | a second emission | all, real, geometry | GRID-LIST-011 scrolling away and back starts another cycle | 1 |
| GRID-LIST-011 | failed load | no loop | `loading` falls with no new rows; sentinel stays visible | no further emission until scrolled away and back | all, real, geometry | GRID-LIST-011 a failed load does not re-request in a loop | 1 |
| GRID-LIST-011 | keys changed | observer rebuilt | rows arrive, sentinel still visible | a new emission for the next cycle | all, real, geometry | GRID-LIST-011 new rows rebuild the observer | 1 |
| GRID-LIST-011 | stale report | part replaced | replace the `load-more` element; old observer reports | no emission from the old observer; the new one works | all, real, geometry | GRID-LIST-011 an obsolete sentinel report is ignored | 1 |
| GRID-LIST-011 | `scrollOffset` | 0 and 1 | change the option | the observer margin follows (emission timing differs by the measured distance) | all, real, geometry | GRID-LIST-011 scrollOffset changes when the sentinel counts as near | 2 |
| GRID-LIST-011 | row replaced, controlled request pending | same key new node | click beta (controlled); replace the beta element; then accept | commit applies by key; `aria-selected` on the new node | all, real | GRID-LIST-011 a pending controlled request survives row replacement | 1 |
| GRID-LIST-011 | row replaced, async action | `ui-action` handler awaits | host awaits then reads `detail.element`; the row is replaced meanwhile | `detail.element` was the live row at dispatch; no later write to the old node | all, real | GRID-LIST-011 an asynchronous action handler never receives a stale node | 1 |
| GRID-LIST-011 | removed with request pending | late accept | remove the grid, then accept | nothing changes in a replacement with the same ids | all, real | GRID-LIST-011 a late acceptance after removal is ignored | 1 |
| GRID-LIST-011 | late host promise | after removal | host promise resolves after removal and calls `update` | the destroyed handle ignores it | all, real | GRID-LIST-011 a host promise resolving after removal changes nothing | 1 |
| GRID-LIST-011 | loading row | content and role | `loading` true with content, then false | `role="row"` and a `gridcell` while loading; removed after; never focusable or selectable | all, real | GRID-LIST-011 the loading row appears only while loading | 1 |

**GRID-LIST-012 RTL, both orientations and stack/grid layouts**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-012 | RTL, arrow strategy | ring reversed | `dir="rtl"`, row with 3 children; ArrowLeft and ArrowRight | ArrowLeft goes forward in the ring, ArrowRight backward | all, real | GRID-LIST-012 RTL swaps the ring directions | 2 |
| GRID-LIST-012 | stack vertical, tab mode | Left and Right | tab mode, vertical stack; ArrowRight on a row | not handled (default not prevented), focus unchanged | all, real | GRID-LIST-012 vertical stack does not handle horizontal arrows under tab mode | 1 |
| GRID-LIST-012 | stack horizontal, tab mode | arrows along order | `orientation="horizontal"`, tab mode; Right, Left, Up, Down | next and previous along order; RTL reverses Left and Right | all, real | GRID-LIST-012 horizontal stack moves along order in LTR and RTL | 3 |
| GRID-LIST-012 | OB-2 | arrow mode, horizontal | arrow strategy, horizontal; ArrowRight on a row | consumed by the ring (rows move with Up and Down) | all, real | GRID-LIST-012 horizontal arrow mode keeps Left and Right for the ring | 1 |
| GRID-LIST-012 | grid layout, vertical | Up, Down same column | `F-grid` (layout guard first); ArrowDown, ArrowUp, ArrowRight, ArrowLeft | Down and Up keep `x` and change `y`; Left and Right along order | all, real, geometry | GRID-LIST-012 grid layout moves by column and row | 3 |
| GRID-LIST-012 | grid layout RTL | reversed | `dir="rtl"` | Left and Right reversed along order | all, real, geometry | GRID-LIST-012 grid layout reverses horizontal moves in RTL | 1 |
| GRID-LIST-012 | grid horizontal | same row | `orientation="horizontal"` in `F-grid` | Left and Right keep `y` and change `x`; Up and Down along order | all, real, geometry | GRID-LIST-012 horizontal grid layout moves by row | 2 |

**GRID-LIST-013 Grid layout forces the Tab strategy (OB-1)**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-013 | source rule | `layout="grid"` with `keyboard-navigation-behavior="arrow"` | `F-grid` rows with buttons; ArrowRight on a row | the row moves (grid navigation), the ring does not run | all, real, geometry | GRID-LIST-013 grid layout ignores the arrow strategy | 1 |
| GRID-LIST-013 | explicit tab | same result | explicit `tab` | identical behaviour | all, real, geometry | GRID-LIST-013 grid layout with tab behaves the same | 1 |
| GRID-LIST-013 | Tab | into children | Tab from a row | focus enters the row's first child | all, real, geometry | GRID-LIST-013 Tab walks the children in grid layout | 1 |
| GRID-LIST-013 | runtime switch | layout change | stack to grid and back | the strategy switches at once, both ways | all, real | GRID-LIST-013 changing layout switches the strategy at once | 2 |
| GRID-LIST-013 | `allowsArrowNavigation` | still applies | grid layout, a row with `data-ui-arrow-navigation`; ArrowDown from a child | the row below is focused | all, real, geometry | GRID-LIST-013 allowsArrowNavigation still applies in grid layout | 1 |

**GRID-LIST-014 Element lifecycle: property recovery, late parts, options replacement, no duplicate requests**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-014 | property before upgrade | `ui-test-upgrade` | set `options` before the class is defined | the controller applies them on upgrade; one attachment | all, real | GRID-LIST-014 properties assigned before upgrade are recovered | 1 |
| GRID-LIST-014 | late required part | row without a cell | mount a row without its cell, then add it | unready with a reported error, then `data-ui-ready="true"` | all, real | GRID-LIST-014 a late cell makes the element ready | 1 |
| GRID-LIST-014 | complete options replacement | omitted fields revert | assign `{selectionMode: 'multiple', disabledKeys: ['beta']}` then `{selectionMode: 'single'}` | disabled keys revert to empty | all, real | GRID-LIST-014 a new options snapshot replaces the previous one | 1 |
| GRID-LIST-014 | attribute precedence | field beats attribute | `selection-mode="single"` with `options.selectionMode = 'multiple'`; change the attribute later | the field wins at attach; a later attribute change updates it | all, real | GRID-LIST-014 explicit options beat attributes and later attributes update | 1 |
| GRID-LIST-014 | enum attributes | `selection-mode`, `layout`, `keyboard-navigation-behavior` | each value and an invalid one | valid applied; invalid ignored (default) | all, real | GRID-LIST-014 enum attributes map to options and ignore invalid values | 3 |
| GRID-LIST-014 | boolean presence | `disallow-type-ahead="false"` | set the attribute | present means true | all, real | GRID-LIST-014 boolean attributes use presence | 1 |
| GRID-LIST-014 | invalid options | `scrollOffset: -1` | assign | the error is reported, the last snapshot restored, `data-ui-ready` unchanged (D-038) | all, real | GRID-LIST-014 refused options restore the last accepted snapshot | 1 |
| GRID-LIST-014 | refresh | synchronous reconcile | add a row then `refresh()` immediately | the row has its role and key at once; no request made | all, real | GRID-LIST-014 refresh reconciles synchronously without requests | 1 |
| GRID-LIST-014 | one request | during reconciliation | click while an attribute change and a mutation are queued | exactly one request for the click | all, real | GRID-LIST-014 a user action emits one request during reconciliation | 1 |

**GRID-LIST-015 Fixture replacement, disconnect and reconnect, duplicate attachment, obsolete handles, leak regressions**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-015 | reconnect, selection | preserved | uncontrolled selection; remove and re-add the element | the committed selection survives; no event | all, real | GRID-LIST-015 reconnect preserves uncontrolled selection | 1 |
| GRID-LIST-015 | reconnect, transient | reset | pending request, open load cycle, drag, announcement memory | all reset; no stale effect | all, real | GRID-LIST-015 reconnect resets transient state | 1 |
| GRID-LIST-015 | duplicate direct attachment | rejected | `attachGridList` twice on one root | the second throws `GridList is already attached` | all, real | GRID-LIST-015 a second attachment on one root is rejected | 1 |
| GRID-LIST-015 | obsolete handle | after destroy and reattach | destroy, attach again, call the old handle | the old handle is inert; the new attachment unaffected | all, real | GRID-LIST-015 an obsolete handle cannot change a new attachment | 1 |
| GRID-LIST-015 | idempotent destroy | twice | `destroy()` twice | no error; resources zero | all, real | GRID-LIST-015 destroy is idempotent | 1 |
| GRID-LIST-015 | leak: typeahead | timer | type a character, remove, advance 1000 ms | nothing fires; a replacement with the same ids is unaffected | all, real, clock | GRID-LIST-015 a removed grid's typeahead timer fires nothing | 1 |
| GRID-LIST-015 | leak: long press | timer | touch press, remove, advance | no selection | all, sim-pointer, clock | GRID-LIST-015 a removed grid's long-press timer fires nothing | 1 |
| GRID-LIST-015 | leak: sentinel | observer | remove with a visible sentinel, scroll | no `ui-load-more` anywhere | all, real | GRID-LIST-015 a removed grid's load observer reports nothing | 1 |
| GRID-LIST-015 | leak: late events | action and drop | remove during a drag and a pending action | no `ui-action`, `ui-drop` or `ui-value-request` reaches the host | all, real | GRID-LIST-015 no event reaches the host after removal | 1 |
| GRID-LIST-015 | leak: announcement | frame | change selection while unfocused, remove before the frame | nothing is written to the status part | all, real | GRID-LIST-015 a pending announcement frame announces nothing after removal | 1 |
| GRID-LIST-015 | leak: document keys | no suppression | remove, then press Space and arrows on the page | defaults untouched | all, real | GRID-LIST-015 a removed grid suppresses no document key | 1 |
| GRID-LIST-015 | replacement | same ids and keys | remove and mount a new grid with the same ids | it receives nothing from the old one | all, real | GRID-LIST-015 a replacement grid with the same ids is isolated | 1 |

**GRID-LIST-016 Two instances, nested components, ownership of writes**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-016 | two instances | independent | two grids with the same keys; select, focus, type | each owns its focus, selection and typeahead | all, real | GRID-LIST-016 two grid lists are independent | 1 |
| GRID-LIST-016 | nested `ui-*` | items excluded | `F-nested`; scan; arrows inside the nested items | the nested items are not rows here; its keys never reach this grid | all, real | GRID-LIST-016 a nested component's parts are excluded | 2 |
| GRID-LIST-016 | nested grid list | separate instance | `ui-grid-list` inside a row | own roles and keys; the outer ring excludes its controls | all, real | GRID-LIST-016 a nested grid list is a separate instance | 1 |
| GRID-LIST-016 | restore | only last-owned writes | the host rewrites `aria-label` and `tabindex` mid-life; destroy | the host values stay | all, real | GRID-LIST-016 destroy preserves later host writes | 2 |
| GRID-LIST-016 | host-authored role | restore | root with `role="presentation"`; attach, destroy | restored | all, real | GRID-LIST-016 a host role is restored on destroy | 1 |

**GRID-LIST-017 Repeatability: same page twice and in a reversed order**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-017 | twice on one page | eight scenarios | a fixed list: selection, ring, typeahead, recovery, drag, loader, checkbox, nested; run the list twice in one file attempt | every pass ends at the recorded resource baseline with identical results | all, real | GRID-LIST-017 scenario {name} passes on the second run | 16 |
| GRID-LIST-017 | reversed order | same scenarios | the list in reverse order | the same results and baseline | all, real | GRID-LIST-017 scenario {name} passes in the reversed order | 8 |

**GRID-LIST-101 Roles, names, descriptions, row and cell semantics**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-101 | `useGridList`, `useGridListItem` | roles | `F-rich`, none and multiple | root `grid`, rows `row`, cells `gridcell`; `aria-multiselectable` only in `multiple`; no `aria-orientation` | all, real | GRID-LIST-101 grid, row and gridcell roles | 2 |
| GRID-LIST-101 | `canSelectItem` | `aria-selected` presence | none, single; a disabled-key row | written on selectable rows only (absent in `none` and on a disabled row) | all, real | GRID-LIST-101 aria-selected appears only on selectable rows | 2 |
| GRID-LIST-101 | `textValue` as `aria-label` | name sources | row with `data-ui-text`; with a `label` part; text only | `aria-label` is that value | all, real | GRID-LIST-101 a row's name comes from its label sources | 3 |
| GRID-LIST-101 | host wins | authored names | host `aria-label`; host `aria-labelledby` | the controller writes neither | all, real | GRID-LIST-101 host-authored row names are kept | 2 |
| GRID-LIST-101 | description | labelled by row and description | a row with a `description` part | `aria-labelledby` lists the row id and the description id; ids generated and removed on destroy | all, real | GRID-LIST-101 the description joins the row's name | 1 |
| GRID-LIST-101 | generated ids | cleanup | rows without ids; destroy | ids `ui-grid-list-<n>` exist while attached and are removed | all, real | GRID-LIST-101 generated ids are removed on destroy | 1 |
| GRID-LIST-101 | accessible tree | locators | `getByRole('grid')`, `'row'`, `'gridcell'`, `'checkbox', {name}` | counts and names match the fixture | all, real | GRID-LIST-101 the accessibility tree exposes grid structure | 1 |

**GRID-LIST-102 Single tab stop, entry, exit and `autoFocus`**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-102 | entry, nothing focused | first row, first selected | Tab onto the grid; with a selected row | first row; the first selected row | all, real | GRID-LIST-102 Tab entry chooses the first or first selected row | 2 |
| GRID-LIST-102 | entry from after | last row, last selected | Shift+Tab into the grid | the last row; the last selected row | all, real | GRID-LIST-102 Shift+Tab entry chooses the last or last selected row | 2 |
| GRID-LIST-102 | entry in replace behaviour | selects | `replace` behaviour, Tab in | the entry row is requested with reason `focus` | all, real | GRID-LIST-102 entry selects the row in replace behaviour | 1 |
| GRID-LIST-102 | root click | no focus | click the root's own background (`F-inline`) | `mousedown` prevented; focus unchanged | all, real | GRID-LIST-102 clicking the root background does not focus it | 1 |
| GRID-LIST-102 | `autoFocus` | `true`, `first`, `last`, selected | each value | the focused row per 6.3; `true` with nothing selected focuses the root | all, real | GRID-LIST-102 autoFocus {value} focuses the expected target | 4 |
| GRID-LIST-102 | `autoFocus` waits | empty then rows | autofocus on an empty grid; add rows | applied once, when the first rows exist | all, real | GRID-LIST-102 autoFocus waits for rows | 1 |
| GRID-LIST-102 | leaving and returning | focused key kept | focus beta, Tab out, Shift+Tab back | beta regains focus | all, real | GRID-LIST-102 the focused key survives leaving and returning | 1 |

**GRID-LIST-103 Collection keys: Home, End, Page, select all, Escape, range, typeahead**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-103 | Home, End | focus; extend; replace | Home and End; control modifier plus Shift in `multiple`; replace behaviour | first and last row focused; range request; replace request | all, real | GRID-LIST-103 Home and End move, extend and select by behaviour | 3 |
| GRID-LIST-103 | Page keys | non-scrollable | PageDown, PageUp | last and first row | all, real | GRID-LIST-103 Page keys jump to the ends when the grid does not scroll | 2 |
| GRID-LIST-103 | Shift range | Shift+Arrow | multiple; Shift+ArrowDown twice; Shift+Home without Ctrl | range requests; Shift+Home only moves focus | all, real | GRID-LIST-103 Shift with arrows extends the range | 2 |
| GRID-LIST-103 | select all | multiple; already all; single | Mod+A in each | `'all'` request; handled with no request; not handled | all, real | GRID-LIST-103 Mod+A selects all in multiple only | 3 |
| GRID-LIST-103 | Escape | clear; none; disallowEmpty; empty | each configuration | request `[]` reason `escape`; nothing; nothing; not handled | all, real | GRID-LIST-103 Escape clears selection only when allowed | 4 |
| GRID-LIST-103 | typeahead | prefix, repeat, reset | type `d`, `g`; `dd`; wait 1000 ms (clock) | focus follows matches, cycles on a repeated character, resets after 1000 ms | all, real, clock | GRID-LIST-103 typeahead matches, cycles and resets | 3 |
| GRID-LIST-103 | typeahead locale | accent, case, `lang` | rows `Éclair`, `eclair`; `lang="de"` | accent- and case-insensitive prefix by locale | all, real | GRID-LIST-103 typeahead is accent- and locale-insensitive | 2 |
| GRID-LIST-103 | typeahead edges | none, Space, disallow, inert | unmatched char; Space in a search; `disallow-type-ahead`; a disabled match | buffer cleared; Space extends the search; nothing moves; inert row skipped | all, real | GRID-LIST-103 typeahead edge cases | 4 |
| GRID-LIST-103 | composition | IME | `sim-ime` keys on a row | not typeahead | all, sim-ime | GRID-LIST-103 composing keys are not typeahead | 1 |

**GRID-LIST-104 Press interpretation: behaviours, actions, press-up, touch, double click**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-104 | toggle with actions | primary then secondary | `F-actions`, multiple; click alpha, then beta | the first click acts; once selected, a click toggles | all, real | GRID-LIST-104 toggle behaviour acts while empty and selects afterwards | 2 |
| GRID-LIST-104 | replace with actions | click, dblclick, Enter, Space | `replace`; each input | click selects; double click acts; Enter acts; Space selects | all, real | GRID-LIST-104 replace behaviour separates selection and action | 4 |
| GRID-LIST-104 | touch with actions | tap and long press | `sim-pointer` touch, `replace` | tap acts; a 500 ms press (clock) selects, sets behaviour `toggle`, prevents the click and `contextmenu` | all, sim-pointer, clock | GRID-LIST-104 touch taps act and long presses select | 2 |
| GRID-LIST-104 | touch scroll | cancel | pointercancel mid-press | nothing selected | all, sim-pointer | GRID-LIST-104 a touch scroll selects nothing | 1 |
| GRID-LIST-104 | touch without actions | tap | tap | toggles (touch) | all, sim-pointer | GRID-LIST-104 a touch tap toggles without actions | 1 |
| GRID-LIST-104 | runtime behaviour | returns | long press then clear selection | runtime behaviour back to `replace`; reset when the option changes | all, sim-pointer, clock | GRID-LIST-104 the runtime behaviour returns to replace when selection empties | 1 |
| GRID-LIST-104 | press-up mode | release | `select-on-press-up`; press, release on the row; press, release elsewhere | selects on release; no request when released elsewhere | all, real | GRID-LIST-104 select on press up waits for the release | 2 |
| GRID-LIST-104 | keyboard | Space and Enter | Space; Enter on an action row | Space selects; Enter acts; neither fires from a child | all, real | GRID-LIST-104 Space selects and Enter acts on a row | 2 |
| GRID-LIST-104 | guards | mousedown, selectstart | `mousedown` on the root, an inert row; Shift-click text | prevented; no text selection after Shift-click; text in a field still selectable | all, real | GRID-LIST-104 focus and text-selection guards | 2 |
| GRID-LIST-104 | one action | de-duplication | double click that also clicks | one `ui-action` per gesture | all, real | GRID-LIST-104 one gesture produces one action | 1 |
| GRID-LIST-104 | virtual click | detail 0 | `row.click()` | reason `virtual` | all, real | GRID-LIST-104 a virtual click selects or acts by policy | 1 |
| GRID-LIST-104 | key defaults | Space and Enter | Space on a pressable row; on a non-pressable row | page not scrolled on the first; untouched on the second | all, real | GRID-LIST-104 Space and Enter defaults follow pressability | 1 |

**GRID-LIST-105 Selection checkbox slot**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-105 | `useGridListSelectionCheckbox` | name | `F-rich`, multiple | `aria-label` "Select", `aria-labelledby` checkbox id plus row id; accessible name reads "Select" and the row name | all, real | GRID-LIST-105 the selection checkbox is named for its row | 1 |
| GRID-LIST-105 | reflects selection | `checked` | select and deselect by other means | `checked` follows `isSelected` | all, real | GRID-LIST-105 the checkbox reflects selection | 1 |
| GRID-LIST-105 | always toggle | replace behaviour | `replace`; click the checkbox on two rows | both stay selected (toggle) | all, real | GRID-LIST-105 the checkbox always toggles whatever the behaviour | 1 |
| GRID-LIST-105 | keyboard | Space | focus, Space | one request, reason `keyboard` | all, real | GRID-LIST-105 the checkbox toggles with Space | 1 |
| GRID-LIST-105 | modifiers ignored | Shift and control | Shift-click the checkbox | a toggle, not a range | all, real | GRID-LIST-105 modifiers do not change a checkbox toggle | 1 |
| GRID-LIST-105 | controlled refusal | snaps back | controlled, host refuses | the native toggle is reverted; `change` fired natively; one request | all, real | GRID-LIST-105 a refused checkbox toggle snaps back | 1 |
| GRID-LIST-105 | controlled acceptance | delayed | host accepts later | `checked` flips on acceptance | all, real | GRID-LIST-105 an accepted checkbox toggle commits when accepted | 1 |
| GRID-LIST-105 | disabled | none mode; disabled key | `selection-mode` none; a disabled-key row | the checkbox is `disabled` | all, real | GRID-LIST-105 the checkbox is disabled when selection is not possible | 2 |
| GRID-LIST-105 | host authority | kept | host `aria-label`, `disabled` | not overwritten or removed | all, real | GRID-LIST-105 host-authored checkbox attributes are kept | 1 |

**GRID-LIST-106 Drag handle and drag sources**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-106 | handle label | one and many | an unselected row; a selected row with a selected group | `aria-label` "Drag {item}"; "Drag N selected items" | all, real | GRID-LIST-106 the handle is labelled for the row or the group | 2 |
| GRID-LIST-106 | keyboard start | Enter and Space | focus the handle; Enter; Space | each starts a keyboard session | all, real | GRID-LIST-106 Enter and Space on the handle start a drag | 2 |
| GRID-LIST-106 | item mode, pointer on the handle | engine behaviour | drag starting on the handle button | a row drag starts where the engine supports it (twin `sim-dt` in Firefox, G-3) | chromium, webkit real; firefox sim-dt | GRID-LIST-106 a press on the handle in item mode drags the row | 2 |
| GRID-LIST-106 | handle mode | row not draggable | `pointerDragSource: 'handle'` | the row has no `draggable`; the handle has | all, real | GRID-LIST-106 handle mode makes only the handle draggable | 1 |
| GRID-LIST-106 | press-up forcing | item mode only | getItems set; item mode and handle mode | select on press-up forced only in item mode | all, real | GRID-LIST-106 selection waits for release only when rows drag from the row | 2 |
| GRID-LIST-106 | text selection drag | input | start a text drag in an input in a draggable row | no row drag; the native text drag proceeds | chromium, webkit real; firefox sim-dt | GRID-LIST-106 a text drag from an input is not a row drag | 2 |
| GRID-LIST-106 | inert row | handle unusable | disable the row (`all`) | no drag from it; handle inert | all, real | GRID-LIST-106 an inert row's handle cannot start a drag | 1 |

**GRID-LIST-107 Drop targets, eligibility, routes and post-drop feedback**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-107 | routes | each route eligible and ineligible | one route each of `drop`, `insert`, `reorder`, `move`, `rootDrop`, `itemDrop`; matching and non-matching drags | an eligible target gets `ui-drop` with that route; otherwise `cancel` | all, sim-dt | GRID-LIST-107 route {route} accepts and refuses by eligibility | 6 |
| GRID-LIST-107 | targets | keyboard order and labels | keyboard drag into the grid | root, before the first row, then on and after each row; labels per `dropOnRoot` ... | all, real | GRID-LIST-107 keyboard targets follow root, before, on, after | 1 |
| GRID-LIST-107 | hit testing | stack and grid | pointer positions over a stack and `F-grid` | `before`, `on`, `after`, root as the source algorithm | all, sim-dt, geometry | GRID-LIST-107 target hit testing for stack and grid layouts | 2 |
| GRID-LIST-107 | RTL and horizontal | reversed | `dir="rtl"`; horizontal orientation | `before` and `after` swap horizontally | all, sim-dt, geometry | GRID-LIST-107 hit testing honours direction and orientation | 2 |
| GRID-LIST-107 | `sameParent` | sections | drag within and across sections | reorder in a section is eligible; across is `move` only | all, sim-dt | GRID-LIST-107 reorder is limited to one parent | 1 |
| GRID-LIST-107 | `initialTarget` | focused, selected, none | a keyboard drag enters the collection | after the focused key; else after the last selected; else the first valid | all, real | GRID-LIST-107 a keyboard drag enters after the focused or last selected row | 3 |
| GRID-LIST-107 | post-drop feedback | new keys, focus, reorder | host adds rows after an external drop; reorders | new keys selected (reason `drop`) and the first focused; reorder keeps focus on the dragged row | all, real | GRID-LIST-107 post-drop feedback selects and focuses | 3 |
| GRID-LIST-107 | activate | delay | hover an item target for `dropActivateDelay` (clock) | one `ui-drop-activate` | all, sim-dt, clock | GRID-LIST-107 dwelling on a row activates it | 1 |

**GRID-LIST-108 Loading row projection**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-108 | `data-ui-activity` | idle and loading | toggle `loading` | `idle` then `loading` on the part; no `data-ui-result` | all, real | GRID-LIST-108 the load-more part projects activity only | 1 |
| GRID-LIST-108 | roles | with and without content | `loading` with a cell; without content | `role="row"` only with content and only while loading | all, real | GRID-LIST-108 the loading row role needs content and loading | 2 |
| GRID-LIST-108 | no emission at attach | not near | sentinel below the fold | no `ui-load-more` at attach | all, real, geometry | GRID-LIST-108 attaching with a distant sentinel emits nothing | 1 |

**GRID-LIST-109 Announcements and descriptions**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-109 | `useGridSelectionAnnouncement` | single add and remove | focused grid with a `status` part; select then deselect beta | "Beta selected." then "Beta not selected." | all, real | GRID-LIST-109 selecting and deselecting one row is announced by name | 2 |
| GRID-LIST-109 | counts | multiple | add a second row; select all | "2 items selected."; "All items selected." | all, real | GRID-LIST-109 multiple selection announces counts | 2 |
| GRID-LIST-109 | replace wording | one selected | replace behaviour, select by arrow | "Beta selected." | all, real | GRID-LIST-109 replace behaviour announces the selected row | 1 |
| GRID-LIST-109 | unfocused | waits one frame, then silent | change the selection by `update` while the grid is not focused | nothing announced | all, real | GRID-LIST-109 a change while the grid is unfocused is silent | 1 |
| GRID-LIST-109 | no region | silent, nothing injected | no `status` part | nothing announced; no node added to `body` | all, real | GRID-LIST-109 without a status part nothing is announced or injected | 1 |
| GRID-LIST-109 | not at attach | none | attach with a selection | empty region | all, real | GRID-LIST-109 attaching announces nothing | 1 |
| GRID-LIST-109 | loading, no results | once each | `loading` true; remove all rows | "Loading more." once; "No results." once | all, real | GRID-LIST-109 loading and no-results messages | 2 |
| GRID-LIST-109 | long-press hint | touch-capable | `replace`, actions, mouse modality; then keyboard modality | `aria-description` present, then absent | all, real | GRID-LIST-109 the long-press hint follows behaviour, actions and modality | 2 |
| GRID-LIST-109 | `messages` | override | custom strings | they are used | all, real | GRID-LIST-109 host messages replace the defaults | 1 |

**GRID-LIST-110 Public projections**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-110 | root state | empty, layout, orientation | add and remove rows; each option value | `data-ui-state="empty"`, `data-ui-layout`, `data-ui-orientation` | all, real | GRID-LIST-110 root projections follow the collection and options | 2 |
| GRID-LIST-110 | row tokens | selected, disabled, pressed | select; disable; hold a press (clock) | tokens in canonical order on the row | all, real | GRID-LIST-110 row tokens follow selection, disability and press | 2 |
| GRID-LIST-110 | unavailable | selection-only | disable with `selection` | `data-ui-unavailable="true"`, no `disabled` token on a non-inert row | all, real | GRID-LIST-110 selection-only disability projects unavailable | 1 |
| GRID-LIST-110 | drag states | dragging, drop target | during a drag | `data-ui-dragging`, `data-ui-drop-target` values from the shared module | all, real | GRID-LIST-110 drag projections come from the shared module | 1 |
| GRID-LIST-110 | readiness | true and false | valid and invalid structure | `data-ui-ready` strings | all, real | GRID-LIST-110 readiness is projected as explicit strings | 1 |
| GRID-LIST-110 | no appearance writes | style and class | after interaction | no `style` or `class` on the root, rows or cells; `styleOwnership` empty | all, real | GRID-LIST-110 the controller writes no style or class | 1 |
| GRID-LIST-110 | native focus | `:focus-within` and `:has(:focus-visible)` | focus a row; a child | the CSS selectors match (computed via `matches`) | all, real | GRID-LIST-110 native selectors cover focus states | 1 |

**GRID-LIST-111 Handle commands and readouts**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-111 | `focusKey` | success and failure | present row; inert row; absent key | `true` and focus moves; `false` and no change | all, real | GRID-LIST-111 focusKey moves focus only to focusable rows | 2 |
| GRID-LIST-111 | `focusKey(null)` | root | after focusing a row | the root is focused, `focusedKey` null | all, real | GRID-LIST-111 focusKey null focuses the root | 1 |
| GRID-LIST-111 | `preventScroll` | no scroll | a row below the fold | scroll offset unchanged with `preventScroll` | all, real | GRID-LIST-111 focusKey honours preventScroll | 1 |
| GRID-LIST-111 | readouts | selected, behaviour, empty | after interactions | `selectedKeys`, `selectionBehavior`, `isEmpty`, `focusedKey` correct | all, real | GRID-LIST-111 readouts report current state | 2 |
| GRID-LIST-111 | destroyed handle | inert | destroy then call | commands return `false`; readouts keep last values | all, real | GRID-LIST-111 a destroyed handle is inert | 2 |

**GRID-LIST-112 Mounted subsets (`source`)**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-112 | positions | rows, root, cells | `ui-test-subset` mounts 3 of 20 | `aria-rowcount="20"`, `aria-colcount="1"`, `aria-rowindex` and `aria-colindex` on mounted rows | all, host-subset | GRID-LIST-112 a mounted subset exposes row and column positions | 1 |
| GRID-LIST-112 | navigation | reveal | ArrowDown past the mounted rows | `reveal(key)` called; focus lands on the revealed row | all, host-subset | GRID-LIST-112 navigation reveals unmounted rows | 1 |
| GRID-LIST-112 | select all, typeahead | over entries | Mod+A; type a label of an unmounted row | `'all'`; focus on the revealed match | all, host-subset | GRID-LIST-112 select all and typeahead use the entries | 2 |
| GRID-LIST-112 | unmount focused | tab stop | unmount the focused row | focused key kept, the root is the tab stop until remounted | all, host-subset | GRID-LIST-112 an unmounted focused row stays the focused key | 1 |
| GRID-LIST-112 | unknown mounted key | error | mount a row absent from `entries()` | `CollectionError` reported | all, host-subset | GRID-LIST-112 a mounted key outside the entries is an error | 1 |
| GRID-LIST-112 | real virtualizer | recycling | none | named gap G-1 | none, deferred | GRID-LIST-112 deferred: the virtualizer family is not integrated | 0 |

**GRID-LIST-113 Native form behaviour is untouched**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-113 | no participation | form unchanged | `F-form` with and without the grid attached | identical `FormData` apart from the host's own fields | all, real | GRID-LIST-113 the grid adds nothing to the form | 1 |
| GRID-LIST-113 | embedded fields | named input and checkbox | type in `rename-alpha`; check `agree`; submit | both submit natively | all, real | GRID-LIST-113 embedded native fields submit normally | 1 |
| GRID-LIST-113 | selection checkbox with a name | follows `checked` | give it a `name`; select and deselect; read `FormData` | the entry exists exactly when `checked` | all, real | GRID-LIST-113 a named selection checkbox follows the selection | 1 |
| GRID-LIST-113 | inert rows | not excluded | inert row with a named field | `FormData` still contains it (`inert` is not `disabled`) | all, real | GRID-LIST-113 an inert row's named field stays in FormData | 1 |
| GRID-LIST-113 | reset | selection untouched | `form.reset()` | the committed selection is not changed | all, real | GRID-LIST-113 form reset does not change selection | 1 |

**GRID-LIST-114 Structure validation and dynamic invalidity**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-114 | missing key, empty key | direct and element | row without `data-ui-key`; with an empty key | direct throws `CollectionError`, no lifetime left; element reports and stays `data-ui-ready="false"` | all, real | GRID-LIST-114 a missing or empty key is invalid | 2 |
| GRID-LIST-114 | duplicate, row key equals section key | both | two rows `a`; a row and a section both `a` | same handling | all, real | GRID-LIST-114 duplicate keys are invalid | 2 |
| GRID-LIST-114 | cell rules | none, two | a row without a cell; with two | `GridListStructureError` naming the key | all, real | GRID-LIST-114 a row needs exactly one cell | 2 |
| GRID-LIST-114 | slot rules | wrong element | `selection-checkbox` on a `div`; `drag-handle` on a `div`; `link` on a `span`; two handles | `GridListStructureError` | all, real | GRID-LIST-114 slot parts must be the right native elements | 4 |
| GRID-LIST-114 | `empty` without a cell, nesting | invalid | `empty` with no cell; a section in a section | `GridListStructureError` | all, real | GRID-LIST-114 the empty part and sections follow the structure rules | 2 |
| GRID-LIST-114 | dynamic invalid | reported once, recovered | add a duplicate key after attach; fix it | one `error` event, the last valid snapshot kept, ready stays `true`, recovered at the next refresh | all, real | GRID-LIST-114 dynamic invalid input is reported once and recovered | 1 |

**GRID-LIST-115 Content of disabled rows**

| Requirement ID | Source / rationale | Variant | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GRID-LIST-115 | `all` | `inert` on the cell | disable a row with buttons; re-enable | `inert` written while disabled, removed when enabled | all, real | GRID-LIST-115 an inert row's cell is inert only while disabled | 1 |
| GRID-LIST-115 | host `inert` | preserved | host `inert` on a cell; disable and enable the row | the host value stays | all, real | GRID-LIST-115 a host-authored inert is never removed | 1 |
| GRID-LIST-115 | embedded button | cannot be used | click and Tab to the row's button when disabled with `all` | no click handler runs; not focusable by the ring | all, real | GRID-LIST-115 controls in an inert row cannot be used | 1 |
| GRID-LIST-115 | checkbox and handle | inert | same | no request, no drag | all, real | GRID-LIST-115 the checkbox and handle of an inert row are inert | 1 |
| GRID-LIST-115 | `selection` | controls work | `disabled-behavior="selection"`; click the button | the button handler runs; the cell is not inert | all, real | GRID-LIST-115 selection-only disability leaves embedded controls working | 1 |
| GRID-LIST-115 | link row | inert | disable a link row (`all`); Enter | no `ui-action`, no navigation | all, real | GRID-LIST-115 an inert link row does not open | 1 |
| GRID-LIST-115 | enabled rows | untouched | neighbours of a disabled row | no `inert`, buttons work | all, real | GRID-LIST-115 enabled neighbours are unaffected | 1 |

### 11.3 Simulation boundaries and fixture conventions

The report must say where the automated evidence is a simulation:

- `sim-pointer`: touch long press, touch taps and scroll cancel, pointer `pen`, in any engine that cannot run `touchscreen.tap`. Real `PointerEvent`/`MouseEvent` objects reach real handlers; the events are untrusted and no physical touch exists.
- `sim-ime`: composition guards use constructed `KeyboardEvent`s; no operating-system IME is involved.
- `sim-dt`: Firefox native drags (D-036), external drops and eligibility probes use constructed `DragEvent`s with a real `DataTransfer`. Real `ui-drag-move` is proved in Chromium and WebKit only.
- `host-subset`: a spec-defined renderer implements `source`; it proves the grid-list half of the interface, not the virtualizer.
- Virtual clicks: `element.click()` from page code (`detail === 0`), the way browse-mode assistive technology activates elements. It is not an assistive-technology test.
- Layout cases measure the real unstyled layout and derive expectations from it (`geometry`); each fixture asserts its own layout guard.
- **Focusable fixture children carry `tabindex="0"`** (D-043): WebKit on macOS keeps buttons and links out of the Tab order and does not focus a button on a mouse press, which would change a Tab or click-focus result for an engine reason. A single case (GRID-LIST-002 "tab mode Tab walks the children ...") repeats its WebKit run with native buttons and records the engine difference with an assertion in every engine (the ring and checkboxes and text inputs are unaffected).

### 11.4 Named evidence gaps

| ID | Gap | What it would need |
| --- | --- | --- |
| G-1 | Virtualizer integration: recycling, PageUp and PageDown with real virtual geometry, selection across unloaded rows with a real renderer (GRID-LIST-112) | The virtualizer family integrated and one case-file owner for the cross-family scenario (A-13 of listbox applies) |
| G-2 | Paging and scroll restoration inside a scrollable grid; nearest-scroll behaviour of keyboard focus | An authored `overflow` container, which the unstyled boundary forbids |
| G-3 | A pointer drag that starts on a `button` inside a draggable row (item mode) in each engine, and a text drag inside an input | Established by the input spike; Firefox runs the `sim-dt` twin |
| G-4 | Native context menu and OS long-press behaviour on a physical touch device | A physical device |
| G-5 | Real IME composition and assistive-technology behaviour (screen reader announcements, browse-mode clicks, how a presentational header or an `inert` cell is read) | Manual validation with named tools |
| G-6 | Auto-scroll of a scrollable grid during a native drag near its edges | A scroll container (G-2) and real native drags |
| G-7 | Drop indicator rows and drag previews (appearance) | A visual rendering phase |
| G-8 | New-tab behaviour of Ctrl or Meta activation of a link row in WebKit | Engine difference: the case asserts the synthetic click carries the modifiers instead |
| G-9 | Touch availability in Firefox under Playwright | Established by the spike; a `sim-pointer` twin runs where it is missing |
| G-10 | Tab-order policy of Safari proper (Full Keyboard Access) | Manual validation in Safari |

### 11.5 Transition coverage index

Every row of every machine table in section 8 has at least one case. The spec's own requirement-to-case table carries the exact titles.

| Machine rows | Cases |
| --- | --- |
| L1 to L12 (attach, `UPDATE`, `REFRESH`, `COLLECTION` valid, recovery, error, recovered) | 006, 008, 014, 101, 114, 115 |
| L13 to L22 (`FOCUS_IN`, `FOCUS_OUT`, entry, redirect) | 002, 003, 102 |
| L23 to L36 (`NAVIGATE`, `RING`, `TAB`, `TYPE`, `SELECT_ALL`, `ESCAPE`) | 002, 003, 012, 013, 103 |
| L37 to L47 (`SELECT`, `CHECKBOX`, `REQUEST_DONE`) | 001, 006, 104, 105 |
| L48 to L55 (`ACTION`, `FOCUS_KEY`, `FEEDBACK`, `DESTROY`) | 004, 009, 107, 111, 015 |
| G1 to G19 | 004, 104, 015 |
| M1 to M18 | 011, 108, 015 |
| D1 to D13 | 010, 106, 107 |
| S1 to S10 | 109, 015 |
| Element lifecycle rows (reused) | 014, 015, 016 |

### 11.6 Counts

Computed from the matrix by script at draft revision 0: **274 rows** and **422 generated cases** (one row, the real virtualizer in GRID-LIST-112, is a named gap with zero cases). Brief requirements GRID-LIST-001 to 017 account for 248 cases; the requirements resolved here (GRID-LIST-101 to 115) account for 174. Each case runs in Chromium, Firefox and WebKit, so a full run is 1266 case executions, none retried. Rows labelled `sim-pointer`, `sim-ime`, `sim-dt` or `host-subset` are simulation evidence and the report lists them separately from `real` rows.

| Requirement | Rows | Cases |
| --- | --- | --- |
| GRID-LIST-001 | 14 | 21 |
| GRID-LIST-002 | 10 | 19 |
| GRID-LIST-003 | 16 | 25 |
| GRID-LIST-004 | 12 | 14 |
| GRID-LIST-005 | 5 | 10 |
| GRID-LIST-006 | 14 | 15 |
| GRID-LIST-007 | 10 | 14 |
| GRID-LIST-008 | 12 | 14 |
| GRID-LIST-009 | 10 | 15 |
| GRID-LIST-010 | 12 | 15 |
| GRID-LIST-011 | 12 | 13 |
| GRID-LIST-012 | 7 | 13 |
| GRID-LIST-013 | 5 | 6 |
| GRID-LIST-014 | 9 | 11 |
| GRID-LIST-015 | 12 | 12 |
| GRID-LIST-016 | 5 | 7 |
| GRID-LIST-017 | 2 | 24 |
| GRID-LIST-101 | 7 | 12 |
| GRID-LIST-102 | 7 | 12 |
| GRID-LIST-103 | 9 | 24 |
| GRID-LIST-104 | 12 | 20 |
| GRID-LIST-105 | 9 | 10 |
| GRID-LIST-106 | 7 | 12 |
| GRID-LIST-107 | 8 | 19 |
| GRID-LIST-108 | 3 | 4 |
| GRID-LIST-109 | 9 | 13 |
| GRID-LIST-110 | 7 | 9 |
| GRID-LIST-111 | 5 | 8 |
| GRID-LIST-112 | 6 | 6 |
| GRID-LIST-113 | 5 | 5 |
| GRID-LIST-114 | 6 | 13 |
| GRID-LIST-115 | 7 | 7 |

## 12. Assignment boundary

- **Allowed files** (the assignment's): `packages/design-system/src/behaviours/grid-list/` (`index.ts` public entry; further files such as `model.ts` for the pure policy if ISSUE GL-01 is declined, `keys.ts` for key classification and the editable-control ownership test, `machines.ts` for L, G, M, D and S are allowed), `packages/design-system/src/elements/grid-list.ts`, `packages/design-system/tests/browser/grid-list.spec.js`, `packages/design-system/docs/components/grid-list.md`, `packages/design-system/docs/implementation/contracts/grid-list.md`, `packages/design-system/docs/implementation/reports/grid-list.json`.
- **Forbidden shared files**: everything in the assignment's `forbiddenSharedPaths`, in particular `src/internal/*`, `src/elements/base.ts`, `tests/browser/support/*`, `src/index.ts`, `package.json`. Any change to them is returned as an ISSUE (13.1), not made. ISSUE GL-02 (press filter) is blocking: without it the family cannot be implemented without a private copy of the press service, which the assignment forbids.
- **One component browser file**: `tests/browser/grid-list.spec.js`. It may import `/build/testing/dnd.js` and `/build/testing/diagnostics.js` (existing entries).
- **Behaviour module exports** (public, importable without a DOM): `attachGridList`, the option, handle, request and detail types, `GridListStructureError`, and, if ISSUE GL-01 is declined, the pure helpers `itemPolicy`, `selectionAfter`, `controlOwnsKey`, `ringOrder` for the `unit` cases. Re-exports of `dnd.ts` are types only.
- **Expected commands** (conventions section 10, port 43222, one Playwright worker):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43222 KEEL_TEST_OUTPUT=test-results/grid-list npx playwright test -c playwright.config.js tests/browser/grid-list.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43222 KEEL_TEST_OUTPUT=test-results/grid-list npx playwright test -c playwright.config.js tests/browser/grid-list.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/grid-list src/elements/grid-list.ts tests/browser/grid-list.spec.js
```

- **Documentation output**: `docs/components/grid-list.md`, a consumer page in the style of `docs/components/listbox.md` (markup, options, events, public state, keyboard and screen-reader use, child controls, checkbox and handle, loading, drag and drop, limits, evidence), every example coming from a fixture in the spec.
- **Evidence output**: `reports/grid-list.json` in the `templates/worker-report.json` shape, with browser projects actually run, the spike results (touch, native drags, drag from a button), simulation labels and the gaps of 11.4.
- **Blocked dependencies**: ISSUE GL-02 blocks implementation; GL-01, GL-03, GL-06 and GL-08 have documented fallbacks; GL-04, GL-05 and GL-07 need decisions before the spec fixtures are written; P-1 and P-3 change observable behaviour and need approval.

## 13. Differences, proposals, issues and approval

### 13.1 Issues that need an orchestrator decision (contract issues)

Each issue gives the exact proposed interface, the fallback the worker implements if it is declined and the requirement IDs affected. No new event name and no new state extension is needed (`ui-*` events and `data-ui-layout` and the other extensions are already registered).

**GL-01 Shared pure collection model (K08, K09).** `behaviours/listbox/model.ts` holds generic collection logic (row policy, press interpretation, selection gestures, focus recovery, drop eligibility and hit testing) typed on the listbox's private `Norm` and `Snapshot`. GridList, tree, table and tag-group need the same functions, and the only parameter that differs is how a link row is treated (listbox `override`, GridList `action`). Proposed `src/internal/collection-model.ts`, semantics unchanged from listbox 5.3, 6.1 to 6.3 and 6.10, with the listbox's private types replaced by these structural ones:

```ts
export interface ModelOptions {
  readonly selectionMode: SelectionMode; readonly selectionBehavior: SelectionBehavior;
  readonly disallowEmptySelection: boolean; readonly disabledKeys: ReadonlySet<string>;
  readonly disabledBehavior: 'all' | 'selection'; readonly actions: boolean;
  readonly linkBehavior: 'action' | 'override';   // listbox: selectionBehavior === 'replace' ? 'action' : 'override'; grid-list: 'action'
  readonly virtualFocus: boolean;                  // listbox P-8; false elsewhere
}
export interface ModelEntry { readonly key: string; readonly hostDisabled: boolean; readonly section: string | null; readonly rendered: boolean; readonly isLink: boolean; readonly hasActionAttribute: boolean }
export interface ModelSnapshot { readonly byKey: ReadonlyMap<string, ModelEntry>; readonly fullOrder: readonly string[]; readonly order: readonly string[] }
export interface PolicyContext { readonly options: ModelOptions; readonly behavior: SelectionBehavior; readonly selection: Selection; readonly snapshot: ModelSnapshot }
export interface SelectionState { readonly selection: Selection; readonly anchor: string | null; readonly current: string | null }
export function itemPolicy(c: PolicyContext, key: string): ItemPolicy;              // as listbox ItemPolicy
export function interpretPress(p: ItemPolicy, config: { pressUp: boolean; differentOrigin: boolean }, input: PressInput): 'select' | 'action' | null;
export function selectionAfter(c: PolicyContext, s: SelectionState, key: string, gesture: 'toggle' | 'replace' | 'extend'): SelectionState;
export function resolveSelect(c: PolicyContext, s: SelectionState, key: string, pointerType: PointerKind, mods: Modifiers, isLink: boolean): SelectionState;
export function selectAllAfter(c: PolicyContext, s: SelectionState): SelectionState;
export function clearAfter(c: PolicyContext, s: SelectionState): SelectionState;
export function recoverFocusedKey(focused: string | null, previous: ModelSnapshot, next: PolicyContext): string | null;
export function sameParent(snapshot: ModelSnapshot, target: ItemDropTarget, keys: ReadonlySet<string> | null): boolean;
export function eligibleDropOperation(c: { readonly dragAndDrop: DropPolicy | undefined; readonly snapshot: ModelSnapshot }, types: DragTypes, allowed: readonly DropOperation[], target: DropTarget, session: DropSessionInfo): DropOperation;
export function dropTargetAtPoint(order: readonly string[], rectOf: (key: string) => Box | null, x: number, y: number, isValid: (t: DropTarget) => boolean, layout: 'stack' | 'grid', orientation: 'vertical' | 'horizontal', direction: 'ltr' | 'rtl'): DropTarget;
export function dropTargets(order: readonly string[]): DropTarget[];
```

`resolveSelect`'s link rule becomes `if (isLink && c.options.linkBehavior === 'override') return s`. Listbox is migrated by the orchestrator (or left as is, its tests prove the equivalence). Fallback: a private `behaviours/grid-list/model.ts` with the same functions, written for GridList only (a second copy of listbox logic, which the instructions discourage). Affects 001, 004, 005, 006, 008, 009, 010, 104, 107.

**GL-02 Press target filter (K02).** `attachPress` listens on the row and reacts to events that bubble from interactive children, so a click on a child button would be a row activation and a `pointerdown` on a text field a row press. Proposed addition to `PressOptions` in `press.ts`:

```ts
/**
 * Evaluated for `pointerdown`, `keydown`, `mousedown` and `click` before the press service acts on them.
 * Returning false makes the event invisible to the service: no phase, no activation, no suppression, no focus prevention.
 * Events that belong to a press already in progress (pointer move, `pointerup`, `keyup`, blur) are not filtered again.
 */
readonly accepts?: (event: Event) => boolean;   // default: accept everything
```

For GridList `accepts` is `(event) => !interactiveAncestorInside(row, event.target) && !insideNestedRoot(row, event.target)` and, for keyboard events, `event.target === row`. No fallback exists inside the assignment boundary. Blocking. Affects 004, 009, 104, 105, 106, 115.

**GL-03 Grid strings (K17, K19).** The selection announcements and the long-press hint use the six strings of `react-aria/intl/grid` in every locale; table and tree need the same ones. Proposed `src/internal/grid-strings.ts` (Apache-2.0, attributed, the same method as `dnd-strings.ts`):

```ts
export type GridStringKey = 'deselectedItem' | 'select' | 'selectedAll' | 'selectedCount' | 'selectedItem' | 'longPressToSelect';
export type GridStringTable = Readonly<Record<GridStringKey, string>>;
export const GRID_STRINGS: Readonly<Record<string, GridStringTable>>;
export function gridStringsFor(locale: string): GridStringTable;                              // same lookup as dndStringsFor
export function gridMessagesFor(locale: string, overrides?: Partial<GridStringTable>): GridStringTable;
```

Formatting uses `formatMessage` from `dnd.ts`. `GridListMessages.selectLabel` is the table's `select`. Fallback: English strings in `behaviours/grid-list/messages.ts`, other locales through the host's `messages` option (the same gap listbox LB-10 accepted). Affects 105, 109.

**GL-04 Part vocabulary (D-046).** GridList adds four parts to the collection vocabulary (`item`, `section`, `header`, `label`, `description`, `empty`, `load-more`, `status`): `cell` (the gridcell container, required inside `item` and `empty`), `selection-checkbox` (native checkbox), `drag-handle` (native button), `link` (row link anchor). Table and tree will want the same three slot names. Proposed: record them as shared vocabulary. Fallback: the names stay family-local to `grid-list`. Affects 004, 101, 105, 106, 114.

**GL-05 Row link form.** The source gives a row `href` and opens it with a temporary `<a>` appended to the row and removed again. Three forms are possible: (a) a host-provided `link` part (an `<a href>` inside the cell), which the controller clicks with the modifiers; (b) the source form, `data-ui-href` and friends on the row and a transient anchor appended by the controller (a controller-created node and a mutation in a host-owned subtree, against 3 of the shared rules); (c) the row itself as an `<a>` (interactive children inside an anchor are invalid HTML and break the child model). **Recommendation: (a)**, which is what this draft specifies (6.9). If (b) is chosen the `link` part is replaced by row attributes `data-ui-href`, `data-ui-target`, `data-ui-rel`, `data-ui-download`, `data-ui-ping`, `data-ui-referrer-policy` and the transient anchor is an effect with its own conditional-restore rule. Affects 009, 115.

**GL-06 Focusable traversal (K05).** Ring traversal, `focusMode: child`, the Tab rules and the empty-state test all need "focusable" and "tabbable" descendants in document order, which no shared service provides (tree and table need it too). Proposed `src/internal/focusables.ts`:

```ts
export interface FocusableOptions { readonly tabbable?: boolean; readonly exclude?: (element: Element) => boolean }
/** Visible, enabled, non-inert descendants that are focusable (or, with `tabbable`, whose tabindex is not negative), in document order. */
export function focusablesWithin(container: Element, options?: FocusableOptions): HTMLElement[];
export function isTabbable(element: Element): boolean;
export function lastTabbable(container: Element, exclude?: (element: Element) => boolean): HTMLElement | null;
```

Fallback: a private `behaviours/grid-list/focusables.ts`. Affects 002, 003, 007, 013.

**GL-07 Drag affordance semantics (K22).** Confirm that `registerDragSource` with `affordance` set (a) starts keyboard and virtual drags only from a virtual click on the affordance and installs no Enter handler on the element, (b) with `pointerSource: 'affordance'` leaves the element non-draggable and the affordance draggable, (c) with `pointerSource: 'element'` leaves the affordance non-draggable so a press on it drags the row where the engine allows it (the engine-dependent platform observation of OB-3), and (d) writes `aria-description` on the affordance only. These are what the integrated module does today (read at `dnd.ts` 1596 to 1700); the issue asks that they be treated as frozen interface. No change is requested. Affects 004, 106.

**GL-08 `CollectionSource` in `collection.ts` (K08).** The mounted-subset interface is used by listbox, will be by grid list, tree and table. Proposed:

```ts
export interface CollectionSourceEntry { readonly key: string; readonly textValue: string; readonly disabled?: boolean; readonly section?: string | null }
export interface CollectionSource { entries(): readonly CollectionSourceEntry[]; reveal(key: string): HTMLElement | null }
```

with listbox's `ListBoxCollectionSource` becoming an alias. Fallback: GridList declares `GridListCollectionSource` with the identical shape (structurally compatible, so a renderer written for listbox works unchanged). Affects 112.

### 13.2 Proposals (Keel decisions, not in the source or the brief)

| ID | Proposal | Why | If rejected |
| --- | --- | --- | --- |
| P-1 | **Editable-child key policy** (6.6): a control that can use a key keeps it; the grid hands off ArrowLeft and ArrowRight at the caret boundary in arrow mode, ArrowUp and ArrowDown from a single-line input, and ignores everything else from editable controls | The brief requires text inputs to retain cursor keys "according to the documented child policy"; the source intercepts them | The source behaviour: arrow mode captures ArrowLeft and ArrowRight from text fields and moves focus out of them; GRID-LIST-003 rows for inputs are removed or reversed |
| P-2 | Row action by declaration (`actions`, `data-ui-action`), a link row counts as having an action | Listbox P-2 (accepted, A-12) | No actions except link rows |
| P-3 | `inert` on the cell of a row disabled with `disabledBehavior: 'all'` (6.10) | The brief says all-interaction disabling blocks embedded controls; the source only disables its own Button slot, which the DOM cannot reproduce for arbitrary children | Embedded controls stay enabled under `all`; GRID-LIST-115 and part of 005 are removed |
| P-4 | Row link as a `link` part (6.9) | ISSUE GL-05 | Form (b) of GL-05 |
| P-5 | The controller writes the row's `aria-label` and `aria-labelledby` from its label and description when the host wrote none (7.3) | The source computes them from `textValue` | The host must name every row; GRID-LIST-101 rows for name sources are removed |
| P-6 | Entry redirect rule for a descendant that receives keyboard focus from outside (6.3 (3)) | It is the source's collection `onFocus`, restated for a DOM without React state | Focus stays where the browser put it (children of non-focused rows receive Tab focus) |
| P-7 | Required `cell` parts and `GridListStructureError` (2.3, 2.4) | The controller cannot create the gridcell, and rows without it are invalid ARIA | Row content is treated as the cell: roles on the row only, no `gridcell` |
| P-8 | Optional handle: a row without a `drag-handle` starts keyboard drags from the row (Enter, or Alt+Enter with an action) | Listbox's rule; the source warns and offers no row start | A draggable row without a handle is not keyboard draggable |
| P-9 | Listbox proposals carried unchanged: P-6 (empty means zero rows), P-7 (hidden rows count for `'all'`), P-10 (post-drop feedback), P-4 (loading and no-results announcements), P-9 (`source`) | Accepted for listbox (A-9, A-10, A-12) | As listbox |

### 13.3 Source differences (orchestrator-classified, not user-approved)

| ID | Difference | Cases |
| --- | --- | --- |
| SD-1 | The listbox differences that carry over unchanged: keys are strings (SD-1), no React contexts (SD-2), a cancelable request plus a committed change (SD-3), press phases are not public events (SD-4), no router (SD-5), text selection suppressed by `selectstart` (SD-7), the drag and drop option shape (SD-8), hover not projected (SD-9), `data-selection-mode` not projected (SD-10), section keys required (SD-11), dynamic invalid input reported once (SD-12), `UNSTABLE_*` not adopted (SD-13), single-flight load-more without `data-ui-result` (SD-14) | as listbox |
| SD-2 | No virtual focus and no `filter` or `shouldUseVirtualFocus` context: the source discards `shouldUseVirtualFocus` and uses `filter` only for Autocomplete composition | none |
| SD-3 | `shouldFocusWrap`, `shouldFocusOnHover` and `UNSTABLE_focusOnEntry` are not options: none is a `GridListProps` member | none |
| SD-4 | While the grid is focused, focus entering any row or descendant sets the focused key to that row; the source skips this for a child when focus is visible and relies on its own earlier state | 003, 102 |
| SD-5 | A section header is a `presentation` element and the section's `aria-labelledby` points at it; the source renders a `row` containing a `rowheader` | 007, 101 |
| SD-6 | The drag handle is optional; a draggable row without one is keyboard-draggable from the row | 010, 106 |
| SD-7 | No drop indicator rows (the source renders hidden `role="row"` buttons for assistive technology); drag and drop messages are announced through the module and the `status` part | 107, 109 |
| SD-8 | Selection announcements and the long-press description go to the host `status` part and `aria-description`; the source writes to a global live announcer and a hidden description node, which Keel does not inject (D-005, D-030) | 109 |
| SD-9 | Key events inside a nested instance root are not grid events and the ring excludes nested interiors; the source has no instance boundaries | 016 |
| SD-10 | A control that owns every arrow key (`select`, `number`, `range`, `contenteditable` ...) cannot be left with arrows, only with Tab; the source would capture its ArrowLeft and ArrowRight | 003 |
| SD-11 | The synthetic opening click does not move focus to the anchor (the source focuses its temporary anchor first) | 009 |
| SD-12 | `aria-selected` is written on selectable rows only (source parity), which differs from listbox where it is written on every option when a mode is set | 101 |

### 13.4 Observations about source behaviour that the contract preserves on purpose

| ID | Observation | Disposition |
| --- | --- | --- |
| OB-1 | `layout="grid"` forces the Tab strategy; an explicit `arrow` is ignored in that combination (brief GRID-LIST-013) | Preserved (6.4); GRID-LIST-013 |
| OB-2 | In arrow mode ArrowLeft and ArrowRight are always consumed by the row's ring, even on a row without children and even in a horizontal stack, so rows move with Up and Down there; Shift+Tab always leaves the grid, including from the first child in Tab mode | Preserved (6.4, 6.5); GRID-LIST-002, 012 |
| OB-3 | The source styles its drag button `pointer-events: none` in item mode; Keel cannot write styles. A press on the handle then is a press on an interactive descendant and starts the row's native drag only where the engine does so for a button inside a draggable element | Evidence gap G-3 and twin cases |
| OB-4 | `isFocusVisibleWithin` has no Keel projection: `:has(:focus-visible)` on the row is the native equivalent | Native equivalent |
| OB-5 | The source decides action and link semantics from `onAction` and `href` props; the DOM cannot see listeners | Listbox P-2 and ISSUE GL-05 |
| OB-6 | The source's collection `onFocus` bounces focus that enters the collection to the focused row; this is what makes a grid with tabbable children a single tab stop | Restated as 6.3 (3) and P-6 |

### 13.5 What this draft relies on that the worker could not check

- That `attachPress` can accept the filter of ISSUE GL-02 without changing its machine (the filter sits in front of the listeners).
- That setting `input.checked` inside a `change` listener after a user toggle reverts the native state without a second `change` or `input` event in all three engines, and that the `click` that produced it is not cancelled.
- That the `inert` attribute on a cell blocks pointer activation and focus of descendants in the pinned engines.
- That a pointer press on a `button` inside a `draggable` row starts the row's drag in Chromium and WebKit and not in Firefox (G-3), and that a text drag from an input can be left to the browser by stopping `dragstart` at the root.
- That `selectionStart` and `selectionEnd` exist for `text`, `search`, `url`, `tel`, `password` and `textarea` in all engines and not for `email` and `number` (the policy treats the latter as owning their arrows).
- That `element.click()` produces `detail === 0` and is treated as a virtual activation by the press service and the drag affordance in all engines.
- The listbox assumptions of its 13.5 (drag session info, IntersectionObserver behaviour, focusout on removal, `scope.task`) carry over.

### 13.6 Changes to existing Keel code

None inside this assignment. If the orchestrator accepts ISSUE GL-01, GL-02, GL-03, GL-06 or GL-08 it adds the shared modules (and, for GL-01, migrates listbox); if GL-04 or GL-05 is decided, the vocabulary note in `decisions.json` and `conventions.md` is the orchestrator's. At integration the orchestrator adds the package `exports` entries `./behaviours/grid-list` and `./elements/grid-list`.

### 13.7 Approval state

`contract-ready` is not set. Awaiting the orchestrator: decisions on GL-01 to GL-08, P-1 to P-9 and the classification of SD-1 to SD-12 and OB-1 to OB-6. The draft is complete enough to implement against once those are answered; nothing is silently approved, and the fallbacks name exactly what the worker builds if an issue is declined.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 154f54b. These amendments override anything above that conflicts with them.

- **A-1 (GL-02).** Implemented centrally (decision D-063, FOUNDATION-047): `PressOptions.accepts(event)` filters pointerdown, pointerup, mousedown, keydown, keyup and click. Use it so presses starting in interactive children never become row activations.
- **A-2 (GL-01, GL-08).** Approved. Move listbox's pure collection model into `src/internal/collection-model.ts` (structural types, `linkBehavior: 'action' | 'override'`) and lift `CollectionSource`/`CollectionSourceEntry` into `src/internal/collection.ts`. Your allowed paths now include those two files and `src/behaviours/listbox/` (for the move only, no behaviour change). Commit the move separately first, with the whole listbox spec passing unmodified in three engines, before building grid-list on it.
- **A-3 (GL-03).** Approved: `src/internal/grid-strings.ts` (added to your allowed paths) with the six strings for every source locale, Apache-2.0 attribution, `gridStringsFor` and `gridMessagesFor`.
- **A-4 (GL-04, GL-05, GL-07).** The parts `cell`, `selection-checkbox`, `drag-handle` and `link` join the shared collection vocabulary; option (a), the host `link` part clicked with modifiers, is approved; the current `dnd.ts` affordance semantics are frozen.
- **A-5 (GL-06 declined).** Do not add a focusables module; use `tabbables` from `src/internal/overlay.ts` (derive "last tabbable" and "is tabbable" from it locally).
- **A-6.** P-1 to P-9 are accepted as orchestrator-classified decisions; SD-1 to SD-12 and OB-1 to OB-6 are recorded. Keep the full matrix.
- **A-7.** Verify the section 13.5 assumptions first and return a contract issue if one fails. Use `pointerPress`/`pointerPressAt` (D-047). Before implementing: delete your untracked draft, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded after the Phase B report (`32dc441`).

- **A-R2-1 (CI-1, shared DnD defect).** A keyboard drag session started from an affordance click that a key produced must absorb the release of that key, as the row's pending-start path does. Fixed in `src/internal/dnd.ts`, not in the grid, with a drop-zone case; the grid's handle workaround is removed.
- **A-R2-2 (CI-2).** Recorded as an observation: the worker's probe saw Firefox deliver trusted `dragstart` for real mouse drags under Playwright. D-036 is unchanged until this is measured deliberately; Firefox native row drags remain proved through the simulated twin.
- **A-R2-3 (CI-3).** Recorded as a WebKit engine difference and evidence boundary: a text drag from an input inside a draggable row reports the row as the `dragstart` target, so the row drag starts. Not asserted in WebKit.
- **A-R2-4 (wording).** The duplicate-attachment error is `grid-list is already attached`, the shared controller's kind string used by every family. Section text saying `GridList is already attached` is superseded.
- **A-R2-5 (matrix completeness).** Every matrix row must have its named case before integration. GRID-LIST-107 RTL hit testing asserts mirrored geometry as well as the hovered key.
