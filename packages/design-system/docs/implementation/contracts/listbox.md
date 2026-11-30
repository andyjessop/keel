# ListBox implementation contract

Status: **DRAFT revision 0, written by the assigned worker. Not frozen.** The orchestrator freezes this file, records its hash in `status.json` and then tells the worker to implement. Everything marked **PROPOSAL (P-n)**, **SIMULATION**, **ISSUE (LB-nn)** or **source difference (SD-n)** needs an orchestrator decision; the worker cannot approve its own omissions (section 13).

Reading order: sections 1 to 4 describe ListBox as a component: what it is, the markup, the options and events, and how every source member maps. Section 5 defines the value channels. Section 6 is the interaction contract (press, keyboard, focus, typeahead, links, actions, loading, drag and drop), written as decision tables so that the machines in section 8 can be checked against it. Section 7 gives DOM ownership, section 8 the state machines, sections 9 and 10 the public projections and resources. Section 11 is the acceptance matrix. Sections 12 and 13 are the assignment boundary and the differences, proposals and issues register.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `listbox`, ListBox |
| Owned parts | `ListBox`, `ListBoxItem`, `ListBoxSection`, `ListBoxLoadMoreItem` (one custom element, four markup parts: root, `item`, `section` with its `header`, `load-more`) |
| Capabilities | K04 (modality), K05 (roving focus and active descendants), K06 (keyboard policy, typeahead), K07 (controlled and uncontrolled value channel), K08 (stable collection identity), K09 (selection policies), K17 (announcements), K18 (host-owned async loading), K19 (locale), K22 (drag and drop), K28 (attachment lifecycle), K29 (public state projection) |
| Tag, entries | `ui-listbox`; browser entry `/build/elements/listbox.js`; direct attachment `/build/behaviours/listbox.js` |
| Implementation level | 4 (composite interaction). Level 5 virtualisation is out of scope; section 6.12 states what ListBox requires from a renderer |
| Contract revision, hash | revision 0, hash `null` (set at freeze) |
| Target repository base | `8baa22c1f0a1e6d27e0c744ad8ceb42120bd44da`, branch `comp/listbox` |
| Integrated dependency | `drop-zone` and the shared module `src/internal/dnd.ts` at integration commit `ed1ee99` (interface frozen by drop-zone contract revision 1, A-8) |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Shared rules hash | `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract hash | `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions hash | `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief hash | `fc31dba5515e4b3fee2edca91ab1fb8d611a03198d44501324621f0b1d7ac4f3` |
| Source slice | `packages/design-system/docs/implementation/slices/listbox.json` (180 records) |

Source files read for this contract (all at the pinned commit, under `packages/`): `react-aria-components/src/ListBox.tsx`, `react-aria-components/src/Collection.tsx`, `react-aria-components/src/useDragAndDrop.tsx`, `react-aria/src/listbox/useListBox.ts`, `useOption.ts`, `useListBoxSection.ts`, `react-aria/src/selection/useSelectableItem.ts`, `useSelectableCollection.ts`, `useSelectableList.ts`, `ListKeyboardDelegate.ts`, `DOMLayoutDelegate.ts`, `useTypeSelect.ts`, `react-aria/src/utils/useLoadMoreSentinel.ts`, `react-aria/src/interactions/useLongPress.ts`, `react-aria/src/utils/openLink.tsx`, `react-aria/src/dnd/useDraggableItem.ts`, `useDroppableCollection.ts`, `ListDropTargetDelegate.ts`, `react-stately/src/selection/SelectionManager.ts`, `useMultipleSelectionState.ts`, `react-stately/src/list/useListState.ts` and the dnd state hooks. Audit chapters: "Shared collection contract" and "ListBox" in `docs/component-kit/reference/react-aria-audit.md`.

Nothing in this contract relies on the Adobe source beyond what those files state. Where Keel differs, section 13 says so.

### 1.1 What is being built, in one paragraph

ListBox is a light-DOM enhancement of a host-rendered list of options (optionally grouped in sections, optionally ending in a load-more sentinel). The host owns the data, the markup and each item's stable `data-ui-key`; the controller owns the ARIA roles and states on those elements, the roving tab stop (or an externally owned active descendant), the selection value channel, keyboard and pointer interaction, typeahead, load-more signalling and the drag-and-drop integration. It never fetches, sorts, deletes or moves data: a selection change is a request, an action is a notification, and a drop is a request whose outcome the host performs. It is the template the other collections (grid-list, tree, table, tag-group, menu, select, combobox) are meant to copy, so everything it needs from the shared runtime that is not already there is listed as an issue (section 13.1) rather than built privately.

### 1.2 Evidence kinds used in this contract

Every acceptance row carries one of these labels and the report must repeat them. Playwright cannot produce physical touch, an operating-system IME or assistive technology; those are named gaps, not passes.

| Label | Meaning |
| --- | --- |
| `real` | Trusted Playwright input (`keyboard`, `mouse`, `touchscreen`, native drags). The page does not dispatch the input events. |
| `sim-pointer` | **SIMULATION.** The case dispatches `PointerEvent`/`MouseEvent` sequences (pointer type `touch`, `pen`, or a cancelled pointer) from page code. Real handlers run; the events are untrusted. Used only where Playwright cannot generate the input in that engine (touch long press, touch scroll cancel, pen). |
| `sim-ime` | **SIMULATION.** `KeyboardEvent`s with `isComposing: true` / `keyCode: 229` / `key: 'Process'`. Proves the composition guard, not an operating-system IME. |
| `sim-dt` | **SIMULATION.** `DragEvent`s carrying a real `DataTransfer`, as in the drop-zone contract. Used for Firefox, which delivers no trusted drag events under Playwright (decision D-036), and for external sources. |
| `geometry` | The case measures the real layout of an unstyled fixture at run time and derives its expectation from the measurement (never from hard-coded pixels). The fixture states the layout guard it asserts first (for example "at least two columns and two rows"). If the guard fails the case fails; it is not skipped. |
| `host-subset` | **SIMULATION of a renderer.** A spec-defined host element mounts only some items and supplies the `source` option of section 6.12. It proves what ListBox requires of a virtualiser, not the virtualiser. |
| `clock` | Uses the file's controlled clock (`suite.advance`). Combined with any label above. |
| `unit` | A pure exported function called inside the page with literal arguments. |
| `deferred` | Needs the not-yet-integrated virtualizer family. Listed as a named gap; never counted as passing. |

Rows whose real input cannot be produced in an engine list the labelled twin that runs there (for example a `real` mouse drag in Chromium and WebKit and a `sim-dt` twin in Firefox). The twin is reported as simulation evidence only.

## 2. Public anatomy

### 2.1 Element form

```html
<ui-listbox id="animals" aria-label="Animals" selection-mode="multiple">
  <div data-ui-part="item" data-ui-key="cat">Cat</div>
  <div data-ui-part="item" data-ui-key="dog" data-ui-text="Dog">
    <span data-ui-part="label">Dog</span>
    <span data-ui-part="description">Loyal, mostly</span>
  </div>
  <section data-ui-part="section" data-ui-key="birds" aria-label="Birds">
    <div data-ui-part="header">Birds</div>
    <div data-ui-part="item" data-ui-key="owl" data-ui-disabled>Owl</div>
    <a data-ui-part="item" data-ui-key="docs" href="/docs/herons">Herons (link)</a>
  </section>
  <div data-ui-part="empty" hidden>No animals match.</div>
  <div data-ui-part="load-more">Loading more animals</div>
  <div data-ui-part="status"></div>
</ui-listbox>
```

The element itself is the listbox: the controller writes `role="listbox"` on it, `role="option"` on every `item`, `role="group"` on every `section`, `role="presentation"` on every `header`. The host does not write those roles (a host-written role is left alone and restored; section 7).

```js
import '/build/elements/listbox.js';

const box = document.getElementById('animals');
box.options = {
  selectedKeys: new Set(['cat']),          // controlled; omit it (undefined) for uncontrolled
  disabledKeys: ['dog'],
  dragAndDrop: undefined,                  // section 6.10
};
box.addEventListener('ui-value-request', (event) => {
  // event.detail.value is 'all' or an array of keys in collection order
  const next = new Set(event.detail.value === 'all' ? allKeys : event.detail.value);
  box.options = { ...box.options, selectedKeys: next };      // accept: the host assigns a new snapshot
  // event.preventDefault() on an UNCONTROLLED listbox refuses; a controlled one just waits for the host
});
box.addEventListener('ui-action', (event) => open(event.detail.key));
box.addEventListener('ui-load-more', () => loadNextPage());
```

Host rendering of a dynamic list needs no descriptor protocol. The host adds, removes, reorders or hides `item`/`section` elements with ordinary DOM operations. The element base batches the mutations (one microtask) and calls `refresh()`, which rescans the keys, repairs focus and projects. A host that must change several things in one step can call `box.refresh()` afterwards to reconcile synchronously.

### 2.2 Direct attachment form

```js
import { attachListBox } from '/build/behaviours/listbox.js';

const handle = attachListBox(document.querySelector('#plain-root'), {
  selectionMode: 'single',
  defaultSelectedKeys: ['cat'],
  onSelectionChange: (request) => request.value !== 'all' && request.value.length <= 1, // false refuses (uncontrolled only)
  onAction: (detail) => open(detail.key),
});
handle.update({ selectionMode: 'multiple', defaultSelectedKeys: [] }); // a complete snapshot; omitted fields revert to defaults
handle.focusKey('dog');       // command
handle.refresh();             // reconcile DOM changes now
handle.destroy();             // idempotent
```

`attachListBox` requires a connected root and rejects a second attachment of the same behaviour on the same root (`Error: ListBox is already attached`). The behaviour module has no top-level `window`, `document` or `HTMLElement` use and no registration.

### 2.3 Parts and selectors

All selectors are instance-scoped (`owned`, `part`, `optionalPart` from `controller.ts`): a part inside a nested instance root (`[data-ui-root]` or any `ui-*` descendant) belongs to that nested instance and is invisible to this listbox.

| Part | Selector | Required | Repeated | Rules |
| --- | --- | --- | --- | --- |
| Root | the `ui-listbox` element, or the connected element passed to `attachListBox` | yes | no | Receives roles, the roving tab stop or active-descendant relationship, keyboard, focus and typeahead listeners, the drop target registration and all root projections. `data-ui-root="listbox"` is written by the lifetime. |
| `item` | `[data-ui-part="item"]` | no | any number (zero is valid: the empty state) | `data-ui-key` required, non-empty, unique among items and sections (K08). Host element is a `div`, `li`, `span` or `a[href]`; an `<a href>` item is a link item (6.7). Text label: `data-ui-text` if present, else normalised text content. Disabled when it has native `disabled`, host `aria-disabled="true"`, or `data-ui-disabled`. May contain `[data-ui-part="label"]` and `[data-ui-part="description"]` (below) and non-interactive content only (2.5). |
| `label`, `description` | `[data-ui-part="label"]`, `[data-ui-part="description"]` inside an item | no | at most one each per item | Name and description text slots. The controller generates an id for a missing one (`ui-listbox-<n>`) and writes `aria-labelledby` / `aria-describedby` on the item. Without a `label` part the item's name comes from its content. |
| `section` | `[data-ui-part="section"]` | no | any number | Groups items. `data-ui-key` required, unique among items and sections. Direct or nested ancestor of its items inside the root. A section's items form one parent for reorder (6.10). A section may contain zero items. Sections do not nest (nested section: invalid, 2.4). |
| `header` | `[data-ui-part="header"]` | no | at most one per section | Visible heading of its section. The controller writes `role="presentation"` and wires `aria-labelledby` on the section to its id. Not focusable, not an option, not selectable. |
| `empty` | `[data-ui-part="empty"]` | no | at most one | Host content shown when the listbox has no options. The controller owns its `hidden` attribute and its `role` (6.9). |
| `load-more` | `[data-ui-part="load-more"]` | no | at most one | The sentinel and optional progress content (6.11). Not an option while idle. |
| `status` | `[data-ui-part="status"]` | no | at most one | Persistent empty container for live announcements (decision D-005): drag and drop messages and, if enabled, loading and no-results messages. Missing means silent; nothing is injected. |

### 2.4 Invalid structure, identity and what happens

- **Missing, empty or duplicate `data-ui-key`** on an item or section: invalid input (`CollectionError`, named key). Direct attachment throws and leaves no lifetime behind. The element reports it with `reportError`, stays `data-ui-ready="false"`, and retries on any subtree change, `.options` assignment or attribute change (decision D-025).
- **An item key equal to a section key**: invalid (`CollectionError`), same handling.
- **Two `load-more`, `empty` or `status` parts, two `header` parts in one section, a section inside a section, an item inside an item**: invalid, same handling (`ListBoxStructureError`, a subclass of `CollectionError`).
- **Interactive descendants of an item**: invalid at attach (2.5).
- **Dynamic invalidity** (a key becomes duplicate or empty, or an interactive descendant is inserted, after a successful attach): the controller does not throw out of the element's microtask. It reports the error once per distinct message with `reportError` (the page's `error` event), keeps the last valid collection snapshot (so focus, selection and the tab stop stay coherent), skips the invalid elements' projections, and recovers on the first refresh that finds valid input. `data-ui-ready` stays `true` (it describes attachment, not content) (SD-12).
- **Keys are strings** (SD-1). A host passing numbers in options is coerced with `String(key)` and de-duplicated; a value that is neither string nor number is a `TypeError`. `1` and `'1'` are one key.
- **No required part exists.** An element with no items is ready and shows its empty state. Optional parts are discovered by `refresh()`; adding or removing one never reattaches the controller, so uncontrolled selection and focus survive (`structure()` returns an empty array).

### 2.5 Interactive descendants (LISTBOX-012)

ARIA forbids focusable or interactive content inside an `option`, and a controller that gave such content "option" semantics would make it unusable. ListBox therefore **rejects** it:

- Interactive means any descendant of an `item` (excluding the item itself and excluding nested instance roots) that matches `a[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], iframe, embed, object, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="link"], [role="menuitem"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="tab"], [role="radio"]`.
- At attach: `ListBoxStructureError` naming the item key and the offending element (`item "dog" contains a button; options cannot contain interactive content, use GridList`). Direct attachment throws; the element reports it and stays `data-ui-ready="false"`.
- After attach: reported once per distinct message (2.4), the listbox keeps operating, and the offending content stays inert to the controller (it receives no pointer or keyboard help).
- The item **itself** may be an `<a href>` (a link item). Its own `href` is not an interactive descendant. A `tabindex` the controller wrote itself is not counted.
- A host that wants buttons or fields in rows uses GridList (a later family); no ListBox option enables them.

### 2.6 Accessible name

The component forwards no labelling. The host names the listbox with `aria-label` or `aria-labelledby` (native, host-owned), each section with its `header` or `aria-label`, and each item with its content, `label` part or `aria-label`. The controller never writes a name. The source's visual `label` prop is omitted by the source's own `Omit<AriaListBoxProps, 'label'>`.

## 3. Public options, attributes, commands and events

### 3.1 Options (`ListBoxOptions`)

All options are optional. `update(options)` replaces the complete snapshot; an omitted field reverts to its default. Notification callbacks (`onSelectionChange`, `onSelectionCommit`, `onAction`, `onLoadMore`, the drag and drop callbacks) exist only on direct attachment; the element replaces them with the events in 3.4.

| Option | Attribute | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `selectionMode` | `selection-mode` | `'none' \| 'single' \| 'multiple'` | `'none'` | Invalid value: `TypeError` (direct) or ignored attribute (element, falls back to default). |
| `selectedKeys` | none | `Iterable<string \| number> \| 'all' \| undefined` | `undefined` | Defined at first attachment selects controlled mode. Fixed per attachment. |
| `defaultSelectedKeys` | none | `Iterable<string \| number> \| 'all'` | empty | Applied once per attachment, ignored when `selectedKeys` is defined, never applied by `update()`. |
| `disallowEmptySelection` | `disallow-empty-selection` | boolean | `false` | |
| `selectionBehavior` | `selection-behavior` | `'toggle' \| 'replace'` | `'toggle'` | Source default. The runtime behaviour can switch to `toggle` after a touch long press (6.8); this option is the base. |
| `disabledKeys` | none | `Iterable<string \| number>` | empty | |
| `disabledBehavior` | `disabled-behavior` | `'all' \| 'selection'` | `'all'` | **PROPOSAL P-1.** Not a `ListBoxProps` member; it is the stately manager's `disabledBehavior` (default `all`). Needed by LISTBOX-007. |
| `layout` | `layout` | `'stack' \| 'grid'` | `'stack'` | Source default. |
| `orientation` | `orientation` | `'vertical' \| 'horizontal'` | `'vertical'` | Source default. |
| `shouldFocusWrap` | `focus-wrap` | boolean | `false` | |
| `shouldFocusOnHover` | `focus-on-hover` | boolean | `false` | |
| `shouldSelectOnPressUp` | `select-on-press-up` | boolean | `false` | Forced `true` while `dragAndDrop.getItems` is set (source: `isListDraggable \|\| props.shouldSelectOnPressUp`). |
| `escapeKeyBehavior` | `escape-key-behavior` | `'clearSelection' \| 'none'` | `'clearSelection'` | Source default. |
| `autoFocus` | `auto-focus` | `boolean \| 'first' \| 'last'` | `false` | Attribute values `true`, `first`, `last`. Applied once per attachment (6.5). |
| `actions` | `actions` | boolean | direct: `Boolean(onAction)`; element: `false` | **PROPOSAL P-2.** Every item has an action. Together with the per-item `data-ui-action` attribute it replaces the source's presence test on the `onAction` prop (6.1). |
| `loading` | `loading` | boolean | `false` | Source `ListBoxLoadMoreItemProps.isLoading`. Host-owned: the host says whether a load is in flight. |
| `scrollOffset` | `scroll-offset` | number >= 0, finite | `1` | Source default. Fraction of the scroll region's height at which the sentinel counts as near (6.11). |
| `dragAndDrop` | none | `ListBoxDragAndDrop \| undefined` | `undefined` | 6.10. |
| `virtualFocus` | none | `{ owner: HTMLElement } \| undefined` | `undefined` | **PROPOSAL P-8.** Active descendant held on an external owner (6.6). |
| `source` | none | `ListBoxCollectionSource \| undefined` | `undefined` | **PROPOSAL P-9.** Mounted-subset renderers (6.12). |
| `messages` | none | `Partial<ListBoxMessages>` | English | `loadingMore`, `noResults`. Host-supplied for other locales (ISSUE LB-10). Drag and drop strings come from `dnd.ts`. |
| `onSelectionChange(request)` | element: `ui-value-request` | `(request: SelectionRequest) => boolean \| void` | none | Returning `false` refuses an uncontrolled commit. |
| `onSelectionCommit(change)` | element: `ui-value-change` | `(change: SelectionChange) => void` | none | After an accepted change only. |
| `onAction(detail)` | element: `ui-action` | `(detail: ActionDetail) => void` | none | |
| `onLoadMore(detail)` | element: `ui-load-more` | `(detail: { reason: 'sentinel' }) => void` | none | |
| `onDragStart(detail)`, `onDragMove(detail)`, `onDragEnd(detail)` | element: `ui-drag-start` (cancelable), `ui-drag-move`, `ui-drag-end` | see 3.4 | none | Flat top-level callbacks, because the element base replaces callback options as a whole; `dragAndDrop` holds only policy. `onDragStart` returning `false` vetoes. |
| `onDropEnter`, `onDropMove`, `onDropExit`, `onDropActivate` | element: `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate` | `dnd.ts` details | none | |
| `onDrop(request)` | element: `ui-drop` (cancelable) | `ListBoxDropRequest` | none | Returning `false` (or `preventDefault()`) refuses. |

```ts
interface ListBoxDragAndDrop {
  getItems?(keys: ReadonlySet<string>): readonly DragItem[];            // presence makes items draggable
  getAllowedDropOperations?(): readonly DropOperation[];                // default move, copy, link
  routes?: readonly DropRoute[];                                        // which drop routes the host handles; default []
  acceptedDragTypes?: 'all' | readonly DragType[];                      // default 'all'
  getDropOperation?(types: DragTypes, allowed: readonly DropOperation[], target: DropTarget): DropOperation;
  shouldAcceptItemDrop?(target: ItemDropTarget, types: DragTypes): boolean;
  dropActivateDelay?: number;                                           // default 800
  disabled?: boolean;                                                   // default false
}
```

`DragItem`, `DragType`, `DragTypes`, `DropOperation`, `DropTarget`, `ItemDropTarget`, `DropRoute` and the detail types are those of `src/internal/dnd.ts`. The behaviour module re-exports them as types only.

Validation (identical for `attachListBox` and `update`): an invalid enum value, a non-finite or negative `scrollOffset`, `selectedKeys`/`defaultSelectedKeys`/`disabledKeys` that is neither `'all'` (for the first two) nor an iterable of strings and numbers, a `dragAndDrop.routes` entry outside `DropRoute`, or a control-mode switch throws `TypeError` and leaves state unchanged (disposition `rejected`). An element reports the same error through `reportError`.

### 3.2 Attributes and precedence

Scalar attributes in the table map to one option field each. Precedence, as the base implements it: explicit `.options` field, then attribute, then default; a later attribute change updates its field; a later `.options` assignment is a new complete snapshot. Booleans use presence (`focus-wrap="false"` is still present). An attribute with an invalid enum value is ignored (the default applies). The element declares `observedSubtreeAttributes = ['data-ui-text', 'data-ui-action', 'data-ui-disabled', 'aria-disabled', 'hidden', 'href']` so that a host changing an item's label, action, disabled or hidden state, or a link target, is reconciled. The controller does not observe attributes it writes (`role`, `aria-selected`, `tabindex`, `data-ui-state`, ...), with the one exception handled in section 7 (`aria-disabled`).

### 3.3 Commands and readouts

| Name | Where | Meaning |
| --- | --- | --- |
| `update(options)`, `refresh()`, `destroy()` | handle | Standard shape. `refresh()` reconciles synchronously and takes no argument (no view descriptor exists). |
| `focusKey(key, { preventScroll? })` | handle and element | Moves the focused (roving) or highlighted (virtual) key to `key` if it exists and is enabled; returns `true` on success. Does not change selection. In roving mode it focuses the item's element. `focusKey(null)` clears the focused key and focuses the root (roving) or clears the highlight (virtual). |
| `focusedKey` | readout | The focused (roving) or highlighted (virtual) key, or `null`. |
| `selectedKeys` | readout | The committed selection: `'all'` or a `ReadonlySet<string>`. |
| `selectionBehavior` | readout | The runtime behaviour (`toggle` or `replace`). Not projected (ISSUE LB-05 asks whether to). |
| `isEmpty` | readout | `true` when the collection has no options. |
| `highlight(target)`, `activateHighlighted(event?)` | handle and element, virtual focus only (P-8) | 6.6. |

Native `HTMLElement.focus()` is unchanged: it focuses the root, whose focus handler applies the entry rule of 6.5.

```ts
interface ListBoxHandle extends Controller<ListBoxOptions> {       // Controller: update, refresh, destroy
  focusKey(key: string | null, options?: { preventScroll?: boolean }): boolean;
  highlight(target: string | null | 'first' | 'last' | 'next' | 'previous' | 'pageNext' | 'pagePrevious'): string | null; // virtual focus only
  activateHighlighted(event?: Event): boolean;                                                                      // virtual focus only
  readonly focusedKey: string | null;
  readonly selectedKeys: 'all' | ReadonlySet<string>;
  readonly selectionBehavior: 'toggle' | 'replace';
  readonly isEmpty: boolean;
}
```
A command on a destroyed handle returns `false` or `null` and does nothing; a readout keeps its last value (LISTBOX-113).

### 3.4 Events (exact)

All events bubble, are composed, use only names registered in `UI_EVENTS`, and (except where stated) are dispatched on the root. No new event name is needed.

```ts
type SelectionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'select-all' | 'escape' | 'focus' | 'drop';

interface SelectionRequest {
  value: 'all' | string[];            // 'all' or the keys in collection order (keys absent from the DOM follow, in their previous order)
  reason: SelectionReason;
  originalEvent?: Event;
}
interface SelectionChange { value: 'all' | string[]; reason: SelectionReason }

