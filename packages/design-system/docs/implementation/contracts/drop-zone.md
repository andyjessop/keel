# DropZone implementation contract (with shared module `src/internal/dnd.ts`)

Status: **DRAFT revision 0, written by the assigned worker. Not frozen.** The orchestrator freezes this file, records its hash in `status.json` and then tells the worker to implement. Everything marked **PROPOSAL**, **SIMULATION** or **ISSUE** needs an orchestrator decision; the worker cannot approve its own omissions (section 14).

Reading order: sections 1 to 6 describe DropZone as a component. Section 7 is the shared drag-and-drop module that DropZone owns on behalf of the collections. Sections 8 to 11 give ownership, machines and projections. Section 12 is the acceptance matrix. Sections 13 and 14 are the assignment boundary and the differences and issues register.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `drop-zone`, DropZone |
| Owned parts | `DropZone` (root, `drop-control` part, `status` part) |
| Owned shared capability | `src/internal/dnd.ts`: K22 drag and drop with keyboard parity, and the transfer and clipboard half of K23 |
| Other capabilities consumed | K04 (modality), K06 (keyboard policy), K17 (announcements), K28 (attachment lifecycle), K29 (state projection) |
| Tag, entry | `ui-drop-zone`; browser entry `/build/elements/drop-zone.js`; direct attachment `/build/behaviours/drop-zone.js` |
| Implementation level | 4 (composite interaction). The drop surface and its focusable control use native HTML; added behaviour is flat machines |
| Contract revision, hash | revision 0, hash `null` (set at freeze) |
| Target repository base | `e4d13af1991615ae6609ac578dd7b6b62fceccff`, branch `comp/drop-zone` |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Shared rules hash | `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract hash | `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions hash | `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief hash | `cc063f9015040358721d96d84a919541ec41ac4a5add73f598d4729dfa20a928` |
| Dependencies | none (no component prerequisites) |

Source symbols and links (all at the pinned commit):

- Component: `DropZone`, `DropZoneContext`, `DropZoneProps`, `DropZoneRenderProps` in [react-aria-components/src/DropZone.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DropZone.tsx).
- Behaviour read for this contract: [react-aria/src/dnd/useDrop.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/dnd/useDrop.ts), `useDrag.ts`, `DragManager.ts`, `useClipboard.ts`, `utils.ts`, `constants.ts`, `useVirtualDrop.ts` in the same directory, and the `dnd` messages in `packages/react-aria/intl/dnd/en-US.json`.
- Types: [@react-types/shared/src/dnd.d.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/dnd.d.ts).
- Collection-facing option set: `useDragAndDrop.tsx` and `DragAndDrop.tsx` in react-aria-components.
- Audit chapters: "FileTrigger and DropZone", "Drag and drop", and "Drag and drop and clipboard" in `docs/component-kit/reference/react-aria-audit.md`.

Nothing in this contract relies on the Adobe source beyond what the pinned files above state. Where Keel differs, section 14 says so.

### 1.1 What is being built, in one paragraph

DropZone is a labelled area that accepts dragged items from the pointer, from a keyboard drag session and from the clipboard, and hands the host one cancelable `ui-drop` request containing typed items. It never uploads, fetches, deletes or moves anything. The same file also owns the module that every collection will use for the same job (draggable items, item/before/after/root drop targets, reordering, keyboard parity, announcements), so that DropZone and the collections cannot disagree about how a drag session behaves. The module is specified in full in section 7 and proved through DropZone plus a small test-only draggable source and a test-only collection that the spec defines.

### 1.2 Evidence kinds used in this contract

Playwright can produce real pointer drags between elements of one page, but it cannot produce an operating-system file drag or a real clipboard from another application. Every acceptance row therefore carries one of these labels, and the report must repeat them:

| Label | Meaning |
| --- | --- |
| `real` | Trusted Playwright input (keyboard, mouse, `mouse.down/move/up` that makes the browser run its own native drag). The page code does not dispatch the drag events. |
| `sim-dt` | **SIMULATION.** The test dispatches `DragEvent` or `ClipboardEvent` objects constructed with a real `DataTransfer` (`new DataTransfer()`, `items.add(...)`). Real event handlers run; the events are untrusted and carry no operating-system data. |
| `stub` | **SIMULATION.** A plain `Event` whose `dataTransfer` property is a hand-written object implementing the parts of `DataTransfer` the module reads. Used only for things a browser cannot construct: directories (`webkitGetAsEntry` returning a directory entry) and Safari's empty-`items` file drag. |
| `unit` | A pure exported function called inside the page with literal arguments. |
| `clock` | Uses the file's controlled clock (`suite.advance`) for a timer or animation frame. Combined with any label above. |

A `real` row names a `sim-dt` twin when an engine cannot run it for real. The worker proves at the start of implementation (a one-hour spike) which of Chromium, Firefox and WebKit run Playwright's native drag between two elements of the harness page. An engine that cannot is recorded as a named evidence gap for the `real` rows, and the twin then counts as simulation evidence only. It is never reported as real.

## 2. Public anatomy

### 2.1 Element form

```html
<ui-drop-zone id="attachments" aria-labelledby="attachments-hint">
  <button type="button" data-ui-part="drop-control" aria-labelledby="attachments-hint">
    Choose or paste attachments
  </button>
  <p id="attachments-hint">Drop files here</p>
  <div data-ui-part="status"></div>
</ui-drop-zone>
```

```js
import '/build/elements/drop-zone.js';

const zone = document.getElementById('attachments');
zone.options = {
  acceptedDragTypes: ['image/*', 'text/plain'],
  getDropOperation: (types, allowed) => (types.has('image/*') ? 'copy' : 'cancel'),
  readItems: async (items, { signal }) => items,       // optional, section 5
};
zone.addEventListener('ui-drop', (event) => {
  const { value: items, dropOperation, reason } = event.detail;
  for (const item of items) upload(item);               // host work; never done by the component
  // event.preventDefault() refuses the drop (section 6.3)
});
```

### 2.2 Direct attachment form

```js
import { attachDropZone } from '/build/behaviours/drop-zone.js';

const handle = attachDropZone(document.querySelector('#plain-root'), {
  acceptedDragTypes: 'all',
  onDrop: (request) => { upload(request.value); },       // return false to refuse
});
handle.update({ disabled: true });   // complete snapshot; omitted fields revert to defaults
handle.cancel();                     // abandons a pending readItems operation
handle.refresh();
handle.destroy();                    // idempotent
```

### 2.3 Parts and selectors

| Part | Selector (instance-scoped, uses `part`/`optionalPart`/`owned`) | Required | Repeated | Rules |
| --- | --- | --- | --- | --- |
| Root | the `ui-drop-zone` element, or the connected element passed to `attachDropZone` | yes | no | Receives the native drag listeners, the clipboard listener, the click-to-focus listener and all projections. `data-ui-root="drop-zone"` is written by the lifetime. |
| `drop-control` | `[data-ui-part="drop-control"]` | yes | exactly one | A host-supplied **native `<button type="button">`**. It is the keyboard drop affordance, the paste target and the focus target of a keyboard drag session. It may be visually hidden by the host; the component writes no style. |
| `status` | `[data-ui-part="status"]` | no | at most one | Host-supplied persistent empty container for live announcements (decision D-005). Missing: announcements are silent, nothing is injected. |
| Anything else | host markup | n/a | n/a | Labels, hints and previews are ordinary host content. A `ui-*` descendant or `[data-ui-root]` descendant is a nested instance boundary (section 8.3). |

Missing and duplicate parts:

- No `drop-control`: the element stays `data-ui-ready="false"` and waits (late parts are accepted). Direct attachment throws `Error("Expected one drop-control part in ...")`.
- Two or more `drop-control` parts, or two `status` parts: invalid input. Direct attachment throws. The element reports the error through `reportError`, stays `data-ui-ready="false"`, and retries when the structure changes.
- `drop-control` that is not a `<button>`: invalid input, same handling (the contract promises native button semantics and `disabled` support).
- Replacing the `drop-control` or `status` element is a structural change: the base destroys and reattaches the controller. Pending reads are cancelled by that (section 9.4).

### 2.4 Accessible name

The component does not forward ARIA labelling. The host names the control with its own text, `aria-label` or `aria-labelledby` (native). One Keel addition mirrors the source's default `dropzoneLabel` message ("DropZone"): at attach time, if the control has no text content, no `aria-label` and no `aria-labelledby`, the controller writes `aria-label` from `messages.dropzoneLabel` and restores the original absence on destroy. A later host-supplied name replaces it (the restore rule leaves a changed value alone).

## 3. Public options, attributes and commands

### 3.1 Options

All options are optional. `update(options)` replaces the complete snapshot.

| Option | Type | Default | Notes |
| --- | --- | --- | --- |
| `disabled` | `boolean` | `false` | Attribute `disabled` (presence). Section 8 for projections. |
| `acceptedDragTypes` | `'all' \| readonly (string \| symbol)[]` | `'all'` | Applied before `getDropOperation`. A drag whose types match none of the list is ineligible. Matching uses `DragTypes.has`, so `'image/*'`, `'*/*'` and `DIRECTORY_DRAG_TYPE` work. Any other value throws `TypeError` from attach/update (update leaves state unchanged). Option only, never an attribute. |
| `getDropOperation` | `(types: DragTypes, allowedOperations: readonly DropOperation[]) => DropOperation` | first allowed operation | A pure validator. Called with the allowed operations in the order `move`, `copy`, `link`. A result outside the allowed set becomes `'cancel'`. |
| `readItems` | `(items: readonly DropItem[], context: ReadContext) => Promise<readonly DropItem[] \| void>` | none | **PROPOSAL (ISSUE DZ-02).** Optional host hook for asynchronous reading (for example enumerating a directory) before delivery. See section 5. |
| `dropActivateDelay` | integer milliseconds `>= 0` | `800` | Attribute `drop-activate-delay`. A negative, non-integer or non-finite value falls back to `800`. |
| `messages` | `Partial<DndMessages>` | English defaults | Announcement and description strings (section 7.9). |
| `onDropEnter`, `onDropMove`, `onDropExit`, `onDropActivate` | `(detail) => void` | none | Direct attachment only. The element replaces them with `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit` and `ui-drop-activate`. |
| `onDrop` | `(request: DropRequest) => boolean \| void` | none | Direct attachment only. The element replaces it with `ui-drop`. Returning `false` refuses the drop. |

`ReadContext` is `{ signal: AbortSignal; reason: 'drop' | 'keyboard' | 'virtual' | 'paste'; dropOperation: 'copy' | 'move' | 'link' }`.

### 3.2 Attributes

| Attribute | Option | Type |
| --- | --- | --- |
| `disabled` | `disabled` | boolean presence (`disabled="false"` is still disabled) |
| `drop-activate-delay` | `dropActivateDelay` | number |

Precedence follows `UiElement`: explicit `.options` field, then attribute, then default.

### 3.3 Commands and readouts

| Member | On | Behaviour |
| --- | --- | --- |
| `cancel(): boolean` | handle and element | Abandons the pending `readItems` operation, if any. Returns whether one was pending. Result becomes `cancelled`. No delivery. |
| `update(options)`, `refresh()`, `destroy()` | handle | Canonical shapes (shared rules section 5). `destroy()` is idempotent and never emits events. |
| `readError: unknown` | handle and element | The rejection of the most recent failed read, or `undefined`. **PROPOSAL (DZ-02):** there is no registered event for a handled read failure, so it is a readout plus `data-ui-result="error"`. |

## 4. API mapping (source member to Keel)

"Native group" rows enumerate inherited DOM members as the contract compilation rules require. Requirement IDs refer to section 12.

| Source member | Source behaviour/default | Class | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `DropZone` component | A div with drag handlers, a visually hidden drop button, paste handling and render-state data attributes | behaviour | `<ui-drop-zone>` element; `attachDropZone(root, options)` | Light DOM; host owns markup | 001 to 014 | implement |
| `DropZoneContext` | React context supplying props | framework-integration | none | Slots and contexts are React composition. Keel composes with markup and options | n/a | integration deferred (React only) |
| `isDisabled` | `false`. Disabled returns empty drop props and a disabled button; no drag, drop, keyboard registration or paste | behaviour | option and attribute `disabled` | Controller projects `disabled` token on root and `disabled` on the control (section 8) | 006, 011, 013 | implement |
| `getDropOperation` | `(types, allowedOperations) => DropOperation`. Absent: `allowedOperations[0]`. Result must be in the allowed set else `cancel` | behaviour | option `getDropOperation` | Pure validator evaluated by the DOM adapter when it builds an observation (section 9) | 002, 006 | implement |
| `onDrop` | Called with `{type:'drop', items, x, y, dropOperation}`. Also called for paste with `x:0, y:0, dropOperation:'copy'` | behaviour | `ui-drop` (cancelable) event; `onDrop` callback in direct attachment | `detail.value` is the items (convention: request details are `{value, reason, originalEvent?}` plus declared fields). `reason` is `'drop'`, `'keyboard'`, `'virtual'` or `'paste'`. Paste coordinates are the centre of the root (section 14, DZ-05) | 001, 004, 005, 008, 009 | implement, naming difference |
| `onDropEnter` | `{type:'dropenter', x, y}` when a valid drag enters | behaviour | `ui-drop-enter` event | `{x, y, target, dropOperation, modality, originalEvent?}` | 003, 004, 010 | implement |
| `onDropMove` | `{type:'dropmove', x, y}` when the pointer moves over an accepted target | behaviour | `ui-drop-move` event | Same detail as enter. Only when coordinates changed and the operation is not `cancel` | 003, 101 | implement |
| `onDropExit` | `{type:'dropexit', x, y}` when a valid drag leaves, and after a drop | behaviour | `ui-drop-exit` event | `{x, y, target, modality, reason}` (section 6.1) | 003, 004, 006 | implement |
| `onDropActivate` | Fires after a valid drag has been held over the target for 800 ms, and for Alt+Enter or activate-button activation in a keyboard session | behaviour | `ui-drop-activate` event | **ISSUE DZ-03:** needs central registration. `{x, y, target, modality, originalEvent?}` | 004, 110 | implement, needs registered name |
| `onHoverStart`, `onHoverEnd`, `onHoverChange`; `HoverEvent`, `HoverEvents` | Mouse and pen hover only (not touch), with `data-hovered` | native-platform | none. Use `:hover` | Native pseudo-class is the authority | 112 | **PROPOSED OMISSION (DZ-06)**: no hover events, no `data-hovered` |
| `children`, `ChildrenOrFunction`, `RenderProps.children` | Content, or a render function of state | framework-integration | host markup | Render functions of state are replaced by the projections in section 10 | n/a | native equivalent |
| `className`, `ClassNameOrFunction`, `style`, `StyleOrFunction`, `StyleRenderProps` | Class and style as functions of state | appearance / framework | host `class`, `style` | The component writes no class or style (no geometry, section 8.4) | n/a | appearance deferred |
| `render`, `DOMRenderFunction`, `DOMRenderProps` | Replace the default `div` | framework-integration | the host chooses the root element (`ui-drop-zone` or any element passed to `attachDropZone`) | n/a | n/a | integration deferred |
| `slot`, `SlotProps` | Context slot name | framework-integration | none | n/a | n/a | integration deferred |
| `aria-label`, `aria-labelledby` | Forwarded to the hidden button, composed with the label slot id; default label "DropZone" | behaviour | native attributes on the `drop-control` (host-owned); fallback `aria-label` (section 2.4) | Host owns; controller writes only the fallback and restores it | 013, 115 | native equivalent plus fallback |
| `aria-describedby`, `aria-details` | Passed through | native-platform | native attributes on root or control, host-owned | No controller writes | n/a | native equivalent |
| `dir`, `lang`, `hidden`, `inert`, `translate` | Global DOM attributes on the root | native-platform | native attributes on the root, host-owned | `hidden` and `inert` roots are never keyboard drag targets (section 7.7); inert roots receive no native drag events | 004, 013 | native group |
| `suppressHydrationWarning` | React-only | framework-integration | none | n/a | n/a | excluded (React only) |
| `id` | Deleted from forwarded DOM props | native-platform | native `id` on the root, host-owned | Not touched | n/a | native equivalent |
| `GlobalDOMAttributes` event handler props (`onClick`, `onClickCapture`, `onAuxClick*`, `onContextMenu*`, `onDoubleClick*`, `onMouse*`, `onTouch*`, `onPointer*`, `onGotPointerCapture*`, `onLostPointerCapture*`, `onScroll*`, `onWheel*`, `onAnimation*`, `onTransition*`) | React synthetic handlers | framework-integration | native DOM listeners the host attaches to the root | The component adds `click`, drag, `paste` listeners itself; hosts add theirs freely. A host listener on `click` cannot rely on the root-click focus rule being absent | n/a | native group |
| `DropZoneRenderProps.isHovered` | Mouse hover | native-platform | `:hover` | Not projected | 112 | proposed omission (DZ-06) |
| `DropZoneRenderProps.isFocused`, `isFocusVisible` | Button focus, keyboard focus ring | native-platform | `:focus-within` on root, `:focus-visible` on control | Not projected (shared rule: do not duplicate browser focus) | 112 | native equivalent |
| `DropZoneRenderProps.isDropTarget` | Drop target is active | behaviour | `data-ui-drop-target="root"` on the root | Section 10 | 003, 004, 112 | implement |
| `DropZoneRenderProps.isDisabled` | Disabled | behaviour | `data-ui-state` token `disabled` on the root | Section 10 | 006, 112 | implement |
| `DropOptions.ref` | Ref of the droppable element | framework-integration | the control is the keyboard focus target; the root is the native drop surface | n/a | n/a | integration deferred |
| `DropOptions.hasDropButton` | Selects explicit drop button mode | behaviour | fixed `true` by anatomy (a `drop-control` part always exists) | n/a | 004 | native equivalent |
| `DropOptions.getDropOperationForPoint` | Per-point operation | behaviour | **not on DropZone** (`DropZoneProps` omits it). Collections use `CollectionDropDelegate.targetAtPoint` (section 7.5) | n/a | 104 | omitted by source for this family |
| `DropEvent`, `DropEnterEvent`, `DropMoveEvent`, `DropExitEvent` (`x`, `y`, `type`, `items`, `dropOperation`) | Event payload types | behaviour | detail types in section 6.1; `type` becomes the event name; `items` becomes `value` | n/a | 001 to 008 | implement |
| `DropActivateEvent` (referenced, declared in `@react-types/shared`) | `{type:'dropactivate', x, y}` | behaviour | `DropActivateDetail` | n/a | 110 | implement |
| `DropOperation`, `DragItem`, `DragType`, `DragTypes`, `DropItem`, `TextDropItem`, `FileDropItem`, `DirectoryDropItem`, `DIRECTORY_DRAG_TYPE`, `isTextDropItem`, `isFileDropItem`, `isDirectoryDropItem` | Transfer model | behaviour | exported by `dnd.ts` (section 7.2, 7.3) | n/a | 001, 002, 101 | implement |
| `useDrop` | Native drag handling, keyboard registration, virtual drop button | behaviour | `registerDropTarget` (section 7.6) | n/a | 002 to 004, 006, 010 | implement |
| `useClipboard` | Copy, cut, paste on a focused element | behaviour | `registerClipboard` (section 7.8) | n/a | 005, 105 | implement; Safari `before*` events not reproduced (DZ-12) |
| `useDrag`, `DragOptions`, `DragResult` | Draggable element, keyboard and virtual start | behaviour | `registerDragSource` (section 7.4) | n/a | 102, 103 | implement |
| `DragManager` (internal) | Document-level keyboard drag session | behaviour | session service (section 7.7) | n/a | 004, 101, 118 | implement |
| `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `ContextValue`, `RenderProps`, `Key`, `FocusableElement` | Type helpers | framework-integration | none (`Key` becomes `string`, the `data-ui-key` identity) | n/a | n/a | excluded |

