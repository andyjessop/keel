# DropZone and drag and drop

`ui-drop-zone` is a labelled area that accepts dragged items from the pointer, from a keyboard drag session and from the clipboard. It hands the host one cancelable `ui-drop` request that carries typed items. It never uploads, fetches, moves or deletes anything: what a drop means is the host's decision.

The same work is done for collections by the shared module `src/internal/dnd.ts`. DropZone is its first user. This page covers DropZone first, then how a collection (listbox, grid list, table, tree) uses the module. Every example below comes from a fixture in `tests/browser/drop-zone.spec.js`, so each one is exercised in Chromium, Firefox and WebKit.

## Markup

```html
<ui-drop-zone id="attachments">
  <button type="button" data-ui-part="drop-control">Drop or paste attachments</button>
  <div>Drop files here</div>
  <div data-ui-part="status"></div>
</ui-drop-zone>
```

- `drop-control` is required and must be a native `<button>`. It is the paste target and the place keyboard focus lands during a keyboard drag. The host may hide it visually.
- `status` is optional. It is a persistent, empty container the component uses as a live region for announcements. Without it, announcements are silent and nothing is added to the page.
- If the control has no text, no `aria-label` and no `aria-labelledby`, the component writes `aria-label="DropZone"` (localised) and removes it again if the host later supplies a name.
- Clicking the zone outside any focusable child moves focus to the control.

Without JavaScript the markup is an ordinary button and some text. Direct attachment works on any connected element:

```js
import { attachDropZone } from '@keel/design-system/behaviours/drop-zone';

const handle = attachDropZone(root, {
  acceptedDragTypes: ['image/*'],
  onDrop: (request) => upload(request.value),   // return false to refuse
});
handle.update({ disabled: true });   // a complete snapshot; omitted fields revert to defaults
handle.cancel();                     // abandon a pending readItems call
handle.destroy();                    // idempotent
```

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `disabled` (attribute `disabled`) | `false` | The zone and its control are disabled. A `disabled` attribute written by the host on the control also disables the zone. |
| `acceptedDragTypes` | `'all'` | `'all'` or an array of types. `'image/*'`, `'*/*'` and `DIRECTORY_DRAG_TYPE` work. Anything else throws `TypeError`. |
| `getDropOperation(types, allowed)` | first allowed | Return `'copy'`, `'move'`, `'link'` or `'cancel'`. `allowed` is in the order `move`, `copy`, `link`. An answer outside `allowed` becomes `'cancel'`. |
| `readItems(items, {signal, reason, dropOperation})` | none | Optional. Read asynchronously before delivery. Resolve with replacement items or nothing. |
| `dropActivateDelay` (attribute `drop-activate-delay`) | `800` | Milliseconds of holding a drag over the zone before `ui-drop-activate`. A negative or non-finite value falls back to 800. |
| `messages` | English or the page language | Overrides for announcement and description strings. |

## Events

All events bubble, are composed and are dispatched on the zone. Listeners on an ancestor also hear nested zones, so check `event.target`.

| Event | Cancelable | `detail` |
| --- | --- | --- |
| `ui-drop-enter` | no | `{x, y, target, dropOperation, modality}` |
| `ui-drop-move` | no | same as enter, only when the pointer moved |
| `ui-drop-exit` | no | `{x, y, target, modality, reason}`; `reason` is `leave`, `drop`, `cancel`, `ineligible`, `disabled` or `target-changed` |
| `ui-drop-activate` | no | `{x, y, target, modality}` after the hold delay, or Alt+Enter during a keyboard drag |
| `ui-drop` | yes | `{value, reason, dropOperation, target, x, y, isInternal, keys}` |

`value` is an array of drop items. `reason` is `drop`, `keyboard`, `virtual` or `paste`. `x` and `y` are relative to the zone's border box. For a keyboard drop and a paste they are the centre of the zone.

```js
zone.addEventListener('ui-drop', async (event) => {
  for (const item of event.detail.value) {
    if (item.kind === 'file') upload(await item.getFile());
    else if (item.kind === 'text') save(await item.getText('text/plain'));
    else if (item.kind === 'directory') for await (const entry of item.getEntries()) queue(entry);
  }
  // event.preventDefault() refuses the drop
});
```

Calling `preventDefault()` refuses the request. For a drag that started in a registered source the source is told `dropOperation: 'cancel'`. For an operating-system drag the browser has already reported its own outcome and cannot be changed.

### Drop items

- `text`: `{kind: 'text', types: Set<string>, getText(type)}`. Asking for a type that is not in `types` rejects with `RangeError`.
- `file`: `{kind: 'file', name, type, getFile(), getText()}`. A file with no known type has `type: 'application/octet-stream'`.
- `directory`: `{kind: 'directory', name, getEntries()}`, an async iterable of file and directory items.

The data is captured synchronously during the native event, so the accessors still work after the event has finished.

### The read phase

With `readItems`, the zone shows `data-ui-activity="loading"` while the promise is pending and delivers one `ui-drop` when it resolves. A new drop or paste while one is pending aborts the earlier read (latest drop wins). `zone.cancel()`, disabling the zone or removing it aborts the read as well. A rejection leaves `data-ui-result="error"` and `zone.readError`. A drop from a registered source reports its outcome to that source when the drop happens, before an asynchronous read finishes, so a host that must confirm a move after asynchronous work should keep its data until it is done.