interface ActionDetail {
  key: string;
  reason: 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'double-click';
  element: HTMLElement;               // the item; the event is dispatched on it
  href: string | null;                // the item's href when it is a link item
  shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean;
  originalEvent?: Event;
}
interface LoadMoreDetail { reason: 'sentinel' }
// the three drag details are the dnd.ts details plus the item that started the drag
interface ListBoxDragStart extends DragStartDetail { key: string; element: HTMLElement; keys: ReadonlySet<string> }
interface ListBoxDragMove  extends DragMoveDetail  { key: string; element: HTMLElement; keys: ReadonlySet<string> }
interface ListBoxDragEnd   extends DragEndDetail   { key: string; element: HTMLElement; keys: ReadonlySet<string> }   // reason: 'drop' | 'cancel' | 'refused' | 'source-removed'
interface ListBoxDropRequest extends DropRequest { route: DropRoute | null }   // DropRoute from dnd.ts
```

| Event | Cancelable | Detail | Dispatched on |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `SelectionRequest` | root |
| `ui-value-change` | no | `SelectionChange` | root |
| `ui-action` | no | `ActionDetail` | the **item** (bubbles to the root, so a listener on the item is the source's item-level `onAction` and a listener on the root is the listbox-level one; one dispatch, never two) |
| `ui-load-more` | no | `LoadMoreDetail` | root |
| `ui-drag-start` | yes (`preventDefault` vetoes) | `ListBoxDragStart` | the dragged item |
| `ui-drag-move`, `ui-drag-end` | no | as above | the dragged item |
| `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate` | no | `dnd.ts` details | root |
| `ui-drop` | yes (`preventDefault` refuses) | `ListBoxDropRequest` | root |

**Ordering and counts.** A user gesture that changes selection emits exactly one `ui-value-request`, then (uncontrolled and not cancelled, or controlled and later accepted) exactly one `ui-value-change`. A gesture whose result equals the current selection emits nothing. An action emits one `ui-action`; an action and a selection on the same gesture emit `ui-value-request` first, `ui-action` after. `update()`, `refresh()`, option changes and reconnect never emit a request. `ui-drag-end` is the last event of a drag; for a native or keyboard drop the order is `ui-drop`, `ui-drop-exit`, `ui-drag-end` (as the shared module).

## 4. API mapping (source member to Keel)

Classifications: `behaviour`, `native-platform`, `host-rendering`, `framework-integration`, `appearance`, `compatibility`, `internal-extension`. Dispositions: **implement**, **native equivalent**, **integration deferred**, **appearance deferred**, **difference** (an SD-n or P-n in section 13), **other family** (4.5). "R" columns cite requirement IDs from section 11.

### 4.1 `ListBox` component, contexts and `ListBoxProps`

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `ListBox` | Standalone listbox; also rendered inside ComboBox and Select from a shared `ListState` | behaviour | `ui-listbox` element and `attachListBox`; consumers bind the same controller through `virtualFocus` (P-8) | Canonical controller plus thin element | 014, 114 | implement |
| `ListBoxContext` | React context supplying props to a ListBox | framework-integration | none | Replaced by the explicit `.options` of the element or the direct options | none | integration deferred (no React in this phase) |
| `ListStateContext` | React context carrying `ListState` to descendants | framework-integration | handle readouts `selectedKeys`, `focusedKey`, `isEmpty`, `selectionBehavior` (3.3) | Read-only | 113 | difference (SD-2) |
| `selectionMode` | `none` \| `single` \| `multiple`; default none | behaviour | option `selectionMode`, attribute `selection-mode` | Option snapshot; `aria-multiselectable`, `aria-selected` projected | 001 | implement |
| `selectedKeys` | Controlled `'all'` or iterable | behaviour | option `selectedKeys` | Defined at first attach selects controlled mode, fixed per attachment | 001, 002, 011 | implement |
| `defaultSelectedKeys` | Uncontrolled initial | behaviour | option `defaultSelectedKeys` | Applied once per attachment (also after reconnect, via `preserve`), never by `update()` | 001, 002 | implement |
| `onSelectionChange` | Called with `Selection` (`'all'` or Set) when it changes; not called when the new set equals the old | behaviour | `ui-value-request` (cancelable) then `ui-value-change` (3.4) | Request first, commit after; equal results emit nothing | 001, 002 | implement; cancelable request is a difference (SD-3) |
| `disallowEmptySelection` | Blocks a result that would be empty | behaviour | option, attribute `disallow-empty-selection` | Pure policy in the selection algebra (6.2) | 001, 102 | implement |
| `selectionBehavior` | `toggle` default; `replace` selects on focus and uses modifiers | behaviour | option, attribute `selection-behavior` | Base value; runtime value may switch (6.8) | 001, 006, 106 | implement |
| `disabledKeys` | Items that cannot be selected, focused or interacted with | behaviour | option `disabledKeys` | Plus host-marked items (2.3) | 007 | implement |
| `layout` | `stack` default \| `grid` | behaviour | option `layout`, attribute | `data-ui-layout` projected (LB-05) | 003, 108 | implement |
| `orientation` | `vertical` default \| `horizontal` | behaviour | option `orientation`, attribute | `aria-orientation` and `data-ui-orientation` | 003, 108 | implement |
| `shouldFocusWrap` | Wraps at the ends | behaviour | option `shouldFocusWrap`, attribute `focus-wrap` | Navigation only; typeahead always wraps | 003 | implement |
| `shouldFocusOnHover` | Focus follows a hovering mouse | behaviour | option, attribute `focus-on-hover` | 6.5 | 105 | implement |
| `shouldSelectOnPressUp` | Select on release rather than press | behaviour | option, attribute `select-on-press-up` | Forced true while draggable | 005, 109 | implement |
| `escapeKeyBehavior` | `clearSelection` default \| `none` | behaviour | option, attribute `escape-key-behavior` | 6.4 | 102 | implement |
| `autoFocus` | `boolean \| 'first' \| 'last'` | behaviour | option, attribute `auto-focus` | Once per attachment, after items exist | 103 | implement |
| `onAction` | Called with the key on an action | behaviour | `ui-action` on the item (3.4); option `actions` plus item `data-ui-action` (P-2) | One dispatch serves the listbox-level and item-level handler | 006, 107 | implement; P-2 |
| `onFocus`, `onBlur`, `onFocusChange` | Focus within the listbox (`useFocusWithin`) | native-platform | native `focusin` and `focusout` on the root (they bubble from the items); `:focus-within` | No controller output | 103 | native equivalent |
| `id` | Listbox element id; option ids derive from it | native-platform | host `id` attribute | Host-owned. Option ids are controller-generated only when needed (7) | 101 | native equivalent |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | Names and describes the listbox | native-platform | the same host attributes on the root | Host-owned, never written | 008 | native equivalent |
| `dragAndDropHooks` | Hooks object from `useDragAndDrop` | behaviour | option `dragAndDrop` plus the flat drag and drop callbacks (3.1) | 6.10 | 013, 109 to 111 | implement; shape is a difference (SD-8) |
| `renderEmptyState` | Render prop shown when empty | host-rendering | host `[data-ui-part="empty"]` content, shown by the controller (6.9) | The controller owns `hidden` and `role` of that part | 008 | implement |
| `className`, `style` | Class and inline style, possibly functions of render state | appearance | none: host classes and CSS selectors on the projections (9) | The controller writes no class or style | none | appearance deferred |
| `render` | Replace the DOM element | framework-integration | none: the host chooses the element | | none | integration deferred |
| `slot` | Slot name for parent context | framework-integration | none | | none | integration deferred |
| `children`, `items`, `dependencies` | Static children or dynamic items with a render function and cache invalidation | host-rendering | the host renders `item` and `section` elements; no render function exists | Identity is `data-ui-key`; `refresh()` reconciles | 011, 014 | native equivalent (host rendering) |
| `idScope`, `addIdAndValue` (`CollectionProps`) | React child id plumbing | framework-integration | none | | none | integration deferred |
| `dir`, `lang`, `hidden`, `inert`, `translate` | Global attributes | native-platform | the same attributes; `dir` and `lang` drive RTL and locale (6.4); `hidden` and `inert` on an item exclude it from navigation (6.2) | Host-owned | 003, 004 | native equivalent |
| `suppressHydrationWarning` | React hydration flag | framework-integration | none | | none | integration deferred |
| `GlobalDOMAttributes<HTMLDivElement>` event props: `onClick`, `onAuxClick`, `onContextMenu`, `onDoubleClick`, `onMouseDown`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseOut`, `onMouseOver`, `onMouseUp`, `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart`, `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerEnter`, `onPointerLeave`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture`, `onScroll`, `onWheel`, `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration`, `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart`, each also with the `Capture` variant | React synthetic handlers | native-platform | `addEventListener` with `capture` true or false on the root | Host listeners. The controller's own listeners never stop propagation except where 6.4 and 6.10 say so | none | native equivalent (this is the explicit group; no other `GlobalDOMAttributes` member exists in the slice) |

### 4.2 `AriaListBoxOptions` and hook-level members used by the component

These are not `ListBoxProps` members but the component passes or derives them; they define behaviour ListBox must keep.

| Source member | Source behaviour or default | Classification | Keel surface | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `linkBehavior` | `override` when `selectionBehavior` prop is `toggle`; `action` when `replace`; `action` with `toggle` is forced to `override` | behaviour | derived from the `selectionBehavior` option (not the runtime behaviour), not an option | 6.7 | 006 | implement |
| `isVirtualized` | Writes `aria-posinset` and `aria-setsize` | behaviour | derived: true when `source` is set | 6.12 | 112 | implement (P-9) |
| `keyboardDelegate`, `layoutDelegate` | Pluggable navigation and geometry | internal-extension | none public. The default delegate semantics are the contract of 6.4; ISSUE LB-02 asks for a shared delegate | | 003 | implement (default only) |
| `shouldUseVirtualFocus` | Items use virtual focus | behaviour | option `virtualFocus` (P-8) | 6.6 | 101 | implement (P-8) |
| `UNSTABLE_itemBehavior`, `UNSTABLE_focusOnEntry` | Experimental | internal-extension | none | | none | not adopted (experimental; SD-13) |
| `disallowSelectAll`, `disallowTypeAhead`, `allowsTabNavigation`, `selectOnFocus`, `scrollRef` | `useSelectableCollection` options not reachable from `ListBoxProps` | internal-extension | none; `selectOnFocus` is derived (`runtime selectionBehavior === 'replace'`), the rest take their source defaults | | 003, 102, 103 | implement defaults only |

### 4.3 `ListBoxRenderProps` and item render props (public state)

| Source member | Source selector | Classification | Keel projection | Source of truth | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `ListBoxRenderProps.isEmpty` | `[data-empty]` | behaviour | root `data-ui-state="empty"` (and the `empty` part shown) | collection snapshot (zero options) | 008, 108 | implement; definition differs (SD-6) |
| `isFocused` | `[data-focused]` | native-platform | `:focus-within` on the root | browser | 103 | native equivalent |
| `isFocusVisible` | `[data-focus-visible]` | native-platform | `:has(:focus-visible)` or, in virtual mode, `data-ui-focus-visible` on the highlighted item | browser; modality service for virtual | 101, 108 | native equivalent |
| `isDropTarget` | `[data-drop-target]` | behaviour | root `data-ui-drop-target="root"` | shared module | 110 | implement |
| `layout` | `[data-layout]` | behaviour | root `data-ui-layout` (LB-05) | option | 108 | implement |
| `orientation` | `[data-orientation]` | behaviour | root `data-ui-orientation` | option | 108 | implement |
| `state` (`ListState`) | none | framework-integration | handle readouts (3.3) | | 113 | difference (SD-2) |
| `ItemRenderProps.isHovered` | `[data-hovered]` | native-platform | `:hover` | browser | none | native equivalent (SD-9: not suppressed for non-interactive items) |
| `isPressed` | `[data-pressed]` | behaviour | item token `pressed` | gesture machine | 005, 108 | implement |
| `isSelected` | `[data-selected]` | behaviour | item token `selected`, `aria-selected` | selection | 001, 108 | implement |
| `isFocused` | `[data-focused]` | native-platform | `:focus` on the item (roving) or token `highlighted` (virtual) | browser or listbox machine | 101, 108 | native equivalent plus `highlighted` |
| `isFocusVisible` | `[data-focus-visible]` | native-platform | `:focus-visible` (roving) or `data-ui-focus-visible` (virtual) | browser, modality | 101 | native equivalent plus extension |
| `isDisabled` | `[data-disabled]` | behaviour | item token `disabled` and `aria-disabled="true"`; `data-ui-unavailable="true"` when only selection is disabled | policy | 007, 108 | implement |
| `selectionMode` | `[data-selection-mode]` | appearance | none: the host sees its own `selection-mode` attribute and the root's `aria-multiselectable` | | none | appearance deferred (SD-10) |
| `selectionBehavior` | none | behaviour | readout (3.3) | | 106, 113 | implement |
| `allowsDragging`, `isDragging`, `isDropTarget` | `[data-allows-dragging]`, `[data-dragging]`, `[data-drop-target]` | behaviour | `draggable` on the item (native, written by the shared module), `data-ui-dragging="true"`, `data-ui-drop-target` (`on`, `before`, `after`) | shared module | 109, 110 | implement |
| `OptionAria.optionProps` | `role`, `aria-disabled`, `aria-selected`, `aria-label`, `aria-labelledby`, `aria-describedby`, `id`, `aria-posinset`, `aria-setsize`, `tabIndex`, press and focus handlers | behaviour | the roles and ARIA in section 7 | controller | 008, 108 | implement |
| `OptionAria.labelProps`, `descriptionProps` | slot ids for `Text` | behaviour | `label` and `description` parts (2.3) | controller | 008 | implement |
| `SelectableItemStates.allowsSelection`, `hasAction` | Derived interactivity | behaviour | internal policy (6.1); not public | | 006, 007 | implement |

### 4.4 `ListBoxItem`, `ListBoxSection`, `ListBoxLoadMoreItem`

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `ListBoxItem` | Leaf option; `<a>` when `href` | behaviour | `[data-ui-part="item"]`, a link item when it is `<a href>` | Host element, controller attributes | 001 to 008 | implement |
| `ListBoxItemProps.id` | Item key | behaviour | `data-ui-key` | Host; unique, non-empty | 011, 012 | implement; key is a string (SD-1) |
| `value` | Source object | host-rendering | none: the host maps `key` to its own data | | 011 | native equivalent |
| `textValue` | Typeahead and announcement text | behaviour | `data-ui-text`, else text content | Host | 004 | implement |
| `aria-label` | Item name | native-platform | host `aria-label` on the item | Host-owned | 008 | native equivalent |
| `isDisabled` | Item disabled | behaviour | native `disabled`, host `aria-disabled="true"` or `data-ui-disabled` on the item | Host-owned (plus `disabledKeys`) | 007 | implement |
| `onAction` | Item action handler; also decides primary or secondary action semantics by presence | behaviour | listener for `ui-action` on the item; `data-ui-action` attribute declares the item has an action (P-2) | Host | 006, 107 | implement; P-2 |
| `href`, `hrefLang`, `target`, `rel`, `download`, `ping`, `referrerPolicy` (`LinkDOMProps`) | Link attributes on the rendered `<a>` | native-platform | the same native attributes on an `<a data-ui-part="item">` | Host-owned | 006 | native equivalent |
| `routerOptions` | Options for the configured client router | framework-integration | none: client routing is the host's click listener on the anchor (6.7) | | 006 | integration deferred (SD-5) |
| `onHoverStart`, `onHoverEnd`, `onHoverChange` | Hover callbacks | native-platform | native `pointerenter`, `pointerleave` and `:hover` | Host listeners | 105 | native equivalent |
| `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp`, `onClick` | Press phases | native-platform | native pointer, key and `click` events on the item. The shared press service's phases are internal; the host-visible results are `ui-value-request`, `ui-action` | | 005 | native equivalent (SD-4) |
| `onKeyDown`, `onKeyUp` | Key handlers | native-platform | native listeners on the item | Host | 003 | native equivalent |
| `onFocus`, `onBlur`, `onFocusChange` (item) | | native-platform | native `focus`, `blur` on the item | | 103 | native equivalent |
| `className`, `style`, `children`, `render` (item) | | appearance, host-rendering, framework-integration | none | | none | appearance deferred |
| `GlobalDOMAttributes` (item, without `onClick`) | | native-platform | same native group as 4.1 on the item | | none | native equivalent |
| `ListBoxSection` | `<section role="group">`; heading via `Header` | behaviour | `[data-ui-part="section"]` with `[data-ui-part="header"]` | Host element; controller writes `role="group"`, `aria-labelledby` | 008 | implement |
| `ListBoxSectionProps.id` | Section key | behaviour | `data-ui-key`, required (SD-11) | Host | 008 | implement; difference (SD-11) |
| `value`, `children`, `dependencies`, `items` (section) | Dynamic rendering | host-rendering | none | | 008 | native equivalent |
| `aria-label` (section) | Group name when there is no heading | native-platform | host `aria-label` on the section | Host-owned | 008 | native equivalent |
| `className`, `style`, `render` (section) | | appearance, framework-integration | none | | none | appearance deferred |
| `ListBoxLoadMoreItem` | Zero-size inert sentinel plus a loading option row while `isLoading` | behaviour | `[data-ui-part="load-more"]` | Host element; controller observes it and, while loading, gives it `role="option"` | 009 | implement |
| `ListBoxLoadMoreItemProps.onLoadMore` | Called on every intersecting report | behaviour | `ui-load-more` (3.4), single-flight | 6.11 | 009 | implement; difference (SD-14, P-3) |
| `isLoading` | Renders the loading row | behaviour | option `loading`; projection `data-ui-activity` on the part | Host-owned | 009 | implement |
| `scrollOffset` | Default 1; percentage of the scroll body's client height | behaviour | option `scrollOffset`, attribute `scroll-offset` | 6.11 | 009 | implement |
| `children` (loader) | Spinner content | host-rendering | host content of the part | | 009 | native equivalent |
| `className`, `style`, `render`, `StyleProps`, `DOMRenderProps` (loader) | | appearance, framework-integration | none | | none | appearance deferred |
| `GlobalDOMAttributes` (loader) | | native-platform | native on the part | | none | native equivalent |
| `LoadMoreSentinelProps.direction` | `start` for reversed layouts | behaviour | none: omitted by `ListBoxLoadMoreItemProps` (`Omit<..., 'collection' \| 'direction'>`), so `end` only | | 009 | not applicable |

### 4.5 Slice records that belong to other families or are vocabulary

The slice's "conservative referenced public-type closure" pulled in records ListBox does not own. Each has a disposition so none is silently dropped.

| Records | Disposition |
| --- | --- |
| `Button`, `ButtonProps`, `ButtonRenderProps`, `AriaButtonProps`, `AriaBaseButtonProps`, `react-aria/ButtonProps`, `LinkButtonProps` | other family: `button` (verified). ListBox items are not buttons. |
| `ComboBox`, `ComboBoxProps`, `ComboBoxRenderProps`, `AriaComboBoxProps`, `react-stately/ComboBoxProps`, `ComboBoxValidationValue`, `MenuTrigger`, `MenuTriggerProps` (both), `MenuTriggerAction`, `MenuTriggerType`, `OverlayTriggerProps` | other families: `combobox`, `select`, `menu`, `popover`. They consume ListBox through `virtualFocus` (P-8) and `source` (P-9). |
| `NumberField`, `NumberFieldProps`, `NumberFieldRenderProps`, `NumberFieldState`, `AriaNumberFieldProps`, `react-stately/NumberFieldProps`, `ValidationResult`, `ValidationState`, `ChangeValueType`, `ValueType` | other family: `number-field`, `form`. |
| `AriaGridListItemOptions`, `GridListItemAria`, `useGridListItem`, `TreeState` | other families: `grid-list`, `tree` (they will copy this contract). |
| `Filter`, `useFilter`, `Collection` (function), `CollectionProps`, `ContextValue`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderFunction`, `DOMRenderProps`, `RenderProps`, `StyleRenderProps`, `SlotProps`, `PossibleLinkDOMRenderProps`, `Keyboard` (RAC part) | framework-integration, appearance or other family (`autocomplete` owns `useFilter`; `keyboard` shared part). Typeahead uses a collator, not `Filter`. |
| `FocusableElement`, `FocusableOptions`, `FocusableProps`, `FocusEvents`, `HoverEvent`, `HoverEvents`, `KeyboardEvent`, `KeyboardEvents`, `KeyboardProps`, `KeyboardShortcutBindings`, `PressEvent`, `PressEvents`, `LongPressEvent` | native event shapes. Keel delivers native `FocusEvent`, `KeyboardEvent`, `PointerEvent`, `MouseEvent`; no wrapper type exists. `PressEvent.continuePropagation` has no counterpart (D-022). |
| `Key`, `Selection`, `SelectionMode`, `SelectionBehavior`, `DisabledBehavior`, `Orientation`, `Node`, `Collection` (stately interface), `MultipleSelectionManager`, `FocusState`, `ListState`, `Item`, `ItemProps`, `SectionProps` (both), `AriaOptionProps`, `OptionAria`, `useOption`, `AriaListBoxProps`, `AriaListBoxPropsBase`, `react-aria/ListBoxProps` | vocabulary and hook-level members, mapped in 4.1 to 4.3 and section 5. `Selection` is `'all' \| ReadonlySet<string>` (`collection.ts`). |
| `DragAndDrop`, `DragAndDropHooks`, `DragAndDropOptions`, `useDragAndDrop`, `DraggableCollectionStartEvent`, `DraggableCollectionMoveEvent`, `DraggableCollectionEndEvent`, `DragStartEvent`, `DragMoveEvent`, `DragEndEvent`, `DroppableCollection{Drop,Enter,Exit,InsertDrop,OnItemDrop,Reorder,RootDrop}Event`, `DropEnterEvent`, `DropExitEvent`, `DropEvent`, `DroppableCollectionOptions`, `DroppableCollectionResult`, `DroppableItemOptions`, `DroppableItemResult`, `DraggableCollectionOptions`, `DraggableItemProps`, `DraggableItemResult`, `DragItem`, `DragTypes`, `DropItem`, `TextDropItem`, `FileDropItem`, `DirectoryDropItem`, `DropOperation`, `DropPosition`, `DropTarget`, `ItemDropTarget`, `RootDropTarget`, `DropTargetDelegate`, `ListDropTargetDelegate`, `DraggableCollectionState`, `DroppableCollectionState`, `DroppableCollectionStateOptions` | implement through `dnd.ts` (6.10). Keel's detail types are the `dnd.ts` ones; the source events' `type` field has no counterpart (the event name carries it). |
| `DropIndicator`, `DropIndicatorProps`, `DropIndicatorRenderProps`, `DropIndicatorAria`, `react-aria/DropIndicatorProps`, `DragPreviewRenderer`, `DragPreviewProps` | host-rendering and appearance: no indicator or preview element is created. `data-ui-drop-target` on the item is the only projection; a preview is the browser's drag image or the host's own element through `dragImage` (not exposed by ListBox; SD-8). |

## 5. Value channels, selection algebra and the form contract

### 5.1 Channels

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Selection (committed keys) | `selectedKeys` (not `undefined`) at first attachment, fixed for the attachment | `defaultSelectedKeys`, applied once per attachment (including after reconnect, through `preserve`) | `ui-value-request` (cancelable) | Controlled: the host assigns `.options` or calls `update()` with a changed `selectedKeys`; that is the only acceptance, there is no timeout. Uncontrolled: not cancelling the request commits it. `ui-value-change` follows an accepted request | A new attachment re-applies the default. No form reset participates | none (5.5) |
| Focus (focused or highlighted key) | none | none | none | Controller-owned: moved by user input, commands and recovery (6.5). Never a host value | A new attachment starts with no focused key | none |
| Runtime selection behaviour | none | the `selectionBehavior` option | none | Controller-owned: switches `replace` to `toggle` on a touch long press (6.8) and back when the selection empties or the option changes | A new attachment starts from the option | none |
| Loading intent | `loading` | `false` | none (host input only) | Host sets it; the controller reflects it (6.11) | New attachment | none |
| Drag keys, drop target | none | none | `ui-drag-*`, `ui-drop*` | Shared module owned | Session end | none |

Selection and focus are independent. A refused or pending selection request never blocks focus movement, and a focus movement never changes selection except through the `replace`-mode rule of 6.2 (select on focus), which is itself a request. The runtime selection behaviour is not a host channel; a host that needs it reads `selectionBehavior`.

### 5.2 Representation

- Committed selection is `'all'` or a set of string keys. A supplied number is `String(n)`; duplicates collapse; anything else is a `TypeError` (SD-1).
- A supplied set may contain keys that are not present in the DOM (filtered out, unloaded, virtualised) and keys of disabled items. They are kept as supplied and are never pruned by the controller. `aria-selected` is projected only on present items. This is what makes selection survive filtering and paging (LISTBOX-011).
- `'all'` is a policy: it means every selectable item now present or loaded later. It is not a snapshot. `isSelected(key)` under `'all'` is `present(key) && selectable(key)` (so a disabled item is not selected and a newly appended enabled item is). Hidden (filtered) items count as present for `'all'` (P-7).
- In `single` mode a supplied set with several keys is kept as supplied (source parity: no normalisation); the next gesture produces one key.
- Request and change `value` is `'all'` or an array in collection order: present items in document order (including hidden ones), then keys not present, in the order they already had.

### 5.3 The selection algebra (pure)

`selectable(key)` is: `selectionMode !== 'none'`, the item is present, `key` is not in `disabledKeys`, and the item is not host-disabled (2.3). It does not depend on `disabledBehavior` (so under `selection` a disabled item is focusable and actionable but never selectable).

`order` is the document order of rendered items (not `hidden`, not inside `[hidden]` or `[inert]`); `fullOrder` includes hidden items.

| Operation | Defined as | Anchor and current after | Result when unchanged |
| --- | --- | --- | --- |
| `toggle(key)`, `single` | if `key` is the only selected key: deselect (refused when `disallowEmptySelection`); else select only `key` | anchor and current become `key` when selecting; unchanged when deselecting | no request |
| `toggle(key)`, `multiple` | from `'all'`, first materialise `fullOrder.filter(selectable)`; then add or remove `key`; removing the last key is refused when `disallowEmptySelection` | adding sets both to `key`; removing keeps them | no request |
| `replace(key)` | select only `key` if selectable, else the empty set | both `key` (or null) | no request when equal |
| `extend(key)`, `multiple` | see below | anchor kept (or `key`), current `key` | no request when equal |
| `extend(key)`, `single` | `replace(key)` | | |
| `selectAll` | `'all'` when `multiple` and not already every selectable key selected (a set that already holds every selectable key is `isSelectAll` and produces no request) | both null | no request |
| `clear` | the empty set unless `disallowEmptySelection`; a no-op when already empty | both null | no request |

`extend(toKey)` (source `SelectionManager.extendSelection`), for `multiple`: if the selection is `'all'`, the result is `{toKey}` with anchor and current `toKey`. Otherwise `a = anchor ?? toKey`; remove every key in the range `[a, current ?? toKey]`; add every selectable key in the range `[a, toKey]`; keep keys outside both ranges. Ranges are inclusive, ordered by `order`, and contain only rendered items. This keeps non-contiguous selections made with modifiers, which the shared `applySelection` does not (ISSUE LB-01).

The anchor and current live in the listbox context. They are set from a request when that request is committed (uncontrolled) or accepted (controlled, the accepted value equals the pending value). They are reset to null when the selection changes by any other route (a host `update()` that changes `selectedKeys`, a different accepted value, `selectionMode` change, destroy).

### 5.4 Request, commit and change (K07)

1. A gesture computes a result. If the result equals the committed selection (same keys, or both `'all'`), nothing happens (no request).
2. Otherwise the controller sends one `ui-value-request` (reason as in 3.4). **Controlled:** the committed selection does not change; the request is remembered as `pending` with its serial number, anchor and current. **Uncontrolled:** if the request is not cancelled the result is committed, projections are written and `ui-value-change` is emitted once.
3. Controlled acceptance: an `update()` whose `selectedKeys` equals `pending.value` commits it, adopts the pending anchor and current, and emits `ui-value-change` once. An `update()` with any other `selectedKeys` commits that value silently (a host decision, not a gesture), clears `pending` and resets the anchor. An `update()` with an unchanged `selectedKeys` leaves `pending` in place; it neither accepts nor cancels (the host may still answer later). A second gesture replaces `pending` (one outstanding request; the earlier one is obsolete). Refusal is not an event: the host simply never assigns.
4. A host that assigns synchronously inside the `ui-value-request` listener is accepted before the original dispatch returns; the commit happens once and `ui-value-change` is emitted once (the queued `update` is processed, then the stale request settlement is recognised by its serial and ignored).
5. In uncontrolled mode an `update()` never changes the committed selection (its `defaultSelectedKeys` is ignored); `selectedKeys` is rejected (control mode cannot change).
6. `ui-value-change` is emitted only for a change that began as a request in this attachment. An independent host change, `update()`, reconnect and a first attach emit nothing.

### 5.5 Form contract

ListBox is not a form control. It writes no `name`, no hidden input, no `ElementInternals` value, and takes no part in `FormData`, validity, reset or disabled-fieldset behaviour. A form containing a ListBox submits exactly what it submitted without it. Select and ComboBox own form participation when they compose ListBox. The matrix has one case proving the form is unchanged (LISTBOX-114).

## 6. Interaction contract

### 6.1 Item policy (pure, derived on every use)

For an item with key `k`, in a snapshot with options `o`, runtime behaviour `b` (the runtime `selectionBehavior`) and committed selection `S`:

| Name | Definition |
| --- | --- |
| `hostDisabled(k)` | native `disabled`, `data-ui-disabled`, or host-authored `aria-disabled="true"` (not one the controller wrote, section 7) on the item |
| `disabledSet(k)` | `k` in `disabledKeys` or `hostDisabled(k)` |
| `inert(k)` (source `isDisabled`) | `disabledBehavior === 'all' && disabledSet(k)` : not focusable, no press, no action, no selection, no drag |
| `isLink(k)` | the item element is `<a>` with an `href` attribute |
| `linkMode` | `o.selectionBehavior === 'replace' ? 'action' : 'override'` (the **option**, not `b`) |
| `allowsSelection(k)` | `!inert(k) && selectable(k) && !(isLink(k) && linkMode === 'override')` |
| `hasLinkAction(k)` | `isLink(k)` |
| `allowsActions(k)` | `(o.actions \|\| itemHasActionAttribute(k) \|\| hasLinkAction(k)) && !inert(k)` (`data-ui-action` presence is `itemHasActionAttribute`; P-2) |
| `hasPrimaryAction(k)` | `allowsActions(k) && (b === 'replace' ? !allowsSelection(k) : (!allowsSelection(k) \|\| S is empty))` ("empty" is the empty set; `'all'` is not empty) |
| `hasSecondaryAction(k)` | `allowsActions(k) && allowsSelection(k) && b === 'replace'` |
| `hasAction(k)` | `hasPrimaryAction(k) \|\| hasSecondaryAction(k)` |
| `longPressEnabled(k)` | `hasAction(k) && allowsSelection(k)` |
| `pressable(k)` | `allowsSelection(k) \|\| hasPrimaryAction(k) \|\| (virtualFocus && !inert(k))` |
| `unavailable(k)` | `disabledBehavior === 'selection' && disabledSet(k)` (projected as `data-ui-unavailable`) |

Consequences worth stating: in `toggle` mode with an action, the first click on an item acts while nothing is selected and selects once something is; in `replace` mode a click selects and a double click, Enter or a touch tap acts; a link item is never selectable in `toggle` mode (it is a primary action); a link item in `replace` mode is selectable and acts on the secondary gesture. The source reads `onAction` presence to decide this; the DOM cannot see listeners, hence P-2.

### 6.2 Selection gestures: `onSelect`

`SELECT(key, event, pointerType)` resolves, in order (source `useSelectableItem.onSelect`):

1. `pointerType === 'keyboard'` and the **non-contiguous modifier** is held (Alt on Apple platforms, Ctrl elsewhere): `toggle(key)` (multiple) or `toggle` semantics for single. Applies even when `selectionMode` would otherwise ignore it (mode `none` still yields nothing: `selectable` is false).
2. `selectionMode === 'none'`: nothing.
3. A link item with `linkMode === 'override'`: nothing.
4. `single`: if `key` is selected and `!disallowEmptySelection`: `toggle(key)`; else `replace(key)`.
5. `multiple` and `shiftKey`: `extend(key)`.
6. `multiple` and (`b === 'toggle'` or the **control modifier** (`metaKey` on Apple, `ctrlKey` elsewhere) or `pointerType` is `touch` or `virtual`): `toggle(key)`.
7. Otherwise `replace(key)`.

The Apple test is `/^(Mac|iPhone|iPad|iPod)/.test(navigator.platform)`, evaluated lazily (ISSUE LB-11 asks for a shared helper).