Collection-facing option mapping (`useDragAndDrop`, owned here so consumers do not reinvent it):

| `useDragAndDrop` option | `dnd.ts` surface |
| --- | --- |
| `getItems(keys, items)` | `DragSourceSpec.getItems()` plus `keys()` |
| `getAllowedDropOperations` | `DragSourceSpec.getAllowedDropOperations` |
| `acceptedDragTypes` | `DropTargetSpec.acceptedDragTypes` |
| `getDropOperation(target, types, allowed)` | `DropTargetSpec.getDropOperation(types, allowed, target)` |
| `shouldAcceptItemDrop(target, types)` | `DropTargetSpec.acceptsItemDrop` |
| `onDrop`, `onInsert`, `onItemDrop`, `onRootDrop`, `onReorder`, `onMove` | `DropHandlers` through `routeDrop`/`dispatchDrop` (section 7.10) |
| `onDropEnter`, `onDropActivate`, `onDropExit` | `DropTargetSpec.onDropEnter/onDropActivate/onDropExit` |
| `onDragStart`, `onDragMove`, `onDragEnd` | `DragSourceSpec.onDragStart/onDragMove/onDragEnd` |
| `renderDragPreview` | `DragSourceSpec.dragImage` |
| `renderDropIndicator`, `DropIndicator` | host-rendered; `data-ui-drop-target` on the item element is the state |
| `dropTargetDelegate` | `CollectionDropDelegate.targetAtPoint` |
| `isDisabled` | `disabled` on both specs |
| `pointerDragSource: 'item' \| 'handle'` | `DragSourceSpec.pointerSource: 'element' \| 'affordance'` |

## 5. Value channels, reading phase and form contract

DropZone has no committed value, no form value and no controlled/uncontrolled mode. Nothing is submitted with a form. The only channel is the **drop request**.

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Drop request | n/a | n/a | `ui-drop` (cancelable) | The host does its own work. Not preventing default means "accepted"; `preventDefault()` means "refused" | n/a | none |
| Eligibility | `acceptedDragTypes`, `getDropOperation`, `disabled` (options) | defaults above | none | Evaluated per drag, and again at drop | `update` replaces the snapshot | none |
| Transfer items | n/a | n/a | inside `ui-drop` | Snapshot taken synchronously during the native event (section 7.3) | n/a | none |

### 5.1 The reading phase

A drop accepted by eligibility moves the DropZone machine from `idle` to `reading`. What happens there depends on `readItems`:

- Without `readItems`: the transition's effect completes the read immediately. `READ_DONE` is queued and drained before the outermost `send` returns, so the zone is back in `idle` and `ui-drop` has been dispatched before the native `drop` handler returns. There is no observable `loading` state.
- With `readItems`: the effect starts the host promise with an `AbortSignal` from `life.operation()`. `data-ui-activity="loading"` and `data-ui-result="none"` are projected. When it resolves with the current operation id, `READ_DONE` delivers `ui-drop` once. The resolved array replaces the items; `void` keeps them.

Rules for the operation:

1. **Latest drop wins.** A new accepted drop or paste while `reading` aborts the previous operation (its signal aborts, its operation is cancelled, its completion is ignored and counted as a late callback) and starts a new one. Exactly one `ui-drop` is delivered per accepted drop that completes.
2. **Cancellation** (`cancel()`, `disabled` becoming true, a structural reattach, disconnect or destroy) aborts the operation. Cancellation by `cancel()` or disabling projects `data-ui-result="cancelled"` and delivers nothing. Disconnect and destroy deliver nothing and project nothing (the lifetime restores attributes).
3. **Failure.** A rejection with the current operation id projects `data-ui-result="error"`, sets `readError`, delivers nothing and raises no unhandled rejection. A rejection after cancellation is swallowed and counted as a late callback.
4. **Snapshot of the reader.** `update()` during `reading` does not cancel the pending read and does not change which `readItems` it uses. New options apply to the next drop.
5. **Acceptance when the read is asynchronous.** For a native drag from a registered source, the source is told the outcome (`ui-drag-end`) when the native `drop` handler returns, before an asynchronous read finishes. For that case the target accepts the transfer at drop time (eligibility passed) and a later `preventDefault()` on `ui-drop` only sets `data-ui-result="cancelled"`; it cannot change what the source already reported. A host that must confirm a move after asynchronous work treats `'move'` as a request and keeps its own data until it has finished. **ISSUE DZ-02** records this.

Result projection: starting an operation resets result to `none`; success, refusal (`cancelled`), cancel (`cancelled`) and failure (`error`) remain until the next operation or until `update()` makes the zone disabled (which does not clear them).

## 6. Events

All events bubble, are composed, are dispatched on the root, and use only names registered in `UI_EVENTS`. A host listener on an ancestor receives events from nested zones too and must check `event.target`.

### 6.1 Detail types (exact)

```ts
type DropModality = 'pointer' | 'keyboard' | 'virtual' | 'clipboard';
type DropReason = 'drop' | 'keyboard' | 'virtual' | 'paste';
type DropExitReason = 'leave' | 'drop' | 'cancel' | 'ineligible' | 'disabled' | 'target-changed';

interface DropPoint { x: number; y: number }   // client coordinates minus the root's border-box origin

interface DropEnterDetail    extends DropPoint { target: DropTarget; dropOperation: Exclude<DropOperation, 'cancel'>; modality: DropModality; originalEvent?: Event }
interface DropMoveDetail     extends DropEnterDetail {}
interface DropExitDetail     extends DropPoint { target: DropTarget; modality: DropModality; reason: DropExitReason; originalEvent?: Event }
interface DropActivateDetail extends DropPoint { target: DropTarget; modality: DropModality; originalEvent?: Event }

interface DropRequest extends DropPoint {
  value: readonly DropItem[];                       // the items, after readItems if supplied
  reason: DropReason;
  dropOperation: Exclude<DropOperation, 'cancel'>;
  target: DropTarget;                               // always { type: 'root' } for DropZone
  isInternal: boolean;                              // drag started in the same collection; false for DropZone
  keys: ReadonlySet<string> | null;                 // source keys for internal drags; null for DropZone
  originalEvent?: Event;
}
```

For keyboard drops `x` and `y` are the centre of the target's border box, relative to its origin (Adobe passes absolute viewport coordinates here; Keel makes them consistent with pointer drops, section 14 DZ-05).

### 6.2 Events dispatched by the element

| Event | Cancelable | Detail | When | Native event also? |
| --- | --- | --- | --- | --- |
| `ui-drop-enter` | no | `DropEnterDetail` | Once when an eligible drag becomes targeted (pointer or keyboard) | no |
| `ui-drop-move` | no | `DropMoveDetail` | Pointer moved over an accepted target and coordinates changed | no |
| `ui-drop-exit` | no | `DropExitDetail` | Once when the target state ends | no |
| `ui-drop-activate` | no | `DropActivateDetail` | Hold delay elapsed, or Alt+Enter / activate in a keyboard session | no |
| `ui-drop` | **yes** | `DropRequest` | Once per accepted drop or paste that completes | no |

### 6.3 Ordering and cancellation

- Pointer drop with no `readItems`: `ui-drop` then `ui-drop-exit` (reason `drop`) then the source's `ui-drag-end`.
- Keyboard drop: `ui-drop`, `ui-drop-exit` (reason `drop`), then `ui-drag-end`. (Adobe fires `onDragEnd` before the exit in the keyboard path; Keel uses one order for both paths, DZ-13.)
- Cancelled keyboard session: `ui-drop-exit` (reason `cancel`) then `ui-drag-end` with `dropOperation: 'cancel'`.
- `preventDefault()` on `ui-drop` (or `false` from the callback) refuses: the zone projects result `cancelled`, the source's `ui-drag-end` reports `dropOperation: 'cancel'` (when the read was synchronous), and nothing else changes. The native `drop` event is still `preventDefault()`ed so the browser never navigates to a dropped file.
- A refused or stale drop never emits a second `ui-drop`.
- No event is dispatched after `destroy()` or disconnect has begun.

## 7. Shared module: `src/internal/dnd.ts`

This section is the interface the orchestrator freezes before listbox, grid-list, table, tree and virtualizer start. Consumers import only what is listed here. The module imports `controller.ts` (types, `lifetime`, `unmodified`, `setText`), `machine.ts`, `scope.ts`, `resources.ts`, `state.ts` (`projectExtension`), `announce.ts` (the `Announcer` type), `navigation.ts` (`moveForKey`, `directionOf`) and `modality.ts` (`currentModality`). It is importable without a DOM: no top-level `window`, `document`, `navigator`, `DataTransfer` or `HTMLElement`. It emits no DOM events itself; it calls spec callbacks and the owning family dispatches `ui-*` events.

### 7.1 Responsibilities and boundaries

| Concern | Owner |
| --- | --- |
| Drag payload production (`getItems`) | the host or family, through `DragSourceSpec.getItems` |
| Transfer encoding and decoding | `dnd.ts` (7.3) |
| Target eligibility and operation choice | the target spec, evaluated by `dnd.ts` |
| Native pointer drags (HTML5 events) | `dnd.ts` source and target binders |
| Keyboard and virtual drag sessions, target navigation, focus, announcements | `dnd.ts` session service (7.7) |
| Rendering drop indicators and previews | the host or family (`data-ui-drop-target` and `data-ui-dragging` are the only projections) |
| Mutating or deleting source data | the host, never `dnd.ts` |

A completed drop is not proof that anything succeeded. `dnd.ts` reports an outcome (`ui-drag-end` carries `dropOperation`) and never changes a source collection, a DOM list or application data.

### 7.2 Vocabulary

```ts
export type DropOperation = 'copy' | 'link' | 'move' | 'cancel';
export type DragType = string | symbol;
export interface DragItem { [type: string]: string }          // one item, one string per representation
export interface DragTypes { has(type: DragType | readonly DragType[]): boolean }

export type DropPosition = 'on' | 'before' | 'after';
export interface RootDropTarget { type: 'root' }
export interface ItemDropTarget { type: 'item'; key: string; dropPosition: DropPosition }
export type DropTarget = RootDropTarget | ItemDropTarget;

export interface TextDropItem { kind: 'text'; types: ReadonlySet<string>; getText(type: string): Promise<string> }
export interface FileDropItem { kind: 'file'; type: string; name: string; getFile(): Promise<File>; getText(): Promise<string> }
export interface DirectoryDropItem { kind: 'directory'; name: string; getEntries(): AsyncIterable<FileDropItem | DirectoryDropItem> }
export type DropItem = TextDropItem | FileDropItem | DirectoryDropItem;

export type DragModality = 'pointer' | 'keyboard' | 'virtual';   // how the drag or drop is performed
export const DIRECTORY_DRAG_TYPE: symbol;                         // Symbol.for('keel.ui.dnd.directory')
export const CUSTOM_DRAG_TYPE: 'application/vnd.keel.items+json';
export const GENERIC_DRAG_TYPE: 'application/octet-stream';
```

Keys are strings (the `data-ui-key` identity). Array position is never identity.

`TextDropItem.getText(type)` for a type not in `types` rejects with a `RangeError` (Adobe resolves `undefined`; DZ-14).

### 7.3 Transfer model (pure functions of a `DataTransfer`)

```ts
export function isTextDropItem(item: DropItem): item is TextDropItem;
export function isFileDropItem(item: DropItem): item is FileDropItem;
export function isDirectoryDropItem(item: DropItem): item is DirectoryDropItem;

export function dragTypesFromTransfer(transfer: DataTransfer): DragTypes;
export function dragTypesFromItems(items: readonly DragItem[]): DragTypes;
export function typesOfItems(items: readonly DragItem[]): ReadonlySet<string>;

export function readTransfer(transfer: DataTransfer): DropItem[];            // synchronous snapshot
export function dropItemsFromDragItems(items: readonly DragItem[]): TextDropItem[];
export function writeTransfer(transfer: DataTransfer, items: readonly DragItem[]): void;
```

`DragTypes.has(type)` semantics, matching the source:

- an array argument is true when any element matches;
- a symbol matches only `DIRECTORY_DRAG_TYPE`, and `DIRECTORY_DRAG_TYPE` matches when the types include `application/octet-stream` (a directory cannot be told from a file with an unknown type before the drop);
- `'*/*'` always matches;
- `'prefix/*'` matches any type that starts with `prefix`;
- otherwise exact match;
- when the browser exposes no `items` but lists `Files` in `types` (Safari file drags), every query returns true because the real types are unknowable until the drop.

`readTransfer` rules:

1. It must run synchronously inside the native event; browsers clear the data afterwards. All string data and `File` objects are captured immediately. Accessors on the returned items are promises over the captured data and stay valid after the event.
2. If `CUSTOM_DRAG_TYPE` is present and parses as JSON, each element becomes one `TextDropItem` whose `types` are its keys. A parse failure falls back to rule 3.
3. Otherwise each file item becomes a `FileDropItem` (`type` is `file.type`, or `application/octet-stream` when empty) unless `webkitGetAsEntry()` reports a directory, which becomes a `DirectoryDropItem`. A file item for which both `getAsFile()` and `webkitGetAsEntry()` return `null` (Firefox's phantom `image/png` item on paste) is skipped. **Difference:** Adobe also skips a file when only the entry is `null`; Keel keeps it when `getAsFile()` returns a `File`, because a script-constructed `DataTransfer` (every simulated test, and some synthetic paste sources) has `null` entries (DZ-15).
4. All string items together become one `TextDropItem`, whose `types` are the item types (empty type becomes `application/octet-stream`).
5. Order: custom items, or files and directories in transfer order followed by the single text item.

`DirectoryDropItem.getEntries()` repeats `readEntries` until it returns an empty batch, yielding `FileDropItem` or `DirectoryDropItem` per entry.

`writeTransfer` rules (as the source): group by type; native types (`text/plain`, `text/uri-list`, `text/html`) join multiple values with newlines; other types carry the first value so the type list is visible; when any item has several representations or any type repeats, additionally write the JSON `CUSTOM_DRAG_TYPE` item. `CUSTOM_DRAG_TYPE` is Keel's own name; items written by Adobe's `application/vnd.react-aria.items+json` are not read as items (DZ-11).

### 7.4 Operations and eligibility (pure)

```ts
export function operationsForEffectAllowed(effectAllowed: string): DropOperation[]; // never 'cancel'; order move, copy, link
export function effectAllowedForOperations(operations: readonly DropOperation[]): string; // 'none' when empty
export function dropEffectFor(operation: DropOperation): 'none' | 'copy' | 'link' | 'move';
export function operationForDropEffect(effect: string): DropOperation;     // unknown or 'none' becomes 'cancel'
export function narrowByModifiers(allowed: readonly DropOperation[], keys: { alt: boolean; ctrl: boolean; meta: boolean; shift: boolean }, apple: boolean): DropOperation[];
export function resolveOperation(allowed: readonly DropOperation[], requested: DropOperation): DropOperation; // requested if allowed else 'cancel'
export function acceptsTypes(types: DragTypes, accepted: 'all' | readonly DragType[]): boolean;
```

`operationsForEffectAllowed`: `none` gives `[]`; `uninitialized` and `all` give `['move','copy','link']`; `copy`, `move`, `link` give themselves; `copyMove` gives `['move','copy']`; `copyLink` gives `['copy','link']`; `linkMove` gives `['move','link']`. `effectAllowedForOperations` is its inverse (`'all'` for all three).

`narrowByModifiers`: modifiers select operations, then the result is the intersection with `allowed`. Apple platforms: Alt selects copy, Ctrl selects link (not on iPad), Meta selects move. Other platforms: Ctrl selects copy, Alt selects link, Shift selects move. No modifier held: unchanged. `apple` is passed in so the function is pure; the DOM adapter derives it from `navigator.platform` (`/^(Mac|iPhone|iPad|iPod)/`).

### 7.5 Registration interfaces

```ts
export interface DndMessages { /* 7.9 */ }

export interface DragSourceSpec {
  element: HTMLElement;                                   // keyboard focus anchor and, by default, the native draggable element
  disabled?: boolean;                                     // default false
  getItems(): readonly DragItem[];
  getAllowedDropOperations?(): readonly DropOperation[];  // default ['move', 'copy', 'link']
  keys?(): ReadonlySet<string>;                           // collection sources: the dragged keys
  collection?: HTMLElement;                               // collection root; a drop on the same root is internal
  draggedElements?(): readonly HTMLElement[];             // receives data-ui-dragging; default [element]
  affordance?: HTMLElement;                               // explicit drag button; activation starts a keyboard or virtual drag
  pointerSource?: 'element' | 'affordance';               // which element is natively draggable; default 'element'
  startKeys?: 'Enter' | 'Alt+Enter';                      // keyboard start gesture; default 'Enter'
  dragImage?(items: readonly DragItem[]): { element: Element; x?: number; y?: number } | null;
  announcer?: Announcer;                                  // see 7.9 for which announcer speaks
  messages?: Partial<DndMessages>;
  onDragStart?(detail: DragStartDetail): boolean | void;  // false vetoes the drag
  onDragMove?(detail: DragMoveDetail): void;
  onDragEnd?(detail: DragEndDetail): void;
}

export interface DropTargetSpec {
  element: HTMLElement;                                   // receives native drag events; the surface
  disabled?: boolean;
  focusTarget?: HTMLElement;                              // focused when entered by keyboard; default element (must then be focusable)
  activateElement?: HTMLElement;                          // optional explicit activate button
  acceptedDragTypes?: 'all' | readonly DragType[];        // default 'all'
  getDropOperation?(types: DragTypes, allowed: readonly DropOperation[], target: DropTarget): DropOperation;
  acceptsItemDrop?(target: ItemDropTarget, types: DragTypes): boolean;   // filters 'on' targets; default accept
  collection?: CollectionDropDelegate;                    // absent: the surface is one root target
  dropActivateDelay?: number;                             // default 800
  announcer?: Announcer;
  messages?: Partial<DndMessages>;
  onDropEnter?(detail: DropEnterDetail): void;
  onDropMove?(detail: DropMoveDetail): void;
  onDropExit?(detail: DropExitDetail): void;
  onDropActivate?(detail: DropActivateDetail): void;
  onDrop?(request: DropRequest): boolean | void;          // false refuses
}

export interface CollectionDropDelegate {
  targetAtPoint(clientX: number, clientY: number, isValid: (target: DropTarget) => boolean): DropTarget | null;
  targets(): readonly DropTarget[];                        // keyboard order, including root when droppable
  has(target: DropTarget): boolean;                        // false for a removed item
  reveal(target: DropTarget): HTMLElement | null;          // mount and scroll into view if virtualised; the element that receives projection and focus
  label(target: DropTarget): string;                       // for descriptions, never injected as DOM
  orientation?: 'vertical' | 'horizontal';                 // default 'vertical'
}

export interface DragSourceHandle extends Controller<DragSourceSpec> {
  start(modality?: 'keyboard' | 'virtual'): boolean;       // programmatic keyboard/virtual start; false if rejected
}
export interface DropTargetHandle extends Controller<DropTargetSpec> {
  readonly target: DropTarget | null;                      // current target, or null
}

export function registerDragSource(life: LifetimeControls, spec: DragSourceSpec): DragSourceHandle;
export function registerDropTarget(life: LifetimeControls, spec: DropTargetSpec): DropTargetHandle;
export function attachDragSource(element: HTMLElement, spec: Omit<DragSourceSpec, 'element'>): DragSourceHandle;
export function attachDropTarget(element: HTMLElement, spec: Omit<DropTargetSpec, 'element'>): DropTargetHandle;
```

- `register*` embeds a registration in a caller's lifetime (this is how DropZone and the collections use it; items inside a collection cannot each call `lifetime()` because that writes `data-ui-root`). Each registration uses `life.child(...)` so `handle.destroy()` releases only that registration. `update(spec)` takes a complete snapshot; omitted fields revert to defaults.
- `attach*` creates its own `lifetime(element, 'drag-source' | 'drop-target')`. The test-only sources in the spec use them.
- `destroy()` is idempotent, unregisters, clears this registration's projections and attributes, dispatches no callbacks, and makes later calls on the old handle no-ops that cannot touch a replacement registration.
- A registration stays in the session service only while its handle lives. Disabled registrations stay registered; they are skipped.

Detail types used by the callbacks (the same shapes as section 6.1; the family wraps them in `ui-*` events):

```ts
interface DragStartDetail { x: number; y: number; modality: DragModality; keys: ReadonlySet<string> | null; originalEvent?: Event }
interface DragMoveDetail  { x: number; y: number; modality: 'pointer'; keys: ReadonlySet<string> | null; originalEvent?: Event }
interface DragEndDetail   { x: number; y: number; dropOperation: DropOperation; isInternal: boolean; keys: ReadonlySet<string> | null;
                            modality: DragModality; reason: 'drop' | 'cancel' | 'refused' | 'source-removed'; originalEvent?: Event }
```

`x`/`y` for pointer are viewport (client) coordinates; for keyboard and virtual starts they are the centre of the source's border box in viewport coordinates (as the source). `ui-drag-start` is cancelable: `onDragStart` returning `false` (or `preventDefault()` on the event the family dispatches from it) vetoes the drag: no session starts, native `dragstart` is `preventDefault()`ed, nothing is projected. `dropOperation` in `DragEndDetail` is `'cancel'` for `cancel`, `refused` and `source-removed`.

### 7.6 Source behaviour

Pointer (native HTML5):

1. The binder owns `draggable="true"` on the pointer-source element (`element` by default, `affordance` when `pointerSource: 'affordance'`); `draggable="false"` when disabled; restored on destroy by the usual conditional rule.
2. On `dragstart`: ignore if `defaultPrevented`; `stopPropagation()` so parent draggables do not also start; call `onDragStart` (veto path above); `transfer.clearData()`; `writeTransfer(items)`; set `effectAllowed` from `getAllowedDropOperations`; call `dragImage` and `transfer.setDragImage(element, x, y)` when it returns an element (with `pointerSource: 'affordance'` and no hook the whole `element` is the image, offset by the pointer); send `NATIVE_START` to the session.
3. `data-ui-dragging="true"` is written to `draggedElements()` one animation frame after `dragstart`, so the browser has captured the drag image first. If the drag ends before the frame, nothing is written.
4. `drag` events call `onDragMove` when the coordinates changed. Firefox reports `0, 0` during `drag`; this is recorded as an engine difference and the case asserts the call count, not the values, in Firefox.
5. `dragend` sends `NATIVE_END`; the session reports the outcome through `onDragEnd` (7.7).
6. If the source element is removed or its handle destroyed before `dragend` (Firefox never fires `dragend` for removed elements), the session ends with `reason: 'source-removed'` and **no** callback is delivered to the destroyed source.

Keyboard and virtual start:

- `startKeys: 'Enter'`: on the source element, `keydown` of Enter (no Alt, Ctrl, Meta, not composing) is suppressed and remembered; the matching `keyup` starts the session. `'Alt+Enter'`: the same with Alt held; plain Enter is left to the host. Starting on `keyup` is deliberate: the session suppresses `keyup` Enter as a drop, so starting on `keydown` would drop immediately.
- With an `affordance`, a click on it that is a keyboard or virtual click (`detail === 0` and no `pointerType`) starts the session. A pointer click on it does nothing.
- Without an affordance, a virtual click on the source starts a `virtual` session unless the same gesture just started a keyboard session.
- `handle.start('keyboard' | 'virtual')` starts programmatically (used by hosts that bind their own gestures, and by tests only through the public handle).
- Both starts call `onDragStart` first; `false` vetoes.
- A source that is `disabled`, not connected, `hidden`, `inert` or inside `aria-hidden="true"` cannot start.

Descriptions (**PROPOSAL, DZ-08**): while enabled and idle the source element carries `aria-description` from `dragDescriptionKeyboard`/`...KeyboardAlt`/`...Touch`/`...Virtual`; during its own session it carries `endDrag*`. Adobe uses a hidden injected description node; Keel injects no nodes (decision D-005), and restores the original attribute value on end and destroy.

### 7.7 The session service and its machine

One service per `Document`, created by the first registration and stopped when the last registration is released. It is counted as one `services` resource (`dnd`) and one `machines` owner. Registries live in the machine context and change only through events. There are no document-level listeners while idle: native drag listeners are on registered elements; keyboard-session listeners exist only during a keyboard session, in a child scope destroyed when it ends.

```ts
export interface DragSessionInfo {
  active: boolean;
  mode: 'native' | 'keyboard' | null;
  modality: DragModality | null;
  source: HTMLElement | null;
  keys: ReadonlySet<string> | null;
  target: { element: HTMLElement; target: DropTarget } | null;
}
export function observeDragSession(scope: Scope, doc: Document, listener?: (info: DragSessionInfo) => void): () => DragSessionInfo;
```

`observeDragSession` is the read-only subscription collections use (for example to know a virtual drag is active). The subscription is owned by `scope`, counts as a subscription, and keeps the service alive only through its own registrations (an observer alone does not start listeners).

Keyboard session behaviour:

- **Valid targets** are registered, enabled, connected targets that are not inside `[inert]`, `[aria-hidden="true"]` or `[hidden]`, whose `getDropOperation(types, allowed, {type:'root'})` (or, for a collection, for at least one of its `targets()`) is not `'cancel'` and that pass `acceptedDragTypes`. Recomputed on every key and on every registration, update or removal.
- **Order** is document order (`compareDocumentPosition`) rotated so the first target is the one that contains the source, otherwise the nearest by squared distance between top-left corners; ties keep document order. (Adobe uses registration order; DZ-09.)
- **Start**: collect valid targets, apply `aria-description` to the source and valid targets, project `data-ui-dragging`, install the capture listeners, announce `dragStarted*`, and for `keyboard` origin move to the first valid target. A `virtual` origin stays on the source.
- **Suppression** in capture on the document while active: `keydown`, `keyup`, `click`, `pointerdown`, `pointerup`, `mousedown`, `mouseup`, `touchstart`, `touchend` are `stopImmediatePropagation()`ed and `preventDefault()`ed (click and pointer-up variants keep their default so the browser can finish a gesture), so host handlers and native activation do not run. Focus containment: when `focusin` lands outside the source and every valid target, focus returns to the current target, or the source. When focus leaves to nothing, focus returns the same way.
- **Keys** (all on `keydown` unless stated): `Escape` cancels; `Tab` and `Shift+Tab` move to the next and previous valid target, cycling back to the source (no target, focus on source) after the last and before the first; for a collection target, arrow keys (by `orientation`, logical in RTL through `moveForKey` and `directionOf`), `Home` and `End` move within its `targets()`; `keyup` `Enter` drops, except that Alt+Enter, or Enter while focus is on the `activateElement`, activates (fires `onDropActivate`) and stays. Ctrl, Meta and composing key events are ignored for navigation.
- **Virtual click**: a virtual click on a valid target (or inside it) sets it current and drops; a virtual click on the source cancels. A real pointer click is suppressed and does nothing.
- **Drop**: recompute the operation now (eligibility is checked again at commit). No current target: cancel. Operation `cancel`: ignored, the session stays. Otherwise build the request from `dropItemsFromDragItems(source.getItems())`, call the target's `onDrop`, take its verdict, then exit the target, call the source's `onDragEnd` and announce.
- **Cancel** returns focus to the source when it is connected and usable.
- **A disappearing target** (unregistered, disabled, disconnected, ineligible after an update) that was current makes the session pick the first valid target, or none; the old one receives `onDropExit` (`reason: 'ineligible'`/`'disabled'`) only if it is still registered. **A disappearing source** cancels the session silently for the source.
- **Cross-document**: a keyboard session works within one document. A native drag between documents is, by construction, an external drag for the target (no session).

Native session behaviour: a drag started by a registered source records source, items, allowed operations and (as targets report) the current target and verdict. This lets a target (a) intersect the browser's `effectAllowed` with the source's real allowed set (WebKit reports `copyMove`/`all` regardless), (b) know `isInternal` and `keys`, and (c) let the source report the real outcome at `dragend` instead of the browser's `dropEffect` (a drop the target host refused reports `cancel`). A drag that did not start from a registered source is external and has no session; targets handle it entirely themselves.

#### Session machine

States: `idle`, `native`, `keyboard`, `dropping`. Context: `registries` (sources and targets by registration id), `pending` (`{sourceId}` or null), `session` (`null` or `{id, mode, modality, source, items, allowed, keys, targetId, target, operation, outcome: 'none' | 'dropped' | 'refused', x, y}`), `generation` (increments per session). Registration identity is the registration object, not the element.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| any | `SOURCE_ADDED`, `SOURCE_UPDATED`, `TARGET_ADDED`, `TARGET_UPDATED` | registration alive | same | registry replaced immutably | in `keyboard`: effect `revalidate` | accepted |
| any | `SOURCE_REMOVED` | in `idle` | `idle` | registry; clears `pending` if it named the source | none | accepted |
| `native` | `SOURCE_REMOVED` | removed source is the session source | `idle` | session cleared | clear `data-ui-dragging`; no callback to the removed source; `reason: 'source-removed'` recorded for diagnostics only | accepted |
| `keyboard` | `SOURCE_REMOVED` | removed source is the session source | `idle` | session cleared | `exitTarget` (alive targets only), announce `dropCanceled` through the first live announcer, teardown listeners and descriptions; no callback to the removed source | accepted |
| `dropping` | `SOURCE_REMOVED` | any | `dropping` | registry | none; the drop completes, the source callback is skipped | accepted |
| any | `TARGET_REMOVED` | in `keyboard`, removed target is current | `keyboard` | registry; current target cleared | `revalidate` (picks the first valid target or none) | accepted |
| `native` | `TARGET_REMOVED` | removed target is the recorded native target | `native` | native target cleared | none | accepted |
| `idle` | `KEY_DOWN_SOURCE {id}` | source enabled and key matches `startKeys` | `idle` | `pending = {id}` | suppress the keydown | accepted |
| `idle` | `KEY_DOWN_SOURCE {id}` | otherwise | `idle` | none | none | ignored: not a start key |
| `idle` | `KEY_UP_SOURCE {id}` | `pending.id === id` | `keyboard` | session created (`origin: keyboard`), `pending = null` | `beginKeyboard` (collect targets, descriptions, listeners, projection, announce start, then `NEXT` for keyboard origin) | accepted |
| `idle` | `KEY_UP_SOURCE {id}` | no matching `pending` | `idle` | `pending = null` | none | ignored: no keydown |
| `idle` | `CLICK_SOURCE {id, virtual}` | virtual click on enabled source or its affordance, no keyboard start in this gesture | `keyboard` | session (`origin: virtual`) | `beginKeyboard` (stays on source) | accepted |
| `idle` | `CLICK_SOURCE {id, virtual}` | pointer click | `idle` | none | none | ignored: pointer click |
| `idle` | `START_API {id, modality}` | source enabled | `keyboard` | session | `beginKeyboard` | accepted |
| `idle` | `NATIVE_START {id, items, allowed, x, y}` | source enabled | `native` | session (`mode: native`) | `scheduleMark` (animation frame, sends `MARK`) | accepted |
| `native` | `MARK {generation}` | generation equals current | `native` | none | project `data-ui-dragging` | accepted |
| `native` | `MARK {generation}` | stale | `native` | none | none | ignored: stale frame (counted late callback) |
| `native` | `NATIVE_TARGET {targetId, target, operation}` | session alive | `native` | records target and operation | none | accepted |
| `native` | `NATIVE_DROP {targetId, verdict, operation}` | session alive | `native` | `outcome = verdict ? dropped : refused`; records operation | none | accepted |
| `native` | `NATIVE_END {x, y, dropEffect}` | session alive | `idle` | session cleared | clear projection; `notifyEnd` with: the recorded operation if `outcome = dropped`; `cancel` if `refused`; otherwise `operationForDropEffect(dropEffect)` (a drop on an external target) | accepted |
| `native` | `NATIVE_START`, `START_API`, `KEY_UP_SOURCE`, `CLICK_SOURCE` | any | `native` | none | none | rejected: a drag is already active |
| `keyboard` | `NATIVE_START`, `START_API`, `CLICK_SOURCE` for another source | any | `keyboard` | none | none | rejected: a drag is already active |
| `keyboard` | `KEY {phase: down, key: Escape}` | none | `idle` | session cleared | `exitTarget (cancel)`, `notifyEnd (cancel)`, restore focus to source, announce `dropCanceled`, teardown | accepted |
| `keyboard` | `KEY {phase: down, key: Tab}` | at least one valid target, no ctrl/alt/meta | `keyboard` | target changes to next or previous (or to none after the last/first) | `exitTarget (target-changed)`, `enterTarget`, focus move, descriptions | accepted |
| `keyboard` | `KEY {phase: down, key: Tab}` | no valid target | `keyboard` | none | none | ignored: no valid target |
| `keyboard` | `KEY {phase: down, navigation key}` | current target has a collection delegate | `keyboard` | none | effect `navigate` computes the next collection target, then sends `SET_TARGET` | accepted |
| `keyboard` | `KEY {phase: down, navigation key}` | no collection target | `keyboard` | none | none | ignored: not a collection |
| `keyboard` | `SET_TARGET {targetId, target}` | target valid now | `keyboard` | current target and sub-target | `exitTarget (target-changed)` if moving, `enterTarget` (projects `data-ui-drop-target`, focuses the revealed element, announces nothing) | accepted |
| `keyboard` | `KEY {phase: up, key: Enter, alt or activate focus}` | current target | `keyboard` | none | `activateTarget` (`onDropActivate`) | accepted |
| `keyboard` | `KEY {phase: up, key: Enter}` | current target and operation not `cancel` | `dropping` | none | `deliver`: build request, call `onDrop`, send `DELIVERED {verdict, operation}` | accepted |
| `keyboard` | `KEY {phase: up, key: Enter}` | current target but operation is now `cancel` | `keyboard` | none | `revalidate` | rejected: no longer eligible |
| `keyboard` | `KEY {phase: up, key: Enter}` | no current target | `idle` | session cleared | cancel path (as Escape) | accepted |
| `keyboard` | `KEY` (any other key or phase) | none | `keyboard` | none | suppressed in the adapter | ignored: suppressed |
| `keyboard` | `CLICK_TARGET {element, virtual}` | virtual and inside a valid target | `dropping` | current target set | `enterTarget` then `deliver` | accepted |
| `keyboard` | `CLICK_TARGET {element, virtual}` | virtual on the source | `idle` | session cleared | cancel path | accepted |
| `keyboard` | `CLICK_TARGET {element, virtual}` | pointer click | `keyboard` | none | none | ignored: pointer click |
| `keyboard` | `FOCUS_ESCAPED` | none | `keyboard` | none | `refocus` current target or source | accepted |
| `keyboard` | `REVALIDATE` (from registry changes) | none | `keyboard` | valid-target list recomputed; if current target is no longer valid it becomes the first valid target or none | `exitTarget` (`ineligible` or `disabled`) if still registered, `enterTarget`, descriptions refreshed | accepted |
| `keyboard` | `CANCEL {reason}` | `api` or `destroy` | `idle` | session cleared | as Escape | accepted |
| `dropping` | `DELIVERED {verdict, operation}` | none | `idle` | session cleared | `exitTarget (drop)`, `notifyEnd (operation or cancel when refused)`, announce `dropComplete` or `dropCanceled`, teardown; focus stays on the target's focus target | accepted |
| `dropping` | any other event | none | `dropping` | none | none | ignored: dropping |
| `idle` | `KEY`, `NATIVE_END`, `MARK`, `NATIVE_TARGET`, `NATIVE_DROP`, `FOCUS_ESCAPED`, `REVALIDATE`, `CLICK_TARGET`, `CANCEL`, `SET_TARGET`, `DELIVERED` | none | `idle` | none | none | ignored: no session |

The service owner is stopped through `life.defer`-style release when the last registration unregisters; the stop happens after the final `SOURCE_REMOVED`/`TARGET_REMOVED` has been processed, so an active session is ended first. Events sent by stale registrations after removal are dropped by the registration-identity check and counted as late callbacks.

### 7.8 Target binder and clipboard binder

#### Native handling by the target binder

For each registered target the binder owns listeners on `element`: `dragenter`, `dragover`, `dragleave`, `drop`. It evaluates eligibility in the listener (reading the types and calling the host's pure `getDropOperation`), sends an observation event to the target machine, and then applies the machine's result to the native event.

- **Ownership of an event.** A target is the owner of a bubbling drag event when it is enabled and its operation is not `cancel`. An owner calls `preventDefault()` and `stopPropagation()`; this is how nested targets choose one owner (the deepest eligible one). A target that is disabled or ineligible does nothing, so the event bubbles to an eligible ancestor. A drag that nobody owns is not prevented, so the browser shows "not allowed" and, for a file dropped on a disabled or ineligible area with no eligible ancestor, applies its default (it may navigate to the file); hosts that need to prevent that add a page-level guard (DZ-10).
- **Entering versus moving into a child.** The machine tracks the set of elements the drag is over (`over`). `dragenter` adds `event.target`; the target is entered when the set first becomes non-empty and the operation is not `cancel`. `dragleave` removes `event.target`, and also removes every element no longer connected to or contained in `element` (children removed during a drag never fire `dragleave`). If `relatedTarget` is inside `element` the leave is ignored. The target exits only when the set is empty. This replaces raw `dragleave` counts and handles WebKit's null `relatedTarget`.
- **Operation.** At enter and at every `dragover`: `allowed = operationsForEffectAllowed(effectAllowed)`, intersected with the session's allowed set for internal drags, narrowed by `narrowByModifiers`; then `acceptsTypes`, then `getDropOperation` (default: `allowed[0]`), then `resolveOperation`. `dropEffect` is set from the result. A change between `cancel` and another operation during the drag enters or exits the target.
- **Move.** `dragover` with unchanged coordinates sends nothing. Changed coordinates and an operation that is not `cancel` call `onDropMove`.
- **Hold to activate.** Entering starts a `dropActivateDelay` timer in the target's scope; a move restarts it; exit, drop and destroy stop it; firing calls `onDropActivate` once.
- **Drop.** The listener reads the transfer synchronously (`readTransfer`), re-evaluates the operation (checked again at commit), always `preventDefault()`s and `stopPropagation()`s an owned `drop`, and sends `DROP`. If the operation is now `cancel` the drop is not delivered and the target exits with `reason: 'ineligible'`. Otherwise `onDrop(request)` is called, its verdict is reported to the session, then the target exits (`reason: 'drop'`).
- **Collections.** With a `collection` delegate the target also resolves a `DropTarget` at each `dragover` through `targetAtPoint(x, y, isValid)`, where `isValid(target)` applies `getDropOperation(types, allowed, target)` and `acceptsItemDrop` for `'on'` targets. A change of `DropTarget` while targeted exits and re-enters (`reason: 'target-changed'`) and moves the projection. No resolved target means not targeted.
- **Projection.** While targeted the binder writes `data-ui-drop-target` (`on`, `before`, `after` or `root`) on the revealed element for an item target, or on `element` for the root target, and clears it on exit. Only values from the central registry are written.
- **Keyboard participation.** The binder registers with the session service. The session drives `KEYBOARD_ENTER`, `KEYBOARD_EXIT`, `KEYBOARD_ACTIVATE` and `KEYBOARD_DROP` into the same target machine, so projection, timers and callbacks are identical for pointer and keyboard.
- **`aria-description`** (PROPOSAL, DZ-08) on valid targets during a session from `dropDescription*`, restored afterwards.

#### Target machine (one per registration)

States: `idle`, `targeted`, `destroyed`. Context: `spec` (complete snapshot), `over` (array of elements), `target` (current `DropTarget` or null), `operation`, `modality`, `x`, `y`, `generation` (activate timer).

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| any but `destroyed` | `UPDATE {spec}` | enabled, or not targeted | same | spec replaced | none (the next `dragover` re-evaluates) | accepted |
| `targeted` | `UPDATE {spec}` | new spec disabled | `idle` | spec; `over` cleared; target cleared | stop timer, clear projection, `onDropExit (disabled)`, session `NATIVE_TARGET (null)` | accepted |
| `idle` | `DRAG_ENTER {el, point, operation}` | disabled | `idle` | none | none | ignored: disabled |
| `idle` | `DRAG_ENTER {el, point, operation}` | operation `cancel` | `idle` | `over += el` | none (listener sets `dropEffect none`, does not own the event) | accepted |
| `idle` | `DRAG_ENTER {el, point, operation}` | operation not `cancel` | `targeted` | `over = [el]`, target, operation, point | project, `onDropEnter`, start timer, session `NATIVE_TARGET` | accepted |
| `targeted` | `DRAG_ENTER {el, ...}` | none | `targeted` | `over += el` | none | ignored: child enter |
| `idle` | `DRAG_OVER {el, point, operation}` | `over` empty or operation `cancel` and unchanged | `idle` | `over` gains `el` if missing | none | ignored: not eligible |
| `idle` | `DRAG_OVER {el, point, operation}` | operation changed from `cancel` | `targeted` | as enter | as enter | accepted |
| `targeted` | `DRAG_OVER {point, operation}` | operation `cancel` | `idle` | target cleared | stop timer, clear projection, `onDropExit (ineligible)`, session `NATIVE_TARGET (null)` | accepted |
| `targeted` | `DRAG_OVER {point, operation}` | coordinates changed | `targeted` | point, operation | `onDropMove`, restart timer | accepted |
| `targeted` | `DRAG_OVER {point, operation}` | coordinates and operation unchanged | `targeted` | none | none | ignored: unchanged |
| `targeted` | `DRAG_OVER` with new collection target | resolved target differs | `targeted` | target | `onDropExit (target-changed)`, move projection, `onDropEnter`, restart timer | accepted |
| `targeted` | `DRAG_LEAVE {el, relatedInside}` | `relatedInside` | `targeted` | none | none | ignored: still inside |
| `targeted` | `DRAG_LEAVE {el, relatedInside}` | `over` still non-empty after removing `el` and stale elements | `targeted` | `over` pruned | none | ignored: child leave |
| `targeted` | `DRAG_LEAVE {el, relatedInside}` | `over` empty | `idle` | target cleared | stop timer, clear projection, `onDropExit (leave)`, session `NATIVE_TARGET (null)` | accepted |
| `idle` | `DRAG_LEAVE {el}` | none | `idle` | `over -= el`, pruned | none | accepted |
| `targeted` | `DROP {items, point, operation, event}` | operation not `cancel` | `idle` | `over` cleared, target cleared | `deliver` (verdict to session `NATIVE_DROP`), then `onDropExit (drop)`, clear projection, stop timer | accepted |
| `targeted` | `DROP {items, point, operation, event}` | operation `cancel` | `idle` | `over` cleared | stop timer, clear projection, `onDropExit (ineligible)` | rejected: ineligible at drop |
| `idle` | `DROP` | none | `idle` | `over` cleared | none | rejected: not targeted |
| `idle` | `KEYBOARD_ENTER {target, operation}` | enabled | `targeted` | target, operation, modality `keyboard`, centre point | project, `onDropEnter`, start timer | accepted |
| `targeted` | `KEYBOARD_ENTER {target, operation}` | different target | `targeted` | target | `onDropExit (target-changed)`, move projection, `onDropEnter` | accepted |
| `targeted` | `KEYBOARD_EXIT {reason}` | none | `idle` | target cleared | stop timer, clear projection, `onDropExit (reason)` | accepted |
| `targeted` | `KEYBOARD_ACTIVATE` | none | `targeted` | none | `onDropActivate` | accepted |
| `targeted` | `KEYBOARD_DROP {request}` | none | `targeted` | none | `deliver`, verdict returned to the session (the session then sends `KEYBOARD_EXIT (drop)`) | accepted |
| `targeted` | `ACTIVATE_TIMER {generation}` | generation current | `targeted` | none | `onDropActivate` | accepted |
| any | `ACTIVATE_TIMER {generation}` | stale | same | none | none | ignored: stale timer (late callback counted) |
| any but `destroyed` | `DESTROY` | none | `destroyed` | cleared | cancel timer, clear projection, unregister from the session, stop owner; no callbacks | accepted |
| `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |
| `idle` | `KEYBOARD_*`, `ACTIVATE_TIMER` | none | `idle` | none | none | ignored: not targeted |

#### Clipboard binder

```ts
export interface ClipboardSpec {
  element: HTMLElement;                                    // events are handled when their target is inside element
  disabled?: boolean;
  allowEditable?: boolean;                                 // default false: editable targets keep native behaviour
  getItems?(details: { action: 'copy' | 'cut' }): readonly DragItem[];
  onCopy?(): void;
  onCut?(): void;
  onPaste?(items: readonly DropItem[], event: ClipboardEvent): boolean | void;   // false: not handled, default not prevented
}
export function registerClipboard(life: LifetimeControls, spec: ClipboardSpec): Controller<ClipboardSpec>;
```

Rules: the binder listens for `copy`, `cut` and `paste` on `element` (events bubble from the focused element, so no document listener is needed). An event whose target is an editable element (`input`, `textarea`, `select`, `[contenteditable]`) or lies inside one is ignored unless `allowEditable`, so native text paste and copy keep working inside a zone. `copy` with `getItems` writes items with `writeTransfer(event.clipboardData, items)`, calls `preventDefault()` and `onCopy`. `cut` is the same with `onCut` and requires `onCut` to be present. `paste` reads `readTransfer(event.clipboardData)` synchronously and, when `onPaste` returns anything but `false`, calls `preventDefault()`. Disabled specs do nothing and do not prevent defaults. Adobe's `beforecopy`, `beforecut` and `beforepaste` handlers (which enable Safari's Edit menu items) are not reproduced (DZ-12).

Clipboard machine: states `idle`, `destroyed`; events `COPY`, `CUT`, `PASTE`, `UPDATE`, `DESTROY`. `idle`/`COPY|CUT|PASTE` accepted when enabled, not editable-targeted, and the relevant callback exists; otherwise ignored with the reason. `UPDATE` replaces the snapshot. `DESTROY` stops the owner; later events are ignored.

### 7.9 Messages and announcements

```ts
export interface DndMessages {
  dragStartedKeyboard: string; dragStartedTouch: string; dragStartedVirtual: string;
  dropCanceled: string; dropComplete: string; pasteComplete: string; dropzoneLabel: string;
  dragDescriptionKeyboard: string; dragDescriptionKeyboardAlt: string; dragDescriptionTouch: string; dragDescriptionVirtual: string;
  endDragKeyboard: string; endDragTouch: string; endDragVirtual: string;
  dropDescriptionKeyboard: string; dropDescriptionTouch: string; dropDescriptionVirtual: string;
}
export const DEFAULT_DND_MESSAGES: Readonly<DndMessages>;
export function formatMessage(template: string, values: Record<string, string | number>): string;   // replaces {name}
```

English defaults are the pinned `en-US` strings (for example `dragStartedKeyboard` is "Started dragging. Press Tab to navigate to a drop target, then press Enter to drop, or press Escape to cancel."; `dropCanceled` is "Drop canceled."; `dropComplete` is "Drop complete."; `dropzoneLabel` is "DropZone"; `pasteComplete` is the Keel addition "Paste complete."). Keel has no message-catalogue service yet, so other locales are supplied by the host through `messages` (**ISSUE DZ-16**). Collections add their own item and insertion strings; `CollectionDropDelegate.label` supplies them.

Message variant: a keyboard-origin session uses the `Keyboard` strings; a virtual-origin session uses the `Touch` strings when `matchMedia('(pointer: coarse)')` matches and the `Virtual` strings otherwise (DZ-30).

Which announcer speaks (decision D-005 means each speaker is a host-supplied `status` part wrapped by `createAnnouncer`): session messages (`dragStarted*`, `dropComplete`, `dropCanceled`) use the source's announcer; if the source has none, the current target's; if neither has one, nothing is announced and nothing is injected. Moving between targets is not announced separately: focus moves to the target, whose accessible name is read by the platform (this mirrors the source). A target that completes a pointer drop or a paste with no session announces `dropComplete` or `pasteComplete` through its own announcer; a keyboard or virtual session drop is announced once, by the coordinator, never again by the target.

### 7.10 Drop routing for collections

```ts
export interface DropHandlers {
  onDrop?(request: DropRequest): void;
  onInsert?(request: DropRequest): void;
  onItemDrop?(request: DropRequest): void;
  onRootDrop?(request: DropRequest): void;
  onReorder?(request: DropRequest): void;
  onMove?(request: DropRequest): void;
}
export type DropRoute = 'drop' | 'reorder' | 'move' | 'insert' | 'itemDrop' | 'rootDrop';
export function routeDrop(request: DropRequest, handlers: DropHandlers, sameParent?: boolean): DropRoute | null;   // pure
export function dispatchDrop(request: DropRequest, handlers: DropHandlers, sameParent?: boolean): DropRoute | null; // calls exactly one handler
```

Precedence (`sameParent` defaults to `true`; the collection passes `false` when the move would change parent):

1. `onDrop` present: `'drop'`. It overrides every specialised handler.
2. Internal drop (`isInternal`, `keys` not null, `dropOperation === 'move'`), target an item with `dropPosition` `before` or `after`, `onReorder` present and `sameParent`: `'reorder'`.
3. Internal drop on an item or root (or reparenting) with `onMove` present: `'move'`.
4. Otherwise by target: root gives `'rootDrop'`; item `on` gives `'itemDrop'`; item `before`/`after` gives `'insert'`.
5. The chosen handler is missing: `null`, which means no handler received the drop. The collection treats it as a refusal (verdict `false`).

Exactly one handler is called per drop.

## 8. DOM ownership and semantics

### 8.1 Ownership table

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| DropZone root | `id`, `class`, `dir`, `lang`, `hidden`, `inert`, `translate`, `aria-*`, children, `role` if any | `data-ui-root`, `data-ui-ready` (element only), `data-ui-state` (the `disabled` token), `data-ui-activity`, `data-ui-result`, `data-ui-drop-target` | The browser owns hover, focus ring, drag cursor and what a drop does by default | Each attribute is restored (or removed) on destroy only if its current value still equals the controller's last write; a later host write is kept |
| `drop-control` button | text, `aria-label`, `aria-labelledby`, `aria-describedby`, `type`, `id`, `tabindex` | `disabled` (written only while the zone is disabled), fallback `aria-label` (section 2.4), keyboard-session `aria-description` | Native button focus, activation and `disabled` semantics | Same conditional restore. A host-authored `disabled` on the control counts as disabled and is never overwritten or removed |
| `status` part | the empty container, its id and class | `role` (`status`), `aria-live`, `aria-atomic`, text content (the current announcement) | Browser live-region behaviour | Attributes restored conditionally; text cleared on destroy |
| Source element (shared module) | tabindex, content, `aria-description` base value, `draggable` base value | `draggable`, `aria-description` while idle and during a session, `data-ui-dragging` (on `draggedElements()`) | Native drag and drop and focus | Conditional restore |
| Collection item targeted (shared module) | everything | `data-ui-drop-target` while targeted; `aria-description` during a session | none | Conditional restore |

The controller creates no element, moves no element and replaces no host content. It does not add a hidden button or live region (Adobe renders both; Keel requires the host to supply them).

### 8.2 Semantics, focus and input

- Roles and names: the root has no role from the controller. The control is a native button with the host's accessible name (or the fallback in 2.4). The `status` part becomes `role="status"`, `aria-live="polite"`, `aria-atomic="true"`.
- Tab order: the control is the only tab stop the component adds. A disabled zone's control is natively disabled, so it leaves the tab order (as Adobe).
- Pointer: clicking the root outside any focusable descendant focuses the control with `preventScroll`. A click on a focusable descendant, or when disabled, leaves focus alone.
- Native drag: section 7.8. Real touch drags are the browser's long-press drag and use the same events.
- Keyboard: a keyboard drag session started by a source (7.6, 7.7) lists the zone as a target. In the session, focus moves to the control; Enter drops; Escape cancels; Alt+Enter activates. Outside a session the control has no drop behaviour of its own (it is a paste target and a normal button for the host's own handlers).
- Clipboard: paste with focus on the control (or any non-editable descendant) delivers a drop request with reason `paste` and operation `copy`; editable descendants keep native paste (7.8).
- Screen readers and touch screen readers: virtual clicks (clicks with `detail === 0` and no `pointerType`, which is what browse-mode activation generates) drop in a session. Real assistive technology is not tested; section 12 marks these rows `simulated activation`.

### 8.3 Nested roots

`part`, `optionalPart` and `owned` exclude parts that belong to a nested `[data-ui-root]` or `ui-*` element. A nested `ui-drop-zone` inside a zone is its own instance: its control and status are invisible to the outer zone, which still requires its own control. Native drag events are shared by bubbling; nested targets choose one owner by the rule in 7.8.

### 8.4 Style ownership

The DropZone and the shared module write **no inline styles and no geometry**. The spec's `styleOwnership` is `[]`. Drag previews are produced by the browser (or by the host's `dragImage` element); the component positions nothing. Appearance of a targeted zone is entirely the host's, driven by `data-ui-drop-target`.

## 9. State machines

Flat machines only, one serial queue per owner, effects through the shared runner, no state outside a machine. The owners and their relations:

| Owner | Scope | Defined in | Resources |
| --- | --- | --- | --- |
| Element lifecycle (`detached`, `waiting`, `attaching`, `ready`, `failed`) | one per `ui-drop-zone` | `src/elements/base.ts` (existing, reused unchanged) | observer, scope |
| DropZone machine (`idle`, `reading`, `destroyed`) | one per attachment | 9.1 below | operation, listeners, announcer |
| Target machine (`idle`, `targeted`, `destroyed`) | one per drop-target registration | 7.8 | listeners, timer |
| Clipboard machine (`idle`, `destroyed`) | one per clipboard registration | 7.8 | listeners |
| Session machine (`idle`, `native`, `keyboard`, `dropping`) | one per Document, shared | 7.7 | frame, keyboard-session listeners (child scope) |

Messages between owners: the DropZone machine owns the target and clipboard registrations (it creates them, passes them its complete option snapshot on `UPDATE` and destroys them). The target machine calls the DropZone's `onDrop` hook; the hook sends `DROP` to the DropZone machine and returns the verdict. The clipboard binder calls the DropZone's `onPaste` hook the same way (the hook sends `PASTE`; `accepted(result)` decides whether the binder calls `preventDefault()`). The session machine talks to target machines through their `KEYBOARD_*` events and to sources through callbacks. Independent lifecycles are not multiplied: a second drag entering the zone while a read is pending changes the target machine only.

### 9.1 DropZone machine

Context: `options` (complete snapshot), `operation` (counter, identity of the current read), `pending` (`{reason, dropOperation, reader started}` or null), `asynchronous` (true while the active read uses `readItems`), `result`, `readError`. Effects: `project`, `forward` (push options to the target and clipboard binders and reconcile the control), `startRead`, `cancelRead`, `deliver`, `announce`, `focusControl`, `release`.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `idle`, `reading` | `UPDATE {options}` | options valid | same | options replaced; in `reading`, `pending` keeps its own reader | `project`, `forward` | accepted |
| `idle`, `reading` | `UPDATE {options}` | an option is invalid (`acceptedDragTypes` neither `'all'` nor an array) | same | none | none | rejected: invalid options (the handle throws `TypeError`; state unchanged) |
| `reading` | `UPDATE {options}` | new `disabled` is true | `idle` | options; `pending = null`; `result = cancelled` | `cancelRead (disabled)`, `project`, `forward` | accepted |
| `idle`, `reading` | `REFRESH` | none | same | none | `forward` (re-read control, announcer, host-disabled state) | accepted |
| `idle` | `DROP {request}` | zone disabled | `idle` | none | none | rejected: disabled |
| `idle` | `DROP {request}` | enabled | `reading` | `operation + 1`; `pending` set; `result = none`; `asynchronous = readItems present` | `project`, `startRead` | accepted |
| `reading` | `DROP {request}` | enabled | `reading` | `operation + 1`; `pending` replaced; `result = none`; `asynchronous` recomputed | `cancelRead (superseded)` (old signal aborts, old operation cancelled), `startRead` | accepted |
| `reading` | `DROP {request}` | disabled | `reading` | none | none | rejected: disabled |
| `idle`, `reading` | `PASTE {items, types, point, event}` | disabled | same | none | none | ignored: disabled (default not prevented) |
| `idle`, `reading` | `PASTE {items, types, point, event}` | enabled, types fail `acceptedDragTypes` or `resolveOperation(['copy'], getDropOperation(types, ['copy']))` is `cancel` | same | none | none | ignored: not eligible (default not prevented) |
| `idle` | `PASTE {items, types, point, event}` | eligible | `reading` | as `DROP` with reason `paste`, operation `copy` | `project`, `startRead` | accepted |
| `reading` | `PASTE {items, types, point, event}` | eligible | `reading` | as `DROP` supersede | `cancelRead (superseded)`, `startRead` | accepted |
| `reading` | `READ_DONE {operation, items}` | `operation` equals current | `idle` | `result = success`; `pending` consumed; `readError = undefined` | `project`, `deliver` (one `ui-drop`; if refused the machine receives `REFUSED`), `announce` per 7.9 | accepted |
| `reading` | `READ_DONE {operation, items}` | stale operation | `reading` | none | dispose the stale result (settle its operation) | ignored: stale read (late callback counted) |
| `idle` | `READ_DONE`, `READ_FAILED` | any | `idle` | none | dispose | ignored: no read pending (late callback counted) |
| `reading` | `READ_FAILED {operation, error}` | current | `idle` | `result = error`; `readError = error`; `pending = null` | `project` (no delivery, no rethrow) | accepted |
| `reading` | `READ_FAILED {operation, error}` | stale | `reading` | none | none | ignored: stale read |
| `idle` | `REFUSED {operation}` | equals the last operation | `idle` | `result = cancelled` | `project` | accepted |
| `idle`, `reading` | `REFUSED {operation}` | stale or not last | same | none | none | ignored: stale |
| `reading` | `CANCEL {reason: api}` | none | `idle` | `pending = null`; `result = cancelled` | `cancelRead (api)`, `project` | accepted |
| `idle` | `CANCEL {reason: api}` | none | `idle` | none | none | ignored: nothing pending |
| `idle`, `reading` | `ROOT_CLICK {event}` | enabled, click target inside root and not inside a focusable descendant | same | none | `focusControl` | accepted |
| `idle`, `reading` | `ROOT_CLICK {event}` | otherwise | same | none | none | ignored |
| `idle`, `reading` | `DESTROY` | none | `destroyed` | cleared | `cancelRead (destroy)` (no projection), destroy binders, stop owner, destroy lifetime | accepted |
| `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed (late callback counted) |

Effect ordering for a completed drop (the only multi-step ordering):

1. The target binder reads the transfer synchronously, re-evaluates eligibility and calls the DropZone's `onDrop` hook.
2. The hook sends `DROP`; the machine commits `reading` (activity and result projected), then runs `startRead`.
3. `startRead` without `readItems` sends `READ_DONE` at once (queued, drained in the same outermost `send`); with `readItems` it stores the operation and returns.
4. `READ_DONE` commits `idle` and `result = success`, then `deliver` dispatches `ui-drop`. A cancelled event sends `REFUSED`, which commits `result = cancelled` and records `verdict = false`.
5. The hook returns `true`, or `false` if step 4 recorded a refusal. The binder reports the verdict to the session, then exits the target (`ui-drop-exit`), then the source's `ui-drag-end`.

Reentrancy: a host handler that calls `update`, `cancel` or `destroy` from inside `ui-drop` enqueues behind the running step. A synchronous `update({disabled: true})` inside `ui-drop` therefore takes effect after delivery, never during it.

### 9.2 Element adapter

`DropZoneElement extends UiElement<DropZoneOptions, DropZoneHandle>`:

- `family = 'drop-zone'`; `attributeOptions`: `disabled` (boolean), `drop-activate-delay` (number).
- `partsComplete()`: exactly one `drop-control` that is a `<button>`, and at most one `status`.
- `structure()`: `[control, status]`. A change reattaches the controller.
- `attachController(options)`: `attachDropZone(this, options)`.
- `eventOptions()`: callbacks that `emit` `ui-drop-enter`, `ui-drop-move`, `ui-drop-exit`, `ui-drop-activate` (return value ignored) and `ui-drop` (returns `emit(...)`, so `preventDefault()` refuses).
- `preserve()`: nothing. The component has no uncontrolled semantic value; reconnect creates a fresh attachment with transient state reset (disabled still comes from the option or attribute).
- Methods `cancel()`; property `readError`.
- Registered once with `register('ui-drop-zone', DropZoneElement)`. The module imports nothing that touches React, Redux or CSS.
- Direct attachment `attachDropZone` rejects a root that is not connected, and a second attachment of the same behaviour on the same root.

### 9.3 Initialisation and update sequence

`attachDropZone(root, options)`: `lifetime(root, 'drop-zone')`; resolve parts (throws on invalid structure after destroying the lifetime); create the announcer from `status` if present; create the DropZone owner; create the target registration (element: root, focusTarget: control) and the clipboard registration (element: root); write the fallback name and initial projections; send the initial `UPDATE`. Everything is acquired through the lifetime or a child scope.

### 9.4 Disconnect, reconnect, replacement and stale work

Disconnect destroys the attachment (the element base sends `DESTROY`). Any pending read is aborted, binders unregister, the lifetime restores its writes. Reconnect creates a new attachment: new operation counter, new registrations, no inheritance of the old pending work. A completion, timer, frame or event that arrives for a destroyed attachment hits an `ignored` row or a stopped owner and is counted as a late callback; it cannot change a replacement attachment that happens to use the same element id or the same element.

## 10. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root (element) | `data-ui-ready="true\|false"` | Attachment readiness | element lifecycle machine | none |
| Root | `data-ui-activity="idle\|loading"` | `loading` only while a `readItems` read is pending; never `working` (no component-owned host work) | DropZone machine (`asynchronous` and `reading`) | none |
| Root | `data-ui-result="none\|success\|error\|cancelled"` | Outcome of the latest drop operation: `success` read and delivered, `cancelled` refused or cancelled, `error` read failed | DropZone machine `result` | none |
| Root | `data-ui-state` token `disabled` | Zone disabled (option or attribute) | DropZone machine options | `disabled` on the control |
| Root | `data-ui-drop-target="root"` | An eligible drag, keyboard target or virtual target is currently on the zone | target machine (`targeted`) | none; **ISSUE DZ-04** confirms the value `root` rather than `on` |
| Control | native `disabled` | Disabled | DropZone machine | native |
| Source element (shared module) | `data-ui-dragging="true"` | The element is the source of an active drag | session machine | none |
| Collection item (shared module) | `data-ui-drop-target="on\|before\|after"` | The current drop position on that item | target machine | none |
| Collection root (shared module) | `data-ui-drop-target="root"` | The collection root is the current target | target machine | none |

Not projected, by decision: hover (`:hover`), focus (`:focus-within`, `:focus-visible`), loading data on the root other than `readItems`, and any private machine state name. No `data-hovered`, `data-focused`, `data-focus-visible`, `data-drop-target`, `data-disabled` aliases are written (Adobe's attributes are not CSS-preserved aliases because DropZone is new to Keel). No new extension attribute is introduced: `data-ui-dragging` and `data-ui-drop-target` already exist in `STATE_EXTENSIONS`.

## 11. Resource ownership and cleanup

| Resource | Owner | Ends on |
| --- | --- | --- |
| Drag listeners (`dragenter`, `dragover`, `dragleave`, `drop`) on the root | target registration scope | registration destroy, attachment destroy |
| `click` listener on the root | lifetime | destroy |
| `paste`, `copy`, `cut` listeners on the root | clipboard registration scope | destroy |
| Hold-to-activate timer | target registration scope (`timeout`) | exit, drop, move (restarted), destroy |
| `readItems` operation and its `AbortSignal` | `life.operation()` | settle, supersede, cancel, destroy |
| `dnd` document service (one `services` count, one `machines` owner) | first registration; stopped at the last release | last registration released |
| Drag-mark animation frame | session scope (`frame`) | frame fires, drag ends first, destroy |
| Keyboard-session capture listeners (about nine on the document) and focus listeners | session child scope | session end of any kind |
| Source `dragstart`, `drag`, `dragend`, `keydown`, `keyup`, `click` listeners | source registration scope | registration destroy |
| Subscriptions from `observeDragSession` | the caller's scope | the caller's scope |

A leak is a failure of `expectReleased` (all counts zero after the fixture is cleared) and of the explicit black-box regressions in section 12 (IDs 118 to 123), which prove that the document's key and pointer events are no longer suppressed after a session ends by every route, that no drop event reaches a removed target, and that no timer fires after removal.

## 12. Acceptance matrix

### 12.1 Spec conventions

One file, `tests/browser/drop-zone.spec.js`, plain JavaScript, using `componentFile` with `entry: '/build/elements/drop-zone.js'`, `tags: ['ui-drop-zone']`, `controlledClock: true` (the hold timer and the drag-mark frame need it), `styleOwnership: []` and `verifyReleased: expectReleased`. Test port 43219. Cases are named tests whose titles start with the requirement ID, and are listed below as `Case title`. Where a row says `x3` or `x9` the case is generated from a table and each generated test has its own distinct title.

Page-side fixtures the spec defines. None of them is shipped, and none of them touches the component's private state:

- **Zone** (`Z`): the markup in 2.1. Event log: the spec adds listeners for the five `ui-drop*` events on the element while the fixture is still detached (the harness `initialise` hook) and pushes `{type, detail copy, defaultPrevented}` to a `__log` property on that element.
- **Source** (`S`): a spec-defined custom element `ui-test-drag-source`, registered once per file attempt (the reserved test tag rule in the browser contract), whose class extends `UiElement`, obtained from the production element class as `Object.getPrototypeOf(DropZoneElement)`. It calls `attachDragSource` from the kit (below) and dispatches `ui-drag-start`, `ui-drag-move` and `ui-drag-end` from the callbacks. Its `options` hold `items`, `allowed`, `disabled`, `startKeys` and optional `affordance`. It contains an optional `[data-ui-part="status"]` for its announcer.
- **List** (`L`): a spec-defined element `ui-test-drop-list` (`<ul>` of `li[data-ui-key]` with `tabindex="-1"`) that calls `attachDropTarget` with a `CollectionDropDelegate` built in the page (targets: root, then `before`, `on` per item, then `after` the last; `reveal` returns the `li`; `label` returns "Insert before X" and similar; `targetAtPoint` hit-tests `li` rectangles). A second variant `ui-test-virtual-list` mounts only the item nearest the focused target in `reveal`, to prove virtualised reveal. Hosts own the data: the list element never removes or reorders its own `li`; the case's host handler does.
- **Kit**: `import('/build/behaviours/drop-zone.js')` exports a `dnd` namespace re-exporting `src/internal/dnd.ts` (ISSUE DZ-01). The cases use it for `attachDragSource`, `attachDropTarget`, `registerClipboard`, `routeDrop`, `dispatchDrop`, `readTransfer`, `writeTransfer`, `dragTypesFromTransfer`, the operation helpers and `observeDragSession`.
- **Native drags** (`real`): `page.mouse.move/down/move/up` from the centre of a source to the target, with intermediate moves, so the browser performs its own drag and fires trusted `dragstart`, `dragenter`, `dragover`, `dragleave`, `drop`, `dragend`. Cases that must rest the pointer call `suite.advance(16)` to let the drag-mark frame run.
- **Synthetic drags** (`sim-dt`): `new DragEvent(type, {bubbles, cancelable, composed, clientX, clientY, dataTransfer})` with `dataTransfer` from `new DataTransfer()` (`items.add(string, type)`, `items.add(new File(...))`, settable `effectAllowed`). After dispatch the case reads `dataTransfer.dropEffect` and `event.defaultPrevented`.
- **Stub transfers** (`stub`): `Object.defineProperty(new Event('drop', {bubbles: true, cancelable: true}), 'dataTransfer', {value: stub})` where `stub` has `types`, `items` (each with `kind`, `type`, `getAsFile`, `getAsString`, `webkitGetAsEntry`), `getData`, `effectAllowed` and `dropEffect`. Directory entries are plain objects with `isDirectory`, `isFile`, `name`, `createReader().readEntries(cb, err)` returning batches, and `file(cb)`.
- **Paste**: real `Meta+V` / `Control+V` in Chromium after `context.grantPermissions(['clipboard-read', 'clipboard-write'])` and `navigator.clipboard.writeText` (cleanup through `trackHostCleanup` clears permissions); `new ClipboardEvent('paste', {clipboardData, bubbles, cancelable})` elsewhere and for files, labelled `sim-dt`.
- **Virtual click**: `element.click()` from page code produces `detail === 0` with no `pointerType`, which is how browse-mode assistive-technology activation looks to the page. Labelled `simulated activation`; it is not an assistive-technology test.
- **Leak and stale checks**: `expectReleased` after every case (the harness does this), plus the explicit black-box regressions of IDs 118 to 123, plus `lateCallbacks(page)` deltas for the race cases.

Browser projects: `all` means Chromium, Firefox and WebKit, one first-run pass each, zero retries. Rows that depend on a `real` native drag also list the `sim-dt` twin that runs where the spike (1.2) shows the engine cannot drive a native drag.

### 12.2 Matrix

**DROP-ZONE-001 Transfers preserve types and metadata**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-001 | `readTransfer` text path | one text item, two representations | `real`: S with `{'text/plain':'hello','application/x-note':'{"n":1}'}` dragged onto Z | one `ui-drop`; `value[0].kind === 'text'`; `types` equals both; `getText` per type resolves the strings; `reason: 'drop'` | all (twin sim-dt) | DROP-ZONE-001 text item keeps its types and per-type text |
| DROP-ZONE-001 | `writeTransfer` custom type | two items, two types each | `real`: S with two items; spy on the zone's capturing `drop` listener records `dataTransfer.types` | `types` includes `CUSTOM_DRAG_TYPE`; `value` has two text items in order, each with its own type set | all (twin sim-dt) | DROP-ZONE-001 several items and representations survive the custom transfer type |
| DROP-ZONE-001 | file item | named file with mime type | `sim-dt`: `drop` with `File(['abc'],'a.txt',{type:'text/plain'})` | `kind 'file'`, `name 'a.txt'`, `type 'text/plain'`; `getFile()` resolves the same `File`; `getText()` resolves `'abc'` | all | DROP-ZONE-001 file item reports name, type, file and text |
| DROP-ZONE-001 | empty-type file | unknown extension | `sim-dt`: `File(['x'],'x.zzz',{type:''})` | `type === 'application/octet-stream'` | all | DROP-ZONE-001 file with unknown type is octet-stream |
| DROP-ZONE-001 | directory item | nested directory, batched `readEntries` | `stub`: item with directory entry; entries returned in two batches then an empty one, containing a file and a sub-directory | `kind 'directory'`, `name`; `getEntries()` yields file then directory in order with their metadata; reader called until an empty batch | all | DROP-ZONE-001 directory item enumerates entries in batches |
| DROP-ZONE-001 | mixed transfer | text, two files, one directory | `stub` for the directory case; `sim-dt` for text plus two files | `value` keeps kinds and the order: files and directories in transfer order, the single text item last | all | DROP-ZONE-001 mixed transfers keep order and kinds |
| DROP-ZONE-001 | snapshot rule | data read after the event ended | `real` and `sim-dt`: in the `ui-drop` handler store items; after dispatch the test clears the `DataTransfer` (`items.clear()`) and awaits `getText` and `getFile` | accessors still resolve the captured data | all | DROP-ZONE-001 item data stays readable after the drop event returns |
| DROP-ZONE-001 | type guards | each kind | `unit`: `isTextDropItem/isFileDropItem/isDirectoryDropItem` on one item of each kind | each true only for its kind | all | DROP-ZONE-001 drop item guards discriminate kinds |
| DROP-ZONE-001 | `DragTypes.has` | exact, `image/*`, `*/*`, array, directory, unknown Safari | `unit` and `stub`: items with `image/png`; `has('image/png')`, `has('image/*')`, `has('text/*')`, `has('*/*')`, `has(['x','image/png'])`, `has(DIRECTORY_DRAG_TYPE)` with and without an octet-stream item; `types ['Files']` with empty `items` | true/false exactly as 7.3; empty-items `Files` stub returns true for every query | all | DROP-ZONE-001 drag types match exact, wildcard, directory and unknown queries |
| DROP-ZONE-001 | `getText` boundary | type not present | `unit`: `getText('text/html')` on an item without it | rejects with `RangeError` | all | DROP-ZONE-001 requesting an absent text type rejects |
| DROP-ZONE-001 | Firefox null entries and constructed transfers | item with null entry and null file; constructed item with null entry and a `File` | `stub` for null/null; `sim-dt` for constructed | null/null item skipped; constructed file item kept | all | DROP-ZONE-001 null entries are skipped but constructed files are kept |
| DROP-ZONE-001 | `writeTransfer` encoding | native types join, custom type only when needed | `unit` with `new DataTransfer()`: two `text/plain` items; one item with two types; one plain item | first: one joined `text/plain` and a custom item; second: both types and a custom item; third: only its type | all | DROP-ZONE-001 writeTransfer adds the custom type only when needed |

**DROP-ZONE-002 Operations and refusal**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-002 | `effectAllowed` mapping, 7.4 | `uninitialized`, `none`, `all`, `copy`, `move`, `link`, `copyMove`, `copyLink`, `linkMove` | `sim-dt` `dragenter` per value x9; `getDropOperation` spy records `allowed` | recorded arrays equal the table in 7.4; `none` records an empty array and the zone is not entered | all | DROP-ZONE-002 effectAllowed x9 maps to allowed operations |
| DROP-ZONE-002 | default operation | no `getDropOperation` | `sim-dt` enter and drop with `effectAllowed 'all'` | `dropEffect 'move'`; request `dropOperation 'move'` | all | DROP-ZONE-002 default operation is the first allowed one |
| DROP-ZONE-002 | each operation | `copy`, `move`, `link` | `sim-dt` x3 with `getDropOperation` returning it | `dropEffect` equals it; enter and request `dropOperation` equal it | all | DROP-ZONE-002 dropEffect and request carry copy, move and link x3 |
| DROP-ZONE-002 | source limits target | source allows copy only; target asks for move | `real`: S `allowed ['copy']`, Z `getDropOperation` returns `'move'` | no `ui-drop-enter`; no `ui-drop`; `data-ui-drop-target` never present; S `ui-drag-end` `dropOperation 'cancel'` | all (twin sim-dt) | DROP-ZONE-002 operation outside the source's allowed set is refused |
| DROP-ZONE-002 | target refuses | resolver returns `cancel` | `sim-dt` enter, over, drop | `dropEffect 'none'`; no enter, no request; the zone does not own the event, so `defaultPrevented` is false | all | DROP-ZONE-002 resolver cancel refuses before enter |
| DROP-ZONE-002 | modifiers, pure | all four modifiers, both platforms | `unit`: `narrowByModifiers(['move','copy','link'], keys, apple)` for Alt, Ctrl, Meta, Shift alone and none, with `apple` true and false | Apple: Alt copy, Ctrl link, Meta move. Other: Ctrl copy, Alt link, Shift move. None: unchanged. Result intersected with `allowed` | all | DROP-ZONE-002 modifier keys narrow the allowed operations |
| DROP-ZONE-002 | modifiers, in the page | current platform | `sim-dt` `dragover` with `altKey`, `ctrlKey`, `metaKey`, `shiftKey` set one at a time; expected values computed from the table above for `navigator.platform` | recorded `allowed` equals the narrowed set; `dropEffect` follows | all | DROP-ZONE-002 modifier keys on a drag change the allowed set |
| DROP-ZONE-002 | internal intersection | source `['link','copy']`; browser `effectAllowed` says `copyMove` or `all` | `real`: S dragged to Z with a recording resolver | recorded `allowed` is `['copy','link']` in Chromium and Firefox; in WebKit (which misreports `effectAllowed`) the same result proves the session intersection | all (twin none: needs a registered source) | DROP-ZONE-002 a source's real allowed set overrides the browser's report |
| DROP-ZONE-002 | revalidate at drop | resolver flips to cancel between `dragover` and `drop` | `sim-dt`: enter, over, flip a host flag, drop | no `ui-drop`; one `ui-drop-exit` with `reason 'ineligible'`; `defaultPrevented` true on the drop (never navigates) | all | DROP-ZONE-002 operation is validated again at drop |
| DROP-ZONE-002 | keyboard ops | source allows only `copy`; zone resolver `'move'` | `real` keyboard session | zone is not a valid target (Tab does not reach it); with resolver `'copy'` it is and the request `dropOperation` is `'copy'` | all | DROP-ZONE-002 keyboard session honours allowed operations |
| DROP-ZONE-002 | helper inverses | all effect names | `unit`: `effectAllowedForOperations(operationsForEffectAllowed(x))` for each x, `dropEffectFor`, `operationForDropEffect('none'/'bogus')` | round trips as specified; unknown becomes `cancel` | all | DROP-ZONE-002 operation helpers round trip |

**DROP-ZONE-003 Descendants do not clear the target**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-003 | boundary ownership | pointer crosses root, hint, control, back out | `real`: drag from S, move onto Z root edge, onto `#hint`, onto the control, then outside, then release | exactly one `ui-drop-enter`, one `ui-drop-exit` (`leave`); `data-ui-drop-target="root"` present at every sample inside and absent after; no `ui-drop` | all (twin sim-dt) | DROP-ZONE-003 crossing children keeps one enter and one exit (native drag) |
| DROP-ZONE-003 | enter sequence | two child enters before the first leave | `sim-dt`: enter(hint), enter(control), leave(hint), leave(control) with `relatedTarget` null | one enter; exit only after the last leave | all | DROP-ZONE-003 child enters and leaves produce one enter and one exit |
| DROP-ZONE-003 | WebKit null `relatedTarget` | leave toward a child | `sim-dt`: leave on root with `relatedTarget` null after entering a child | state stays targeted until the set empties | all | DROP-ZONE-003 null relatedTarget does not clear the target |
| DROP-ZONE-003 | `relatedTarget` inside | Chromium and Firefox leave to a child | `sim-dt`: leave with `relatedTarget` the hint | ignored; no exit | all | DROP-ZONE-003 leave toward a child is ignored |
| DROP-ZONE-003 | removed child | child removed while over it | `sim-dt`: enter(hint), remove hint, enter(control), leave(control) | exit once; no stale element keeps the zone targeted | all | DROP-ZONE-003 a child removed mid-drag cannot pin the target |
| DROP-ZONE-003 | moves | same and changed coordinates | `sim-dt` repeated `dragover` | unchanged coordinates add no `ui-drop-move`; changed add one each; none while ineligible | all | DROP-ZONE-003 move events follow coordinate changes only |
| DROP-ZONE-003 | drop then stray leave | drop followed by `dragleave` | `sim-dt`: enter, drop, leave | one exit (`drop`); the stray leave adds nothing; the over set is empty | all | DROP-ZONE-003 drop exits once and a stray leave adds nothing |
| DROP-ZONE-003 | leaving the zone | leave to outside | `real`: drag across the zone and out to `#after-fixture`; release | one exit (`leave`); projection cleared; `ui-drag-end` `cancel` | all (twin sim-dt) | DROP-ZONE-003 leaving the zone exits once |
| DROP-ZONE-003 | descendants by depth | nested child inside child | `sim-dt` with a deeper element | as above | all | DROP-ZONE-003 deeply nested descendants behave like children |

**DROP-ZONE-004 Keyboard drop without a mouse**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-004 | start | Enter keydown then keyup on S | `real`: focus S, `keyboard.press('Enter')` | S `ui-drag-start` once (`modality keyboard`); S has `data-ui-dragging`; S status reads "Started dragging. Press Tab ..."; focus is on the Z control; Z has `data-ui-drop-target="root"`; one `ui-drop-enter` (`modality keyboard`); host `keydown` listener on the document never saw Enter | all | DROP-ZONE-004 Enter starts a keyboard drag and focuses the first target |
| DROP-ZONE-004 | cycle | two zones Z1, Z2 | `real`: Tab, Tab, Tab, Shift+Tab | focus visits Z1, Z2, then the source (no target, both exited), then back with Shift+Tab to Z2; one enter per visit; one exit per leave (`target-changed`) | all | DROP-ZONE-004 Tab and Shift+Tab cycle targets and the source |
| DROP-ZONE-004 | drop | Enter keyup on a target | `real`: start, Enter | one `ui-drop` (`reason 'keyboard'`, items from S as text items, `dropOperation` first allowed); then `ui-drop-exit` (`drop`); then S `ui-drag-end` (`dropOperation` equal, `reason 'drop'`); S status "Drop complete."; projections cleared; focus stays on the control | all | DROP-ZONE-004 Enter drops with one request, exit, end and announcement |
| DROP-ZONE-004 | cancel | Escape | `real`: start, Escape | no `ui-drop`; exit (`cancel`) then `ui-drag-end` `cancel`; focus returns to S; status "Drop canceled." | all | DROP-ZONE-004 Escape cancels and restores focus to the source |
| DROP-ZONE-004 | activate | Alt+Enter | `real`: start, `Alt+Enter` | one `ui-drop-activate` (`modality keyboard`); session still active; no `ui-drop` | all | DROP-ZONE-004 Alt+Enter activates without dropping |
| DROP-ZONE-004 | start key choice | `startKeys 'Alt+Enter'` and `'Enter'` | `real` x2: with `Alt+Enter` config, plain Enter does nothing, Alt+Enter starts; with default, Alt+Enter does not start | as stated | all | DROP-ZONE-004 startKeys selects the start gesture |
| DROP-ZONE-004 | keyup without keydown | focus arrives during Enter | `real`: focus S with Enter held from elsewhere is not reproducible; use `keyboard.down('Enter')` on `#before-fixture`, move focus to S programmatically, `keyboard.up('Enter')` | no session starts | all | DROP-ZONE-004 a keyup without its keydown does not start a drag |
| DROP-ZONE-004 | suppression | host handlers during session | `real`: document `keydown`/`keyup`/`click` bubble listeners; during a session press Tab and click a host button | listeners not called; the button's click did not run; focus stayed in the session | all | DROP-ZONE-004 session suppresses keyboard and pointer events for the host |
| DROP-ZONE-004 | virtual start | affordance click | `simulated activation`: S with an affordance, `affordance.click()` | session with `modality virtual`; source keeps focus; no target until Tab; status uses the virtual message | all | DROP-ZONE-004 virtual click on the affordance starts a drag |
| DROP-ZONE-004 | virtual drop | click on target | `simulated activation`: in a virtual session `control.click()` | one `ui-drop` (`reason 'virtual'`); end and announcement as keyboard | all | DROP-ZONE-004 virtual click on a target drops |
| DROP-ZONE-004 | virtual cancel | click on source | `simulated activation`: in a session `source.click()` | `ui-drag-end` `cancel`; no `ui-drop` | all | DROP-ZONE-004 virtual click on the source cancels |
| DROP-ZONE-004 | real click ignored | pointer click in session | `real`: `locator.click()` on the control during a keyboard session | no `ui-drop`; session still active | all | DROP-ZONE-004 a pointer click during a keyboard session does nothing |
| DROP-ZONE-004 | disabled skipped | zone disabled | `real`: Z1 disabled, Z2 enabled | Tab reaches Z2 first; Z1 never entered | all | DROP-ZONE-004 disabled zones are not keyboard targets |
| DROP-ZONE-004 | ineligible skipped | resolver cancel for S's types | `real`: Z1 `acceptedDragTypes ['image/*']`, S text | Z1 skipped | all | DROP-ZONE-004 ineligible zones are not keyboard targets |
| DROP-ZONE-004 | no target | no valid zone | `real`: only an ineligible zone; start, Enter | session starts and announces; Enter cancels (`ui-drag-end` `cancel`) | all | DROP-ZONE-004 a session with no valid target cancels on Enter |
| DROP-ZONE-004 | focus containment | focus tries to leave | `real`: start; `page.evaluate` focuses `#after-fixture` | focus returns to the current target (or source) | all | DROP-ZONE-004 focus cannot leave the session |
| DROP-ZONE-004 | descriptions | `aria-description` | `real`: attribute values on S idle, S during, target during, both after | idle drag description; `endDrag` text during; `dropDescription` on valid targets; original absence restored afterwards | all | DROP-ZONE-004 descriptions are written during the session and restored |
| DROP-ZONE-004 | disable mid-session | `update({disabled:true})` on the current zone | `real`: start, then disable Z1 via `.options` | one exit (`disabled`); session moves to the next valid zone or none; no `ui-drop` possible on Z1 | all | DROP-ZONE-004 disabling the current target moves the session on |
| DROP-ZONE-004 | modified Tab | Ctrl+Tab ignored | `real`: `Control+Tab` | no target change | all | DROP-ZONE-004 modified Tab does not navigate targets |
| DROP-ZONE-004 | veto | `ui-drag-start` cancelled | `real`: handler `preventDefault()` | no session, no projection, no announcement | all | DROP-ZONE-004 a vetoed drag start leaves nothing behind |

**DROP-ZONE-005 Paste**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-005 | text paste | focused control | `real` (Chromium): write clipboard, focus control, `Meta+V` / `Control+V`. `sim-dt` in Firefox and WebKit | one `ui-drop` (`reason 'paste'`, `dropOperation 'copy'`, text item); paste default prevented | chromium real; all sim-dt | DROP-ZONE-005 paste on the focused control delivers one text request |
| DROP-ZONE-005 | file paste | clipboard files | `sim-dt`: `ClipboardEvent` with a `DataTransfer` containing a `File` | one `ui-drop` with a file item | all | DROP-ZONE-005 pasted files arrive as file items |
| DROP-ZONE-005 | disabled | zone disabled | `sim-dt` paste on the (disabled) control, or on the zone root | no request; `defaultPrevented false` | all | DROP-ZONE-005 paste is ignored when disabled |
| DROP-ZONE-005 | native paths kept | editable descendant | `sim-dt` paste targeted at an `<input>` inside Z; and `real` typing/`fill` into it | no request; `defaultPrevented false`; the input's own value changes through native paste where the engine allows | all | DROP-ZONE-005 paste into an editable descendant stays native |
| DROP-ZONE-005 | outside | focus elsewhere | `sim-dt` paste dispatched at `#before-fixture` | no request | all | DROP-ZONE-005 paste outside the zone is not captured |
| DROP-ZONE-005 | eligibility | type filter | `sim-dt` text paste with `acceptedDragTypes ['image/*']`; then a resolver `cancel`; then both allowing | refused cases: no request, `defaultPrevented false`; allowed: one request | all | DROP-ZONE-005 paste respects types and the resolver |
| DROP-ZONE-005 | latest wins | two pastes while reading | `sim-dt` x2 with a pending `readItems` | first read aborted; one delivery for the second | all | DROP-ZONE-005 a second paste supersedes a pending read |
| DROP-ZONE-005 | request fields | coordinates | `sim-dt` paste | `x`, `y` equal the centre of the root | all | DROP-ZONE-005 paste reports the centre of the zone |

**DROP-ZONE-006 Unsupported types and disabled targets**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-006 | `acceptedDragTypes` | text drag to an images-only zone | `sim-dt` enter, over, drop with only `text/plain` | no enter, no request; `dropEffect 'none'`; default not prevented | all | DROP-ZONE-006 types outside acceptedDragTypes receive no delivery |
| DROP-ZONE-006 | wildcard acceptance | `['image/*']` with `image/png` | `sim-dt` | enters, delivers | all | DROP-ZONE-006 wildcard accepted types match |
| DROP-ZONE-006 | resolver sees types | resolver by type | `sim-dt`; resolver returns copy for `application/x-ok` else cancel | only the ok type is delivered | all | DROP-ZONE-006 getDropOperation receives the drag types |
| DROP-ZONE-006 | disabled attribute | `disabled` on the element | `sim-dt` enter, over, drop | no events, `defaultPrevented false`, control `disabled`, root token `disabled`, no `data-ui-drop-target` | all | DROP-ZONE-006 a disabled zone receives nothing |
| DROP-ZONE-006 | disable while targeted | toggled during a drag | `sim-dt` enter then `zone.toggleAttribute('disabled')` then over, drop | one exit (`disabled`); projection cleared; later events ignored | all | DROP-ZONE-006 disabling while targeted exits once |
| DROP-ZONE-006 | disabled inner, enabled outer | nested | `sim-dt` onto the inner control | outer receives the enter and the drop; inner none | all | DROP-ZONE-006 a disabled zone lets an enabled ancestor receive the drag |
| DROP-ZONE-006 | re-enable | enabled again | disable then enable then drag | normal delivery; `.options.disabled` and attribute ownership as 011 | all | DROP-ZONE-006 re-enabling restores acceptance |
| DROP-ZONE-006 | host-disabled control | `disabled` authored on the control | markup with `<button disabled>` | zone behaves disabled; the attribute is never removed by the controller | all | DROP-ZONE-006 a host-disabled control disables the zone |

**DROP-ZONE-007 Asynchronous reads and both completion orders**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-007 | pending then complete | one drop | `sim-dt` drop; `readItems` returns a host deferred | `data-ui-activity="loading"`, result `none`, no `ui-drop` yet; resolve with replacement items: one `ui-drop` carrying them; activity `idle`, result `success` | all | DROP-ZONE-007 a pending read delivers once when it completes |
| DROP-ZONE-007 | void result | keeps items | resolve with `undefined` | original items delivered | all | DROP-ZONE-007 a reader that returns nothing keeps the items |
| DROP-ZONE-007 | A then B, B first | two drops | drop A, drop B, resolve B then A | A signal aborted; one `ui-drop` with B; A's completion ignored; `lateCallbacks` +1 | all | DROP-ZONE-007 the older read resolving last is ignored |
| DROP-ZONE-007 | A then B, A first | two drops | drop A, drop B, resolve A then B | one `ui-drop` with B only | all | DROP-ZONE-007 the older read resolving first is ignored |
| DROP-ZONE-007 | cancel first | `cancel()` | drop, `zone.cancel()` (returns true), then resolve | no delivery; result `cancelled`; activity `idle`; signal aborted; second `cancel()` returns false | all | DROP-ZONE-007 cancelling before completion drops the result |
| DROP-ZONE-007 | removal first | fixture cleared | drop, remove zone, resolve later, mount a replacement with the same id | no delivery anywhere; operation released; replacement receives nothing and has `result none` | all | DROP-ZONE-007 removing the zone first ignores the late completion |
| DROP-ZONE-007 | disable while pending | `update` disabled | drop, disable, resolve | cancelled; no delivery | all | DROP-ZONE-007 disabling a pending read cancels it |
| DROP-ZONE-007 | rejection | reader rejects | drop; reject | no delivery; result `error`; `readError` is the rejection; no `unhandledrejection` or page error | all | DROP-ZONE-007 a failing read reports error without delivery |
| DROP-ZONE-007 | rejection after cancel | reject late | drop, cancel, reject | swallowed; result stays `cancelled`; no page error | all | DROP-ZONE-007 a late rejection after cancel is swallowed |
| DROP-ZONE-007 | update during read | options replaced | drop, `update` with another reader, resolve first | first reader's result delivered; next drop uses the new reader | all | DROP-ZONE-007 updating options does not change a pending read |
| DROP-ZONE-007 | source outcome for async | internal drag | `real`: S dragged to Z with a pending reader | S `ui-drag-end` arrives at drop time with the eligibility outcome; later cancel via `preventDefault()` does not alter it (documented limitation) | all (twin sim-dt) | DROP-ZONE-007 an asynchronous read reports the source outcome at drop time |

**DROP-ZONE-008 One handler per drop**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-008 | one request | drop, no reader | `real`/`sim-dt` drop | `__log` has exactly one `ui-drop`; no duplicate after the exit; callback path (direct attach) called once | all | DROP-ZONE-008 one drop yields one request |
| DROP-ZONE-008 | nested ownership | inner and outer eligible | `sim-dt` drop on the inner control | inner gets it; outer log has no `ui-drop` of its own (it hears the bubbled inner event only) | all | DROP-ZONE-008 a nested drop reaches only the inner zone |
| DROP-ZONE-008 | sequence | drop then paste | `sim-dt` drop then paste | two requests, one each, in order | all | DROP-ZONE-008 a drop and a paste each deliver once |
| DROP-ZONE-008 | direct and element | callback vs event | direct-attached div with `onDrop` and a listener on the element | callback once; the `ui-drop` event is not dispatched by direct attachment | all | DROP-ZONE-008 direct attachment uses callbacks, not events |
| DROP-ZONE-008 | refusal | `preventDefault()` | host cancels | native `drop` still `preventDefault`ed; result `cancelled`; no second request | all | DROP-ZONE-008 a refused drop is not retried |

**DROP-ZONE-009 No source change before host acceptance**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-009 | refused move | host cancels `ui-drop` | `real`: S inside a host list; Z handler cancels; a `MutationObserver` (childList and characterData) on the list from the test | S `ui-drag-end` `dropOperation 'cancel'`, `reason 'refused'`; list unchanged (no records) | all (twin sim-dt) | DROP-ZONE-009 a refused move leaves the source untouched |
| DROP-ZONE-009 | accepted move | host accepts | `real`: move requested; test host removes the source `li` on `ui-drag-end` with `move` | `ui-drag-end` `'move'`; the only list mutation is the host's own removal | all (twin sim-dt) | DROP-ZONE-009 an accepted move is reported and the host does the removal |
| DROP-ZONE-009 | copy | operation copy | as above | `ui-drag-end` `'copy'`; list unchanged | all | DROP-ZONE-009 copy leaves the source in place |
| DROP-ZONE-009 | no component mutation | observer allowlist | observer on the source subtree with attribute filter excluding `data-ui-dragging`, `draggable`, `aria-description` | no other mutation during a complete drag | all | DROP-ZONE-009 the component writes only its owned attributes on the source |
| DROP-ZONE-009 | keyboard accept and refuse | both outcomes | `real` keyboard x2 | same outcomes as pointer, with `reason 'drop'` or `'refused'` | all | DROP-ZONE-009 keyboard drops report the host outcome |
| DROP-ZONE-009 | external drop outcome | drag leaves the page area | `real`: release over `#after-fixture` (not a target) | `ui-drag-end` `dropOperation` from the browser's `dropEffect` (`cancel` for no target); list unchanged | all | DROP-ZONE-009 a drop outside any target reports cancel |

**DROP-ZONE-010 Two zones, nested zones, replacement**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-010 | siblings | Z1 and Z2 | `real`: drag across Z1 then Z2, drop on Z2 | Z1 enter and exit, Z2 enter; only Z2 request; only the current zone has `data-ui-drop-target` | all (twin sim-dt) | DROP-ZONE-010 two zones choose one owner |
| DROP-ZONE-010 | nested eligible | outer contains inner | `sim-dt`: enter outer, enter inner control, drop | outer exits when inner is entered; inner request only; outer never delivered | all | DROP-ZONE-010 an eligible inner zone owns the drag |
| DROP-ZONE-010 | nested ineligible | inner `acceptedDragTypes` mismatch | `sim-dt` onto the inner control | the outer zone is entered and delivered | all | DROP-ZONE-010 an ineligible inner zone leaves the outer zone as owner |
| DROP-ZONE-010 | nested keyboard order | source inside outer | `real`: Tab order | the zone containing the source is first, then others in document order | all | DROP-ZONE-010 keyboard order starts with the zone containing the source |
| DROP-ZONE-010 | replacement during drag | fixture replaced while targeted | `sim-dt` enter; `suite.mount` another fixture | no stale `data-ui-drop-target` anywhere; baseline released; new zone clean | all | DROP-ZONE-010 replacing the fixture while targeted leaves no state |
| DROP-ZONE-010 | replacement during session | fixture replaced mid keyboard session | `real` keyboard start; mount another fixture | session ended; next `Tab` and `Enter` behave normally on the host; no suppression | all | DROP-ZONE-010 replacing the fixture mid-session ends the session |
| DROP-ZONE-010 | nearest target | no ancestor | `real` with two zones at different heights | first target is the nearest by top-left distance | all | DROP-ZONE-010 keyboard order starts with the nearest zone |

**DROP-ZONE-011 Attachment contract**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-011 | property before upgrade | `options` set first | reserved unregistered tag, set `.options`, then define a subclass of `DropZoneElement` | options honoured on first attach (for example `disabled`) | all | DROP-ZONE-011 properties set before upgrade are recovered |
| DROP-ZONE-011 | late parts | control added later | mount a zone without the control; add it | `data-ui-ready="false"`, then `"true"`; no attachments before | all | DROP-ZONE-011 a late control completes attachment |
| DROP-ZONE-011 | invalid structure | two controls, non-button control, two status parts | mounts x3 | stays `data-ui-ready="false"`; the error is reported (`consumeBrowserErrors`); fixing the markup attaches | all | DROP-ZONE-011 invalid structure is reported and recoverable |
| DROP-ZONE-011 | complete replacement | omitted option reverts | `.options = {disabled:true, acceptedDragTypes:['a/b']}` then `.options = {}` | disabled false, accepted `all`, resolver none | all | DROP-ZONE-011 a new options object replaces the whole snapshot |
| DROP-ZONE-011 | precedence | attribute vs option | `disabled` attribute with `.options.disabled=false`; then toggling the attribute | explicit option wins first; later attribute change updates the field | all | DROP-ZONE-011 option, attribute and default precedence |
| DROP-ZONE-011 | attribute presence | `disabled="false"`, `drop-activate-delay` | markup | `disabled="false"` is disabled; `drop-activate-delay="0"` parsed as 0 | all | DROP-ZONE-011 boolean and number attributes parse as specified |
| DROP-ZONE-011 | no duplicate requests | update during targeted | `sim-dt` enter, `.options = {...}` with an unrelated change, drop | one request; one enter total | all | DROP-ZONE-011 updating options does not duplicate requests |
| DROP-ZONE-011 | readiness | projections | after mount, after structure change | `data-ui-ready` `true`; reattach keeps one attachment | all | DROP-ZONE-011 readiness follows attachment |
| DROP-ZONE-011 | direct handle | attach, update, refresh, destroy | `behaviours/drop-zone.js` on a connected `div` | requires connected root; second attach throws; `destroy()` twice is safe; `update` with invalid `acceptedDragTypes` throws `TypeError` and leaves state unchanged | all | DROP-ZONE-011 direct attachment obeys the handle contract |
| DROP-ZONE-011 | structure change | replace the control | replace the control element | controller reattaches; pending read cancelled; no leaked listeners | all | DROP-ZONE-011 replacing the control reattaches cleanly |
| DROP-ZONE-011 | sync reconciliation | same-turn updates | `refresh()` and `options` assignment in one task around a drag | final state consistent; each user action emits one request | all | DROP-ZONE-011 synchronous option changes reconcile before the next event |

**DROP-ZONE-012 Lifecycle**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-012 | reconnect | remove and re-append the same zone | `sim-dt` before and after | one request per drop after reconnect (no duplicate listeners); transient state reset; `disabled` still from attribute | all | DROP-ZONE-012 reconnecting yields one set of listeners |
| DROP-ZONE-012 | destroy | direct handle | `destroy()` then drag and paste events | no events; attributes restored; second `destroy()` safe | all | DROP-ZONE-012 destroy is idempotent and silent |
| DROP-ZONE-012 | obsolete handle | replacement attachment | destroy, attach again, call the old handle's `update`, `cancel`, `refresh` | the new attachment unchanged | all | DROP-ZONE-012 an obsolete handle cannot affect a replacement |
| DROP-ZONE-012 | duplicate attach | second `attachDropZone` | on the same root | throws `already attached`; first handle still works | all | DROP-ZONE-012 duplicate attachment is rejected |
| DROP-ZONE-012 | removal while targeted | fixture cleared during enter | `sim-dt` enter, clear, dispatch `drop`/`dragover` on the removed node | no events logged; counts released | all | DROP-ZONE-012 removal while targeted releases everything |
| DROP-ZONE-012 | removal mid-session | zone is the current keyboard target | `real` keyboard start, remove the zone | session picks the next target or none; no event after removal on the removed zone; Escape still works | all | DROP-ZONE-012 removing the current keyboard target is handled |
| DROP-ZONE-012 | hold timer | removal before 800 ms | `clock`: enter, `suite.advance(799)`, remove, `suite.advance(100)` | no `ui-drop-activate`; timers 0 | all | DROP-ZONE-012 the hold timer dies with the zone |

**DROP-ZONE-013 Isolation and restoration**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-013 | two instances | independent state | Z1 disabled, Z2 enabled; drops on each | independent projections and requests | all | DROP-ZONE-013 two instances do not share state |
| DROP-ZONE-013 | nested component | inner zone parts | outer contains a second `ui-drop-zone` | outer's control and status are its own; inner's are not found by the outer; removing the outer's control does not detach the inner | all | DROP-ZONE-013 a nested zone's parts are not the outer zone's parts |
| DROP-ZONE-013 | restore | destroy restores owned writes only | host later changes `data-ui-state` and `aria-label` on the control; remove | host values kept; unchanged owned values restored or removed; `data-ui-root` removed | all | DROP-ZONE-013 destroy restores only unchanged owned writes |
| DROP-ZONE-013 | host markup preserved | original attributes | zone with preset `aria-label`, `id`, `class`, `data-ui-state` unrelated | untouched by attach/detach | all | DROP-ZONE-013 host-authored attributes survive attach and destroy |
| DROP-ZONE-013 | control disabled restore | disable then destroy | toggle disabled, destroy while disabled | the control's original (absent) `disabled` is restored | all | DROP-ZONE-013 control disabled state is restored on destroy |

**DROP-ZONE-014 Repeatability and order**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-014 | repeat | scenario list `[001 text, 003 children, 004 keyboard drop, 006 disabled, 007 pending read]` in order, twice | three generated tests: pass 1 forward, pass 2 forward, pass 3 reversed | each scenario passes each time; the ledger returns to baseline between scenarios (`expectReleased`); no contamination (`__log` per fixture, no leftover `data-ui-*` outside the fixture) | all | DROP-ZONE-014 pass 1 forward order x1 |
| DROP-ZONE-014 | repeat | same list, second pass | as above | as above | all | DROP-ZONE-014 pass 2 forward order x2 |
| DROP-ZONE-014 | alternative order | same list reversed | as above | as above | all | DROP-ZONE-014 pass 3 reversed order |

**DROP-ZONE-101 to 123 Shared module contract and newly resolved requirements**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| DROP-ZONE-101 | event details, 6.1 | enter, move, exit, activate fields | `sim-dt` | `x`, `y` relative to the root border box; `dropOperation`; `modality 'pointer'`; `target {type:'root'}`; ordering enter, move..., request, exit | all | DROP-ZONE-101 pointer event details and order |
| DROP-ZONE-101 | exit reasons | each reason | `leave`, `drop`, `cancel`, `ineligible`, `disabled`, `target-changed` provoked | each exit carries exactly one correct reason | all | DROP-ZONE-101 exit reasons are exact x6 |
| DROP-ZONE-102 | source native lifecycle | `draggable` ownership | `attachDragSource` on a div; enable, disable, destroy | `draggable` `true`; `false` while disabled; original value restored on destroy | all | DROP-ZONE-102 source owns draggable and restores it |
| DROP-ZONE-102 | veto | `ui-drag-start` cancelled | `real` | native drag prevented; no `data-ui-dragging`; no `ui-drag-end`; no session (`observeDragSession` inactive) | all | DROP-ZONE-102 a vetoed pointer drag never starts |
| DROP-ZONE-102 | drag marking | `data-ui-dragging` timing | `real` | absent synchronously inside `dragstart`; present after `suite.advance(16)`; cleared at `dragend`; absent when the drag ends before the frame | all | DROP-ZONE-102 dragging is marked one frame after dragstart |
| DROP-ZONE-102 | move | `ui-drag-move` | `real` moves | called when coordinates change; Firefox: count asserted, values not | all | DROP-ZONE-102 drag move follows coordinates |
| DROP-ZONE-102 | pointer source | `pointerSource 'affordance'` | `real`: only the affordance starts a drag | element drag does nothing; affordance drag starts | all | DROP-ZONE-102 pointerSource selects the draggable element |
| DROP-ZONE-103 | dragstart data | `getItems`, effectAllowed, image | `sim-dt` `dragstart` with a transfer spy | data written with `writeTransfer`; `effectAllowed` from `getAllowedDropOperations`; `setDragImage` called with the hook's element and offsets | all | DROP-ZONE-103 dragstart writes items, effect and image |
| DROP-ZONE-104 | collection pointer targets | `targetAtPoint` | `sim-dt` over L at item middle, upper edge, lower edge, below last, outside | `data-ui-drop-target` on the item is `on`, `before`, `after`; root on the list for no item; cleared when `null` | all | DROP-ZONE-104 pointer resolves root, on, before and after |
| DROP-ZONE-104 | target change | between items | `sim-dt` sweep | exit (`target-changed`) then enter with the new `target`; projection moves, never two at once | all | DROP-ZONE-104 moving between targets exits then enters |
| DROP-ZONE-104 | `acceptsItemDrop` | filters `on` | spec returns false for item B | `on` B is never produced; before/after B still are | all | DROP-ZONE-104 acceptsItemDrop filters on-targets |
| DROP-ZONE-104 | request target | drop on `after` | `sim-dt` drop | request `target {type:'item', key, dropPosition:'after'}`; `isInternal false` | all | DROP-ZONE-104 the request names the item target |
| DROP-ZONE-105 | clipboard copy | writes items | `sim-dt` `copy` on a focused element with `getItems` | `clipboardData` contains the items; default prevented; `onCopy` once | all | DROP-ZONE-105 copy writes items to the clipboard |
| DROP-ZONE-105 | clipboard cut | cut requires `onCut` | `sim-dt` cut with and without `onCut` | with: written, prevented, `onCut`; without: ignored | all | DROP-ZONE-105 cut needs an onCut handler |
| DROP-ZONE-105 | editable and disabled | native paths | copy/paste in an input inside; disabled spec | ignored; defaults kept | all | DROP-ZONE-105 clipboard ignores editable targets and disabled specs |
| DROP-ZONE-105 | paste verdict | `onPaste` returns false | `sim-dt` paste | default not prevented | all | DROP-ZONE-105 onPaste returning false leaves the default |
| DROP-ZONE-106 | message override | `messages` | `real` keyboard drop with custom strings | the source status shows the custom strings; defaults elsewhere | all | DROP-ZONE-106 messages override announcements |
| DROP-ZONE-106 | announcer choice | source without status | `real` session with S lacking a status part and Z having one | start, drop and cancel are announced in Z's status; nothing is injected anywhere else (harness body check) | all | DROP-ZONE-106 announcements fall back to the target's status part |
| DROP-ZONE-106 | repeated message | same text twice | two consecutive sessions | the live region is rewritten (cleared then set next frame) so it changes twice | all | DROP-ZONE-106 an identical announcement is re-announced |
| DROP-ZONE-106 | no status anywhere | silent | `real` session with neither | no error; no node injected | all | DROP-ZONE-106 sessions without a status part are silent |
| DROP-ZONE-106 | `formatMessage` | placeholders | `unit` | `{name}` replaced; unknown placeholder left | all | DROP-ZONE-106 formatMessage replaces named placeholders |
| DROP-ZONE-107 | keyboard in a collection | Tab enters L; arrows, Home, End | `real` with L of four items | the first target is root or first before-target per `targets()`; ArrowDown/ArrowUp step through `targets()` with focus on the revealed `li`; Home and End jump; wrap rules: no wrap | all | DROP-ZONE-107 arrow keys move through collection targets |
| DROP-ZONE-107 | RTL and horizontal | orientation | `real` with `dir="rtl"` and `orientation 'horizontal'` | ArrowLeft is forward in RTL; vertical lists ignore horizontal arrows | all | DROP-ZONE-107 collection navigation is logical in RTL |
| DROP-ZONE-107 | virtual reveal | `ui-test-virtual-list` | `real` | `reveal` mounts the target before projection and focus; focus lands on the mounted element; no projection on a missing element | all | DROP-ZONE-107 virtualised targets are revealed before focus |
| DROP-ZONE-107 | collection drop | keyboard drop on an item | `real` | request `target` and `reason 'keyboard'`; `data-ui-drop-target` cleared after | all | DROP-ZONE-107 a keyboard drop names the collection target |
| DROP-ZONE-108 | routing precedence | table of 14 requests | `unit` `routeDrop` and `dispatchDrop` with spy handlers: onDrop present; none; root external; item on; before and after external; internal before/after with and without `onReorder`; internal on with `onMove`; reparent (`sameParent false`) | route names exactly as 7.10; exactly one spy called; `null` when none | all | DROP-ZONE-108 drop routing follows the precedence x14 |
| DROP-ZONE-109 | internal detection | same collection root | `real`: source in L dragged within L | request `isInternal true`, `keys` equals the source keys; `ui-drag-end` `isInternal true` | all (twin sim-dt) | DROP-ZONE-109 a drop in the source's collection is internal |
| DROP-ZONE-109 | external detection | drag from an unregistered origin | `sim-dt` drop with text | `isInternal false`, `keys null` | all | DROP-ZONE-109 an external drop has no keys |
| DROP-ZONE-110 | hold to activate | 800 ms default and custom delay | `clock`: enter, `advance(799)`, none; `advance(1)`, one; with `drop-activate-delay` 50 | one `ui-drop-activate` at the delay; moving restarts; exit and drop stop it | all | DROP-ZONE-110 holding over the zone activates once after the delay |
| DROP-ZONE-110 | activate invalid delay | `-1`, `NaN` | options | falls back to 800 | all | DROP-ZONE-110 an invalid delay falls back to the default |
| DROP-ZONE-111 | stale pointer target | item removed mid-drag | `sim-dt` over item B, remove B, `dragover` again | resolved target becomes another or root; projection is not left on the removed element; the drop request never names B | all | DROP-ZONE-111 a removed item cannot be the drop target |
| DROP-ZONE-111 | stale keyboard target | item removed mid-session | `real`; `delegate.has` becomes false | the session moves to the next valid target; one exit (`ineligible`) | all | DROP-ZONE-111 a removed item leaves the keyboard session |
| DROP-ZONE-112 | projections | tokens and negatives | zone idle, disabled, targeted, reading | exact attribute values per section 10; no `data-hovered`, `data-focused`, `data-focus-visible`, `data-drop-target`, `data-disabled`; `:hover` and `:focus-visible` still match natively | all | DROP-ZONE-112 projections and absent aliases |
| DROP-ZONE-113 | session observation | `observeDragSession` | `real` session; subscribe | notified on start, target change, end with correct `DragSessionInfo`; unsubscribe on scope end | all | DROP-ZONE-113 observeDragSession reports the session |
| DROP-ZONE-114 | click to focus | root click | `real`: click the root padding | focus moves to the control; clicking a focusable child keeps focus there; disabled does nothing | all | DROP-ZONE-114 clicking the zone focuses the control |
| DROP-ZONE-115 | name fallback | unnamed control | markup with an empty control; with text; with `aria-label`; with `aria-labelledby` | `aria-label="DropZone"` only in the empty case; restored on destroy; a later host value is kept | all | DROP-ZONE-115 an unnamed control gets the fallback name |
| DROP-ZONE-116 | non-session announcements | pointer drop and paste | `sim-dt` | `status` shows "Drop complete." and "Paste complete."; a keyboard drop announces once (not twice) | all | DROP-ZONE-116 the zone announces only non-session drops and pastes |
| DROP-ZONE-117 | invalid options | `acceptedDragTypes` string, `dropActivateDelay` negative | direct attach | `TypeError` for the first; second falls back | all | DROP-ZONE-117 invalid options are rejected or defaulted as specified |
| DROP-ZONE-118 | leak regression | session ends by every route | `real`: end a keyboard session by drop, Escape, virtual cancel, source removal, target removal, fixture replacement; after each press Tab and click a host button | Tab moves focus natively and the click runs each time; counters released | all | DROP-ZONE-118 no session listener survives any end route x6 |
| DROP-ZONE-119 | late events | dispatch after removal | remove, then `dragenter`, `dragover`, `drop`, `paste`, keyboard on detached nodes | no events logged; `lateCallbacks` unchanged or counted only for owner-stopped sends | all | DROP-ZONE-119 events after removal change nothing |
| DROP-ZONE-120 | stale read and replacement | same id replacement | drop, remove, mount a zone with the same id, resolve the old read | the replacement logs nothing; old signal aborted | all | DROP-ZONE-120 an old read cannot reach a replacement with the same id |
| DROP-ZONE-121 | service ref counting | registrations | page-side counts via `readResources`: mount source + zone, remove one at a time | `services` 1 while any registration exists, 0 after the last; document listeners absent while idle | all | DROP-ZONE-121 the document service lives only while registrations do |
| DROP-ZONE-122 | source removal | during native and keyboard drags | `real` x2: remove the source mid-drag | session ends; targets exit; no callback to the removed source; `data-ui-dragging` gone; the next drag works | all | DROP-ZONE-122 removing the source ends the session cleanly x2 |
| DROP-ZONE-123 | target removal | current target removed | `real` and `sim-dt` | native: the target machine is destroyed, no event; keyboard: next valid target | all | DROP-ZONE-123 removing the current target ends its state cleanly x2 |

### 12.3 Simulation boundaries

| Requirement | Real (trusted input, same page) | Simulation or stub (labelled) | Not covered |
| --- | --- | --- | --- |
| 001 | text drags between page elements; writeTransfer through a real drag | files (`sim-dt`), directories and Safari file quirk (`stub`), the clear-after-event rule (test clears the `DataTransfer`) | Real operating-system file and directory drags; real `webkitGetAsEntry` on dropped directories |
| 002 | internal source limits and the session intersection | `effectAllowed` values and modifiers (`sim-dt`) | Real operating-system `effectAllowed`; real modifier key reporting during a native drag in WebKit |
| 003 | boundary crossing between page elements | `relatedTarget null`, removed child, repeated moves | Pointer-capture or touch-initiated native drags |
| 004 | keyboard sessions, Tab, Enter, Escape, Alt+Enter, focus | virtual start/drop/cancel (`simulated activation`: `click()` with `detail 0`) | Real screen readers, real touch screen readers |
| 005 | Chromium paste with real clipboard | Firefox and WebKit paste, file paste, all other paste cases (`sim-dt`) | Real paste of files from the operating system |
| 006 to 010 | internal drags, keyboard | enter/over/drop with constructed transfers | Cross-document drags (iframe or other window) |
| 011 to 014 | all trusted DOM and lifecycle | none | none |
| 101 to 123 | same split as above | `sim-dt` drags, `simulated activation` | Real drag images; operating-system drag previews |

### 12.4 Named evidence gaps

1. Real operating-system file, directory and clipboard transfers cannot be produced by Playwright (all engines).
2. Real assistive technology (screen reader virtual cursor, touch screen readers) is not tested. `simulated activation` rows exercise only the page-visible click signature.
3. Cross-document drags and cross-document keyboard sessions are not covered (7.7: one document per session).
4. Real native drags in Firefox and WebKit depend on the spike (1.2); a missing engine is recorded per row and its twin counts as simulation.
5. Real paste in Firefox and WebKit is simulation only.
6. Drag previews and cursors are not observable.
7. Firefox reports `0,0` for `drag` coordinates; the move-value assertion is engine-specific (row 102).

### 12.5 Counts

The matrix has 167 case rows. Rows marked `x3`, `x6`, `x9`, `x14`, `x2` expand into separate named tests (seven rows become 42 tests), so the file contains 202 named tests, plus up to 11 conditional `sim-dt` twins for `real` rows in an engine that cannot drive a native drag (row-level `twin`). The count is recomputed at freeze time and recorded in the report. Every ID from `DROP-ZONE-001` to `DROP-ZONE-014` and from `DROP-ZONE-101` to `DROP-ZONE-123` has at least one row. New IDs 101 to 123 are the newly resolved requirements:

| ID | Resolved requirement |
| --- | --- |
| 101 | Pointer event details and ordering; exit reasons |
| 102 | Drag source native lifecycle (draggable ownership, veto, marking, move, pointer source) |
| 103 | Drag start data, effect and image |
| 104 | Collection drop-target protocol (pointer targets, target change, `acceptsItemDrop`, request target) |
| 105 | Clipboard binder (copy, cut, paste, editable and disabled paths) |
| 106 | Messages and announcer choice |
| 107 | Keyboard navigation inside a collection (arrows, RTL, virtual reveal, drop) |
| 108 | Drop routing precedence |
| 109 | Internal and external drop detection |
| 110 | Hold-to-activate timer |
| 111 | Stale targets (pointer and keyboard) |
| 112 | Public projections and absent aliases |
| 113 | Session observation |
| 114 | Click-to-focus |
| 115 | Accessible-name fallback |
| 116 | Non-session announcements |
| 117 | Invalid options |
| 118 | Leak regression: session listeners after every end route |
| 119 | Leak regression: late events after removal |
| 120 | Stale read against a same-id replacement |
| 121 | Document service reference counting |
| 122 | Source removal mid-drag |
| 123 | Target removal mid-drag |

## 13. Assignment boundary

- **Allowed paths** (from the assignment): `src/behaviours/drop-zone/`, `src/elements/drop-zone.ts`, `src/internal/dnd.ts`, `tests/browser/drop-zone.spec.js`, `docs/components/drop-zone.md`, this contract, `docs/implementation/reports/drop-zone.json`. Several files inside `src/behaviours/drop-zone/` are allowed (for example `index.ts`, `machine.ts`, `options.ts`). `src/internal/dnd.ts` may be split only if the orchestrator adds paths; the contract assumes one file.
- **Forbidden**: every other file in `src/internal/`, `src/elements/base.ts`, `tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `package.json` and lockfiles, `biome.json`, `src/index.ts`, and everything else under `docs/implementation/`.
- **Browser test file**: `tests/browser/drop-zone.spec.js` only.
- **Commands** (after `ln -s /Users/andy/dev/keel/node_modules node_modules` once at the worktree root), from `packages/design-system`:
  - `npm run build:browser`
  - `KEEL_TEST_PORT=43219 KEEL_TEST_OUTPUT=test-results/drop-zone npx playwright test -c playwright.config.js tests/browser/drop-zone.spec.js --workers=1 --project=chromium`
  - the same without `--project`, for the three engines
  - `npx tsc -p tsconfig.json --noEmit`
  - `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/drop-zone src/elements/drop-zone.ts src/internal/dnd.ts tests/browser/drop-zone.spec.js`
- **Documentation and evidence**: `docs/components/drop-zone.md` (the family documentation, including a short section for collection authors that points at section 7 of this contract), `reports/drop-zone.json` in the `worker-report.json` shape, the three-engine run output, the spike result (1.2), and the list of named evidence gaps (12.4).
- **Shared-file changes the orchestrator must make** (the worker does not): `UI_EVENTS['ui-drop-activate']` (DZ-03); package `exports` entries for `./behaviours/drop-zone` and `./elements/drop-zone` (conventions section 2); optionally the `testing/dnd` build entry (DZ-01, option A).
- **Dependencies**: none. **Blocked on**: DZ-01 and DZ-03 only, and both have a stated default so implementation can start; the default for DZ-01 is option B, and the default for DZ-03 is that the element's `eventOptions` calls `emit(this, 'ui-drop-activate', ...)`, which throws until the name is registered, so DZ-03 must land before the first run that reaches the hold timer.

## 14. Differences, proposals, issues and approval

Nothing in this section is approved. Authority for every row is "pending orchestrator decision". `Rec.` is the worker's recommendation.

### 14.1 Issues needing an orchestrator decision

| ID | Issue | Rec. | Affects |
| --- | --- | --- | --- |
| DZ-01 | The spec must reach `dnd.ts` (to attach test-only sources and collections, call the pure helpers) but the browser build only has entries for `testing/*`, `elements/*` and `behaviours/*`, and `src/testing/` and `vite.browser.config.ts` are outside this worker's paths. | **Option A:** add `src/testing/dnd.ts` (`export * from '../internal/dnd'`) and a `testing/dnd` build entry, and add the file to this assignment. **Option B (assumed by this draft if not answered):** `behaviours/drop-zone/index.ts` exports a `dnd` namespace (`export * as dnd from '../../internal/dnd'`) documented as test support. B leaks the shared module through a public entry; A keeps it out. The spec also takes `UiElement` from `Object.getPrototypeOf(DropZoneElement)` to define its test-only elements. | 004, 008, 101 to 123 |
| DZ-02 | The brief's machine has a `reading` state with a current-generation completion, but the source reads nothing asynchronously (items carry lazy accessors). This draft adds an optional host hook `readItems(items, {signal, ...})`, projects `data-ui-activity="loading"` while it runs, maps outcomes to `data-ui-result`, exposes `readError` (no event is registered for a handled read failure), and documents that for a native drag the source outcome is reported when the `drop` handler returns, before an asynchronous read ends. | Accept the hook; accept `readError` instead of a new event; accept the limitation. | 007, 009, 120 |
| DZ-03 | `onDropActivate` needs a registered event name. `UI_EVENTS` has `ui-drop-enter/move/exit` and `ui-drop` but no activate event. | Register `ui-drop-activate`, non-cancelable, detail `DropActivateDetail`. | 004, 110 |
| DZ-04 | Value of `data-ui-drop-target` on a standalone zone. The registry allows `on`, `before`, `after`, `root`. | `root` (the zone is a whole-surface target; `on` means "on an item"). | 101, 104, 112 |
| DZ-05 | Coordinates: Adobe reports paste at `0, 0` and keyboard drops in viewport coordinates, pointer drops relative to the target. Keel reports all three relative to the root's border box (paste and keyboard: its centre). | Accept. | 005, 004 |
| DZ-06 | Hover events and `data-hovered` are not reproduced; the native `:hover` is the authority (shared rule on browser pseudo-classes). | Accept as a proposed omission. | 112 |
| DZ-07 | Adobe hides everything outside valid targets with `aria-hidden` or `inert` during a keyboard drag. Keel writes no attributes outside the registered elements. It instead suppresses keyboard and click events, contains focus and supports virtual clicks. A browse-mode screen reader user can still move the virtual cursor to content outside the targets. | Accept for now; if required later add an opt-in `isolate` option with conditional restore. Needs manual assistive-technology evidence either way. | 004, evidence gap 2 |
| DZ-08 | Adobe describes draggable and drop elements with a hidden injected description node. Keel writes `aria-description` (no injected nodes, decision D-005). | Accept; confirm support on the engines the suite uses. | 004 |
| DZ-09 | Keyboard target order is document order rotated to the nearest target (Adobe: registration order rotated the same way). | Accept (stable and predictable). | 004, 010 |
| DZ-10 | A drag nobody owns (disabled or ineligible zone with no eligible ancestor) is not `preventDefault()`ed, as in Adobe, so a dropped file can navigate the page. | Accept; document that hosts add a page-level guard. | 006 |
| DZ-11 | Keel's own custom transfer type name `application/vnd.keel.items+json` (not interoperable with Adobe's). | Accept. | 001 |
| DZ-12 | Safari Edit-menu enablement (`beforecopy`, `beforecut`, `beforepaste`) is not reproduced. Shortcuts work. | Accept as an evidence gap. | 005, 105 |
| DZ-13 | Event order is `ui-drop`, `ui-drop-exit`, `ui-drag-end` for both pointer and keyboard drops (Adobe's keyboard path ends the drag before exiting the target). | Accept. | 004, 101 |
| DZ-14 | `TextDropItem.getText` for an absent type rejects with `RangeError` (Adobe resolves `undefined` against a `Promise<string>` type). | Accept. | 001 |
| DZ-15 | A file item whose `webkitGetAsEntry()` is `null` but whose `getAsFile()` is a `File` is kept (Adobe skips it). Both null is still skipped. | Accept. | 001, 005 |
| DZ-16 | Keel has no message catalogue service. Strings are English defaults plus a `messages` option. | Accept for this phase; the orchestrator may later supply a locale service. | 106 |
| DZ-17 | Paste is checked against `acceptedDragTypes` and `getDropOperation(types, ['copy'])`; Adobe always delivers a paste. | Accept (a drop request that bypasses eligibility contradicts 006). | 005, 006 |
| DZ-18 | Default operation with no resolver is the first allowed operation, which for browser file drags is `move` (as Adobe). | Accept the source-compatible default; hosts that upload should return `'copy'`. | 002 |
| DZ-19 | Nested targets: the deepest eligible target owns the drag; an ineligible or disabled inner target lets the event reach an eligible ancestor. Adobe's inner target always stops propagation, so an ineligible inner zone also blocks its ancestor. | Accept. | 010 |
| DZ-20 | `real` drag rows depend on Playwright driving native drags in Firefox and WebKit. A spike at the start of implementation decides which engines run the `real` rows; others use the labelled twin and record a gap. The controlled clock also fakes `requestAnimationFrame`, so cases advance a frame explicitly. | Accept. | 1.2, 12.3 |
| DZ-21 | Type-only re-exports of the `dnd.ts` vocabulary from `behaviours/drop-zone/index.ts` (so TypeScript consumers outside the package can name them). Collections inside the package import `src/internal/dnd` directly. | Accept type-only re-exports; no value re-export except under DZ-01 option B. | 7 |
| DZ-22 | Fallback `aria-label` ("DropZone") for an unnamed control, mirroring Adobe's default. | Accept. | 115 |
| DZ-23 | A zone announces `dropComplete` and `pasteComplete` for non-session drops and pastes (new `pasteComplete` string). | Accept. | 116 |
| DZ-24 | `startKeys` option (`'Enter'` or `'Alt+Enter'`) lets a collection item keep Enter for its own action; Adobe uses Alt+Enter on collection items and Enter on plain draggables. | Accept. | 004 |
| DZ-25 | Keyboard sessions suppress a smaller set of events than Adobe (which cancels about nineteen pointer, mouse, touch and focus event types, including hover moves). Keel suppresses the nine listed in 7.7 and contains focus. | Accept. | 004, 118 |
| DZ-26 | `acceptedDragTypes` on DropZone is a Keel addition (the brief lists "accepted types"; `DropZoneProps` has none). | Accept. | 006 |
| DZ-27 | Latest-drop-wins and the `cancel()` command (Keel decisions; the source has neither). | Accept. | 007 |
| DZ-28 | A destroyed source receives no `ui-drag-end` when removed mid-drag (Adobe calls `onDragEnd` on unmount for native drags so the host can clear state). Targets that are still alive do receive their exit. | Accept; hosts that track dragging state should derive it from `observeDragSession` or from `ui-drag-start` and `ui-drag-end` of live sources. | 122 |
| DZ-29 | `data-ui-dragging` is written one frame after native `dragstart` (as Adobe, to keep the drag image unaffected), immediately for keyboard sessions. | Accept. | 102 |
| DZ-30 | Message variant by origin: keyboard origin uses the Keyboard strings; virtual origin uses the Touch strings when `matchMedia('(pointer: coarse)')` matches and the Virtual strings otherwise. | Accept. | 004, 106 |

### 14.2 Native equivalents and exclusions

Native: `:hover`, `:focus-within`, `:focus-visible`, global DOM attributes and event listeners, native `<button>` (the drop control), native `draggable`, native `dragstart`/`drag`/`dragenter`/`dragover`/`dragleave`/`drop`/`dragend`, native `paste`/`copy`/`cut`. Excluded as React or appearance only: `DropZoneContext`, `slot`, `render`, `children` and `className` and `style` as functions of state, `suppressHydrationWarning`, `ContextValue` and related helper types, `hasDropButton` and `ref` plumbing. The mapping table in section 4 gives each member's disposition.

### 14.3 What this draft relies on that the worker could not check

1. Playwright's native drag in Firefox and WebKit (DZ-20): untested; the spike decides.
2. `aria-description` exposure across engines (DZ-08): attribute presence is asserted; accessibility-tree exposure is not.
3. `new DataTransfer()` with settable `effectAllowed` and `File` items in WebKit and Firefox: assumed (supported since Safari 14.1 and Firefox 62). The spike also confirms this.
4. That `Object.getPrototypeOf(DropZoneElement)` yields a usable `UiElement` base for spec-defined test elements (it is the same class object the production element extends).

### 14.4 Approval state

| Item | State |
| --- | --- |
| Section 7 interface | draft; needs orchestrator review before collection workers start |
| All of DZ-01 to DZ-30 | pending; none approved |
| Contract hash | not set; `status.json` records it at freeze |

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 7f0d246. These amendments override anything above that conflicts with them.

- **A-1 (DZ-01, option A).** The browser build now makes every module in `src/testing/` an entry (decision D-028). Add `packages/design-system/src/testing/dnd.ts` (`export * from '../internal/dnd'`); it is added to your allowed paths. The spec imports `/build/testing/dnd.js`. Do not re-export values of the shared module from the behaviour entry (DZ-21 type-only re-exports are fine).
- **A-2 (DZ-03).** `ui-drop-activate` (non-cancelable) is registered.
- **A-3 (DZ-02).** The optional `readItems` hook, `reading` state, `readError`, latest-drop-wins and `cancel()` are approved, with the stated native-drag limitation recorded.
- **A-4 (DZ-07 rejected).** Keyboard and virtual drag sessions hide everything outside the valid drop targets, the drag source and the session's live region from assistive technology, as the source does. Implement it in `dnd.ts`: write `aria-hidden="true"` on the minimal set of elements outside the targets (siblings along each ancestor path up to `body`), reference-counted for nested or overlapping sessions, observe elements inserted during the session and hide them too, and restore each attribute on session end only if it still equals the session's write. Keep the event suppression and focus containment as well. Add cases: hidden set during a session, restoration (including a host write during the session that must survive), insertion during a session, cancel and drop both restore, and the ledger returns to baseline. The harness's document baseline must hold after each case.
- **A-5 (DZ-16 changed).** Port the source's drag-and-drop strings for every locale at the pinned commit into `packages/design-system/src/internal/dnd-strings.ts` (added to your allowed paths) with an Apache-2.0 attribution header; resolve the locale with `localeOf` from `src/internal/locale.ts`; keep the `messages` override. Add cases for at least two non-English locales.
- **A-6 (DZ-28 changed).** Source parity: when a drag source is destroyed during a native drag session, it dispatches `ui-drag-end` with `dropOperation: 'cancel'` on its source element before its resources are released, so a host listening on that element can clear state. Targets that are still alive receive their exit as written.
- **A-7.** DZ-04, DZ-05, DZ-06, DZ-08 to DZ-15, DZ-17 to DZ-27, DZ-29 and DZ-30 are accepted as written and recorded as orchestrator-classified compatibility differences or evidence gaps, not user-approved deviations. DZ-20's spike outcome must be reported per engine.
- **A-8.** The `dnd.ts` interface in this contract is frozen for the collection families once your implementation is integrated. Do not change its exported names or types after this freeze without returning a contract issue.
- **A-9.** `suite.consumeBrowserErrors(pattern)` is async (decision D-026); await it.
- **A-10.** Before implementing: delete your untracked draft of this contract, then `git merge --ff-only components/implementation`.

## Orchestrator correction (revision 2)

Recorded at integration of grid-list (`bf9116e`, `dfea998`), which fixed two defects in the shared `src/internal/dnd.ts`.

- **A-R2-1 (key release).** A keyboard session started by the click that a key produced (Enter fires the click on key down) absorbs the release of that same key; before, the release cancelled the session at once. Space was unaffected.
- **A-R2-2 (modality, source parity).** A click on the source element or its affordance starts a `keyboard` session when an Enter or Space key-down produced it, and a `virtual` session otherwise (a screen-reader or script `click()` with no key behind it). Before, every `detail === 0` click was treated as virtual, so keyboard users got a virtual session and drops reported reason `virtual`. React Aria's `useDrag` takes the modality from the interaction that pressed the drag button.
- **A-R2-3 (cases).** DROP-ZONE-004 gains three cases: Enter on the affordance starts a keyboard session that survives the key release (drop reason and drag-end modality `keyboard`); Space starts a keyboard session; `click()` after an unrelated key press is virtual. Every earlier drop-zone case passes unmodified.