## Public state

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-ui-ready` | zone | `true` once attached, `false` while parts are missing or invalid |
| `data-ui-state="disabled"` | zone | disabled |
| `data-ui-activity` | zone | `idle`, or `loading` while `readItems` is pending |
| `data-ui-result` | zone | `none`, `success`, `error` or `cancelled` (the latest drop) |
| `data-ui-drop-target="root"` | zone | an eligible drag or keyboard target is on the zone |
| `data-ui-dragging="true"` | source | the element is the source of an active drag |
| `data-ui-drop-target="on\|before\|after"` | collection item | the current drop position |

Hover and focus are not projected. Use `:hover`, `:focus-within` and `:focus-visible`.

## Keyboard and screen reader use

A keyboard drag is started by a source (below). While it runs:

- Tab and Shift+Tab move between valid drop targets and the source. Leaving the last target returns to the source, which is how a keyboard user cancels without Escape.
- Enter drops, Alt+Enter activates, Escape cancels and puts focus back on the source.
- Everything outside the source and the valid targets is hidden from assistive technology with `aria-hidden="true"`, including elements added while the drag runs, and restored afterwards unless the host changed the attribute in the meantime.
- Keyboard, click and pointer events are kept from the rest of the page, and focus cannot leave the session.
- A click with no pointer (what browse-mode screen readers send) on a target drops, and on the source cancels.
- The zone is described to assistive technology with `aria-description` while the session runs. Start, drop and cancel are announced through the source's status part, or the zone's if the source has none.

Order of targets: the zone that contains the source first, otherwise the nearest, then document order. The order is fixed for the length of the session.

## Paste

With focus on the control (or any non-editable content in the zone), paste delivers one `ui-drop` with `reason: 'paste'` and `dropOperation: 'copy'`. Paste into an input or editable element inside the zone keeps its native behaviour. Paste is checked against `acceptedDragTypes` and `getDropOperation(types, ['copy'])` and ignored when refused or disabled.

## Languages

Announcements and descriptions come from the drag-and-drop strings of the pinned React Aria release for 34 locales (`src/internal/dnd-strings.ts`, Apache-2.0, Adobe). The locale is the nearest `lang` attribute, then the document's, then the browser's. `messages` overrides single strings. Keel adds `pasteComplete`, which Adobe does not have: it is "Paste complete." in English and the locale's drop-complete string elsewhere.

## Limits

- A keyboard session works inside one document. Native drags between documents are external drags for the target.
- A drop nobody owns (a disabled or ineligible zone with no eligible ancestor) is not prevented, so the browser may navigate to a dropped file. Add a page-level guard if that matters.
- Real operating-system file drags, real clipboards from other applications and assistive technology are not covered by the automated suite. See the report for the simulation boundaries.

## Using `dnd.ts` from a collection

A collection owns its data and its item elements. `dnd.ts` owns the drag session. The two meet at three small interfaces.

**1. A draggable item or handle.** Register one source per item with `registerDragSource(life, spec)` inside the collection's own lifetime, so items do not each become instance roots.

```js
const handle = dnd.registerDragSource(life, {
  element: item,                                 // focus anchor and, by default, the native draggable
  getItems: () => [{ 'text/plain': item.textContent }],
  getAllowedDropOperations: () => ['move', 'copy'],
  keys: () => selectedKeys,                      // a ReadonlySet<string> of data-ui-key values
  collection: root,                              // a drop on the same root is internal
  startKeys: 'Alt+Enter',                        // keep Enter for the row's own action
  announcer,                                     // the collection's status part (add `region` so it stays visible)
  onDragStart: (detail) => emit(root, 'ui-drag-start', detail),   // false vetoes
  onDragEnd: (detail) => emit(root, 'ui-drag-end', detail),
});
```

**2. A droppable root.** Register one target with a `CollectionDropDelegate` that maps points and keys to targets:

```js
dnd.registerDropTarget(life, {
  element: root,
  collection: {
    targets: () => [{ type: 'root' }, ...itemTargets()],     // keyboard order
    has: (target) => target.type === 'root' || hasKey(target.key),
    reveal: (target) => elementFor(target),                  // mount and scroll first if virtualised
    label: (target) => labelFor(target),
    targetAtPoint: (x, y, isValid) => hitTest(x, y, isValid),
    orientation: 'vertical',
  },
  acceptedDragTypes: ['text/plain'],
  getDropOperation: (types, allowed, target) => (target.type === 'root' ? 'cancel' : allowed[0]),
  acceptsItemDrop: (target, types) => canNest(target.key),
  announcer,
  onDropEnter: (detail) => emit(root, 'ui-drop-enter', detail),
  onDrop: (request) => emit(root, 'ui-drop', request),       // false (cancelled) refuses
});
```

While a target is current, `dnd.ts` writes `data-ui-drop-target` (`on`, `before`, `after` or `root`) on the element `reveal` returns. Call `handle.refresh()` whenever the item set changes (the element base does this for ordinary DOM changes): a target that has disappeared is replaced by the first valid one.

**3. Routing.** Turn the request into the right host handler:

```js
dnd.dispatchDrop(request, { onReorder, onMove, onInsert, onItemDrop, onRootDrop }, sameParent);
```

`onDrop` overrides all the others. Between items, an internal move goes to `onReorder` when the parent does not change and to `onMove` otherwise. The route is `null` when no handler can take the drop; treat that as a refusal.

`dnd.observeDragSession(scope, document, listener)` tells a collection whether a drag is active (for example to hide selection controls). The collection never changes its own data: an outcome arrives in `ui-drag-end`, and the host removes or reorders rows itself.

## Evidence

The suite uses real trusted drags between elements of the page, real keyboard input, and, where an engine or the platform cannot produce the input, labelled simulations (constructed `DataTransfer`, stub transfers for directories, virtual clicks). Case titles say `(real native drag)`, `(sim-dt)`, `(stub)`, `(virtual)`, `(keyboard)` or `(unit)`.