`select on focus` (source `selectOnFocus = b === 'replace'`): in `replace` mode, moving focus by arrow, Home, End, Page keys or a focus-entry (not by typeahead, not with the non-contiguous modifier, not by hover or press) requests `replace(newKey)` with reason `keyboard` (or `focus` for entry). With Shift in `multiple` the move extends instead. With `disabledBehavior` effects: an unselectable key yields `replace` of the empty set (selection cleared), as the source.

### 6.3 Press interpretation

Each pressable item has one `attachPress` handle owned by a per-item child scope (created on first need, destroyed when the item is removed, replaced or stops being pressable). The press service reports `start`, `up`, `end`, `change` phases and one `activate` (the native `click`), each with a pointer kind (`mouse`, `pen`, `touch`, `keyboard`, `virtual`), modifiers and, for keyboard, the key. The listbox maps them to the source's `onPressStart`, `onPressUp` and `onPress` as follows (`press` below is the source's `onPress`):

- `press` for pointer kinds `mouse`, `pen`, `touch` and `virtual` is the `activate` callback of the item. For a mouse it counts only if the pointer was pressed and released on the same item.
- `press` for `keyboard` on a non-link item is the `up` phase with kind `keyboard` (the key was released over the item). On a link item a keyboard `press` of Enter is the `activate` callback with kind `keyboard` (the browser's own click), and the keyboard phases for Enter are ignored; Space on a link item uses the phases.
- A `div` or `li` option never receives a native click from Enter or Space, which is why keyboard activation cannot depend on `activate`.

`hadPrimary` is `hasPrimaryAction(k)` as of the `start` phase. All branches use the policy of 6.1 evaluated at the moment the phase arrives, except where stated.

**Default mode (`shouldSelectOnPressUp` false).**

| Phase | Kind | Condition | Intent |
| --- | --- | --- | --- |
| `start` | mouse | `allowsSelection && !hasPrimaryAction` | `SELECT` (reason `pointer`) |
| `start` | pen, touch, virtual | none | remember `longEnabled`; touch with `longPressEnabled` starts the long-press timer (6.8). No selection yet |
| `start` | keyboard | `allowsSelection && (!allowsActions \|\| key === ' ')` | `SELECT` (reason `keyboard`) |
| `press` | touch, pen, virtual | always | `hasAction ? ACTION : (allowsSelection ? SELECT : nothing)` |
| `press` | keyboard | `hasAction && key === 'Enter'` | `ACTION` |
| `press` | mouse | `hadPrimary` | `ACTION` |
| `dblclick` | mouse (modality of the press) | `hasSecondaryAction` | `ACTION` (reason `double-click`); the double click's default and propagation are stopped |

**Select-on-press-up mode.** `allowsDifferentPressOrigin` is `shouldSelectOnPressUp && shouldFocusOnHover`.

| Phase | Kind | Condition | Intent |
| --- | --- | --- | --- |
| `start` | any | none | remember `longEnabled` |
| `start` | keyboard | `!hasAction \|\| key === ' '` | `SELECT` (the mode check happens inside `SELECT`) |
| `press` | any | `!allowsDifferentPressOrigin` and (`hasPrimaryAction` or (`hasSecondaryAction` and kind is not mouse)) | keyboard and key is not Enter: nothing; otherwise `ACTION` |
| `press` | non-keyboard | `!allowsDifferentPressOrigin`, not the row above, `allowsSelection` | `SELECT` |
| `up` | mouse | `allowsDifferentPressOrigin`, `!hasPrimaryAction`, `allowsSelection` | `SELECT` (release over this item, whatever item the press started on) |
| `press` | any | `allowsDifferentPressOrigin`, `hasPrimaryAction` | `ACTION` |
| `press` | touch, pen, virtual | `allowsDifferentPressOrigin`, `!hasPrimaryAction`, `allowsSelection` | `SELECT` |

**Cancellation.** A pointer leaving the item before release (press-up mode without different origin), a `pointercancel` (the browser took the touch for scrolling), a blur during a keyboard press, the item becoming inert, or destroy ends the press without a `press`. Mouse selection in default mode has already happened at `start` and is not undone. Touch selection happens only at `press`, so a touch scroll never selects.

**Key defaults.** The controller calls `preventDefault()` on the `keydown` of Space on every pressable item (a `div` option's default is to scroll the page), and of Enter on every pressable non-link item. On a link item Enter's default (the browser's click on the anchor) is allowed, and that click is handled by 6.7. Items that are not pressable (for example `selectionMode: 'none'` without actions) leave both keys alone.

**Focus and other guards.** A primary-button `pointerdown` focuses the item natively (items are `tabindex="-1"` focusable) and the focus handler sets the focused key; in virtual mode the press service is created with `preventFocusOnPress` and the item's `mousedown` is default-prevented, so focus stays on the owner and the press sets the highlight (`start` for non-touch, `press` for touch). A `mousedown` whose target is the listbox element itself is default-prevented (a click on the scrollbar or empty background does not focus the root; source parity, SD-7). A `mousedown` on an inert item is default-prevented so focus does not fall to the body. A press that starts on a descendant that is itself a different instance root, or that the page marked interactive (2.5), is not handled. `selectstart` is cancelled for the duration of a pointer press that started on an item, so shift-click and double-click leave no text selection (SD-7; the source disables text selection with a style, which Keel may not write). While a press is active the listbox calls `preventDefault()` on `dragstart` only when touch long press is enabled for it (6.8).

### 6.4 Keyboard

Keyboard events are handled on the root in the bubbling phase (the focused item or the root is the event target), except the typeahead capture of Space. Events originating inside a nested instance root or from an editable element (`input`, `textarea`, `select`, `[contenteditable]`) are ignored. Handled keys call `preventDefault()` and `stopPropagation()`; unhandled keys and keys listed as "not handled" are untouched and keep propagating (so Escape still reaches an enclosing dialog).

| Key (modifiers) | Handled when | Effect |
| --- | --- | --- |
| ArrowDown | `getKeyBelow` exists (always) and a target key exists | move focus to the key below (6.4.1), or the first key if nothing is focused; wraps to the first when `shouldFocusWrap` and none below |
| ArrowUp | likewise | key above, or the last when nothing is focused; wraps to the last |
| ArrowRight, ArrowLeft | the layout defines left/right moves (not a vertical stack) | key right of or left of; with `shouldFocusWrap`, wraps to the first (right) or last (left) in LTR and the reverse in RTL |
| Home, End | any (not handled when no key is focused and Shift is held) | focus the first or last navigable key. Then: control modifier and Shift in `multiple`: `extend(key)`; else in `replace` mode: `replace(key)`; else focus only (so Shift+Home without Ctrl only moves focus, as the source) |
| PageDown, PageUp | a key is focused | `getKeyPageBelow`, `getKeyPageAbove` (6.4.1) |
| Space, Enter | on an item | the press service (6.3), not this table |
| `Mod+A` (Meta on Apple, Ctrl elsewhere) | `selectionMode === 'multiple'` | `selectAll` (reason `select-all`); handled (prevented) even when nothing changes. Otherwise not handled, so the browser selects the page text |
| Escape | `escapeKeyBehavior === 'clearSelection'`, `!disallowEmptySelection`, the selection is non-empty (`'all'` counts as non-empty) | `clear` (reason `escape`), handled. Otherwise not handled |
| Tab, Shift+Tab | always | not handled: native tabbing. The listbox is a single tab stop because only the focused item (or the root) has `tabindex="0"` |
| printable character | 6.4.2 | typeahead |
| any other | | not handled |

Modifiers on arrow, Home, End and Page keys: **Shift** with `multiple` extends the selection to the new key (`extend`). The **non-contiguous modifier** moves focus without selecting (in `replace` mode this suppresses select-on-focus). A move in `replace` mode otherwise requests `replace(newKey)`. Navigation never wraps typeahead's rule differently: typeahead always wraps.

A navigation to a key that is a link item in `override` mode moves focus and does not select (source: `linkBehavior === 'override'` returns before selection). Unlike the source the key event is still prevented (SD-6).

#### 6.4.1 Navigation delegate (what "next" means)

Navigable keys are rendered, present items that are not `inert` (so `disabledBehavior === 'selection'` items are navigable); sections, headers, the empty part and the load-more part are never navigable. `order` is document order across sections, so ArrowDown from the last item of a section reaches the first item of the next one.

| Layout, orientation | `below` / `above` (ArrowDown/Up) | `rightOf` / `leftOf` (ArrowRight/Left) |
| --- | --- | --- |
| stack, vertical | next / previous in `order` | not defined (keys not handled) |
| stack, horizontal | next / previous in `order` | next / previous in `order`, reversed in RTL (`ArrowRight` is previous when `dir="rtl"`) |
| grid, vertical | the next key in `order` whose rectangle has the same `x` and a different `y` (previous for above) | next / previous in `order`, reversed in RTL |
| grid, horizontal | next / previous in `order` | the next key in `order` whose rectangle has the same `y` and a different `x`, direction reversed in RTL |

Rectangles are those of the source's DOM layout delegate: `x = item.left - container.left - container.clientLeft + container.scrollLeft` and likewise `y`, with the item's own width and height, from `getBoundingClientRect`. Equality is exact, as in the source. If the next key in `order` has a smaller `y` than the current one (a reversed column layout) vertical moves invert. A listbox that is not scrollable (its `scrollHeight`/`scrollWidth` do not exceed its client size) answers PageDown with the last navigable key and PageUp with the first; a scrollable one moves by one visible page of items (the source's loop over rectangles). Direction is `directionOf(root)` read at the time of the key (so a runtime `dir` change applies at once).

ISSUE LB-02 asks for this delegate to be a shared service because grid-list, tree, table, menu and tag-group need the same shape. The fallback is a private copy inside `behaviours/listbox/`.

#### 6.4.2 Typeahead

- A keydown is a typeahead input when `event.key.length === 1`, no Ctrl, Meta or Alt is held, the event is not composing (`isComposing`, `key === 'Process'`, `keyCode === 229`), and the event target is inside the root. Space is typeahead input only while a search buffer is active; otherwise it is a press key. A Space during a search is handled in the **capture** phase: prevented, propagation stopped, appended to the buffer.
- Labels are the items' `data-ui-text` or normalised text content, so rich content is searchable by its `data-ui-text` and a `label` part's text is not preferred over it. An item with an empty label is never a match.
- Search is a prefix match, case- and accent-insensitive (collator `usage: search`, `sensitivity: base`) in the locale of the nearest `lang`, over navigable keys only. The source collator is locale-aware; the shared `createTypeahead` is not (ISSUE LB-03). The fallback normalises label and character with NFD, strips combining marks and lower-cases both (SD-15).
- Matching starts after the key that was focused when the search began and falls back to the whole list, so it wraps regardless of `shouldFocusWrap`. Typing one character repeatedly (`aaa`) keeps the buffer at `a` and cycles through the items starting with `a`, starting each time after the currently focused one. A match moves focus only (`focusedKey`), never selection, even in `replace` mode. No match clears the buffer.
- The buffer resets 1000 ms after the last character (the file's controlled clock) or on a non-matching character.
- A handled typeahead keydown is prevented and its propagation stopped; an unmatched one is not.

### 6.5 Focus model (roving mode)

- **Single tab stop.** Exactly one element in the listbox has `tabindex="0"`: the focused item if there is a focused key whose item is present and not `inert`, otherwise the root. All other non-inert items have `tabindex="-1"`; inert items get none; the root has `-1` while an item holds the stop. Tab and Shift+Tab therefore enter and leave the listbox in one step.
- **Focus entry.** When the root itself receives focus (Tab onto it, `element.focus()`, a click that the root's `mousedown` guard allowed) and the listbox was not already focused: if no key is focused, focus goes to `lastSelectedKey ?? lastNavigableKey` when `relatedTarget` follows the root in document order (shift-tabbing back in), otherwise `firstSelectedKey ?? firstNavigableKey` (`firstSelectedKey` is the first selected key that is present and navigable); in `replace` mode that key is selected if it was not (`SELECT`, reason `focus`). If a key is already focused, focus returns to its element without scrolling.
- **Item focus.** A `focus` event whose target is an item sets the focused key to that item (the source ignores focus events from descendants). A `focusin` anywhere in the root marks the listbox `focused`; a `focusout` whose `relatedTarget` is outside the root (or null) marks it `idle`. The focused key is kept when focus leaves, so returning by Tab lands on it.
- **Moving focus.** Setting the focused key while the listbox is focused focuses that item's element (`element.focus()` for keyboard-originated moves so the browser scrolls it into view; `focus({ preventScroll: true })` for pointer-originated, entry and recovery moves).
- **`autoFocus`.** Once per attachment, once the collection has items (a still-empty collection retries on each refresh until it has one): mark focused; choose the first selected selectable key, else (`'first'`) the first navigable key, (`'last'`) the last, else none; set it as focused key; in `replace` mode with nothing selected and a chosen key, select it; with no key, focus the root. `autoFocus === true` and nothing selected chooses no key (focus on the root).
- **Hover focus** (`shouldFocusOnHover`): a `pointerenter` of a mouse or pen on a non-inert item, while the current modality is not `keyboard` (`observeModality`), marks the listbox focused and sets that key as focused (focus moves to the element). It never selects. Touch pointers are ignored. This is the source's `onHoverStart` rule.
- **Recovery (LISTBOX-010).** On every refresh and every option update the controller checks the focused key against the new collection:
  1. If the key's item is present, rendered and not `inert`: nothing changes (a moved or re-created element with the same key is treated as the same item; if DOM focus was lost because the node was replaced and the listbox was `focused`, focus is restored to the new element).
  2. If it was **removed or became hidden**: the next surviving navigable key in the **previous** order after it, else the previous surviving navigable key before it, else none. If the listbox was focused (or has a `lostFocus` marker, below) and DOM focus is now on `body` or outside the root, focus moves to the new key's element, or to the root when there is none. Most engines fire no `blur` or `focusout` for a removed element; where an engine does fire a `focusout` with a null `relatedTarget`, the listbox records `lostFocus` (the focused key) until the next reconcile or the next task (`scope.task`), so the rule works either way.
  3. If it became `inert` (disabled with `disabledBehavior: 'all'`) but is still present: the focused key becomes none and focus moves to the root (source parity: it does not search for a neighbour).
  4. The tab stop invariant is rewritten in the same pass. In virtual mode `aria-activedescendant` on the owner is rewritten in the same pass, so it never references a removed, hidden or disabled item.
  Selection is never changed by recovery.
- **Modality.** `observeModality(life, document)` is subscribed while attached (counted once, released with the lifetime). It supplies the hover rule above and, in virtual mode, the `data-ui-focus-visible` projection.
- **Scroll position.** A focus entry with a focused key restores the container's scroll position to its value before blur (`scrollTop`/`scrollLeft` remembered on `scroll`), as the source does.

### 6.6 Virtual focus (PROPOSAL P-8, consumed by combobox, select and autocomplete)

The brief requires "one valid Tab entry for roving focus, or an existing input owner for virtual focus". With `virtualFocus: { owner }` the DOM focus stays on `owner` (an input, a button or a popup trigger that is not inside the listbox) and the listbox only maintains a highlighted key.

- The controller writes no `tabindex` on the root or the items. Items are not focused by the controller or by pointer presses (their `mousedown` is default-prevented and the press service runs with `preventFocusOnPress`).
- `aria-activedescendant` on `owner` points at the highlighted item (`projectActiveDescendant`). The item gets an id from the host or a generated `ui-listbox-<n>` (removed on destroy). A highlighted key whose element is absent, hidden, not rendered or inert gives `aria-activedescendant` removed in the same reconcile (LISTBOX-010).
- The highlighted item has token `highlighted` and, while the modality is `keyboard` or `virtual`, `data-ui-focus-visible="true"`. It is scrolled into view with `scrollIntoView({ block: 'nearest', inline: 'nearest' })` when it changes and the modality is `keyboard`.
- Commands: `highlight(target)` where `target` is a key, `null`, or one of `'first' | 'last' | 'next' | 'previous' | 'pageNext' | 'pagePrevious'`, uses the same delegate as 6.4.1 (`next` from no highlight is the first key; `previous` the last), honours `shouldFocusWrap`, never selects, returns the new key or `null`. `activateHighlighted(event?)` runs the keyboard Enter path of 6.3 on the highlighted item (`ACTION` if `hasAction`, else `SELECT`), reason `keyboard`, and returns whether it did anything. `focusKey(key)` is `highlight(key)`.
- A press on an item sets the highlight (`start` for mouse and pen, `press` for touch) and then proceeds as 6.3.
- The listbox attaches no keyboard listener of its own for the owner; the consuming family maps its keys to these commands. Typeahead is the owner's concern (the owner is usually editable text). The listbox's own keyboard handler still runs if keys reach the root (it has no tab stop here, so only through programmatic focus).
- Destroy restores `aria-activedescendant` on the owner conditionally.

This section is a proposal because combobox, select and autocomplete (later families) must accept it. If it is declined the listbox keeps only roving mode and 101 is removed.

### 6.7 Links and actions

- An action intent (`ACTION(key, reason, event)`) emits one `ui-action` on the item (direct attachment: one `onAction(detail)` call). The detail carries the modifier keys of the originating press.
- If the item is a link item and it is not `inert`, the action then **opens** it: the controller dispatches one synthetic `click` (`bubbles`, `cancelable`, `composed`, `detail: 1`, the originating modifier keys, `button: 0`) on the anchor, with an internal `opening` flag set for the duration of that dispatch. The browser's own activation behaviour then follows the anchor's `href` and `target` and honours the modifiers (a Ctrl or Meta click opens a new tab, a Shift click a new window, an Alt click downloads where the browser does that). A host that routes client-side listens for that `click` on the anchor or on an ancestor, as it would for any link; there is no router object (SD-5).
- A native `click` on a link item that did not come from the controller (a mouse click, a touch tap, Enter's own click, an assistive-technology click) is always `preventDefault()`ed, whether or not the item is disabled, so that navigation happens only through an action (this is the source's `onClick` rule). The `opening` click is not prevented.
- A link item in `toggle` mode is `override`: not selectable, a click, tap or Enter is its primary action (`ui-action` then navigation); Space does nothing (no selection, no action); its default is still prevented so the page does not scroll.
- A link item in `replace` mode is `action`: selectable; mouse click selects, double click, Enter or touch tap acts; Space selects.
- A non-link item has an action only by declaration (P-2). Its action emits `ui-action` and nothing else; the host decides what it means.
- Disabled items (`inert`) never act. With `disabledBehavior: 'selection'` a disabled item still acts, as the source (LISTBOX-007), but cannot be selected.
- One gesture produces at most one `ui-action`: the press and the click or double click of the same gesture are de-duplicated by the gesture machine (`acted` flag).

### 6.8 Touch long press and the runtime selection behaviour

When a touch press starts on an item with `longPressEnabled(k)` (an action exists and selection is allowed, so a tap acts and a long press must be the way to select), the gesture machine starts a 500 ms timer (the source threshold; the file's clock). If the touch ends, is cancelled or the item stops being enabled first, the timer is cancelled. When it fires: the gesture becomes `long`; `SELECT` runs with pointer kind `touch` (so `toggle`, rule 6 of 6.2); the runtime behaviour becomes `toggle` (even if the request is refused, as the source); the `click` that follows the release is `preventDefault()`ed once and the `press` is ignored (no action); `contextmenu` is `preventDefault()`ed for this touch; `dragstart` on the item is `preventDefault()`ed while the long press is armed or fired (the source makes the user enter selection mode before a touch drag).

The runtime behaviour returns to `replace` when the option is `replace`, the runtime value is `toggle` and the committed selection becomes the empty set (source `useMultipleSelectionState`), and is reset to the option when the option changes. Mouse long presses are not long presses (source: the item handler acts only on `touch`).

### 6.9 Sections, headers, empty state, text slots

- `section`: `role="group"`. If it has a `header`, the header gets `role="presentation"` and an id (host or generated), and the section gets `aria-labelledby` set to it; otherwise the section keeps whatever `aria-label` the host wrote and gets no `aria-labelledby`. A `mousedown` on a header is default-prevented, as the source, so it never moves focus.
- A section is never an option: it has no `aria-selected`, no tab stop, no key navigation, no press. A section with no items is valid and has no effect on navigation.
- `item`: `role="option"`. `aria-selected` is `"true"` or `"false"` when `selectionMode !== 'none'`, absent otherwise. `aria-disabled="true"` when `inert(k)`. `aria-labelledby` and `aria-describedby` are written only when the `label` and `description` parts exist inside the item. `aria-posinset` and `aria-setsize` are written only with `source` (6.12).
- `empty` part: shown only when there are no options. The controller writes `hidden` (empty string) while options exist and removes it while none; while shown it also writes `role="option"` (so the listbox is never an ARIA role without children, as the source's empty-state wrapper) and removes it when hidden. The part is outside the collection: not focusable (no tabindex is written), not selectable, not typeahead.
- `load-more` part: outside the collection; see 6.11.
- A listbox containing only sections and no items, or only a `load-more` part, is empty (SD-6).

### 6.10 Drag and drop (K22) through `dnd.ts`

The listbox is a consumer of the integrated shared module (`registerDragSource`, `registerDropTarget`, `observeDragSession`, `routeDrop`, `dispatchDrop`, `dndMessagesFor`, `createAnnouncer`). It writes no `draggable`, `data-ui-dragging`, `data-ui-drop-target` or `aria-description` itself; the module does. Disabled and absent configurations register nothing.

**Draggable items.** When `dragAndDrop.getItems` is a function and `!dragAndDrop.disabled`, every non-`inert` item has one source registration in its own child scope:

| Source spec field | Value |
| --- | --- |
| `element` | the item |
| `getItems` | `() => dragAndDrop.getItems(keysForDrag(key))` |
| `getAllowedDropOperations` | `dragAndDrop.getAllowedDropOperations` |
| `keys` | `() => keysForDrag(key)` |
| `collection` | the root (a drop on the same root is internal) |
| `draggedElements` | the rendered elements of `keysForDrag(key)` |
| `startKeys` | `'Alt+Enter'` when `hasAction(key)`, otherwise `'Enter'` (source: the Alt key is required when an action conflicts) |
| `announcer` | the status part's announcer, `region` set (kept visible during isolation) |
| `messages` | the `dnd.ts` messages for the locale, with `dragDescriptionKeyboard` and `...KeyboardAlt` replaced by `dragSelectedKeyboard` and `dragSelectedKeyboardAlt` (formatted with the count) when `keysForDrag` has more than one key, and `dragDescriptionTouch`/`...Virtual` left as is |
| `onDragStart` | emits `ui-drag-start` on the item (cancelable); `false` or `preventDefault` vetoes |
| `onDragMove`, `onDragEnd` | emit `ui-drag-move`, `ui-drag-end` on the item |

`keysForDrag(key)`: if `key` is selected (`'all'` included), the selected present keys in `order`; otherwise only `key`. A drag therefore carries the whole selection when it starts on a selected item and one item otherwise. While a drag source exists `shouldSelectOnPressUp` is treated as true. Pointer dragging starts anywhere on the item (`pointerSource: 'item'`); the source's `'handle'` option is not offered because an option cannot contain a button (SD-8). Touch long press and drag interplay: 6.8.

**Drop target.** When at least one route is declared the root has one target registration with a `CollectionDropDelegate`:

| Delegate or spec member | Rule |
| --- | --- |
| `targets()` | `[root?, before(first), on(1), after(1), on(2), after(2), …, on(n), after(n)]` over rendered present items in `order` (`before(i)` for `i > 1` is `after(i-1)`, so it is omitted). `root` is included first. The module keeps only the valid ones |
| `has(target)` | root: always; item: present and rendered |
| `reveal(target)` | the item's element (or `source.reveal(key)`, 6.12); the root for root |
| `label(target)` | `dropOnRoot`, `dropOnItem {itemText}`, `insertBefore {itemText}` (before the first item), `insertAfter {itemText}` (after the last), `insertBetween {beforeItemText, afterItemText}` (any other before or after), `itemText` being the item's label |
| `orientation` | the listbox orientation (`vertical` or `horizontal`; grid layouts use `vertical`) |
| `targetAtPoint(x, y, isValid)` | the algorithm of the source's `ListDropTargetDelegate` over rectangles of rendered present items: binary search by primary then secondary axis (reversed for RTL where the source reverses); inside an item, `on` if `isValid(on)` (and `before`/`after` instead when the pointer is within 5 px of the flow start or end and that position is valid); if `on` is not valid, the nearer half selects `before` or `after` when valid; outside every item, `before` the first or `after` the last by distance; an empty list is `root`. If the chosen target is not valid but `root` is, the result is `root`; if neither is valid the result is `null` |
| `acceptedDragTypes` | `dragAndDrop.acceptedDragTypes` (default `'all'`) |
| `getDropOperation(types, allowed, target)` | the eligibility function below |
| `acceptsItemDrop(target, types)` | `dragAndDrop.shouldAcceptItemDrop?.(target, types) ?? true` |
| `dropActivateDelay` | `dragAndDrop.dropActivateDelay` (default 800) |
| `onDropEnter`, `onDropMove`, `onDropExit`, `onDropActivate` | emit `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate` on the root |
| `onDrop(request)` | route, then emit `ui-drop` (below) |

**Routes.** `DropRoute` is `'drop' | 'reorder' | 'move' | 'insert' | 'itemDrop' | 'rootDrop'`. `dragAndDrop.routes` is the set the host handles. The controller calls `routeDrop` with a handler object containing exactly the declared routes (source: which `on*` props exist).

**Eligibility** (source `useDroppableCollectionState.getDropOperation`), evaluated with `isInternal = Boolean(session.source && root.contains(session.source))` and `draggingKeys = session.keys ?? ∅` from `observeDragSession` (ISSUE LB-07 asks for them to be passed in):

1. `dragAndDrop.disabled`: `cancel`.
2. An internal drag may not drop `on` one of its own dragging keys: `cancel`.
3. The drag types must satisfy `acceptedDragTypes` (the module checks this too).
4. The target is eligible when any of these holds: `'drop'` is a route; `insert` is a route, the target is an item `before`/`after` and the drag is external; `reorder` is a route, the target is an item `before`/`after`, the drag is internal and `sameParent`; `move` is a route, the target is an item, the drag is internal and, for `on`, `shouldAcceptItemDrop` allows it; `rootDrop` is a route, the target is `root` and the drag is external; `itemDrop` is a route, the target is an item `on`, not an internal dragging key, and `shouldAcceptItemDrop` allows it.
5. If eligible: `dragAndDrop.getDropOperation?.(types, allowed, target) ?? allowed[0]`; else `cancel`.

`sameParent(target, keys)`: every key in `keys` and the target item are in the same section, or all are top-level. Items in different sections are different parents, so a drag across sections is `move`, not `reorder`.

**Delivery.** `onDrop(request)`: compute `route = routeDrop(request, declaredHandlers, sameParent)`. `null` refuses (return `false`, no event). Otherwise emit one `ui-drop` on the root with `{...request, route}`; `preventDefault()` (or a direct `false`) refuses. The host performs the data change. For an internal drop `request.keys` is the dragged key set and `isInternal` is `true`.

**Post-drop feedback (PROPOSAL P-10, source `updateFocusAfterDrop`).** After a drop that was delivered and not refused, the drop adapter waits for the host to change the DOM (a refresh or a 50 ms timer, whichever comes first) and then: if the keys increased and the selection is unchanged since the drop, the new keys become selected through a `ui-value-request` with reason `drop` and, if the focused key did not change, the first new key becomes the focused key (focus moves to it); else if the drop was `on` an item that still exists and the focused key did not change, that item becomes focused; else if the focused key does not exist any more, 6.5 recovery applies. A reorder keeps the dragged item's key focused and restores DOM focus to its (possibly moved) element if the browser dropped it. Refused or cancelled drops do nothing.

**Not done by ListBox**: building the data change, drop indicator elements, drag previews (the browser's drag image is used), edge auto-scroll (native drag autoscroll of the browser; named evidence gap G-6 in 11.4).

### 6.11 Loading (K18, `ListBoxLoadMoreItem`)

The host owns data acquisition. ListBox owns one thing: noticing that the user is near the end and saying so once.

- **Part.** At most one `[data-ui-part="load-more"]` element. It is the sentinel. It must be rendered after the last item (the host's responsibility; the controller does not check position). It is outside the collection. The sentinel is observed even when `loading` is true or it has no content (the source always renders the sentinel).
- **Observer.** One `IntersectionObserver` created in a child scope with `root` = the nearest ancestor of the sentinel whose computed `overflow-y`/`overflow-x` is `auto` or `scroll` (else the viewport) and `rootMargin` `0px M% M% M%` with `M = 100 * scrollOffset`. It is torn down and rebuilt when the ordered key list changes (so a sentinel that is still visible after items arrive reports again, which is how a short first page fills the viewport), when `scrollOffset` changes and when the part is replaced. A report is `isIntersecting`.
- **Single flight** (SD-14, P-3). The source calls `onLoadMore` for every intersecting report. ListBox emits `ui-load-more` at most once per request cycle. A cycle starts with the emission. While `loading` is true, or a cycle is open, further reports are ignored. A cycle ends when `loading` goes from `true` to `false`, or when the ordered key list changes, or when the sentinel is reported not intersecting (the user scrolled away) while `loading` is false. After a cycle ends the next intersecting report starts another. Ending because `loading` fell without the key list changing (a failed or exhausted load) does **not** rebuild the observer, so a persistently visible sentinel does not re-request in a loop; scrolling away and back requests again. Ending because the key list changed rebuilds the observer.
- **Failure and retry.** The host sets `loading` back to `false` and leaves its items alone. The listbox keeps the items and the selection untouched and does nothing else. A retry is the host's own call or a scroll away and back; ListBox has no failure state and writes no `data-ui-result` (the source has none either; the brief's "loader result" is therefore not projected, SD-14).
- **Late completion.** A host promise that resolves after the listbox was removed calls `update()` or mutates the DOM of a detached element; the destroyed handle and the destroyed element lifecycle ignore it (counted late callbacks), and a replacement listbox with the same ids is unaffected.
- **Projection.** `data-ui-activity` on the part is `loading` while the option `loading` is true and `idle` otherwise. While `loading` is true and the part has content, the controller also writes `role="option"` and `tabindex="-1"` on it (the source's loading row), and removes them when `loading` is false.

### 6.12 Mounted subsets and virtualisation (P-9; the virtualizer family is not integrated)

A renderer may mount only part of a long list. ListBox does not render, recycle or scroll; it needs these facts from the renderer, expressed as the optional `source` option:

```ts
interface ListBoxCollectionSource {
  /** Every item, mounted or not, in collection order. Called on every refresh. Keys unique. */
  entries(): readonly { key: string; textValue: string; disabled?: boolean; section?: string | null }[];
  /** Mount `key` if needed, bring it into view and return its element, or null if it cannot be shown. Synchronous. */
  reveal(key: string): HTMLElement | null;
}
```

With `source` set: the collection model (order, labels, disabled, sections, size) comes from `entries()`, not from scanning the DOM; mounted elements are matched to entries by `data-ui-key` (a mounted key absent from `entries()` is a `CollectionError`); navigation, typeahead, range selection and `'all'` operate on entries; moving focus or the highlight to a key calls `reveal(key)` and focuses the returned element; a mounted element receives `aria-posinset = index + 1` and `aria-setsize = entries().length`; unmounting an item does not change the collection or the selection, and a focused key that is still in `entries()` but unmounted stays the focused key (the root becomes the tab stop until it is mounted). The renderer calls `refresh()` after any change to `entries()` or to what is mounted, never reuses an element for another key without changing `data-ui-key` first, and returns from `reveal` with the element mounted. Without `source` none of this applies.

What is required of the virtualizer, for the orchestrator to check when that family is specified: the renderer keeps `data-ui-key` stable, owns `entries()`/`reveal`, owns scrolling and geometry (including PageUp and PageDown extents, which ListBox then answers with `entries()` neighbours), and calls `refresh()`. Cases that need the real virtualizer are marked `deferred`; cases using a spec-defined host element that implements `source` are marked `host-subset` and prove only the listbox side.

### 6.13 Announcements (K17, PROPOSAL P-4)

All announcements go to the optional `status` part through `createAnnouncer`; without it nothing is announced and nothing is injected (decision D-005). Drag and drop messages are the module's. In addition: `messages.loadingMore` is announced once when `loading` becomes true (default "Loading more."); `messages.noResults` once when the collection becomes empty after having had options (default "No results."). Neither is announced at attach. Only English defaults ship; a host supplies other locales through `messages` (ISSUE LB-10, the same gap as drop-zone DZ-16 before it was resolved with a port of the source strings; there are no source strings for these two messages).

## 7. DOM ownership and semantics

### 7.1 Ownership table

Every controller write goes through `life.attr` (restored on destroy only if the current value still equals the last write; a later host write is kept) or, for the shared module, through its own lifetime child. The controller creates no element, moves no element, replaces no host content, writes no inline style and no class.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root | `id`, `class`, `dir`, `lang`, `hidden`, `inert`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, children, the `selection-mode` and other option attributes | `data-ui-root`, `data-ui-ready` (element only), `role="listbox"`, `aria-multiselectable="true"` (only in `multiple`), `aria-orientation`, `tabindex` (roving mode only: `0` while no item holds the stop, `-1` otherwise), `data-ui-state` (`empty`), `data-ui-orientation`, `data-ui-layout`, `data-ui-drop-target="root"` (shared module) | Focus, text selection, scrolling, drag events | Conditional restore of each. A host `role` is overwritten and restored to the host's value; a host `tabindex` is overwritten in roving mode and restored |
| `item` | `data-ui-key`, `data-ui-text`, `data-ui-disabled`, `data-ui-action`, native `disabled`, host `aria-disabled`, `aria-label`, `id`, `href` and the other `<a>` attributes, content | `role="option"`, `aria-selected` (mode not `none`), `aria-disabled="true"` (when `inert` and the host did not author it), `aria-labelledby`, `aria-describedby` (when `label` or `description` parts exist), `aria-posinset`, `aria-setsize` (with `source`), `tabindex` (roving mode: `0` for the focused item, `-1` for other non-inert items, none for inert), `id` (generated only when needed: virtual mode or a labelling relationship the host did not provide), `data-ui-state` (`selected`, `disabled`, `pressed`, `highlighted`), `data-ui-unavailable`, `data-ui-focus-visible`; shared module: `draggable`, `data-ui-dragging`, `data-ui-drop-target`, `aria-description` | Focus, click and link activation, drag | Conditional restore. Generated ids are removed on destroy |
| `section` | `data-ui-key`, `aria-label`, content | `role="group"`, `aria-labelledby` (when a `header` exists) | none | Conditional restore |
| `header` | text, `id` (optional) | `role="presentation"`, `id` (generated if missing) | none | Conditional restore |
| `label`, `description` | text, `id` (optional) | `id` (generated if missing) | none | Conditional restore |
| `empty` | content | `hidden` (present while options exist), `role="option"` (while shown) | none | Conditional restore |
| `load-more` | content, `id` | `role="option"` and `tabindex="-1"` (only while `loading`), `data-ui-activity` | IntersectionObserver reports | Conditional restore |
| `status` | the empty container | `role` (`status`), `aria-live`, `aria-atomic`, text (current announcement) | Live-region behaviour | Attributes restored, text cleared on destroy |
| Virtual-focus owner | everything | `aria-activedescendant` | Focus | Conditional restore |

### 7.2 The disabled-state loop and how it is broken

The controller writes `aria-disabled="true"` on inert items, and the host may also author `aria-disabled="true"` as its own disabled signal (2.3). Reading the attribute back would turn the controller's own write into a host signal. The controller therefore keeps the set of elements on which it wrote `aria-disabled` (context `ownedDisabled`) and classifies an item as host-disabled only if `aria-disabled="true"` is present **and the controller did not write it** (or the host rewrote it after the controller's last write). `CollectionItem.disabled` from `scanCollection` is not used for this decision (ISSUE LB-12). When `disabledKeys` stops containing a key the controller removes its own write only if the current value still equals what it wrote.

### 7.3 Semantics, focus and input (summary)

- Roles: root `listbox`; items `option`; sections `group`; headers `presentation`; the empty and loading rows `option` while shown.
- The listbox is one tab stop (6.5). Arrow, Home, End and Page keys move the roving focus (6.4); typeahead moves focus; Space and Enter press (6.3); Ctrl or Cmd+A and Escape act on selection.
- Pointer: press interpretation 6.3; `mousedown` on the root element itself and on inert items and headers is default-prevented; `selectstart` is cancelled during an item press.
- Touch: tap selects or acts (6.3); long press (6.8); a scroll gesture cancels the press and selects nothing.
- IME and editing shortcuts: composing keys, and Ctrl, Meta or Alt combinations, are not typeahead; events from editable descendants are ignored (2.5 makes them rare).
- RTL: left and right keys, Home and End meaning and drop-target hit testing use the resolved direction of the root (`directionOf`).

### 7.4 Style ownership

ListBox and the shared module write **no inline styles and no geometry**. The spec's `styleOwnership` is `[]`. Scrolling of the focused item into view is performed by the browser (`focus()`, `scrollIntoView`), which changes scroll offsets, not styles.

## 8. State machines

Flat machines only, one serial queue per owner, effects through the shared runner, no state outside a machine. Pure parsing, formatting, sorting, the selection algebra, the item policy, the navigation delegate, hit testing and eligibility are ordinary functions called by guards and effects. DOM reads (scanning, geometry, `activeElement`) happen in effects that report an observation as an event. The owners:

| Owner | Scope | Defined in | Resources |
| --- | --- | --- | --- |
| Element lifecycle (`detached`, `waiting`, `attaching`, `ready`, `failed`) | one per `ui-listbox` | `src/elements/base.ts` (existing, reused unchanged) | observer, scope |
| **L**, the listbox owner (`idle`, `focused`, `destroyed`) | one per attachment | 8.1 | listeners on the root, modality subscription, announcer |
| **G**, the gesture owner (`idle`, `pressing`, `long`, `destroyed`) | one per attachment (a listbox has one primary pointer at a time) | 8.2 | per-item press handles (shared press machines), long-press timer, one-shot listeners |
| **M**, the loader owner (`off`, `armed`, `requested`, `destroyed`) | one per attachment | 8.3 | one IntersectionObserver |
| **D**, the drop adapter (`off`, `on`, `settling`, `destroyed`) | one per attachment | 8.4 | per-item source registrations, one target registration, settle timer |
| Press (`idle`, `pointer-inside`, `pointer-outside`, `keyboard`, `stopped`), drag session, drag target and clipboard machines | per pressable item, per document, per registration | `press.ts`, `dnd.ts` (existing) | as there |

Messages between owners (all through `send`, never shared flags): L sends G `POLICY` (policy-relevant context changed) and M `KEYS`, `OPTIONS`, `PART`; G sends L `SELECT`, `ACTION`, `FOCUS_KEY`, `LONG_SELECT`; D sends L `FEEDBACK`; L sends D `CONFIG`, `COLLECTION`; the drop target's `onDrop` hook sends D `DROP_DELIVERED`. Independent lifecycles are not multiplied into L: a long press in flight, an open load cycle and a drag session each live in their own owner.

### 8.1 Machine L (listbox)

Context: `options` (complete normalised snapshot), `controlled` (fixed), `selection`, `anchor`, `current`, `pending` (`{serial, value, anchor, current, reason}` or null), `serial` (request counter), `behavior` (runtime selection behaviour), `collection` (immutable snapshot: ordered entries `{key, element, text, disabledHost, section, rendered}`, sections, `signature`, `empty`), `focusedKey`, `lostFocus` (the focused key recorded when a `focusout` with a null `relatedTarget` arrives; cleared at the next reconcile or task), `ownedDisabled`, `reported` (last dynamic-invalid message), `autoFocusDone`.

Events: `UPDATE{options}`, `REFRESH`, `COLLECTION{snapshot | error, dom}` (`dom` is the observation `{activeInside, activeIsBodyOrOutside, ownerActive}` made by the `scan` effect), `FOCUS_IN{target, related}`, `FOCUS_OUT{leaving}`, `HOVER{key, pointerType}`, `NAVIGATE{move, mods, event}`, `TYPE{char, event}`, `SELECT_ALL{event}`, `ESCAPE{event}`, `SELECT{key, gesture, pointerType, mods, reason, event, long?}`, `ACTION{key, reason, mods, event}`, `FOCUS_KEY{key, origin}`, `REQUEST_DONE{serial, cancelled}`, `HIGHLIGHT{target}`, `ACTIVATE{event?}`, `FEEDBACK{select?, focus?}`, `DESTROY`.

Effects: `scan` (read the DOM, send `COLLECTION`), `project` (write every owned attribute and token from the snapshot, only on change), `focusDom{key|root, preventScroll}`, `scroll{key}`, `request{serial, request}` (call the host, then send `REQUEST_DONE`), `change{value, reason}`, `action{detail}` (emit then open a link, 6.7), `search{char}` (typeahead service, sends `FOCUS_KEY`), `announce{text}`, `reportError{error}`, `notify{G,M,D}`.

Invariants: `focusedKey` is null or the key of a present, rendered, non-`inert` item (after each commit); at most one element holds `tabindex="0"` (roving); `selection` is never changed by focus recovery; `pending` is non-null only when `controlled`; `serial` strictly increases.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| (attach) | initial `UPDATE` then `scan` | options valid | `idle` | options, `controlled`, `selection` (controlled: `selectedKeys`; else `defaultSelectedKeys`), `behavior` = option | `project`, `scan`; then autofocus per 6.5 once the collection has items | accepted |
| `idle`, `focused` | `UPDATE` | options valid, control mode unchanged | same | options replaced; controlled `selectedKeys` defined: if it equals `pending.value` commit it with the pending anchor and current and emit one change, else if it differs from `selection` set it silently and clear anchors; `pending` cleared when committed or replaced by a different value; `behavior` = option when `selectionBehavior` changed, else kept; replace-to-toggle reset (6.8); `selectionMode` changed clears anchors | `project`, `scan` (policy changed), `notify` G `POLICY`, M `OPTIONS`, D `CONFIG`; `change` if accepted | accepted |
| `idle`, `focused` | `UPDATE` | control mode differs (controlled to uncontrolled or back) | same | none | none (the handle throws `TypeError`) | rejected: control mode cannot change during an attachment |
| `idle`, `focused` | `UPDATE` | an option is invalid | same | none | none (the handle throws `TypeError` before sending) | rejected: invalid options |
| `idle`, `focused` | `UPDATE` | uncontrolled and `selectedKeys` or `defaultSelectedKeys` changed | same | the rest of options replaced; selection untouched | as above without `change` | accepted (defaults are not re-applied) |
| `idle`, `focused` | `REFRESH` | none | same | none | `scan` | accepted |
| `idle`, `focused` | `COLLECTION{snapshot}` | valid | `focused` if `dom.activeInside` or virtual and engaged, else `idle` (also `idle` when DOM focus was lost to `body` or outside and the removed key was the focused one: see next row) | `collection` replaced; `focusedKey` recovered by 6.5 (next surviving, else previous, else null; null when the focused item became `inert`); `anchor` and `current` kept (a missing key is harmless); `empty` recomputed | `project` (tab stop, roles, `aria-selected` for present items, tokens), `focusDom` (when the listbox was focused and DOM focus is on `body` or outside), `scroll` (virtual), `announce` (noResults on transition to empty), `notify` G `POLICY`, M `KEYS{changed}` and `PART`, D `COLLECTION` | accepted |
| `idle`, `focused` | `COLLECTION{snapshot}` | the focused key was removed or hidden, the listbox was `focused` or `lostFocus` is set, and `dom.activeIsBodyOrOutside` | `focused` | as above; the new `focusedKey` is the survivor or null | `focusDom` to the survivor's element, or to the root when none | accepted |
| `idle`, `focused` | `COLLECTION{error}` | message differs from `reported` | same | `reported` = message; collection unchanged | `reportError` | accepted (dynamic invalid input) |
| `idle`, `focused` | `COLLECTION{error}` | message equals `reported` | same | none | none | ignored: already reported |
| `idle`, `focused` | `COLLECTION{snapshot}` | `reported` non-null | same | `reported` = null | as the valid row | accepted (recovered) |
| `idle` | `FOCUS_IN{target: root}` | roving mode | `focused` | `focusedKey` = entry key (6.5) if none | `project`, `focusDom` (the entry item), `request` replace in `replace` mode with reason `focus` when the entry key is not selected | accepted |
| `idle` | `FOCUS_IN{target: key}` | key present and not `inert` | `focused` | `focusedKey` = key | `project` | accepted |
| `focused` | `FOCUS_IN{target: root}` | none | `focused` | none | none | ignored: already focused (source parity) |
| `focused` | `FOCUS_IN{target: key}` | key differs | `focused` | `focusedKey` = key | `project` (tab stop) | accepted |
| `focused` | `FOCUS_IN{target: key}` | key equals `focusedKey` | `focused` | none | none | ignored: unchanged |
| `focused` | `FOCUS_OUT{leaving: true}` | none | `idle` | none (the focused key is kept); `lostFocus` = `focusedKey` when `relatedTarget` is null | `project`; a `scope.task` that clears `lostFocus` if no reconcile did | accepted |
| `focused` | `FOCUS_OUT{leaving: false}` | none | `focused` | none | none | ignored: focus stayed inside |
| `idle` | `FOCUS_OUT` | any | `idle` | none | none | ignored: not focused |
| `idle`, `focused` | `HOVER{key, pointerType}` | `shouldFocusOnHover`, pointer is mouse or pen, modality is not `keyboard`, key not `inert` | `focused` | `focusedKey` = key | `project`, `focusDom` | accepted |
| `idle`, `focused` | `HOVER` | any other | same | none | none | ignored: not eligible |
| `focused` | `NAVIGATE{move, mods}` | a target key exists (6.4.1; wrap per option) | `focused` | `focusedKey` = target; selection result by 6.2 (extend with Shift in `multiple`; replace in `replace` mode unless the non-contiguous modifier; Home and End rules of 6.4) | `project`, `focusDom`, `request` if the selection result changed | accepted; the adapter prevents the key |
| `focused` | `NAVIGATE` | no target (end of list without wrap, nothing navigable) | `focused` | none | none | ignored: no target (key not prevented) |
| `idle` | `NAVIGATE`, `TYPE`, `SELECT_ALL`, `ESCAPE` | roving mode | `idle` | none | none | ignored: not focused |
| `focused` | `TYPE{char}` | a match exists | `focused` | `focusedKey` = match | `search`, `project`, `focusDom` | accepted |
| `focused` | `TYPE{char}` | no match | `focused` | none | `search` clears the buffer | ignored: no match |
| `focused` | `SELECT_ALL` | `multiple`, not already every selectable key selected | `focused` | none (a request is made) | `request` (`'all'`, reason `select-all`) | accepted |
| `focused` | `SELECT_ALL` | `multiple`, already all selected | `focused` | none | none | accepted (handled, no request) |
| `focused` | `SELECT_ALL` | not `multiple` | `focused` | none | none | ignored: not multiple (key not prevented) |
| `focused` | `ESCAPE` | `clearSelection`, `!disallowEmptySelection`, selection non-empty | `focused` | none | `request` (empty set, reason `escape`) | accepted |
| `focused` | `ESCAPE` | any other | `focused` | none | none | ignored (key not prevented) |
| `idle`, `focused` | `SELECT{key, gesture, ...}` | key not `selectable` or mode `none` or an `override` link | same | none | none | ignored: not selectable |
| `idle`, `focused` | `SELECT{...}` | result equals `selection` | same | none | none | ignored: unchanged |
| `idle`, `focused` | `SELECT{...}` | result differs, uncontrolled | same | `serial` + 1; outstanding = `{serial, result}` | `request` | accepted |
| `idle`, `focused` | `SELECT{...}` | result differs, controlled | same | `serial` + 1; `pending` = `{serial, result, anchors}` (replaces an earlier one) | `request` | accepted |
| `idle`, `focused` | `SELECT{long: true}` | any | same | `behavior` = `toggle` after the row above (even if refused) | as above, `notify` G `POLICY` | accepted |
| `idle`, `focused` | `REQUEST_DONE{serial, cancelled: false}` | uncontrolled, serial is the outstanding one | same | `selection`, anchors committed; replace-to-toggle reset | `project`, `change`, `notify` G, M, D | accepted |
| `idle`, `focused` | `REQUEST_DONE{serial, cancelled: true}` | uncontrolled, serial current | same | outstanding cleared | none | rejected: the host cancelled the request |
| `idle`, `focused` | `REQUEST_DONE{serial}` | controlled, serial equals `pending.serial` | same | none | none | ignored: waiting for the host |
| `idle`, `focused` | `REQUEST_DONE{serial}` | serial is not current (an `UPDATE` or a newer request intervened) | same | none | none | ignored: stale request |
| `idle`, `focused` | `ACTION{key, ...}` | key not `inert`, item present | same | none | `action` (emit once, then open a link item) | accepted |
| `idle`, `focused` | `ACTION` | key `inert` or absent | same | none | none | rejected: not actionable |
| `idle`, `focused` | `FOCUS_KEY{key, origin}` | present, rendered, not `inert` | `focused` when the origin is a press, hover or command | `focusedKey` = key | `project`, `focusDom` (not for origin `dom`) | accepted |
| `idle`, `focused` | `FOCUS_KEY{key}` | otherwise | same | none | none | rejected: not focusable |
| `idle`, `focused` | `HIGHLIGHT{target}` | virtual mode, a target exists | `focused` | `focusedKey` = target | `project` (`aria-activedescendant`, `highlighted`), `scroll` | accepted |
| `idle`, `focused` | `HIGHLIGHT` | roving mode or no target | same | none | none | rejected / ignored (reason stated) |
| `idle`, `focused` | `ACTIVATE` | virtual mode, a highlighted key | same | none | `ACTION` if `hasAction`, else `SELECT` (reason `keyboard`) | accepted |
| `idle`, `focused` | `FEEDBACK{select}` | selection unchanged since the drop | same | as a `SELECT` of those keys with reason `drop` | `request` | accepted |
| `idle`, `focused` | `FEEDBACK{focus: key}` | key present, focus unchanged since the drop | `focused` | `focusedKey` = key | `project`, `focusDom` | accepted |
| `idle`, `focused` | `DESTROY` | none | `destroyed` | cleared | stop owners G, M, D (their registrations and handles), `life.destroy()` (restores owned writes) | accepted |
| `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed (a late callback is counted by the stopped owner) |

**Effect ordering for a selection change.** `SELECT` is committed (serial, pending) before its `request` effect runs; the effect dispatches the host event; after it returns it sends `REQUEST_DONE`. A host that updates synchronously inside the listener causes an `UPDATE` that is queued behind the running step and runs before `REQUEST_DONE`; the stale `REQUEST_DONE` is then recognised by its serial. Commit order inside `REQUEST_DONE` or an accepting `UPDATE`: write the state, `project`, then `change` (`ui-value-change`), then notify G, M, D. A host handler that calls `update()`, `refresh()` or `destroy()` from inside any event enqueues behind the running step and never observes a half-committed state.

**Native observations, not duplicated.** Focus is read from the DOM (`focusin`, `focusout`, `document.activeElement` inside `scan`); L does not hold a second focus flag that can disagree: `focused` is the observation. Scroll position, rectangles, link activation and drag state are read from the platform when needed and never cached across events.

### 8.2 Machine G (gesture: press, long press, double click)

Context: `key`, `pointerType`, `hadPrimary`, `longEnabled`, `acted` (an action or selection was already produced by this gesture), `gen` (timer generation), `last` (summary of the previous finished press, kept until the next `START`).

Events: `START{key, pointerType, keyName, mods, policy, event}`, `UP{key, pointerType, mods, policy, event}`, `PRESS{key, pointerType, keyName, mods, policy, event}` (the activation: click, or keyboard release), `END{key}`, `DBLCLICK{key, policy, event}`, `LONG{gen}`, `CANCEL{reason}`, `POLICY`, `DESTROY`. `policy` is the pure item policy (6.1) computed from L's committed context by the event adapter (no DOM read inside the guard).

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `idle` | `START` | key pressable | `pressing` | key, pointerType, `hadPrimary`, `longEnabled`, `acted` = false | `project` pressed on the item; intents of the 6.3 `start` rows (`SELECT`, `FOCUS_KEY` in virtual mode); `armLong` when touch and `longEnabled`; `cancelSelectStart` listener for pointer presses | accepted |
| `idle` | `START` | not pressable | `idle` | none | none | rejected: not pressable |
| `pressing`, `long` | `START` | any (another pointer or key) | same | none | none | ignored: a press is in progress |
| `pressing` | `UP{key}` | press-up mode with different origin, kind mouse, `!hasPrimaryAction`, `allowsSelection` | `pressing` | `acted` | intent `SELECT` for the key under the pointer | accepted |
| `pressing` | `UP` | otherwise | `pressing` | none | none | ignored: no intent for this phase |
| `pressing` | `LONG{gen}` | `gen` equals context `gen` | `long` | `acted` = true | `SELECT{long: true, pointerType: 'touch'}`, `oneShotClickPrevent`, `oneShotContextmenuPrevent` | accepted |
| `pressing`, `long`, `idle` | `LONG{gen}` | `gen` stale | same | none | none | ignored: stale timer (late callback counted) |
| `pressing` | `END{key}` | none | `idle` | `last` = summary; `gen` + 1 | `cancelLong`, clear pressed projection, release `selectstart` listener | accepted |
| `long` | `END{key}` | none | `idle` | `last` = summary with `long` | clear pressed, release listeners | accepted |
| `idle` | `PRESS{...}` | `last` matches the key and kind, and not `long` | `idle` | `last.acted` | intent of the 6.3 `press` rows | accepted |
| `idle` | `PRESS{...}` | `last` is `long`, or `last.acted` for an action already produced | `idle` | none | `preventDefault` the click | ignored: consumed by the long press or a duplicate |
| `idle` | `PRESS{...}` | no `last` for the key (assistive-technology click, or a keyboard `press` with no phases) | `idle` | none | intent computed from the current policy with `hadPrimary` = `hasPrimaryAction` | accepted |
| `pressing` | `PRESS{...}` | keyboard `up` or a click before `END` (a link's Enter click arrives on key down) | `pressing` | `acted` | intent of the 6.3 `press` rows | accepted |
| `idle`, `pressing` | `DBLCLICK{key}` | modality of the last press is mouse and `hasSecondaryAction` | same | none | intent `ACTION{reason: 'double-click'}`, stop the event | accepted |
| `idle`, `pressing` | `DBLCLICK{key}` | otherwise | same | none | none | ignored: not a secondary action |
| `pressing`, `long` | `CANCEL{reason}` | `pointercancel`, pointer left in a mode that needs it, blur, native `dragstart`, item became `inert` or removed | `idle` | `last` = null | `cancelLong`, clear pressed, release listeners | accepted |
| any | `POLICY` | none | same | none | re-evaluate `pressable` for every item: attach a press handle to newly pressable items, destroy handles of items that are not; end an in-flight press whose item became not pressable | accepted |
| any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | `cancelLong`, destroy every press handle, release listeners | accepted |
| `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

Press handles are children of the attachment scope; destroying an item's child scope destroys its handle (`attachPress` ends its press with `end`/`change` phases which G receives as `END` or `CANCEL`). G does not own the press machine; it consumes its phases through `onPhase` and `onActivate`.

### 8.3 Machine M (load-more sentinel)

Context: `loading`, `scrollOffset`, `epoch` (observer generation), `visible` (last reported intersection), `element` (the sentinel).

Events: `PART{element | null}`, `OPTIONS{loading, scrollOffset}`, `KEYS{changed}`, `INTERSECT{visible, epoch}`, `DESTROY`.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `off` | `PART{element}` | element present | `armed` | `element`, `epoch` + 1, `visible` = false | `observe(epoch)`, `project` (activity and role) | accepted |
| `off` | any other | none | `off` | none | none | ignored: no sentinel |
| `armed`, `requested` | `PART{element}` | a different element | `armed` | `element`, `epoch` + 1 | `unobserve`, `observe`, `project` (an open cycle ends) | accepted |
| `armed`, `requested` | `PART{null}` | none | `off` | `element` = null | `unobserve`, `project` | accepted |
| `armed` | `INTERSECT{visible: true, epoch}` | epoch current, `!loading` | `requested` | `visible` = true | `emit ui-load-more {reason: 'sentinel'}` | accepted |
| `armed` | `INTERSECT{visible: true, epoch}` | epoch current, `loading` | `armed` | `visible` = true | none | ignored: the host load is in flight |
| `armed` | `INTERSECT{visible: false, epoch}` | epoch current | `armed` | `visible` = false | none | accepted |
| `requested` | `INTERSECT{visible: true, epoch}` | epoch current | `requested` | `visible` = true | none | ignored: a cycle is open |
| `requested` | `INTERSECT{visible: false, epoch}` | epoch current, `!loading` | `armed` | `visible` = false | none | accepted (the user scrolled away; the cycle ends) |
| `requested` | `INTERSECT{visible: false, epoch}` | epoch current, `loading` | `requested` | `visible` = false | none | ignored: the host load is in flight |
| any but `destroyed` | `INTERSECT{epoch}` | epoch stale (an observer that was already replaced) | same | none | none | ignored: stale report (late callback counted) |
| `armed`, `requested` | `OPTIONS{loading: false}` after `true` | none | `armed` | `loading` = false | `project`; no rebuild (a persistently visible sentinel does not re-request) | accepted (the cycle ends) |
| `armed`, `requested` | `OPTIONS{loading: true}` after `false` | none | same | `loading` = true | `project`, `announce loadingMore` | accepted |
| `armed`, `requested` | `OPTIONS{scrollOffset}` | value changed | same | `epoch` + 1 | `unobserve`, `observe` | accepted |
| `armed` | `KEYS{changed: true}` | none | `armed` | `epoch` + 1 | `unobserve`, `observe` (a fresh initial report may emit again) | accepted |
| `requested` | `KEYS{changed: true}` | none | `armed` | `epoch` + 1 | `unobserve`, `observe` | accepted (items arrived: the cycle ends) |
| `armed`, `requested` | `KEYS{changed: false}`, `OPTIONS` unchanged | none | same | none | none | ignored: nothing changed |
| any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | `unobserve` | accepted |
| `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

The observer callback sends `INTERSECT` carrying the epoch it was created for; a callback from a disconnected observer, from a destroyed attachment or from a replaced element therefore cannot start a cycle.

### 8.4 Machine D (drop adapter)

Context: `config` (the normalised `dragAndDrop`), `sources` (item key to registration), `target` (registration or null), `settle` (`{keys, selection, focusedKey, dropTarget, gen}` or null), `gen`.

Events: `CONFIG{dnd, collection, policy}`, `COLLECTION{keys, selection, focusedKey}`, `DROP_DELIVERED{request, route}`, `TIMER{gen}`, `DESTROY`.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `off` | `CONFIG` | draggable or droppable | `on` | config | register target, register a source per non-`inert` item | accepted |
| `off` | `CONFIG` | neither | `off` | config | none | ignored: no drag and drop configured |
| `on`, `settling` | `CONFIG` | still draggable or droppable | same | config | reconcile: create sources for new pressable items, destroy sources of removed or `inert` ones, `update` the target spec, refresh source messages (selected-count wording) | accepted |
| `on`, `settling` | `CONFIG` | neither | `off` | cleared | destroy every registration (the shared module ends an active session as its contract says) | accepted |
| `on` | `DROP_DELIVERED{request, route}` | verdict accepted | `settling` | `settle` recorded, `gen` + 1 | start a 50 ms timer | accepted |
| `on` | `DROP_DELIVERED` | verdict refused | `on` | none | none | ignored: refused drops give no feedback |
| `settling` | `DROP_DELIVERED` | accepted | `settling` | `settle` replaced, `gen` + 1 | restart the timer (the latest drop wins) | accepted |
| `settling` | `COLLECTION{...}` | the key list differs from `settle.keys` | `on` | `settle` cleared | `feedback` (P-10) | accepted |
| `settling` | `TIMER{gen}` | `gen` current | `on` | `settle` cleared | `feedback` | accepted |
| `settling` | `TIMER{gen}` | stale | `settling` | none | none | ignored: stale timer (late callback counted) |
| `on` | `TIMER`, `COLLECTION` | none | `on` | none | none | ignored: not settling |
| any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | destroy registrations, cancel the timer | accepted |
| `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

`feedback` evaluates the rules of 6.10 and sends L `FEEDBACK`. The drag session, target and clipboard machines belong to the shared module and are not restated; ListBox does not depend on their internal states, only on its callbacks and on `observeDragSession`.

### 8.5 Element adapter

`ListBoxElement extends UiElement<ListBoxOptions, ListBoxHandle>`:

- `family = 'listbox'`; `attributeOptions`: `selection-mode` (enum), `selection-behavior` (enum), `disabled-behavior` (enum), `layout` (enum), `orientation` (enum), `escape-key-behavior` (enum), `auto-focus` (enum `true`, `first`, `last`), `disallow-empty-selection`, `focus-wrap`, `focus-on-hover`, `select-on-press-up`, `actions`, `loading` (booleans), `scroll-offset` (number).
- `observedSubtreeAttributes`: `data-ui-text`, `data-ui-action`, `data-ui-disabled`, `aria-disabled`, `hidden`, `href` (3.2). The base already observes `id`, `disabled`, `data-ui-part`, `data-ui-key`.
- `partsComplete()`: `true` (there is no required part). `structure()`: `[]` (optional parts never reattach the controller; section 2.4).
- `attachController(options)`: `attachListBox(this, options)`; a `CollectionError` or `ListBoxStructureError` from attach is what the base reports.
- `eventOptions()`: callbacks that `emit` (3.4): `onSelectionChange` (returns `emit(...)`, so `preventDefault()` refuses), `onSelectionCommit`, `onAction` (on `detail.element`), `onLoadMore`, `onDragStart` (returns `emit(...)` of the cancelable `ui-drag-start` on `detail.element`), `onDragMove`, `onDragEnd`, `onDropEnter`, `onDropMove`, `onDropExit`, `onDropActivate`, `onDrop` (returns `emit(...)`).
- `preserve(handle, options)`: uncontrolled only: `{ defaultSelectedKeys: committed selection }` (so the committed selection survives disconnect and reconnect); nothing for controlled. Focus, anchors, runtime behaviour, the loader cycle and any drag are not preserved.
- Commands proxy to the handle: `focusKey`, `highlight`, `activateHighlighted`; readouts `focusedKey`, `selectedKeys`, `selectionBehavior`, `isEmpty`.
- Registered once with `register('ui-listbox', ListBoxElement)`. The module imports nothing that touches React, Redux or CSS.

### 8.6 Initialisation, update, disconnect and stale work

`attachListBox(root, options)`: validate options (throw `TypeError`); `lifetime(root, 'listbox')`; scan the DOM (throws `CollectionError` or `ListBoxStructureError` after destroying the lifetime); subscribe to modality; create the announcer from `status`; create owners G, M, D then L; register the root listeners (`focusin`, `focusout`, `keydown`, `keydown` capture for typeahead Space, `mousedown`, `selectstart`, `dragstart`, `scroll` to remember the scroll position) as counted listeners, and per-item listeners (press handle, `dblclick`, link `click` capture, and `pointerenter` only while `shouldFocusOnHover`) in each item's child scope; send L the initial `UPDATE` (autofocus after the first non-empty scan). Everything is acquired through the lifetime or a child scope.

Disconnect destroys the attachment (the base sends `DESTROY` through `release`): L stops G, M and D, destroys every press handle, source and target registration, the observer and the modality subscription, and the lifetime restores its writes. Reconnect creates a new attachment with a new serial space, new owners, no pending request, no open load cycle, no drag, and the preserved uncontrolled selection. A completion, timer, frame, observer report or event that arrives for a destroyed attachment reaches a stopped owner or an `ignored` row and is counted as a late callback; it cannot change a replacement attachment on the same element or with the same ids or keys.

## 9. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root (element) | `data-ui-ready="true\|false"` | Attachment readiness | element lifecycle | none |
| Root | `data-ui-state="empty"` | No options (SD-6) | L `collection.empty` | the `empty` part is shown |
| Root | `data-ui-orientation="vertical\|horizontal"` | The orientation option | options | `aria-orientation` |
| Root | `data-ui-layout="stack\|grid"` | The layout option | options | none (new extension, ISSUE LB-05) |
| Root | `data-ui-drop-target="root"` | The root is the current drop target | shared module | none |
| Item | `data-ui-state` tokens `selected`, `disabled`, `pressed`, `highlighted` | selected: `isSelected`; disabled: `inert`; pressed: an active press on that item; highlighted: the virtual-focus key | L, G | `aria-selected`, `aria-disabled`; `:focus` for roving focus |
| Item | `data-ui-unavailable="true"` | Disabled only for selection (`disabledBehavior: 'selection'`) and not selectable | policy | none |
| Item | `data-ui-focus-visible="true"` | Virtual-focus highlight while the modality is keyboard or virtual | modality service | none |
| Item | `data-ui-dragging="true"` | The item is part of an active drag | shared module | none |
| Item | `data-ui-drop-target="on\|before\|after"` | The current drop position on that item | shared module | none |
| `load-more` part | `data-ui-activity="idle\|loading"` | `loading` while the `loading` option is true | M | `role="option"` while loading |

Not projected, by decision: hover (`:hover`), focus (`:focus`, `:focus-within`, `:focus-visible`), the runtime selection behaviour (ISSUE LB-05 asks whether to add `data-ui-selection-behavior`), `data-ui-result` anywhere (ListBox cannot observe the success or failure of the host's load, SD-14), the source's `data-hovered`, `data-focused`, `data-focus-visible`, `data-selection-mode`, `data-layout`, `data-orientation`, `data-empty` (these were never Keel CSS hooks: ListBox is new). The common token `highlighted` and the extensions `data-ui-orientation`, `data-ui-focus-visible`, `data-ui-unavailable`, `data-ui-dragging`, `data-ui-drop-target` already exist; only `data-ui-layout` is new.

## 10. Resource ownership and cleanup

| Resource | Owner | Ends on |
| --- | --- | --- |
| Root listeners (`focusin`, `focusout`, `keydown`, `keydown` capture, `mousedown`, `selectstart`, `dragstart`, `scroll`) | lifetime | destroy |
| Per-item `pointerenter` (hover focus) | the item's child scope, only while `shouldFocusOnHover` | item removed, option off, destroy |
| Per-item press handles (shared `attachPress`: six listeners and one press machine each) | the item's child scope | item removed or not pressable, destroy |
| `dblclick`, link `click` capture listener per link item | the item's child scope | item removed, destroy |
| Modality subscription (one `observeModality` use, one document service while any subscriber exists) | lifetime | destroy |
| Typeahead buffer timer (1000 ms) | the attachment scope | reset, destroy |
| Long-press timer (500 ms) and one-shot `click`, `contextmenu` listeners | G child scope | press end, fire, cancel, destroy |
| IntersectionObserver | M child scope | rebuilt on keys, offset or part change; destroy |
| Drag source registrations (one per draggable item), drop target registration | the item's or the attachment's child scope | item removed or `inert`, config off, destroy; the shared module releases its document service when the last registration ends |
| Settle timer (50 ms) | D child scope | fires, superseded, destroy |
| `ui-*` announcer | status part | destroy (text cleared) |
| `aria-activedescendant` write | lifetime | destroy |

A leak is a failure of `expectReleased` (every count zero after the fixture is cleared) and of the explicit black-box regressions in section 11 (LISTBOX-015), which prove that after removal: typeahead timers do not fire, document keys and pointer events are not suppressed, the load-more observer reports nothing, no `ui-drop` or `ui-action` reaches a removed instance, and a replacement listbox with the same ids and keys receives nothing from the old one.

## 11. Acceptance matrix

### 11.1 Spec conventions

One file, `tests/browser/listbox.spec.js`, plain JavaScript, using `componentFile` with `entry: '/build/elements/listbox.js'`, `tags: ['ui-listbox']`, `controlledClock: true` (typeahead, long press, settle and hold timers), `styleOwnership: []` and `verifyReleased: expectReleased`. Test port 43225, output `test-results/listbox`. Direct-attachment cases import `/build/behaviours/listbox.js` and may call `destroy()`; they are separate from the element cases that rely on disconnection. Drag cases import `/build/testing/dnd.js` (the integrated test-support entry of the shared module). Cases are named tests whose titles start with the requirement ID. `x3` style multipliers are generated cases with distinct titles.

**Fixtures** (strings built in the spec; none is shipped, and none touches private state). All contain only content and attributes: no `style`, no `<style>`, no scripts.

| Name | Content |
| --- | --- |
| `F-basic` | `<ui-listbox aria-label="Animals">` with five items `cat`, `dog`, `bird`, `fish`, `owl` (text `Cat`, `Dog`, `Bird`, `Fish`, `Owl`) |
| `F-sections` | two sections `mammals` (cat, dog) and `birds` (owl, hawk), each with a `header`, plus a zero-item section `fish-section` |
| `F-rich` | items whose content is rich (an icon `span`, a `label` and a `description` part) with and without `data-ui-text` |
| `F-links` | items as `<a data-ui-part="item" href="#cat">`, hash targets only |
| `F-actions` | items with `data-ui-action` |
| `F-grid` | `ui-listbox` inside `<table><tr><td width="N">` with twelve `<samp>` items (two characters each, separated by whitespace), so items wrap into rows of equal-width cells. The case first asserts the layout guard: at least three distinct `x` and at least two distinct `y` among item rectangles. `N` is chosen at run time from the measured width of one item so the guard holds in every engine |
| `F-inline` | direct-attachment root `<div>` with inline-block `<span>` items, so the root has clickable area of its own (used for the root `mousedown` guard) and a horizontal flow for `orientation="horizontal"` |
| `F-loader` | `F-basic` plus a `load-more` part and a `status` part; the case grows the list in the page until the sentinel is below the fold by the amount it needs (the case asserts the geometry first) |
| `F-dnd` | `F-basic` or `F-sections` plus a `status` part and an external `ui-test-drag-source` |
| `F-nested` | `F-basic` containing, inside one item's sibling position, a spec-defined `ui-test-nested` element with its own `[data-ui-part="item"]` markup |

**Page-side helpers.** An event log: the `initialise` hook adds listeners for every `ui-*` event of 3.4 on the element while it is detached and pushes `{type, detail, defaultPrevented, targetKey}` to `element.__log`. Host patterns: `accept`, `refuse`, `delayed` and `sync` hosts written in the page. A platform probe `apple = /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform)` chooses the control modifier (`Meta` on Apple, `Control` elsewhere) and the non-contiguous modifier (`Alt` on Apple, `Control` elsewhere). Playwright's `ControlOrMeta` is used only where it matches the controller's rule.

**Spec-defined elements** (registered once per file attempt, the reserved test tag rule of the browser contract): `ui-test-upgrade` (a subclass of the production class, defined after properties were set, for LISTBOX-014), `ui-test-nested` (a plain `ui-*` element, an instance boundary), `ui-test-subset` (a host-mounted subset renderer implementing `source`, for 112) and `ui-test-drag-source` (an external drag source built with `attachDragSource`, as in the drop-zone spec).

**Input.** `real` input is Playwright `keyboard`, `mouse`, `touchscreen`. A spike at the start of implementation reports per engine whether `touchscreen.tap` and native mouse drags run (the drop-zone spike DZ-20 is the model; Firefox is known to deliver no trusted drag events, D-036). An engine that cannot run a `real` row runs its labelled twin and the report says so.

**Detached baseline and sequencing.** Every case ends through the harness cleanup (`innerHTML = ''`, microtasks, `expectReleased`). LISTBOX-017 re-runs a fixed list of scenarios twice and in a reversed order.

Browser projects: `all` means Chromium, Firefox and WebKit, one first-run pass each, zero retries.

### 11.2 Matrix

Column `n` is the number of generated cases the row stands for. `Projects / evidence` lists the engines and the evidence label (1.2).

**LISTBOX-001 Selection modes and policies**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-001 | `selectionMode: none` | none | `F-basic`, no `selection-mode`; click, Space, Enter, Ctrl or Cmd+A | no `aria-selected` on any item, no `aria-multiselectable`, no request, no `selected` token | all, real | LISTBOX-001 mode none has no selection state and ignores selection input | 1 |
| LISTBOX-001 | single, toggle | one selected, deselect | `selection-mode="single"`; click cat, click cat | requests `["cat"]` then `[]`; `aria-selected` follows; one change each | all, real | LISTBOX-001 single toggle selects and deselects | 1 |
| LISTBOX-001 | single, `disallowEmptySelection` | refused deselect | single, `disallow-empty-selection`, cat selected; click cat | no request; cat stays selected | all, real | LISTBOX-001 single with disallowEmptySelection keeps the last key | 1 |
| LISTBOX-001 | single replaces | other item | cat selected; click dog | request `["dog"]` | all, real | LISTBOX-001 single selecting another item replaces | 1 |
| LISTBOX-001 | multiple, toggle | add, add, remove, order | click dog, cat, bird, then dog | requests `["dog"]`, `["cat","dog"]`, `["bird","cat","dog"]` in collection order, then `["bird","cat"]`; `aria-multiselectable="true"` | all, real | LISTBOX-001 multiple toggle reports keys in collection order | 1 |
| LISTBOX-001 | multiple + `disallowEmptySelection` | last key refused | one selected; click it; others fine | refused (no request) only for the last key | all, real | LISTBOX-001 multiple with disallowEmptySelection refuses the last removal | 1 |
| LISTBOX-001 | multiple, `replace` | click replaces; control modifier toggles | `selection-behavior="replace"`; click cat, click dog; click bird with the control modifier | `["cat"]`, `["dog"]`, `["bird","dog"]` | all, real | LISTBOX-001 multiple replace mode (plain and control-modifier clicks) | 2 |
| LISTBOX-001 | `'all'` default | every enabled item selected | `defaultSelectedKeys` `'all'`, owl disabled; read DOM | enabled items `aria-selected="true"`, owl `"false"`; readout `selectedKeys === 'all'` | all, real | LISTBOX-001 selected all marks every enabled item | 1 |
| LISTBOX-001 | `'all'` then toggle one | policy collapses to keys | from `'all'` click dog (toggle) | request is the enabled keys except `dog`, collection order; dog unselected | all, real | LISTBOX-001 toggling one item out of all gives explicit keys | 1 |
| LISTBOX-001 | `'all'` controlled | `selectedKeys: 'all'` | controlled host, refuse a click | stays all-selected | all, real | LISTBOX-001 controlled all | 1 |
| LISTBOX-001 | boundaries: empty, one, several, absent keys | none | `defaultSelectedKeys` `[]`, `["dog"]`, `["dog","fish","zzz"]`; then click cat in multiple | request keeps `zzz` after the present keys | all, real | LISTBOX-001 default selections of zero, one, several and absent keys | 3 |
| LISTBOX-001 | single with two supplied keys | source parity | single, `defaultSelectedKeys` `["cat","dog"]`; read, then click bird | both `aria-selected="true"`; after the click only bird (request `["bird"]`) | all, real | LISTBOX-001 single mode keeps supplied keys until the next gesture | 1 |
| LISTBOX-001 | mode update | multiple to none and back | `update({selectionMode:'none'})` then multiple again | `aria-selected` and `aria-multiselectable` removed and restored; committed selection kept | all, real | LISTBOX-001 changing selectionMode keeps the committed selection | 1 |
| LISTBOX-001 | numeric keys | `1` and `'1'` are one key | `selectedKeys: [1]`, items keyed `"1"`, `"2"`; duplicate `[1,"1"]` | item 1 selected; a duplicate collapses; an object value throws `TypeError` | all, unit | LISTBOX-001 numeric keys are strings | 1 |

**LISTBOX-002 Controlled acceptance and refusal; focus independent of selection**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-002 | controlled refusal | host ignores the request | controlled `selectedKeys: []`; click dog; click dog again | one request per click; DOM unchanged; no change event; dog is focused | all, real | LISTBOX-002 controlled refusal leaves selection and still moves focus | 1 |
| LISTBOX-002 | controlled acceptance, delayed | host assigns later | click dog; later `options = {..., selectedKeys: ["dog"]}` | commit once; one `ui-value-change` with the same value and reason | all, real | LISTBOX-002 controlled acceptance after a delay | 1 |
| LISTBOX-002 | controlled acceptance, synchronous | host assigns inside the listener | as above inside `ui-value-request` | one commit, one change, no second request | all, real | LISTBOX-002 controlled acceptance inside the listener | 1 |
| LISTBOX-002 | unchanged assignment | same keys again | assign equal `selectedKeys` | no request, no change event | all, real | LISTBOX-002 an unchanged controlled assignment does nothing | 1 |
| LISTBOX-002 | acceptance with a different value | host changes its mind | request `["dog"]`, host assigns `["cat"]` | commit `["cat"]`, no change event; a following Shift+click extends from the new anchor | all, real | LISTBOX-002 a different accepted value commits silently and resets the anchor | 1 |
| LISTBOX-002 | obsolete pending | newer request replaces older | two clicks, host accepts the first value late | silent commit of that value, no change event, no stale effect | all, real | LISTBOX-002 an obsolete pending request is not confused with the newer one | 1 |
| LISTBOX-002 | uncontrolled veto | `preventDefault` | uncontrolled; cancel the request | no commit, no change; focus still moves to the clicked item | all, real | LISTBOX-002 cancelling an uncontrolled request vetoes the commit | 1 |
| LISTBOX-002 | uncontrolled commit | request then change order | not cancelled | request then change, one each, identical values | all, real | LISTBOX-002 uncontrolled commit follows its request | 1 |
| LISTBOX-002 | direct attachment verdict | `onSelectionChange` return value | returns `false`, `true`, nothing | `false` refuses; the others accept | all, real | LISTBOX-002 direct attachment callback refuses by returning false | 1 |
| LISTBOX-002 | control mode fixed | controlled to uncontrolled and back | `update` without then with `selectedKeys` | `TypeError`, state unchanged | all, unit | LISTBOX-002 control mode cannot change during an attachment | 2 |
| LISTBOX-002 | focus independent | keys while a request is pending or refused | refused request, then ArrowDown, ArrowUp | focus moves; selection and request count unchanged (toggle mode, no select-on-focus) | all, real | LISTBOX-002 focus moves independently of a refused selection | 1 |
| LISTBOX-002 | reentrancy | host changes other options in the listener | inside `ui-value-request` assign `disabledKeys` too | one commit, coherent projections, no duplicate request | all, real | LISTBOX-002 a host update inside the request handler is applied once | 1 |
| LISTBOX-002 | reconnect | detach and reattach | uncontrolled with a committed selection; move the element; controlled with a pending request | uncontrolled selection preserved, focus and pending cleared; controlled selection from options | all, real | LISTBOX-002 reconnect preserves uncontrolled selection only | 2 |

**LISTBOX-003 Navigation reaches only eligible options**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-003 | stack vertical, stop | no wrap | focus cat; ArrowDown to the end; ArrowDown again; Home; End; ArrowUp at start | focus follows; at the ends the key is not prevented (`defaultPrevented` false) and focus stays | all, real | LISTBOX-003 vertical stack moves and stops at the ends | 1 |
| LISTBOX-003 | wrap | `focus-wrap` | past the end and before the start | wraps to first and last | all, real | LISTBOX-003 focus wrap in a vertical stack | 1 |
| LISTBOX-003 | disabled `all` skipped | owl disabled, middle item disabled | arrows | skipped; Home and End skip disabled ends | all, real | LISTBOX-003 disabled items are skipped under disabledBehavior all | 1 |
| LISTBOX-003 | disabled `selection` focusable | `disabled-behavior="selection"` | arrows | disabled item is reached | all, real | LISTBOX-003 disabled items stay navigable under disabledBehavior selection | 1 |
| LISTBOX-003 | sections | across a boundary | `F-sections`; ArrowDown from cat through dog to owl, past the zero-item section | headers and sections never focus; order is document order | all, real | LISTBOX-003 navigation crosses section boundaries | 1 |
| LISTBOX-003 | hidden items | `hidden` item and `hidden` section ancestor | arrows | skipped; removal of `hidden` makes it navigable at once | all, real | LISTBOX-003 hidden options are not navigable | 1 |
| LISTBOX-003 | horizontal stack | all four arrows | `orientation="horizontal"` on `F-inline` | Right and Down next; Left and Up previous | all, real | LISTBOX-003 horizontal stack arrow mapping | 1 |
| LISTBOX-003 | RTL horizontal | `dir="rtl"` | ArrowRight, ArrowLeft | Right is previous, Left is next; Home is still first in order | all, real | LISTBOX-003 RTL horizontal stack reverses left and right | 1 |
| LISTBOX-003 | runtime `dir` change | set `dir` on a live listbox | same keys | the new direction applies without refresh | all, real | LISTBOX-003 a runtime direction change applies to the next key | 1 |
| LISTBOX-003 | vertical stack ignores horizontal keys | Left and Right | keys | not handled and not prevented | all, real | LISTBOX-003 vertical stack ignores left and right | 1 |
| LISTBOX-003 | grid vertical | 2D moves | `F-grid`, `layout="grid"`; ArrowDown, ArrowUp, ArrowRight, ArrowLeft | Down reaches the item with the same measured `x` in the next row; Right is the next in order; expectations derived from measured rectangles | all, geometry, real | LISTBOX-003 vertical grid navigates by measured rows and columns | 1 |
| LISTBOX-003 | grid vertical wrap and edges | last column, last row | arrows at the edges, with and without wrap | stops or wraps as the source | all, geometry, real | LISTBOX-003 grid edges and wrap | 2 |
| LISTBOX-003 | grid RTL | `dir="rtl"` | ArrowRight, ArrowLeft in the grid | reversed along the row | all, geometry, real | LISTBOX-003 grid RTL reverses the row direction | 1 |
| LISTBOX-003 | grid horizontal | `orientation="horizontal"` grid | Down, Right | Down next in order; Right the next with the same measured `y` | all, geometry, real | LISTBOX-003 horizontal grid navigation | 1 |
| LISTBOX-003 | PageUp, PageDown | non-scrollable | arrows then PageDown, PageUp | PageDown focuses the last navigable key, PageUp the first. The scrolled-container paging is the named gap G-2 | all, real | LISTBOX-003 page keys in a non-scrollable list jump to the ends | 1 |
| LISTBOX-003 | no focus yet | first key and Shift+Home | root focused with no key; ArrowDown; Shift+Home with no focused key | ArrowDown focuses the first key; Shift+Home not handled | all, real | LISTBOX-003 first move and Shift+Home with no focus | 1 |
| LISTBOX-003 | empty and no navigable items | zero items; all disabled | arrows | nothing prevented, no focus change | all, real | LISTBOX-003 an empty or fully disabled list ignores navigation keys | 2 |
| LISTBOX-003 | non-options never focus | header, empty part, load-more | click on them, arrows | never the focused key | all, real | LISTBOX-003 headers, the empty part and the loader are never focus targets | 1 |
| LISTBOX-003 | toggle mode never selects | navigation | arrows, Home, End | no request | all, real | LISTBOX-003 navigation does not select in toggle mode | 1 |
| LISTBOX-003 | replace mode selects on move | select-on-focus | `selection-behavior="replace"`, single and multiple; arrows | each move requests `replace(newKey)` reason `keyboard`; non-contiguous modifier moves without selecting | all, real | LISTBOX-003 replace mode selects on focus move, the modifier suppresses it | 2 |
| LISTBOX-003 | link override target | arrive on a link item in toggle mode | arrows onto a link | focused, not selected | all, real | LISTBOX-003 navigating onto a link item does not select it | 1 |
| LISTBOX-003 | one tab stop | invariant | after each navigation count `tabindex="0"` | exactly one; Tab leaves and Shift+Tab returns to the focused item | all, real | LISTBOX-003 the listbox is a single tab stop that follows focus | 1 |

**LISTBOX-004 Typeahead**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-004 | prefix | one letter, several letters | `F-basic`; type `b`, `bi`; `f` | focus to bird; stays; fish | all, real | LISTBOX-004 typing a prefix focuses the matching option | 1 |
| LISTBOX-004 | repeated character | cycling and wrap | items Apple, Apricot, Avocado, Cherry; `a` ×4 | Apple, Apricot, Avocado, Apple | all, real | LISTBOX-004 repeating one character cycles and wraps | 1 |
| LISTBOX-004 | rich content | `data-ui-text` overrides content | `F-rich`; type the `data-ui-text`; type the icon's text | match by `data-ui-text`; text of a `label` part is not preferred over it; icon text ignored | all, real | LISTBOX-004 rich option textValue drives typeahead | 2 |
| LISTBOX-004 | buffer timeout | 1000 ms | type `b`, advance 1000, type `i` | the second search is `i`, not `bi` | all, clock, real | LISTBOX-004 the search buffer resets after one second | 1 |
| LISTBOX-004 | Space | extends an active search; presses otherwise | type `ca`, Space (items "Cat Fish", "Cat Dog"), then idle Space | active search: Space appended and prevented; idle: press (selects in a selection mode) | all, real | LISTBOX-004 Space belongs to the search only while a search is active | 2 |
| LISTBOX-004 | no match | clears the buffer | type `zz`, then `c` | `c` searched alone; unmatched keys not prevented | all, real | LISTBOX-004 a miss clears the buffer and is not prevented | 1 |
| LISTBOX-004 | IME composition | three guard signals | keydown with `isComposing: true`; `keyCode: 229`; `key: 'Process'` | no focus change, not prevented | all, sim-ime | LISTBOX-004 composition keys are not typeahead | 3 |
| LISTBOX-004 | shortcuts | Ctrl, Meta, Alt + letter | `Control+b`, `Meta+b`, `Alt+b` | no typeahead; Ctrl or Cmd+A is select all (102) | all, real | LISTBOX-004 modified keys are not typeahead | 3 |
| LISTBOX-004 | case and accent | base sensitivity | items "Éclair", "Eagle"; type `e`, `E`, `é` | matches by base letter; fallback documented SD-15 | all, real | LISTBOX-004 typeahead ignores case and accents | 1 |
| LISTBOX-004 | locale (conditional on LB-03) | `lang` selects the collation | `lang="tr"`, items starting `ı` and `i` | the dotless and dotted letters are distinct as the locale says | all, real | LISTBOX-004 typeahead collation follows lang (only if LB-03 is accepted) | 1 |
| LISTBOX-004 | disabled | `all` and `selection` | typeahead onto a disabled item | skipped under `all`; matched under `selection` | all, real | LISTBOX-004 typeahead respects disabledBehavior | 2 |
| LISTBOX-004 | focus only | replace mode | typeahead in `replace` | focus moves, no request | all, real | LISTBOX-004 typeahead never selects | 1 |
| LISTBOX-004 | scope | events from a nested instance and an editable | key in the nested element and in an `input` inside the root's fixture | ignored by the outer listbox | all, real | LISTBOX-004 typeahead ignores nested and editable targets | 1 |

**LISTBOX-005 Press, cancellation, touch and select-on-press-up**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-005 | mouse selects on press | default mode | multiple toggle; `mouse.down` on dog, check, `mouse.up` | `aria-selected` is already true after the press and before the release; one request | all, real | LISTBOX-005 default mode selects on mouse press | 1 |
| LISTBOX-005 | release elsewhere | press then leave | down on dog, move out of the list, up | selection stays (it happened at press); `pressed` token cleared; no second request | all, real | LISTBOX-005 releasing outside does not undo a mouse press selection | 1 |
| LISTBOX-005 | press-up mode | select on release | `select-on-press-up`; down | no selection after down; after up one request | all, real | LISTBOX-005 select on press up waits for the release | 1 |
| LISTBOX-005 | press-up cancellation | leave before release | down on dog, move off the item and the list, up | no request | all, real | LISTBOX-005 leaving before release cancels a press-up selection | 1 |
| LISTBOX-005 | different origin | press-up with hover focus | `select-on-press-up focus-on-hover`; down on cat, move to bird, up | bird selected, cat not | all, real | LISTBOX-005 release over another item selects it when origins may differ | 1 |
| LISTBOX-005 | same origin required | press-up without hover focus | same without `focus-on-hover` | no request | all, real | LISTBOX-005 release over another item selects nothing without hover focus | 1 |
| LISTBOX-005 | touch tap | select on release | `touchscreen.tap` on dog | one request, reason `touch` (toggle) | chromium+webkit real, firefox sim-pointer | LISTBOX-005 a touch tap selects on release | 1 |
| LISTBOX-005 | touch scroll | pointercancel | pointerdown touch, pointercancel (browser takes the gesture) | no request, `pressed` token cleared | all, sim-pointer | LISTBOX-005 a cancelled touch press selects nothing | 1 |
| LISTBOX-005 | touch release outside | up elsewhere | touch down on dog, up outside | no request | all, sim-pointer | LISTBOX-005 a touch released outside the item selects nothing | 1 |
| LISTBOX-005 | keyboard on press | Space | focus dog; `keyboard.down(' ')` | selected before the key is released; repeat does not re-request | all, real | LISTBOX-005 Space selects on key down once | 1 |
| LISTBOX-005 | keyboard blur cancels | blur during a key press | down Space, blur by `focus()` elsewhere, up | the press ends; no extra request | all, real | LISTBOX-005 blur ends a keyboard press | 1 |
| LISTBOX-005 | non-primary buttons | right and middle | `mouse.click` button right, middle | no request | all, real | LISTBOX-005 non-primary buttons do nothing | 2 |
| LISTBOX-005 | child target | press on a nested span | click the icon span inside an item | selects that item | all, real | LISTBOX-005 pressing item content selects the item | 1 |
| LISTBOX-005 | inert item | disabled item | click | no request, `mousedown` default-prevented, focus not lost to `body` | all, real | LISTBOX-005 pressing an inert item does nothing and keeps focus | 1 |
| LISTBOX-005 | pressed token | lifecycle | down, check, up | `pressed` on that item only while pressed | all, real | LISTBOX-005 pressed token follows the press | 1 |
| LISTBOX-005 | one selection per gesture | click after press | mouse click | exactly one request though both pointer phases and click occur | all, real | LISTBOX-005 one gesture is one selection request | 1 |
| LISTBOX-005 | pointer focus | pointer press focuses the item | click dog | `document.activeElement` is dog and it holds the tab stop (WebKit: tabindex items focus on mousedown; recorded) | all, real | LISTBOX-005 a press focuses the item | 1 |
| LISTBOX-005 | root mousedown guard | click on root's own area | direct attachment on `F-inline` root; click the empty area right of the items | `mousedown` default-prevented, focus unchanged | all, real | LISTBOX-005 mousedown on the root element is prevented | 1 |
| LISTBOX-005 | no text selection | shift-click and double-click | shift+click and double-click item text | `getSelection().toString()` stays empty | all, real | LISTBOX-005 presses leave no text selection | 2 |

**LISTBOX-006 Links, actions and Space versus Enter under toggle and replace**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-006 | toggle, link, click | link is primary action | `F-links`, multiple, toggle; click | one `ui-action` then `location.hash` changes; not selected; native click was prevented once and the controller's click opened it | all, real | LISTBOX-006 toggle mode link click acts and does not select | 1 |
| LISTBOX-006 | toggle, link, keys | Enter and Space | focus a link; Enter; Space | Enter acts and navigates; Space does nothing (no selection, no action) and its default is prevented so the page does not scroll | all, real | LISTBOX-006 toggle mode link Enter acts and Space is inert | 1 |
| LISTBOX-006 | link modifiers | control and shift | click with the control modifier, then Shift | the synthetic click on the anchor carries the modifier; `ui-action` modifiers match; Chromium and Firefox open a popup for control or Meta (`context.waitForEvent('page')`); WebKit asserts the click carries the modifiers (engine difference recorded) | all, real | LISTBOX-006 link actions forward modifier keys | 2 |
| LISTBOX-006 | replace, link, click | link is secondary | `selection-behavior="replace"`; click | selects, no navigation, no action | all, real | LISTBOX-006 replace mode link click selects without navigating | 1 |
| LISTBOX-006 | replace, link, double click | secondary action | double click | one action, navigation | all, real | LISTBOX-006 replace mode link double click acts | 1 |
| LISTBOX-006 | replace, link, Enter and Space | keys | Enter; Space | Enter acts; Space selects | all, real | LISTBOX-006 replace mode link Enter acts and Space selects | 1 |
| LISTBOX-006 | replace, link, tap | touch | `touchscreen.tap` | one action | chromium+webkit real, firefox sim-pointer | LISTBOX-006 replace mode link touch tap acts | 1 |
| LISTBOX-006 | replace, link, Shift | extend, not act | click A, Shift+click link C | range selected, no action | all, real | LISTBOX-006 Shift click on a link item extends in replace mode | 1 |
| LISTBOX-006 | disabled link | inert link | click and Enter on an inert link | no action; the native click was prevented (no navigation) | all, real | LISTBOX-006 a disabled link item never navigates | 1 |
| LISTBOX-006 | action item, toggle | primary only when nothing is selected | `F-actions` toggle multiple; click with empty selection; select one; click another | first click acts; later click selects | all, real | LISTBOX-006 toggle mode action item acts only while the selection is empty | 1 |
| LISTBOX-006 | action item, replace | click selects, double click and Enter act, Space selects | replace mode | as stated; one action each | all, real | LISTBOX-006 replace mode action item separates selection from action | 4 |
| LISTBOX-006 | Enter without action | selects | toggle, no actions; Enter | one request (Enter selects when there is no action) | all, real | LISTBOX-006 Enter selects an item that has no action | 1 |
| LISTBOX-006 | `actions` option | root-level declaration | `actions` attribute versus per-item `data-ui-action`; direct attachment with `onAction` and no `actions` | same behaviour; direct default derives from the callback | all, real | LISTBOX-006 root and item action declarations are equivalent | 2 |
| LISTBOX-006 | one action per gesture | dedupe | mouse click on an action item in toggle mode | exactly one `ui-action` | all, real | LISTBOX-006 one gesture gives one action | 1 |
| LISTBOX-006 | event shape | target and detail | listen at item and root | the event is dispatched on the item, bubbles to the root once, detail has key, reason, element, href, modifiers | all, real | LISTBOX-006 ui-action is dispatched on the item with a full detail | 1 |

**LISTBOX-007 Disabled behaviour**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-007 | `all`: attributes | `disabledKeys` | `disabledKeys: ['owl']` | `aria-disabled="true"`, token `disabled`, no `tabindex` on owl | all, real | LISTBOX-007 disabledBehavior all marks and removes the item from the tab order | 1 |
| LISTBOX-007 | `all`: inert | press, action, drag | click, Enter, `data-ui-action`, drag attempt | no request, no action, no source registration, focus unchanged | all, real | LISTBOX-007 an inert item cannot be pressed, acted on or dragged | 1 |
| LISTBOX-007 | `all`: excluded from navigation, typeahead, all | | arrows, typeahead, Ctrl or Cmd+A | skipped; `all` request or readout excludes it | all, real | LISTBOX-007 an inert item is skipped by navigation, typeahead and select all | 1 |
| LISTBOX-007 | `selection`: focusable and actionable | `disabled-behavior="selection"` | arrows, Enter on an action item, click | reachable; action fires; no selection request; `data-ui-unavailable="true"`; no `disabled` token and no `aria-disabled` | all, real | LISTBOX-007 selection-only disabled items stay focusable and actionable | 1 |
| LISTBOX-007 | `selection`: link | link item | click | still acts (navigates) but never selects | all, real | LISTBOX-007 a selection-disabled link still acts | 1 |
| LISTBOX-007 | unavailable never reactivates | action does not select | `selection`, replace mode, Space on the item | no request | all, real | LISTBOX-007 disabling selection does not reactivate selection through keys | 1 |
| LISTBOX-007 | host signals | native `disabled`, host `aria-disabled="true"`, `data-ui-disabled` | one item each | each treated as disabled; host `aria-disabled` is never overwritten or removed by the controller | all, real | LISTBOX-007 host disabled signals are honoured and not overwritten | 3 |
| LISTBOX-007 | runtime change | add and remove a key | `update({disabledKeys})` both ways | attributes follow; the controller's own `aria-disabled` is removed and not read back as a host signal | all, real | LISTBOX-007 disabledKeys changes do not feed back through aria-disabled | 1 |
| LISTBOX-007 | selected and disabled | key in the set | `defaultSelectedKeys` includes a disabled key; and `'all'` | a Set keeps it selected (`aria-selected="true"`); `'all'` does not select it | all, real | LISTBOX-007 a disabled key stays in an explicit selection but not in all | 2 |
| LISTBOX-007 | range skips disabled | extend over a disabled item | Shift+click across owl | the disabled item is not in the range | all, real | LISTBOX-007 range selection skips disabled items | 1 |
| LISTBOX-007 | focused item becomes disabled | focus moves to the root | disable the focused key | focused key null, focus on root, selection untouched | all, real | LISTBOX-007 disabling the focused item moves focus to the root | 1 |

**LISTBOX-008 Sections, empty state and the loader are named and not options**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-008 | section name via header | `F-sections` | read roles | section `role="group"` with `aria-labelledby` to the header's (generated) id; header `role="presentation"`; role locators find the named groups | all, real | LISTBOX-008 sections are named groups | 1 |
| LISTBOX-008 | section `aria-label` | no header | host `aria-label` on a section | the group has that name; no `aria-labelledby` | all, real | LISTBOX-008 a section can be named by aria-label | 1 |
| LISTBOX-008 | header inert | click and key | click a header | not focused, not an option, `mousedown` prevented, no request | all, real | LISTBOX-008 headers are not options | 1 |
| LISTBOX-008 | key rules | section keys | a section without a key; a section key equal to an item key | `CollectionError` naming the key; element unready | all, real | LISTBOX-008 sections need unique keys | 2 |
| LISTBOX-008 | parts rules | duplicates and nesting | two `header` in one section; a section in a section; two `empty` | `ListBoxStructureError`; unready | all, real | LISTBOX-008 invalid section structure is rejected | 3 |
| LISTBOX-008 | empty state shown | zero options | `F-basic` with no items and an `empty` part | `hidden` removed, `role="option"`, root `data-ui-state="empty"`, readout `isEmpty` | all, real | LISTBOX-008 the empty state appears when there are no options | 1 |
| LISTBOX-008 | empty hidden | options exist | add an item | `hidden` present, role removed, token removed | all, real | LISTBOX-008 the empty state hides when options exist | 1 |
| LISTBOX-008 | empty only sections or loader | SD-6 | only a section; only a `load-more` | still empty | all, real | LISTBOX-008 a list with no options is empty even with sections or a loader | 2 |
| LISTBOX-008 | empty not an option | collection | click, typeahead, arrows, Ctrl or Cmd+A | no request; never focus target | all, real | LISTBOX-008 the empty row is not selectable or navigable | 1 |
| LISTBOX-008 | loader not an option | idle loader | same | not selectable, no tab stop, no role while idle | all, real | LISTBOX-008 the load-more part is not an option while idle | 1 |
| LISTBOX-008 | zero-item section | valid | navigate | no effect | all, real | LISTBOX-008 a section with no items is valid | 1 |
| LISTBOX-008 | text slots | label and description | `F-rich` | `aria-labelledby` and `aria-describedby` point at generated or host ids; the accessible name comes from the label part | all, real | LISTBOX-008 label and description parts name and describe the option | 1 |
| LISTBOX-008 | roles and ARIA | root and item | `F-basic` single, horizontal | `role="listbox"`, `aria-orientation`, `role="option"`, `aria-selected`; role locators `getByRole('listbox')`, `getByRole('option', {name})` | all, real | LISTBOX-008 roles and names are exposed | 1 |

**LISTBOX-009 Load-more: single flight, failure, retry, late completion**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-009 | visible at attach | sentinel inside the viewport | `F-loader` with few items | exactly one `ui-load-more` `{reason:'sentinel'}` | all, real | LISTBOX-009 a visible sentinel requests once | 1 |
| LISTBOX-009 | scrolled into view | sentinel below the fold | grow the list until the sentinel is `scrollOffset` viewports below; scroll the page | no request before; one after | all, geometry, real | LISTBOX-009 scrolling the sentinel into range requests once | 1 |
| LISTBOX-009 | no repeat while open | cycle open | scroll away and back without changing items or `loading` | still one | all, real | LISTBOX-009 no second request while the first cycle is open | 1 |
| LISTBOX-009 | no request while loading | host in flight | set `loading` true, then scroll the sentinel in | none | all, real | LISTBOX-009 no request while the host is loading | 1 |
| LISTBOX-009 | items arrive | keys change | after a request append items and set `loading` false | cycle ends; if the sentinel is still visible one new request | all, real | LISTBOX-009 arrival of items fills the viewport with one request per page | 1 |
| LISTBOX-009 | failure keeps state | loading falls, items same | request, `loading` true then false, no new items, sentinel still visible | no new request; items and selection unchanged; observer not rebuilt (checked through the number of requests after a layout-neutral `refresh()`) | all, real | LISTBOX-009 a failed load does not loop or touch the items | 1 |
| LISTBOX-009 | retry | scroll away and back | after the failure scroll away then back | exactly one new request | all, geometry, real | LISTBOX-009 scrolling away and back retries once | 1 |
| LISTBOX-009 | offset values | `0`, `1`, `2` | sentinel placed at known distances | requests only when within the margin (derived from `innerHeight`) | all, geometry, real | LISTBOX-009 scrollOffset sets the trigger distance | 3 |
| LISTBOX-009 | scroll parent | nearest scrollable ancestor | the page (viewport) root; an `overflow` container is the named gap G-3 | the viewport is the observer root | all, real | LISTBOX-009 the observer root is the nearest scrollable ancestor | 1 |
| LISTBOX-009 | late completion after destroy | host resolves later | remove the listbox, resolve the host's promise, `update` the detached element | no effect, `lateCallbacks` increased only through ignored paths, no request on a replacement with the same ids | all, real | LISTBOX-009 late completion after removal does nothing | 1 |
| LISTBOX-009 | late completion, replacement | same ids | replace the fixture, mount a new listbox, resolve the old load | the new listbox is untouched (no request, no items) | all, real | LISTBOX-009 an old load does not reach a replacement listbox | 1 |
| LISTBOX-009 | projections | activity and role | toggle `loading` | `data-ui-activity` `loading`/`idle` on the part; `role="option"` and `tabindex="-1"` only while loading | all, real | LISTBOX-009 the loader projects activity and role | 1 |
| LISTBOX-009 | part lifecycle | removed and added | remove the part, add a new one | observer released, then a new one observes; no duplicate request | all, real | LISTBOX-009 replacing the sentinel rebuilds the observer | 1 |
| LISTBOX-009 | two loaders | invalid | two `load-more` parts | `ListBoxStructureError`, unready | all, real | LISTBOX-009 two load-more parts are invalid | 1 |
| LISTBOX-009 | selection preserved | across pages | select, load a page, select 'all' | selection intact; `'all'` covers the new page | all, real | LISTBOX-009 selection survives paging | 1 |

**LISTBOX-010 Removing, disabling or filtering the active item repairs focus**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-010 | remove focused, next survives | recovery | focus dog; host removes dog | focus on bird (next in the old order); tab stop on bird; one `tabindex="0"` | all, real | LISTBOX-010 removing the focused item focuses the next one | 1 |
| LISTBOX-010 | remove focused last | previous | focus owl (last); remove | focus on fish | all, real | LISTBOX-010 removing the last focused item focuses the previous one | 1 |
| LISTBOX-010 | remove all | root | remove every item while focused | focus on the root (tab stop); `empty` state | all, real | LISTBOX-010 removing every item focuses the root | 1 |
| LISTBOX-010 | hide focused | filter | set `hidden` on the focused item | same as removal | all, real | LISTBOX-010 hiding the focused item recovers like removal | 1 |
| LISTBOX-010 | disable focused | `all` | add the focused key to `disabledKeys` | focused key null, focus on the root | all, real | LISTBOX-010 disabling the focused item moves focus to the root | 1 |
| LISTBOX-010 | not focused | removal elsewhere | focus outside; remove an item | focus untouched, the tab stop is valid | all, real | LISTBOX-010 removal while unfocused does not steal focus | 1 |
| LISTBOX-010 | focused key removed while listbox unfocused | stored key | focus away, remove the focused key, Tab back | lands on the recovered key | all, real | LISTBOX-010 the stored focused key is repaired while unfocused | 1 |
| LISTBOX-010 | reorder | same keys moved | host moves the focused element in the DOM | focus stays on that key; DOM focus restored if the engine dropped it | all, real | LISTBOX-010 reordering keeps focus on the key | 1 |
| LISTBOX-010 | element replaced | same key, new node | host replaces the focused element with a new element of the same key | focus restored to the new element | all, real | LISTBOX-010 replacing the node of the focused key restores focus | 1 |
| LISTBOX-010 | virtual: dangling descendant | owner attribute | virtual mode; highlight dog; remove dog; disable; hide | `aria-activedescendant` removed in the same reconcile each time, never an id that is absent or hidden | all, real | LISTBOX-010 aria-activedescendant never references a missing item | 3 |
| LISTBOX-010 | invariants | after every case | count tab stops | exactly one in roving mode | all, real | LISTBOX-010 the tab stop invariant holds after dynamic updates | 1 |
| LISTBOX-010 | selection untouched | recovery | selection before and after | unchanged | all, real | LISTBOX-010 recovery never changes the selection | 1 |

**LISTBOX-011 Selection keeps its meaning across filtered, unloaded and mounted-subset items**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-011 | filtered out and back | retained keys | select dog; host removes dog; add it back | the key stays in the selection throughout; `aria-selected` returns | all, real | LISTBOX-011 a filtered-out selected item is still selected when it returns | 1 |
| LISTBOX-011 | hidden by attribute | P-7 | `hidden` on selected and unselected items; Ctrl or Cmd+A | hidden items not navigable; `'all'` includes them | all, real | LISTBOX-011 hidden items stay part of select all | 1 |
| LISTBOX-011 | absent keys | not in the DOM | request after selecting a present key with `zzz` selected | `zzz` follows the present keys in the value | all, real | LISTBOX-011 absent keys are kept and reported after the present ones | 1 |
| LISTBOX-011 | `all` and unloaded | later items | `'all'`, then append items | the new enabled items are selected | all, real | LISTBOX-011 select all covers items that load later | 1 |
| LISTBOX-011 | `all` collapse | gesture on part of the loaded set | `'all'` with two loaded items, toggle one | request names only loaded keys (explicit) | all, real | LISTBOX-011 a gesture on all collapses to the loaded keys | 1 |
| LISTBOX-011 | duplicate and numeric keys | identity | duplicates; `1` versus `"1"` | duplicates invalid (`CollectionError`); numeric equals string | all, real | LISTBOX-011 keys are unique strings | 2 |
| LISTBOX-011 | mounted subset: entries | `host-subset` | `ui-test-subset` with 200 entries, 12 mounted; ArrowDown past the last mounted | `reveal(next)` called, the host mounts it, focus moves to it | all, host-subset | LISTBOX-011 navigation reveals unmounted items | 1 |
| LISTBOX-011 | mounted subset: selection | not pruned | select entry 150, unmount it, remount | still selected; `all` counts 200 | all, host-subset | LISTBOX-011 selection ignores what is mounted | 1 |
| LISTBOX-011 | mounted subset: ARIA | `aria-setsize`, `aria-posinset` | read mounted items | `entries.length` and index plus one | all, host-subset | LISTBOX-011 mounted items report their position in the whole list | 1 |
| LISTBOX-011 | real virtualizer | the renderer family | integrate with the virtualizer | recycling keeps key meaning | deferred, gap G-1 | LISTBOX-011 virtualizer integration (deferred, not counted) | 0 |

**LISTBOX-012 Interactive descendants and nested roots**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-012 | rejected at attach | each interactive kind | an item containing `button`, `input`, `a[href]`, `[tabindex]`, `[contenteditable]`, `[role="button"]` | `ListBoxStructureError` naming the key and element; `data-ui-ready="false"`; consumed with `consumeBrowserErrors` | all, real | LISTBOX-012 interactive content inside an option is rejected | 6 |
| LISTBOX-012 | allowed content | non-interactive | icon `svg`, `span`, `img` inside an item | attaches | all, real | LISTBOX-012 non-interactive rich content is accepted | 1 |
| LISTBOX-012 | link item itself | not a descendant | `<a href data-ui-part="item">` | attaches | all, real | LISTBOX-012 a link item is not an interactive descendant | 1 |
| LISTBOX-012 | direct attach throws | no residue | `attachListBox` on invalid markup; then fix and attach | throws; no `data-ui-root`; the fixed markup attaches | all, unit | LISTBOX-012 a rejected attach leaves nothing behind | 1 |
| LISTBOX-012 | dynamic insertion | after attach | insert a `button` into an item | one reported error, listbox keeps operating on its snapshot, ready stays true | all, real | LISTBOX-012 interactive content inserted later is reported once | 1 |
| LISTBOX-012 | recovery | fix the markup | remove the button | recovers; a later identical error is reported again | all, real | LISTBOX-012 fixing the markup recovers | 1 |
| LISTBOX-012 | nested instance | `F-nested` | item markup inside `ui-test-nested` | not in the outer collection (no focus, no request, typeahead ignores, Ctrl or Cmd+A does not include it) | all, real | LISTBOX-012 a nested component's items do not enter the parent collection | 1 |
| LISTBOX-012 | nested keys | same keys in both | same `data-ui-key` in outer and nested | no duplicate error | all, real | LISTBOX-012 keys are scoped to their instance | 1 |
| LISTBOX-012 | item in item | invalid | an `item` inside an `item` | rejected | all, real | LISTBOX-012 nested items are invalid | 1 |
| LISTBOX-012 | missing and duplicate keys | invalid | missing, empty, duplicate keys | `CollectionError` naming the key; element retries when fixed | all, real | LISTBOX-012 missing, empty or duplicate keys are rejected and recoverable | 3 |

**LISTBOX-013 Drag, reorder and the accepted or refused operation**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-013 | pointer reorder | internal move | `F-dnd`, `routes:['reorder']`, `getItems`; drag cat below bird | `ui-drag-start`, `ui-drop` with `route: 'reorder'`, `isInternal`, `keys` `{cat}`, target `{item,bird,after}`, `ui-drop-exit`, `ui-drag-end` `drop`, in that order; data is not moved by the component | chromium+webkit real, firefox sim-dt | LISTBOX-013 pointer reorder reports one drop and ends the drag | 1 |
| LISTBOX-013 | keyboard reorder | Enter (or Alt+Enter) | focus cat; start key; Tab or arrows to a target; Enter | same events with modality `keyboard`; announcements in `status` | all, real | LISTBOX-013 keyboard drag reorders with the same contract | 1 |
| LISTBOX-013 | refused | `preventDefault` | cancel `ui-drop` | source `ui-drag-end` has `dropOperation: 'cancel'`, reason `refused`; no data moved | all, real or sim-dt | LISTBOX-013 a refused drop reports a cancelled operation | 1 |
| LISTBOX-013 | accepted outcome | host moves DOM | host reorders after `ui-drop` | `data-ui-dragging` cleared, focus on the moved key | all, real | LISTBOX-013 an accepted reorder leaves focus on the moved item | 1 |
| LISTBOX-013 | cancel | Escape | start by keyboard, Escape | `ui-drag-end` `cancel`; focus back on the source | all, real | LISTBOX-013 cancelling a keyboard drag restores focus | 1 |
| LISTBOX-013 | veto | `ui-drag-start` cancelled | `preventDefault` on start | no drag, no `data-ui-dragging` | all, real or sim-dt | LISTBOX-013 vetoing the drag start prevents it | 1 |
| LISTBOX-013 | external drop | insert and root | `ui-test-drag-source` onto a listbox with `routes:['insert','rootDrop']` | route `insert` between items, `rootDrop` on the empty root; `isInternal` false | chromium+webkit real, firefox sim-dt | LISTBOX-013 external drops route to insert and root drop | 2 |
| LISTBOX-013 | not accepted | no route eligible | external drop on a listbox with only `reorder` | no `ui-drop-enter`, nothing delivered | all, real or sim-dt | LISTBOX-013 an ineligible drop is not delivered | 1 |
| LISTBOX-013 | virtual click | assistive-technology click | keyboard session; `element.click()` on a target; on the source | drops; cancels | all, simulated activation | LISTBOX-013 virtual clicks drop and cancel | 2 |
| LISTBOX-013 | removal and destroy mid-drag | races | remove the source item; remove the listbox mid-drag | session ends as the shared module says; no event reaches the replacement; ledger returns to baseline | all, real | LISTBOX-013 removal during a drag leaves no residue | 2 |
| LISTBOX-013 | disabled | `dragAndDrop.disabled`; inert item | start attempts | no drag | all, real | LISTBOX-013 disabled drag and drop and inert items do not drag | 2 |

**LISTBOX-014 Element lifecycle: upgrade, parts, options replacement, reconciliation**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-014 | property before upgrade | recovery | create `ui-test-upgrade`, set `.options` (selectedKeys, disabledKeys), define the subclass, attach | the pre-set options apply; one attachment | all, real | LISTBOX-014 options assigned before upgrade are recovered | 1 |
| LISTBOX-014 | production registration | tag | `customElements.get('ui-listbox')`; import twice | same class; re-import safe; a conflicting class throws | all, unit | LISTBOX-014 registration is idempotent and conflicts fail | 1 |
| LISTBOX-014 | ready with no parts | zero items | mount an empty listbox | `data-ui-ready="true"` at once | all, real | LISTBOX-014 an empty listbox is ready | 1 |
| LISTBOX-014 | late items and parts | added after attach | append items, add a `load-more` part, a `status` part, an `empty` part | picked up by refresh; no reattach (focus and uncontrolled selection survive) | all, real | LISTBOX-014 late items and optional parts do not reattach | 1 |
| LISTBOX-014 | invalid then fixed | failed state | duplicate keys at connect; fix | unready, one reported error; retries and becomes ready | all, real | LISTBOX-014 invalid structure fails and recovers | 1 |
| LISTBOX-014 | attribute precedence | attribute versus `.options` | `selection-mode="multiple"` with `options.selectionMode='single'`; then change the attribute | explicit option wins at first attach; the later attribute change updates it | all, real | LISTBOX-014 option, attribute, default precedence | 1 |
| LISTBOX-014 | complete replacement | omitted fields revert | `options = {selectionMode:'multiple', disabledKeys:['cat']}` then `options = {selectionMode:'multiple'}` | `cat` no longer disabled; defaults restored | all, real | LISTBOX-014 an options assignment replaces the whole snapshot | 1 |
| LISTBOX-014 | boolean attributes | presence | `focus-wrap="false"` | present means true | all, real | LISTBOX-014 boolean attributes use presence | 1 |
| LISTBOX-014 | synchronous reconciliation | `refresh()` | add an item, call `refresh()`, read at once | roles, `aria-selected`, tab stop already written | all, real | LISTBOX-014 refresh reconciles synchronously | 1 |
| LISTBOX-014 | batching | many mutations | insert 100 items in one task | one reconcile, roles written once, no duplicate request | all, real | LISTBOX-014 a burst of mutations reconciles once | 1 |
| LISTBOX-014 | no duplicate requests | events per gesture | every gesture family | exactly one request, one change, one action | all, real | LISTBOX-014 events are not duplicated by the lifecycle | 1 |
| LISTBOX-014 | observed attributes | host changes | change `data-ui-text`, `data-ui-action`, `data-ui-disabled`, `hidden`, `href` on live items | reconciled without refresh | all, real | LISTBOX-014 host attribute changes on items are reconciled | 5 |

**LISTBOX-015 Ownership, disconnect, replacement, stale work**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-015 | fixture replacement | innerHTML | mount, interact, mount again | `expectReleased`; no residue from the first | all, real | LISTBOX-015 replacing the fixture releases everything | 1 |
| LISTBOX-015 | disconnect and reconnect | move the element | uncontrolled selection, focus, pending timers | selection preserved, focus and timers gone, one attachment, new owners | all, real | LISTBOX-015 reconnect starts a clean attachment | 1 |
| LISTBOX-015 | duplicate attachment | direct | `attachListBox` twice on one root | second throws `Error: ListBox is already attached`; first intact | all, unit | LISTBOX-015 a second attachment is rejected | 1 |
| LISTBOX-015 | obsolete handle | after destroy | `update`, `refresh`, `focusKey`, `destroy` on the old handle | no-ops that cannot touch a replacement attachment on the same root | all, unit | LISTBOX-015 an obsolete handle cannot change a replacement | 1 |
| LISTBOX-015 | idempotent destroy | twice | `destroy()` twice | no error; counts zero | all, unit | LISTBOX-015 destroy is idempotent | 1 |
| LISTBOX-015 | typeahead timer after removal | black box | type `b`, remove, advance 1000 | no callback effect; replacement with the same ids starts clean | all, clock, real | LISTBOX-015 a removed listbox's typeahead timer does nothing | 1 |
| LISTBOX-015 | long press after removal | black box | touch down, remove, advance 500 | no request, no listener left, replacement unaffected | all, clock, sim-pointer | LISTBOX-015 a removed listbox's long press does nothing | 1 |
| LISTBOX-015 | observer after removal | black box | scroll the old sentinel position after removal | no `ui-load-more` anywhere | all, real | LISTBOX-015 a removed listbox's observer reports nothing | 1 |
| LISTBOX-015 | document events after removal | black box | key and pointer events at the document after removal and after a drag ended by every route | not suppressed (`defaultPrevented` false), no `aria-hidden` residue | all, real | LISTBOX-015 no document-level suppression outlives the listbox | 1 |
| LISTBOX-015 | request after removal | pending controlled | request, remove, host assigns | nothing; replacement not selected | all, real | LISTBOX-015 a pending request does not transfer to a replacement | 1 |
| LISTBOX-015 | drop after removal | ui-drop | drag over, remove the target, drop | no `ui-drop` | all, real or sim-dt | LISTBOX-015 no drop reaches a removed listbox | 1 |
| LISTBOX-015 | resources | ledger | mount, interact with every family of input, remove | `expectReleased` after each | all, real | LISTBOX-015 every counted resource is released | 1 |

**LISTBOX-016 Isolation and restoration**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-016 | two instances | independent | two listboxes; select and focus in each; keys in one | the other unaffected; each has its own tab stop | all, real | LISTBOX-016 two listboxes are independent | 1 |
| LISTBOX-016 | same keys | cross-instance | identical keys in both | no duplicate error; selection separate | all, real | LISTBOX-016 equal keys in two instances do not collide | 1 |
| LISTBOX-016 | nested component | boundary | `F-nested`; interact with the nested element's own markup | the nested parts keep their own attributes; the outer listbox writes nothing into them | all, real | LISTBOX-016 an outer listbox writes nothing into a nested instance | 1 |
| LISTBOX-016 | restore | original values | host `role`, `tabindex`, `aria-selected` written before attach; destroy | original values restored where the controller's last write is still current | all, real | LISTBOX-016 destroy restores the host's original attributes | 1 |
| LISTBOX-016 | later host writes | preserved | after attach the host changes `aria-label`, a class and an item's `tabindex`; destroy | the later host writes survive | all, real | LISTBOX-016 destroy keeps later host changes | 1 |
| LISTBOX-016 | generated ids | removed | virtual mode generated ids; destroy | removed; host ids untouched | all, real | LISTBOX-016 generated ids are removed on destroy | 1 |
| LISTBOX-016 | owner restoration | `aria-activedescendant` | owner with its own value; destroy | restored conditionally | all, real | LISTBOX-016 the owner's attribute is restored | 1 |

**LISTBOX-017 Repeatability**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-017 | twice, forward | fixed scenario list S (select, navigate, typeahead, controlled refusal, load-more, drag, reconnect, link action, virtual focus, section structure, inert item, long press) | run each scenario of S twice in a row on the same page, in list order | each scenario passes the second time; `expectReleased` and the document baseline hold after each | all, mixed | LISTBOX-017 scenario list repeated forward | 12 |
| LISTBOX-017 | reversed order | same list reversed | after the forward pass, run S in reverse order, once per scenario, on the same page | same results | all, mixed | LISTBOX-017 scenario list repeated in reverse order | 12 |

**Requirements resolved by this contract (new IDs, from 101)**

| ID | Resolves |
| --- | --- |
| LISTBOX-101 | virtual focus (P-8): the active descendant on an external owner |
| LISTBOX-102 | range, modifier and keyboard selection: Shift, non-contiguous modifier, select all, Escape, no text selection |
| LISTBOX-103 | focus entry, `autoFocus`, select on focus, scroll restore |
| LISTBOX-104 | option validation, control mode, attribute versus option, enum boundaries |
| LISTBOX-105 | focus follows hover (`shouldFocusOnHover`) |
| LISTBOX-106 | touch long press and the runtime selection behaviour |
| LISTBOX-107 | action declaration (P-2), double click and secondary actions |
| LISTBOX-108 | public projections and ARIA state |
| LISTBOX-109 | drag source behaviour: keys, descriptions, selection payload |
| LISTBOX-110 | drop eligibility and routing |
| LISTBOX-111 | post-drop feedback (P-10) |
| LISTBOX-112 | mounted subsets (P-9) |
| LISTBOX-113 | commands and readouts |
| LISTBOX-114 | direct attachment, importability and form neutrality |
| LISTBOX-115 | announcements (P-4) |

**LISTBOX-101 Virtual focus**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-101 | no tab stops | virtual mode | `virtualFocus: {owner: input}`; read | no `tabindex` written on root or items; DOM focus stays on the input while commands run | all, real | LISTBOX-101 virtual focus writes no tab stops and keeps focus on the owner | 1 |
| LISTBOX-101 | highlight commands | targets | `highlight` with `'first'`, `'last'`, `'next'`, `'previous'`, a key and `null` (6 cases) | returns the key; `aria-activedescendant` on the owner equals that item's id; `highlighted` token on it only | all, real | LISTBOX-101 highlight commands move the active descendant | 6 |
| LISTBOX-101 | wrap | `focus-wrap` | `highlight('next')` at the end | wraps; without the option stays | all, real | LISTBOX-101 highlight respects focus wrap | 2 |
| LISTBOX-101 | skips inert and hidden | | `next` over disabled and hidden | skipped | all, real | LISTBOX-101 highlight skips inert and hidden items | 1 |
| LISTBOX-101 | modality | keyboard versus pointer | owner receives keys; then a mouse press | `data-ui-focus-visible="true"` on the highlight only after keyboard use | all, real | LISTBOX-101 the highlight shows focus-visible after keyboard use only | 1 |
| LISTBOX-101 | activate | Enter semantics | `activateHighlighted()` in single mode; with an action item | selects; acts | all, real | LISTBOX-101 activating the highlight selects or acts | 2 |
| LISTBOX-101 | press | pointer on an item | click an item | owner keeps focus (`mousedown` prevented); highlight and selection updated | all, real | LISTBOX-101 a press highlights without taking focus | 1 |
| LISTBOX-101 | generated ids | needed | items without ids | ids `ui-listbox-<n>` generated, unique, removed on destroy; host ids kept | all, real | LISTBOX-101 option ids are generated only when needed | 1 |
| LISTBOX-101 | owner restore | | owner had `aria-activedescendant` | restored on destroy | all, real | LISTBOX-101 destroy restores the owner | 1 |
| LISTBOX-101 | scroll | highlight into view | highlight an item below the fold | the page scrolled to show it (keyboard modality) | all, real | LISTBOX-101 the highlight is scrolled into view | 1 |

**LISTBOX-102 Range, modifier and keyboard selection**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-102 | Shift+click range | multiple | click cat, Shift+click bird | request `[bird, cat, dog]` in order; anchor cat | all, real | LISTBOX-102 Shift click selects the range from the anchor | 1 |
| LISTBOX-102 | range retargets | shrink and grow | Shift+click dog after bird | range replaced, keys outside kept | all, real | LISTBOX-102 shifting the range end replaces only the old range | 1 |
| LISTBOX-102 | non-contiguous kept | modifier then Shift | click cat; control-modifier click owl; Shift+click bird | cat..bird plus owl | all, real | LISTBOX-102 a range keeps non-contiguous selections | 1 |
| LISTBOX-102 | Shift+Arrow | keyboard range | focus cat; Shift+ArrowDown twice; Shift+ArrowUp | selection follows the range | all, real | LISTBOX-102 Shift with arrows extends the selection | 1 |
| LISTBOX-102 | Shift in single | degrades | single; Shift+click | replace | all, real | LISTBOX-102 Shift in single mode replaces | 1 |
| LISTBOX-102 | from all | extend collapses | `'all'`; Shift+click | only that key | all, real | LISTBOX-102 extending from all selects one key | 1 |
| LISTBOX-102 | control Home and End | Ctrl+Shift+Home | multiple | extends to the first | all, real | LISTBOX-102 control Shift Home extends to the ends | 2 |
| LISTBOX-102 | non-contiguous modifier toggle | keyboard | modifier+Space on a focused item | `toggle` | all, real | LISTBOX-102 the non-contiguous modifier toggles with the keyboard | 1 |
| LISTBOX-102 | select all | Ctrl or Cmd+A | multiple; then already all; then single | request `'all'`; second press no request but prevented; single not handled | all, real | LISTBOX-102 select all is handled in multiple mode only | 3 |
| LISTBOX-102 | Escape | clear | selection non-empty; empty; `disallow-empty-selection`; `escape-key-behavior="none"` | clears (reason `escape`); the other three do nothing and are not prevented, so Escape reaches an enclosing handler | all, real | LISTBOX-102 Escape clears selection only when allowed | 4 |
| LISTBOX-102 | Escape reaches a parent | propagation | `keydown` listener on an ancestor | receives Escape when not handled | all, real | LISTBOX-102 an unhandled Escape propagates | 1 |
| LISTBOX-102 | no text selection | shift-click | after range clicks | `getSelection().toString()` is empty | all, real | LISTBOX-102 range clicks leave no text selection | 1 |

**LISTBOX-103 Focus entry and autofocus**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-103 | Tab in, forward | first key | focus `#before-fixture`; Tab | focus on the first navigable item | all, real | LISTBOX-103 tabbing in lands on the first item | 1 |
| LISTBOX-103 | Tab in with a selection | first selected | one selected; Tab | that item | all, real | LISTBOX-103 tabbing in lands on the first selected item | 1 |
| LISTBOX-103 | Shift+Tab in | last key or last selected | focus `#after-fixture`; Shift+Tab | last item (or last selected) | all, real | LISTBOX-103 shift tabbing in lands on the last item | 2 |
| LISTBOX-103 | re-entry | focused key kept | focus dog, Tab out, Tab back | dog | all, real | LISTBOX-103 the focused key survives leaving and returning | 1 |
| LISTBOX-103 | single stop | both directions | Tab out and Shift+Tab out | focus leaves in one key press each way | all, real | LISTBOX-103 the listbox is left in one Tab | 1 |
| LISTBOX-103 | replace selects on entry | select on focus | `replace`, empty selection; Tab in | request `replace(first)` reason `focus` | all, real | LISTBOX-103 replace mode selects the entry item | 1 |
| LISTBOX-103 | `autoFocus` variants | `true`, `first`, `last`, with and without a selection | mount | root, first, last or the first selected key focused | all, real | LISTBOX-103 autoFocus focuses the right target | 4 |
| LISTBOX-103 | autoFocus waits | empty at first | mount empty then add items | focuses when items exist, once | all, real | LISTBOX-103 autoFocus waits for items | 1 |
| LISTBOX-103 | scroll restore | scroll position | scroll the container, blur, refocus | restored | named gap G-2 (needs a scrollable container) | LISTBOX-103 scroll restore (gap, not counted) | 0 |
| LISTBOX-103 | focus events | native | `focusin`, `focusout` observed on the element | bubble from items; no custom focus event | all, real | LISTBOX-103 focus within is the native focus events | 1 |

**LISTBOX-104 Option validation and precedence**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-104 | enum values | each enum | each valid value of `selectionMode`, `selectionBehavior`, `disabledBehavior`, `layout`, `orientation`, `escapeKeyBehavior` | accepted and projected | all, real | LISTBOX-104 every enum value is accepted | 6 |
| LISTBOX-104 | invalid enums | options | an invalid value of each | direct `update` throws `TypeError`, state unchanged; element `.options` attach fails and reports | all, unit | LISTBOX-104 invalid enum options are rejected | 6 |
| LISTBOX-104 | invalid attribute | attribute | `selection-mode="bogus"` | ignored, default applies | all, real | LISTBOX-104 an invalid attribute value falls back to the default | 1 |
| LISTBOX-104 | `scrollOffset` | boundaries | `0`, `0.5`, negative, `NaN`, `Infinity` | `0` and `0.5` valid; the others `TypeError` | all, unit | LISTBOX-104 scrollOffset boundaries | 5 |
| LISTBOX-104 | key iterables | types | a Set, an array, a generator, `'all'`, `null`, a number, an object | iterables and `'all'` accepted; the rest `TypeError` | all, unit | LISTBOX-104 key collections are validated | 7 |
| LISTBOX-104 | routes | drop routes | an unknown route name | `TypeError` | all, unit | LISTBOX-104 unknown drop routes are rejected | 1 |
| LISTBOX-104 | rejected update keeps state | | invalid `update` after a good one | state, projections unchanged | all, unit | LISTBOX-104 a rejected update changes nothing | 1 |

**LISTBOX-105 Hover focus**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-105 | hover moves focus | `focus-on-hover` | `mouse.move` over dog | dog focused, not selected | all, real | LISTBOX-105 hovering focuses the item | 1 |
| LISTBOX-105 | keyboard modality wins | after a key press | press a key, then hover | focus does not move until a pointer press | all, real | LISTBOX-105 hover does not steal focus after keyboard use | 1 |
| LISTBOX-105 | touch and inert | ignored | touch pointer enter; hover an inert item | no focus change | all, sim-pointer | LISTBOX-105 touch and inert items do not take hover focus | 2 |
| LISTBOX-105 | off by default | | hover | no focus | all, real | LISTBOX-105 hover focus is off by default | 1 |

**LISTBOX-106 Touch long press and runtime selection behaviour**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-106 | long press selects | replace with actions | `replace`, `actions`; touch down on dog, advance 500 | request reason `touch`; readout `selectionBehavior === 'toggle'`; later tap toggles instead of acting | all, clock, sim-pointer | LISTBOX-106 a touch long press selects and switches to toggle | 1 |
| LISTBOX-106 | release does not act | consumed | release after the long press | no action; the following click prevented once | all, clock, sim-pointer | LISTBOX-106 the release after a long press is consumed | 1 |
| LISTBOX-106 | short touch acts | threshold | touch down, advance 499, up | tap semantics (action) | all, clock, sim-pointer | LISTBOX-106 a short touch is a tap | 1 |
| LISTBOX-106 | cancel | move away or cancel | pointercancel at 300 ms; item removed | no selection after 500 | all, clock, sim-pointer | LISTBOX-106 cancelling a touch cancels the long press | 2 |
| LISTBOX-106 | reset to replace | selection empties | long press, then clear selection | readout back to `replace`; option change also resets | all, sim-pointer | LISTBOX-106 the runtime behaviour returns to the option | 2 |
| LISTBOX-106 | suppressions | contextmenu and dragstart | during the long press | `contextmenu` and `dragstart` default-prevented; mouse long press does nothing | all, clock, sim-pointer | LISTBOX-106 contextmenu and drag are suppressed for a long press | 2 |

**LISTBOX-107 Action declaration**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-107 | derived flags | table of 6.1 | every combination of mode `none/single/multiple` x behaviour x link x `data-ui-action` x selection empty or not | the observed behaviour of a click and of Enter matches the pure policy function (`unit` check of `itemPolicy`) | all, unit | LISTBOX-107 the item policy table is exact | 1 |
| LISTBOX-107 | double click | secondary action | replace mode double click with a mouse | one action; a touch double tap does not | all, real | LISTBOX-107 double click is a mouse-only secondary action | 1 |
| LISTBOX-107 | no declared action | no listener inference | add a click listener on the item only | behaviour unchanged (selection first) | all, real | LISTBOX-107 behaviour does not depend on host listeners | 1 |
| LISTBOX-107 | `data-ui-action` runtime | attribute toggled | add and remove on a live item | policy follows without refresh | all, real | LISTBOX-107 toggling data-ui-action changes behaviour live | 1 |

**LISTBOX-108 Public projections**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-108 | root | each value | layout and orientation values, empty | `data-ui-layout`, `data-ui-orientation`, `aria-orientation`, `data-ui-state="empty"` correct and removed when not applicable | all, real | LISTBOX-108 root projections follow options and content | 4 |
| LISTBOX-108 | item tokens | combinations | selected and disabled; pressed; highlighted | token set canonical order; `unavailable`, `focus-visible`, `dragging`, `drop-target` independent of `data-ui-state` | all, real | LISTBOX-108 item projections are separate attributes and tokens | 4 |
| LISTBOX-108 | source aliases absent | none written | read all attributes | no `data-selected`, `data-focused`, `data-hovered`, `data-layout`, `data-empty` | all, real | LISTBOX-108 no source-style aliases are written | 1 |
| LISTBOX-108 | no authority | attributes are outputs | host writes `aria-selected` or `data-ui-state` on an item | the next reconcile rewrites it from the model | all, real | LISTBOX-108 projections are derived, not commands | 2 |
| LISTBOX-108 | `aria-selected` rules | mode none and others | read | absent in `none`; `"true"`/`"false"` otherwise | all, real | LISTBOX-108 aria-selected exists only when selection exists | 1 |
| LISTBOX-108 | readiness | element | `data-ui-ready` | `"true"` ready, `"false"` failed | all, real | LISTBOX-108 readiness is an explicit string | 1 |

**LISTBOX-109 Drag source behaviour**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-109 | single and selection payload | keys for drag | drag an unselected item; drag a selected item with three selected | `getItems` receives `{key}`; then the three keys in order; `data-ui-dragging` on all dragged elements | chromium+webkit real, firefox sim-dt | LISTBOX-109 a drag carries the item or the whole selection | 2 |
| LISTBOX-109 | start keys | Enter versus Alt+Enter | item without an action; item with an action | Enter starts; with an action only Alt+Enter starts and Enter acts | all, real | LISTBOX-109 an action item needs Alt+Enter to start a keyboard drag | 2 |
| LISTBOX-109 | descriptions | `aria-description` | read at rest | `dragDescriptionKeyboard` (or Alt) for one key; selected-count text for several | all, real | LISTBOX-109 draggable items describe how to start a drag | 2 |
| LISTBOX-109 | press-up forced | selection mode | draggable list, mouse down | no selection until release | all, real | LISTBOX-109 a draggable list selects on press up | 1 |
| LISTBOX-109 | events | detail | start, move, end | `keys`, `key`, `element` present; `ui-drag-move` only for pointer; `ui-drag-end` reason | chromium+webkit real, firefox sim-dt | LISTBOX-109 drag events carry the dragged keys | 1 |
| LISTBOX-109 | live update | getItems appears | `update` adds then removes `getItems` | sources registered and released; no leak | all, real | LISTBOX-109 enabling and disabling drag at run time | 1 |
| LISTBOX-109 | disabled and inert | | `dragAndDrop.disabled`; an inert item | `draggable` not true; no registration | all, real | LISTBOX-109 disabled and inert items are not draggable | 2 |
| LISTBOX-109 | touch long press interplay | drag vs select | touch long press on an action item | selects, drag is prevented | all, sim-pointer | LISTBOX-109 touch long press selects before it can drag | 1 |

**LISTBOX-110 Drop eligibility and routing**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-110 | each route | eligibility table | for each of the six routes declared alone, offer internal and external drags onto root, item `on`, `before`, `after` | the eligible combinations (section 6.10) enter and deliver; the others never enter | all, sim-dt (real where available) | LISTBOX-110 each declared route accepts exactly its targets | 6 |
| LISTBOX-110 | route precedence | `drop` overrides | routes include `drop` and others | one `ui-drop` with `route: 'drop'` | all, sim-dt | LISTBOX-110 the drop route overrides specialised routes | 1 |
| LISTBOX-110 | reorder versus move | sections | drag across sections with `reorder` and `move` | within a section `reorder`; across `move`; `reorder` alone refuses across | all, sim-dt | LISTBOX-110 sections are parents for reorder | 2 |
| LISTBOX-110 | self drop | on itself | internal drag onto its own item `on` | not eligible | all, sim-dt | LISTBOX-110 an item cannot be dropped on itself | 1 |
| LISTBOX-110 | accepted types | `acceptedDragTypes` | accepted and rejected types | rejected never enter | all, sim-dt | LISTBOX-110 acceptedDragTypes filters targets | 2 |
| LISTBOX-110 | item drop filter | `shouldAcceptItemDrop` | false for one key | `on` that key not eligible; `before/after` still eligible | all, sim-dt | LISTBOX-110 shouldAcceptItemDrop filters on-item drops | 1 |
| LISTBOX-110 | operation choice | `getDropOperation`, allowed set | host returns `copy`, `cancel`, a value outside `allowed` | delivered `dropOperation` copy; cancel not entered; outside becomes cancel | all, sim-dt | LISTBOX-110 the host chooses the drop operation | 3 |
| LISTBOX-110 | hit testing | stack, grid, RTL | pointer over item halves and 5 px edges, outside items, empty list | `on`, `before`, `after`, root as 6.10; measured | all, geometry, sim-dt | LISTBOX-110 pointer positions map to drop targets | 4 |
| LISTBOX-110 | root fallback | invalid item target | a position whose item targets are invalid but root valid | root | all, sim-dt | LISTBOX-110 an invalid item target falls back to the root | 1 |
| LISTBOX-110 | keyboard targets | order and labels | keyboard drag; Tab and arrows | order root, before first, on, after, ...; announced labels (`dropOnItem`, `insertBefore`, `insertBetween`, `insertAfter`) from the module's messages | all, real | LISTBOX-110 keyboard drop targets are ordered and labelled | 2 |
| LISTBOX-110 | projections | `data-ui-drop-target` values | during a drag | `on`, `before` or `after` on the item, `root` on the root; cleared on exit and end | all, real or sim-dt | LISTBOX-110 the current drop position is projected | 1 |
| LISTBOX-110 | hold to activate | `ui-drop-activate` | hold over an item for 800 ms (clock); `dropActivateDelay` 100 | one activation after the delay | all, clock, real or sim-dt | LISTBOX-110 holding over an item activates it | 2 |
| LISTBOX-110 | refusal by route | no handler | route absent for the request | not delivered; verdict false | all, sim-dt | LISTBOX-110 a drop with no route is refused | 1 |
| LISTBOX-110 | direct attachment | callbacks | `onDrop` returns false; the other callbacks | refuses; others called | all, sim-dt | LISTBOX-110 direct attachment drop callbacks | 2 |

**LISTBOX-111 Post-drop feedback (P-10)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-111 | insert selects new items | selection unchanged | external drop with `insert`; the host adds two items inside the settle window | one request reason `drop` with the new keys; focus on the first new key | all, clock, sim-dt | LISTBOX-111 inserted items are selected and focused | 1 |
| LISTBOX-111 | selection changed meanwhile | no override | the host changes the selection before the window ends | no feedback request | all, clock, sim-dt | LISTBOX-111 feedback does not override a host selection change | 1 |
| LISTBOX-111 | on-item drop focus | focus the target | drop `on` item; no insertion | focus on that item | all, clock, sim-dt | LISTBOX-111 an on-item drop focuses the target | 1 |
| LISTBOX-111 | reorder focus | keeps the key | reorder; host moves DOM; focus dropped by the browser | focus on the dragged item's key | all, real | LISTBOX-111 a reorder keeps focus on the moved key | 1 |
| LISTBOX-111 | refused or cancelled | nothing | refused drop; Escape | no feedback | all, sim-dt | LISTBOX-111 refused drops give no feedback | 1 |
| LISTBOX-111 | latest wins | two drops | second drop inside the window | one feedback for the latest; the old timer is ignored | all, clock, sim-dt | LISTBOX-111 the latest drop's feedback wins | 1 |

**LISTBOX-112 Mounted subsets (`source`, P-9)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-112 | entries drive the model | order and labels | `ui-test-subset` with 200 entries | navigation, typeahead (a key not mounted) and range selection use entries; `reveal` called | all, host-subset | LISTBOX-112 the model comes from entries, not from the DOM | 3 |
| LISTBOX-112 | mounted not in entries | invalid | a mounted key absent from entries | `CollectionError` | all, host-subset | LISTBOX-112 a mounted key that is not an entry is rejected | 1 |
| LISTBOX-112 | unmounted focused key | retained | unmount the focused item | focused key kept; root is the tab stop; focus recovers when remounted | all, host-subset | LISTBOX-112 an unmounted focused key is retained | 1 |
| LISTBOX-112 | position attributes | `aria-posinset`, `aria-setsize` | mount | correct | all, host-subset | LISTBOX-112 mounted items report their position | 1 |
| LISTBOX-112 | drag targets | `reveal` | keyboard drag target on an unmounted item | `reveal` called; projection on the returned element | all, host-subset | LISTBOX-112 drop targets reveal unmounted items | 1 |
| LISTBOX-112 | real virtualizer | later family | integrate | | deferred, gap G-1 | LISTBOX-112 virtualizer integration (deferred, not counted) | 0 |

**LISTBOX-113 Commands and readouts**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-113 | `focusKey` | command | `focusKey('dog')`; disabled; absent; `null` | true and focus moves; false for disabled and absent; null focuses the root | all, real | LISTBOX-113 focusKey moves focus to an enabled key | 4 |
| LISTBOX-113 | readouts | state | `selectedKeys`, `focusedKey`, `selectionBehavior`, `isEmpty` | match the DOM at all times, after each event | all, real | LISTBOX-113 readouts match the DOM | 4 |
| LISTBOX-113 | commands no events | silent | `focusKey` | no `ui-value-request` | all, real | LISTBOX-113 commands never request selection | 1 |
| LISTBOX-113 | after destroy | stale handle | readouts and commands on a destroyed handle | commands false; readouts frozen at the last value; no throw | all, unit | LISTBOX-113 a destroyed handle is inert | 1 |

**LISTBOX-114 Direct attachment, importability and forms**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-114 | direct attach | any connected element | `attachListBox(div, options)`; interact; `update`; `refresh`; `destroy` | the same behaviour as the element; callbacks instead of events | all, real | LISTBOX-114 direct attachment behaves like the element | 1 |
| LISTBOX-114 | disconnected root | invalid | attach to a detached element | throws `attachListBox requires a connected root` | all, unit | LISTBOX-114 attachment requires a connected root | 1 |
| LISTBOX-114 | importable without a DOM | no top-level DOM access | import `/build/behaviours/listbox.js` inside a module worker | imports without error | all, unit | LISTBOX-114 the behaviour module imports without a DOM | 1 |
| LISTBOX-114 | no registration from behaviour | import | import the behaviour only | no `ui-listbox` defined | all, unit | LISTBOX-114 importing the behaviour registers nothing | 1 |
| LISTBOX-114 | form neutrality | no participation | a `<form>` containing a selected listbox, `FormData`, reset, disabled fieldset | the form's data, validity and reset are identical to the same form without the listbox | all, real | LISTBOX-114 a listbox adds nothing to a form | 1 |

**LISTBOX-115 Announcements (P-4)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LISTBOX-115 | status part | roles | with and without `status` | `role="status"`, `aria-live="polite"`, `aria-atomic`; absent part: silent and nothing injected into `body` | all, real | LISTBOX-115 announcements use only the host's status part | 2 |
| LISTBOX-115 | loading | message | `loading` becomes true | `messages.loadingMore` written once per request cycle | all, real | LISTBOX-115 loading is announced once | 1 |
| LISTBOX-115 | no results | transition | remove the last option; not at attach | `messages.noResults` once; not announced for an initially empty list | all, real | LISTBOX-115 no results is announced on becoming empty | 2 |
| LISTBOX-115 | host messages | override | `messages: {noResults: 'Nada'}` | the host text | all, real | LISTBOX-115 messages can be supplied by the host | 1 |
| LISTBOX-115 | drag messages | module | keyboard drag | start, drop and cancel messages in the status part, in the page's locale (en and one other) | all, real | LISTBOX-115 drag announcements use the module's strings | 2 |

### 11.3 Simulation boundaries

These are the places where the automated evidence is a simulation, so the report must say so:

- `sim-pointer`: touch long press, touch scroll cancel, pointer `pen`, and touch taps in an engine that cannot run `touchscreen.tap`. They dispatch real `PointerEvent`/`MouseEvent` objects to real handlers; the events are untrusted and no physical touch exists.
- `sim-ime`: composition guards use constructed `KeyboardEvent`s; no operating-system IME is involved.
- `sim-dt`: Firefox native drags (D-036) and external drops use constructed `DragEvent`s with a real `DataTransfer`. Real `ui-drag-move` is proved in Chromium and WebKit only.
- `host-subset`: a spec-defined renderer implements `source`. It proves the listbox half of the interface, not the virtualizer.
- Virtual clicks: `element.click()` from page code (`detail === 0`, no pointer type), which is how browse-mode assistive-technology activation reaches the page. It is not an assistive-technology test.
- Layout cases measure the real unstyled layout and derive expectations from it (`geometry`); the fixture asserts its own layout guard.

### 11.4 Named evidence gaps

| ID | Gap | What it would need |
| --- | --- | --- |
| G-1 | Virtualizer integration: recycling, key meaning under recycling, PageUp and PageDown extents with real virtual geometry (LISTBOX-011, 112) | The virtualizer family integrated; one more case file owner for the cross-family scenario |
| G-2 | Paging and scroll restoration inside a scrollable listbox: PageUp and PageDown by visible page, the scroll position restored on re-entry, nearest-scroll behaviour of keyboard focus (LISTBOX-003, 103) | An authored `overflow` container (a fixture stylesheet or inline style), which the unstyled boundary forbids |
| G-3 | Load-more with a scroll container other than the viewport (LISTBOX-009) | The same authored `overflow` container |
| G-4 | Native context menu and OS long-press behaviour on a physical touch device (LISTBOX-106) | A physical device |
| G-5 | Real IME composition and assistive-technology behaviour (screen reader announcements, browse-mode clicks) | Manual validation with named tools |
| G-6 | Auto-scroll of a scrollable listbox during a native drag near its edges (LISTBOX-013) | A scroll container (G-2) and real native drags |
| G-7 | Drop indicators and drag previews (appearance) | A visual rendering phase |
| G-8 | New-tab behaviour of Ctrl or Meta click on a link in WebKit (LISTBOX-006) | Engine difference: the case asserts the synthetic click carries the modifiers instead |
| G-9 | Touch availability in Firefox under Playwright (LISTBOX-005, 006) | Established by the first-hour spike; a `sim-pointer` twin runs where it is missing |

### 11.5 Transition coverage index and counts

Every row of every machine table in section 8 has at least one case. The index below maps the row groups to cases; the spec's own requirement-to-case table carries the exact titles.

| Machine rows | Cases |
| --- | --- |
| L attach, `UPDATE` (accepted, mode switch, invalid, uncontrolled defaults), `REFRESH`, `COLLECTION` (valid, removal recovery, error, recovered) | 002, 010, 012, 014, 104 |
| L focus rows (`FOCUS_IN` root and key, `FOCUS_OUT`, `HOVER`) | 003, 005, 103, 105 |
| L `NAVIGATE`, `TYPE`, `SELECT_ALL`, `ESCAPE` | 003, 004, 102 |
| L `SELECT`, `REQUEST_DONE` (committed, cancelled, waiting, stale) | 001, 002, 005, 102, 106 |
| L `ACTION`, `FOCUS_KEY`, `HIGHLIGHT`, `ACTIVATE`, `FEEDBACK`, `DESTROY` | 006, 007, 101, 111, 113, 015 |
| G `START`, `UP`, `PRESS`, `END`, `DBLCLICK`, `LONG`, `CANCEL`, `POLICY`, `DESTROY` | 005, 006, 106, 107, 015 |
| M every row | 009, 015, 115 |
| D every row | 013, 109, 110, 111 |
| Element lifecycle rows (reused) | 014, 015, 016 |

Counts are computed from the matrix by a script run at freeze (the table rows and their `n`). At draft revision 0: see 11.6.

### 11.6 Counts

Computed from the matrix at draft revision 0: **318 rows** and **464 generated cases** (3 rows are named gaps with zero cases: virtualizer integration for 011 and 112, scroll restore for 103). Brief requirements LISTBOX-001 to LISTBOX-017 account for 281 cases; the 15 requirements resolved here (LISTBOX-101 to LISTBOX-115) account for 183. Each case runs in Chromium, Firefox and WebKit (3 projects), so a full run is 1392 case executions, none retried. Rows labelled `sim-pointer`, `sim-ime`, `sim-dt` or `host-subset` are simulation evidence and the report lists them separately from `real` rows.

| Requirement | Rows | Cases |
| --- | --- | --- |
| LISTBOX-001 | 14 | 17 |
| LISTBOX-002 | 13 | 15 |
| LISTBOX-003 | 22 | 25 |
| LISTBOX-004 | 13 | 20 |
| LISTBOX-005 | 19 | 21 |
| LISTBOX-006 | 15 | 20 |
| LISTBOX-007 | 11 | 14 |
| LISTBOX-008 | 13 | 17 |
| LISTBOX-009 | 15 | 17 |
| LISTBOX-010 | 12 | 14 |
| LISTBOX-011 | 10 | 10 |
| LISTBOX-012 | 10 | 17 |
| LISTBOX-013 | 11 | 15 |
| LISTBOX-014 | 12 | 16 |
| LISTBOX-015 | 12 | 12 |
| LISTBOX-016 | 7 | 7 |
| LISTBOX-017 | 2 | 24 |
| LISTBOX-101 | 10 | 17 |
| LISTBOX-102 | 12 | 18 |
| LISTBOX-103 | 10 | 13 |
| LISTBOX-104 | 7 | 27 |
| LISTBOX-105 | 4 | 5 |
| LISTBOX-106 | 6 | 9 |
| LISTBOX-107 | 4 | 4 |
| LISTBOX-108 | 6 | 13 |
| LISTBOX-109 | 8 | 12 |
| LISTBOX-110 | 14 | 29 |
| LISTBOX-111 | 6 | 6 |
| LISTBOX-112 | 6 | 7 |
| LISTBOX-113 | 4 | 10 |
| LISTBOX-114 | 5 | 5 |
| LISTBOX-115 | 5 | 8 |

## 12. Assignment boundary

- **Allowed files** (the assignment's): `packages/design-system/src/behaviours/listbox/` (`index.ts` public entry; further files such as `model.ts` for the pure policy and selection algebra, `delegate.ts` for navigation and hit testing, `machines.ts` for L, G, M and D are allowed), `packages/design-system/src/elements/listbox.ts`, `packages/design-system/tests/browser/listbox.spec.js`, `packages/design-system/docs/components/listbox.md`, `packages/design-system/docs/implementation/contracts/listbox.md`, `packages/design-system/docs/implementation/reports/listbox.json`.
- **Forbidden shared files**: everything in the assignment's `forbiddenSharedPaths`, in particular `src/internal/*`, `src/elements/base.ts`, `tests/browser/support/*`, `src/index.ts`, `package.json`. Any change to them is returned as an ISSUE (13.1), not made.
- **One component browser file**: `tests/browser/listbox.spec.js`. It may import `/build/testing/dnd.js` and `/build/testing/diagnostics.js` (existing entries).
- **Behaviour module exports** (public, importable without a DOM): `attachListBox`, the option, handle, request and detail types, `ListBoxStructureError`, and the pure helpers `itemPolicy`, `selectionAfter`, `extendRange`, `eligibleDropOperation`, `dropTargetAtPoint` for the `unit` cases and for later collection families. Re-exports of `dnd.ts` are types only (drop-zone A-1).
- **Expected commands** (conventions section 10, port 43225, one Playwright worker):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43225 KEEL_TEST_OUTPUT=test-results/listbox npx playwright test -c playwright.config.js tests/browser/listbox.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43225 KEEL_TEST_OUTPUT=test-results/listbox npx playwright test -c playwright.config.js tests/browser/listbox.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/listbox src/elements/listbox.ts tests/browser/listbox.spec.js
```

- **Documentation output**: `docs/components/listbox.md`, a consumer page in the style of `docs/components/drop-zone.md` (markup, options, events, public state, keyboard and screen-reader use, loading, drag and drop, limits, evidence), every example coming from a fixture in the spec.
- **Evidence output**: `reports/listbox.json` in the `templates/worker-report.json` shape, with browser projects actually run, the spike results (touch, native drags per engine), simulation labels and the gaps of 11.4.
- **Blocked dependencies**: none for the roving-mode listbox once the issues of 13.1 are answered. `deferred` rows wait for the virtualizer. P-8 (virtual focus) and P-9 (mounted subsets) need the orchestrator's decision before implementation of 101 and 112.

## 13. Differences, proposals, issues and approval

### 13.1 Issues that need an orchestrator decision (contract issues)

Each issue gives the exact proposed interface, the fallback the worker will implement if it is declined, and the requirement IDs affected.

**LB-01 Range extension in `collection.ts` (K09).** `applySelection(..., 'extend', ...)` replaces the whole selection with the range from the anchor, so a non-contiguous selection made with modifiers is lost on a Shift gesture, and it tracks no `current` end. The source's `extendSelection` replaces only the old range and keeps other keys. Proposed addition (no change to `applySelection`):

```ts
export interface RangeResult extends SelectionResult { readonly current: string | null }
export function extendSelection(
  policy: SelectionPolicy, selection: Selection, anchor: string | null, current: string | null,
  toKey: string, order: readonly string[], selectable: (key: string) => boolean,
): RangeResult;   // semantics of listbox 5.3 `extend`
```

Fallback: the same function in `behaviours/listbox/model.ts`, exported as `extendRange`. Affects 102, 001, 002.

**LB-02 A shared collection keyboard delegate (K05, K08).** Grid-list, tree, table, menu and tag-group need the same `below/above/leftOf/rightOf/first/last/page/search` logic over keys with disabled handling and RTL. Proposed `src/internal/list-delegate.ts`:

```ts
export interface DelegateEntry { readonly key: string; readonly textValue: string; readonly disabled: boolean }
export interface ItemRect { x: number; y: number; width: number; height: number }
export interface ListDelegateOptions {
  entries(): readonly DelegateEntry[];                       // navigable order, already filtered for rendered items
  rect(key: string): ItemRect | null;                        // DOM layout delegate geometry (6.4.1)
  visible(): ItemRect | null; content(): { width: number; height: number } | null; scrollable(): boolean;
  layout: 'stack' | 'grid'; orientation: 'vertical' | 'horizontal'; direction(): 'ltr' | 'rtl';
  disabledBehavior: 'all' | 'selection';
}
export interface ListDelegate {
  first(): string | null; last(): string | null;
  below(key: string): string | null; above(key: string): string | null;
  rightOf?(key: string): string | null; leftOf?(key: string): string | null;   // undefined for a vertical stack
  pageBelow(key: string): string | null; pageAbove(key: string): string | null;
  search(text: string, from?: string | null): string | null;
}
export function createListDelegate(options: ListDelegateOptions): ListDelegate;
```

Fallback: private copy in `behaviours/listbox/delegate.ts`. Affects 003, 004, 101.

**LB-03 Locale-aware typeahead (K06, K19).** `createTypeahead` compares with `toLowerCase().startsWith`. The source uses an `Intl.Collator` (`usage: search`, `sensitivity: base`) for the nearest `lang`. Proposed: `createTypeahead(scope, timeout?, options?: { locale?: string | (() => string) })` using a cached collator over prefix slices, same `search` signature. Fallback: SD-15 (NFD, strip combining marks, lower case, in the caller). Affects 004 (the conditional locale case).

**LB-04 Load-more sentinel service (K18).** A shared `observeSentinel` is needed by menu, select, combobox, grid-list, tree, table and tag-group loaders. Proposed `src/internal/sentinel.ts`:

```ts
export interface SentinelOptions { scrollOffset: number; onChange(visible: boolean): void }
export interface SentinelHandle { rebuild(): void; destroy(): void }   // the observer is counted in 'observers'
export function observeSentinel(scope: Scope, element: Element, options: SentinelOptions): SentinelHandle;
```

with the scroll-parent resolution and margin rule of 6.11. Fallback: private helper. Affects 009.

**LB-05 State extension registration (K29).** Register `'data-ui-layout': ['stack', 'grid']` in `STATE_EXTENSIONS`. Optionally also `'data-ui-selection-behavior': ['toggle', 'replace']` if the runtime behaviour should be projected (the source only exposes it as a render value); the contract currently does not project it. Affects 108.

**LB-06 Shared collection vocabulary.** Confirm, for every collection family (grid-list, tree, table, tag-group, menu, select, combobox), the selection `reason` vocabulary (`pointer`, `touch`, `pen`, `keyboard`, `virtual`, `select-all`, `escape`, `focus`, `drop`), the `ui-action` detail (`key`, `reason`, `element`, `href`, modifier keys) dispatched on the item, and the part vocabulary (`item`, `section`, `header`, `empty`, `load-more`, `status`, `label`, `description`). No new event name is needed. Affects 001, 006.

**LB-07 Drag and drop module additions (frozen interface A-8).** Two optional, backward-compatible additions: (a) `DropTargetSpec.getDropOperation?(types, allowed, target, session: { isInternal: boolean; keys: ReadonlySet<string> | null })`, so eligibility does not have to call `observeDragSession` inside a pure policy; (b) `CollectionDropDelegate.initialTarget?(types: DragTypes, isValid: (target: DropTarget) => boolean): DropTarget | null`, used when a keyboard session enters the collection (the source's default is after the focused key or the last selected key, `useDroppableCollection.onDropEnter`). Fallback: (a) read `observeDragSession(...)()` in the target spec; (b) the session enters at the first valid target of `targets()` (SD-16). Affects 110, 111.

**LB-08 Press service for collections (K02).** Items are dynamic; one `attachPress` per pressable item means six listeners and a machine each, created and destroyed on every reconcile. Proposed optional `attachDelegatedPress(root, scope, { resolve(target): { element, disabled? } | null, ...PressOptions })`, one handle for the whole root, plus an optional `PressOptions.longPress?: { threshold: number; pointerTypes: readonly PointerKind[]; onLongPress(detail) }` implementing the source's threshold timer, `contextmenu` and click suppression. Fallback: per-item handles (6.3) and a local long-press in G (8.2). Affects 005, 106.

**LB-09 Virtual focus and mounted subsets (P-8, P-9).** `virtualFocus` (6.6) and `source` (6.12) are written for consumers that do not exist yet (combobox, select, autocomplete, virtualizer). The orchestrator should confirm the shapes with those families, and may prefer to lift `ListBoxCollectionSource` into `collection.ts` as `CollectionSource`. If declined, rows 101 and 112 are removed and the listbox ships roving mode with DOM-derived collections only.

**LB-10 Messages and locales for loading and no results (P-4).** There is no source string for these two messages and no message catalogue service (the same gap as DZ-16 before the strings were ported). English defaults ship; other locales come from the host through `messages`. Confirm or ask for a different policy (for example no default text, so nothing is announced unless the host supplies one).

**LB-11 Platform and modifier helpers (K06).** The non-contiguous modifier (Alt on Apple, Ctrl elsewhere), the control modifier (Meta on Apple, Ctrl elsewhere) and the Apple test are needed by every collection, and `dnd.ts` has a private copy of the Apple test. Proposed in `navigation.ts`: `isApplePlatform(): boolean`, `isControlModifier(event: { ctrlKey: boolean; metaKey: boolean }): boolean`, `isNonContiguousModifier(event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean`. Fallback: private helpers.

**LB-12 `scanCollection` and owned `aria-disabled`.** `CollectionItem.disabled` reads `[aria-disabled="true"]`, which includes the attribute a controller wrote itself (7.2). Proposed optional parameter `scanCollection(root, selector, sectionSelector?, options?: { isDisabled?(element: HTMLElement): boolean })`. Fallback: the listbox classifies disabled state itself and ignores `CollectionItem.disabled`. Low priority.

### 13.2 Proposals (Keel decisions, not in the source or the brief)

| ID | Proposal | Why | If rejected |
| --- | --- | --- | --- |
| P-1 | `disabledBehavior: 'all' \| 'selection'` option (not a `ListBoxProps` member) | LISTBOX-007 asks for the disabled all and selection policies; they live in the stately manager and are reachable in Adobe's API only through other collections | LISTBOX-007 reduces to `all`; rows for `selection` and `data-ui-unavailable` are removed |
| P-2 | An action exists by declaration: option `actions` and item `data-ui-action` (direct attachment derives `actions` from `onAction`) | The source decides primary versus secondary action semantics by whether `onAction` was passed; a DOM listener cannot be detected | No declaration: every item is treated as having no action, so actions only fire for link items |
| P-3 | The load-more request is single-flight (6.11) | LISTBOX-009 requires it; the source calls on every intersecting report | Source behaviour: every intersecting report calls the host (LISTBOX-009 reduces to the observer rebuild rule) |
| P-4 | Announcements for loading and no results to the host `status` part (6.13) | The audit asks for no-results announcements | Remove 115 rows for these messages |
| P-5 | Strict structure: section keys required, interactive descendants rejected at attach (2.5) | The brief asks to reject or diagnose | Diagnose only (report, keep operating) |
| P-6 | `empty` means zero options, not zero collection nodes | The source counts sections and loader nodes as non-empty | Source definition |
| P-7 | Hidden (`hidden` or inert ancestor) items stay in the full collection for `'all'` and are not navigable | Filtering should not change what select all means (the source keeps a full collection for filtered `'all'`) | Hidden items are treated as absent |
| P-8 | Virtual focus commands (6.6) | The brief names an "existing input owner for virtual focus" | LB-09 |
| P-9 | `source` option for mounted subsets (6.12) | The brief says a renderer may supply mounted subsets | LB-09 |
| P-10 | Post-drop feedback adopted (6.10) | It is source behaviour and gives keyboard users confirmation | The host selects and focuses itself; LISTBOX-111 removed |

### 13.3 Source differences (orchestrator-classified, not user-approved)

| ID | Difference | Cases |
| --- | --- | --- |
| SD-1 | Keys are strings; numbers are coerced and `1` equals `"1"` (source `Key = string \| number`) | 001, 011 |
| SD-2 | No React contexts (`ListBoxContext`, `ListStateContext`); the handle's readouts replace `ListState` | 113 |
| SD-3 | Selection changes are a cancelable `ui-value-request` plus a committed `ui-value-change` (source: one `onSelectionChange` after the fact; controlled refusal is natural, uncontrolled veto is new) | 002 |
| SD-4 | Press phases are not public events; `onPress*`, `onHover*`, `onKey*`, `onFocus*` are native events. `PressEvent.continuePropagation` has no counterpart (D-022) | 005 |
| SD-5 | Links open through a synthetic click on the anchor, not through a `RouterProvider`; `routerOptions` is not supported | 006 |
| SD-6 | Arrow onto a link item in `override` mode still prevents the key's default (the source returns false and lets it through); `empty` means zero options | 003, 008 |
| SD-7 | Text selection is suppressed with a cancelled `selectstart` during a press instead of the source's `user-select` style write; `mousedown` on the root element is prevented as in the source | 005 |
| SD-8 | Drag and drop options are `dragAndDrop` plus flat callbacks; `renderDragPreview` and `renderDropIndicator` and `pointerDragSource: 'handle'` are not offered (no buttons in options); the drag preview is the browser's image | 013, 109 |
| SD-9 | `data-hovered` is not projected and hover styling is not suppressed for non-interactive items (the source disables hover tracking when an item cannot be selected, acted on or dragged); use `:hover` and the `disabled` token | 108 |
| SD-10 | `data-selection-mode` is not projected (the host owns the `selection-mode` attribute) | 108 |
| SD-11 | Section keys are required (the source generates one) | 008 |
| SD-12 | Invalid keys or interactive content that appear after a successful attach are reported once and the last valid snapshot is kept (the source cannot have them: React builds the collection) | 012, 014 |
| SD-13 | `UNSTABLE_*` options of the hooks are not adopted | none |
| SD-14 | `ui-load-more` is single-flight, `data-ui-result` is not written, and `direction: 'start'` does not exist for ListBox (matches `Omit<..., 'direction'>`) | 009 |
| SD-15 | Without LB-03, typeahead is accent- and case-insensitive by NFD normalisation, not by a locale collator | 004 |
| SD-16 | Without LB-07 (b), a keyboard drag enters the collection at the first valid target, not after the focused key | 110 |
| SD-17 | Item `aria-disabled` is not written under `disabledBehavior: 'selection'` (source parity) so assistive technology gets no cue; `data-ui-unavailable` is the styling hook | 007 |
| SD-18 | The D-006 difference for Enter does not apply: option elements are not native buttons, so keyboard activation comes from the press phases, and for link items from the browser's own click | 006 |

### 13.4 Native equivalents and exclusions

Native: focus events (`focusin`/`focusout`), hover (`:hover`, `pointerenter`), key and pointer listeners for the host's `on*` handlers, `<a>` link attributes, `dir`, `lang`, `hidden`, `inert`, `aria-label` family, `id`. Excluded as framework or appearance: contexts, `render`, `slot`, `className`, `style`, render-prop functions, `routerOptions`, `suppressHydrationWarning`, the selection indicator, drop indicators and drag previews. A ListBox inside a Select or ComboBox popup is the consumer's composition (13.1 LB-09), not part of this family.

### 13.5 What this draft relies on that the worker could not check

- `observeDragSession(scope, doc)()` returns `source` and `keys` for a native drag at `dragover` time on the target (needed by eligibility; LB-07 would remove the dependency).
- `attachPress` per item scales to a few hundred items and does not suppress clicks for items it was not attached to (not attached means the host's clicks pass through).
- A synthetic `click` dispatched on an `<a>` navigates in Chromium, Firefox and WebKit from within the original user activation, and carries modifier keys in Chromium and Firefox (WebKit is a recorded engine difference).
- A zero-area `IntersectionObserver` target reports `isIntersecting` when edge-adjacent in all three engines, and a percentage `rootMargin` is relative to the viewport for a viewport root.
- Cancelling `selectstart` stops shift-click and double-click text selection in all three engines.
- `<samp>` items in a width-limited table cell wrap into a stable grid in all three engines with equal-width cells (the layout guard exists because this may need a different fixture).
- Chromium may fire `focusout` with a null `relatedTarget` when the focused element is removed (recent versions) and the other engines do not; the recovery rule is written to work either way by remembering the focused key on such a `focusout` until the next reconcile.
- Playwright `hasTouch` and `touchscreen.tap` availability in Firefox (G-9).

### 13.6 Changes to existing Keel code

None. There is no existing listbox in the repository. `behaviours/combobox`, `menu`, `tabs`, `tree` and `elements/*` are untouched. The orchestrator adds the package `exports` entries `./behaviours/listbox` and `./elements/listbox` at integration, and registers `data-ui-layout` (LB-05).

### 13.7 Approval state

`contract-ready` is not set. Awaiting the orchestrator: decisions on LB-01 to LB-12, P-1 to P-10 and the classification of SD-1 to SD-18. The draft is complete enough to implement against once those are answered; nothing is silently approved.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 4ad716d. These amendments override anything above that conflicts with them. Every shared-service issue was implemented centrally with the proposed interface (decision D-045) and proved by FOUNDATION-038 to 042; do not write the fallbacks.

- **A-1 (LB-01).** Use `extendSelection(policy, selection, anchor, current, toKey, order, selectable)` from `src/internal/collection.ts` (returns `RangeResult` with `current`).
- **A-2 (LB-02).** Use `createListDelegate` and `itemRect` from `src/internal/list-delegate.ts` (interface as proposed, plus an optional `startsWith` for search).
- **A-3 (LB-03).** `createTypeahead(scope, timeout, { locale })` matches with an `Intl.Collator` (`usage: 'search'`, `sensitivity: 'base'`); pass `() => localeOf(root)`. SD-15 is withdrawn.
- **A-4 (LB-04).** Use `observeSentinel(scope, element, { scrollOffset, onChange })` from `src/internal/sentinel.ts` with your single-flight rule on top.
- **A-5 (LB-05).** `data-ui-layout` (`stack`, `grid`) is registered. `data-ui-selection-behavior` is not; do not project it.
- **A-6 (LB-06).** The collection vocabulary is confirmed as written and recorded for every collection family (decision D-046).
- **A-7 (LB-07).** `getDropOperation(types, allowed, target, session: DropSessionInfo)` and `CollectionDropDelegate.initialTarget(types, isValid)` exist in `dnd.ts`. Implement `initialTarget` with the source rule (after the focused key, else after the last selected key). SD-16 is withdrawn.
- **A-8 (LB-08).** `PressOptions.longPress { threshold, pointerTypes, onLongPress }` exists; use it with per-item `attachPress`. `attachDelegatedPress` is declined: one handle per rendered item is acceptable because virtualisation bounds rendered items.
- **A-9 (LB-09).** `virtualFocus` (P-8) and the mounted-subset `source` (P-9) are approved in the listbox module as the documented surface that combobox, select, autocomplete and virtualizer will consume. Keep LISTBOX-101 and 112.
- **A-10 (LB-10).** English defaults for the loading and no-results messages, overridable through `messages`, are accepted (the source has no strings for them).
- **A-11 (LB-11, LB-12).** Use `isApplePlatform`, `isControlModifier` and `isNonContiguousModifier` from `navigation.ts`, and `scanCollection(..., { isDisabled })` to ignore your own `aria-disabled` writes.
- **A-12.** P-1 to P-10 are accepted as orchestrator-classified Keel decisions; SD-1 to SD-18 (except the withdrawn SD-15 and SD-16) are recorded as compatibility differences, not user-approved deviations.
- **A-13 (G-1).** The virtualised-listbox scenario is owned by the virtualizer family's spec when it is implemented; your G-1 row stays a named gap here.
- **A-14.** Under heavy machine load WebKit pointer input can be lost (decisions D-039, D-043). If one WebKit pointer case fails, repeat it alone before treating it as a defect; prefer keyboard input where a requirement is not about the pointer.
- **A-15.** Before implementing: delete your untracked draft of this contract, then `git merge --ff-only components/implementation`.

## Orchestrator correction (revision 2)

- **A-R2-1 (virtual-mode hover, source parity).** React Aria's `useOption` moves the focused key on hover whenever `shouldFocusOnHover` is set and focus is not visible, with or without virtual focus. The listbox `HOVER` transition previously ignored virtual mode. It now accepts it: it moves `focusedKey` and projects the highlight and `aria-activedescendant` exactly as `highlight()` does, with no DOM focus or scroll effect. Touch, inert and absent items stay excluded, and the keyboard-modality guard applies in both modes. Four LISTBOX-105 cases cover it (combobox commit `b8ce5fc`).
- **A-R2-2 (model location).** The pure collection model now lives in `src/internal/collection-model.ts` (with a `linkBehavior` option), and `CollectionSource`/`CollectionSourceEntry` in `src/internal/collection.ts`, for reuse by grid-list (commit `dec8494`). Listbox behaviour is unchanged: its spec passed unmodified after the move.
