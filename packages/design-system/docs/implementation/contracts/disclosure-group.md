# DisclosureGroup contract

Status: **DRAFT, revision 0. Not frozen.** Written by the disclosure-group worker for orchestrator review under D-021. Nothing here is approved until the orchestrator freezes it. Every proposal that changes a behavioural guarantee, adds a shared-service interface or removes a source capability is labelled `P-Gnn` (proposed difference) or `CG-nn` (contract issue) and is collected in sections 10 and 11. The worker cannot approve its own omissions.

## 1. Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `disclosure-group` |
| Public name | DisclosureGroup |
| Tag | `ui-disclosure-group` (new; no element existed before) |
| Owned parts | `DisclosureGroup` (the `ui-disclosure-group` root, or any connected element passed to `attachDisclosureGroup`). The group has no structural parts of its own. Its children are `ui-disclosure` items owned by the `disclosure` family. |
| Contract revision | 0 (draft). Hash: not yet computed (`assignments-disclosure-group.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (verified against the working tree) |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (verified) |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (verified) |
| Brief | `docs/component-kit/components/disclosure-group.md`, sha256 `13b164b2f629afb4956d2d236264f5d7ae533abe8eae61f08c7ccab6d2f3e20e` (verified) |
| Source slice | `packages/design-system/docs/implementation/slices/disclosure-group.json`, sha256 `48c4a22e00fd79e6dec6f5b004c86bb600fb82a87c35d2e9bfb2c51e8ceba55c`: 32 records, 136 field rows |
| Keel base commit | `c5af4f00170e124a489b3531ac055f3c68168640` (assignment `baseCommit`; worktree `HEAD` verified equal). Branch `comp/disclosure-group`. |
| Integrated dependency | `disclosure`, integrated at `11b159e`, contract revision 2 at `c5af4f0` (`contracts/disclosure.md`, sha256 `5c3c84ed1cea6843d1815bbbcf9dc24e9a4053de89eec22a9f8effe8f5be3d44`). Consumed only through its public interface: the `ui-disclosure` element, its `.options` snapshot, `ui-expanded-request`, `data-ui-key`, `data-ui-state` tokens and the `expanded` readout (disclosure contract section 9). |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `DisclosureGroup`, `DisclosureGroupProps` (react-aria-components and react-stately), `DisclosureGroupRenderProps`, `DisclosureGroupState`, `DisclosureGroupStateContext`, and the closure in section 3.2 (`Key`, `RenderProps`, `StyleRenderProps`, `ClassNameOrFunction`, `StyleOrFunction`, `ChildrenOrFunction`, `DOMRenderProps`, `DOMRenderFunction`). The slice also carries the `Disclosure` records the group consumes; those belong to the `disclosure` family and appear here only as `elsewhere` rows. |
| Source links | [Disclosure.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Disclosure.tsx), [useDisclosureGroupState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/disclosure/useDisclosureGroupState.ts), [useDisclosureState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/disclosure/useDisclosureState.ts) |
| Audit sections | `reference/react-aria-audit.md`, "### Disclosure and DisclosureGroup" (lines 910 to 913) and the family table (DisclosureGroup, level "3 or 4") |
| Dependencies | `disclosure` (component). Shared services consumed through public interfaces: `controller.ts` (`lifetime`, `owned`, `boundaryOf`), `collection.ts` (`scanCollection`, `CollectionError`, `selectionDetail` ordering rule), `machine.ts`, `scope.ts`, `events.ts`, `state.ts`, `elements/base.ts`. Capabilities: K07 controlled and uncontrolled value channels, K08 stable collection identity, K10 expansion state, K28 upgrade, cleanup and reconnection, K29 public state projection. |
| Implementation level | **Level 4** (composite coordination of several `ui-disclosure` items under one owner). There is no native-only variant: `<details name="g">` gives single exclusivity only, has no key set, no controlled value, no disabling and no requests, so it is the host's level 2 composition, not this family. |

### Source evidence note

I read `Disclosure.tsx` and `useDisclosureGroupState.ts` verbatim from the pinned commit (raw files, not a summary; this resolves the disclosure contract's C-09 for the group's side). Source facts the contract depends on:

1. `useDisclosureGroupState` is `useControlledState(expandedKeys ? new Set(expandedKeys) : undefined, defaultExpandedKeys ? new Set(defaultExpandedKeys) : new Set(), onExpandedChange)`. A falsy `expandedKeys` is uncontrolled. In controlled mode `onExpandedChange(set)` is called with the requested set and nothing changes until the prop does.
2. `toggleKey(key)`: multiple mode copies the set and flips `key`; single mode sets `expandedKeys.has(key) ? [] : [key]`. `setExpandedKeys(keys)` replaces the set. Single mode therefore never needs "one child must stay open": the last open child can close.
3. An effect (runs after every render) normalises single mode: when `!allowsMultipleExpanded && expandedKeys.size > 1` it calls `setExpandedKeys(new Set([firstKey]))`, which calls `onExpandedChange` in uncontrolled and controlled mode alike. `firstKey` is the first element in iteration order.
4. A `Disclosure` in a group reads `isExpanded = groupState.expandedKeys.has(id)`; its `onExpandedChange` calls `groupState.toggleKey(id)` and then its own prop; `id` is `props.id` or a generated one (`id ||= useId()`); its disabled state is `props.isDisabled || groupState.isDisabled`.
5. `DisclosureGroup` renders one `div` with `data-disabled` when `isDisabled`. It adds **no role, no keyboard handling and no focus management**. There is no roving focus across triggers: each trigger is an ordinary button in Tab order (keyboard question in the orchestrator's note: confirmed, nothing is added).
6. Group state reaches children through `DisclosureGroupStateContext`; `DisclosureGroupRenderProps` is `{isDisabled, state}`.

### Engine facts measured for this draft

Throwaway Playwright scripts (not in the repository; Chromium, Firefox and WebKit of the pinned Playwright) measured what happens to focus when the focused element's ancestor is removed or moved with `insertBefore`:

1. Immediately after the removal or move, and again inside a `MutationObserver` callback, `document.activeElement` is `<body>` in all three engines. It stays `<body>` after two animation frames (the platform does not restore focus). `element.focus()` called afterwards works.
2. **Chromium** dispatches `blur` and `focusout` with `relatedTarget === null` on the removed or moved element (while `isConnected` still reads `true`). **Firefox and WebKit dispatch neither.** A focus-continuity rule therefore cannot rely on `focusout` alone; it needs the last `focusin` as well. This is the same rule the listbox contract uses (`lostFocus`, section 6.5 of `contracts/listbox.md`), and section 5.3 reuses it.

Read from `elements/base.ts` and not measured (the implementer confirms them in the first browser run): a `ui-disclosure` whose parts are complete attaches synchronously inside its own `connectedCallback` (`CONNECT`, `probe`, `PROBED`, `attach` drain in one call), so an item inserted by `append()` is already attached, uncontrolled, when `append()` returns. This is why CG-01 exists.

## 2. Public anatomy

### 2.1 Composition

One tag, one controller. The group is a light-DOM wrapper: it has no trigger and no panel. Each child is a complete `ui-disclosure` (custom or native composition, mixed freely) with a unique `data-ui-key`.

| Item | Detail |
| --- | --- |
| Native baseline | A plain list of `<details>` elements, optionally with `name`, is level 2 and needs no controller. It is unchanged and not part of this family. |
| Enhanced | `ui-disclosure-group` around `ui-disclosure` items. |

### 2.2 Markup

```html
<ui-disclosure-group role="group" aria-label="Frequently asked questions">
  <ui-disclosure data-ui-key="shipping">
    <h3><button type="button" data-ui-part="trigger">Shipping</button></h3>
    <div data-ui-part="panel"><p>We ship within two days.</p></div>
  </ui-disclosure>
  <ui-disclosure data-ui-key="returns">
    <details>
      <summary data-ui-part="trigger">Returns</summary>
      <div data-ui-part="panel"><p>Thirty days.</p></div>
    </details>
  </ui-disclosure>
</ui-disclosure-group>
```

`role` and the name are host markup (the source renders a bare `div`). The controller writes neither. A group is sensible with `role="group"` and a label, or inside a labelled landmark.

| Part | Selector | Cardinality | Rules | Missing, duplicate or invalid |
| --- | --- | --- | --- | --- |
| Root | `ui-disclosure-group`, or any connected element passed to `attachDisclosureGroup` | exactly one | Carries `data-ui-root="disclosure-group"` while attached (the lifetime writes it). Host owns class, id, role and labelling. | Not connected: `attachDisclosureGroup` throws `attachdisclosure-group requires a connected root`. Second attachment: throws `disclosure-group is already attached`. |
| Item | `ui-disclosure` elements that belong to this instance (found with `owned(root, 'ui-disclosure')`: any depth, but not inside a nested instance root) | zero or more, in document order | Each has a non-empty, unique `data-ui-key` within the group. The key is the item's identity and its key in the expanded set. Array position is never identity. | A missing or empty key throws `CollectionError: disclosure-group item requires a non-empty data-ui-key`. A duplicate throws `CollectionError: disclosure-group has duplicate data-ui-key "<key>"`. Direct attachment throws; the element reports with `reportError` and stays `data-ui-ready="false"` and retries on the next subtree change, `.options` assignment or attribute change (D-025). After a successful attach, a key that later becomes missing or duplicate is dynamic invalidity (section 6.3). |
| Other content | anything else | any | Host-owned. Never rendered, cloned, moved, removed or portalled by the group. | n/a |

Not an item: a `ui-disclosure` inside another item's panel that sits under a nested `ui-disclosure-group` (it belongs to that group) or inside any other `data-ui-root` or `ui-*` element; and anything that is not a `ui-disclosure`. A `ui-disclosure` nested in an item's panel **without** its own group is not an item of the outer group either (the outer item is its instance boundary, `boundaryOf`), so it stays an independent disclosure and its requests bubble to the host unchanged.

Nested groups are independent ownership boundaries. `owned()` and the event rules (section 3.3) guarantee that an outer group never reads or writes an inner group's items, set, requests or options.

### 2.3 Module imports and registration

| Import | Effect |
| --- | --- |
| `@keel/design-system/elements/disclosure-group` | Side-effect import. Exports `DisclosureGroupElement`, registers `ui-disclosure-group` once. A different class for the tag throws (`register()` in `base.ts`). Imports nothing that touches React, Redux or CSS. It does **not** import `elements/disclosure` (CG-09); a page that uses the group imports both. |
| `@keel/design-system/elements/disclosure` | Registers `ui-disclosure` (the dependency). |
| `@keel/design-system/behaviours/disclosure-group` | No registration, no top-level `window`, `document` or `HTMLElement`. Exports `attachDisclosureGroup`, `DisclosureGroupOptions`, `DisclosureGroupHandle`, `GroupExpandedRequest`, `GroupExpandedChange` and `DisclosureItemLike`. It reaches items through the structural type `DisclosureItemLike` (`options` property, `data-ui-key` attribute, `expanded` getter), never by importing the element. |

The package `exports` entries are added by the orchestrator (conventions section 2). The browser suite imports `/build/elements/disclosure-group.js`, `/build/elements/disclosure.js` and `/build/behaviours/disclosure-group.js`. No React adapter is added or changed.

### 2.4 Plain-JavaScript initialisation

Element, uncontrolled (the group owns the expanded set):

```js
import '@keel/design-system/elements/disclosure';
import '@keel/design-system/elements/disclosure-group';

const group = document.querySelector('ui-disclosure-group');
group.options = { defaultExpandedKeys: ['shipping'], allowsMultipleExpanded: false };
group.addEventListener('ui-expanded-change', (event) => {
  if (event.target !== group) return;           // an inner group's events bubble through
  console.log(event.detail.value);              // ['returns']  (the complete committed key set)
});
group.toggleKey('returns');                     // a request with reason 'command'
```

Element, controlled (the host owns the set; the user and the platform only ask):

```js
group.options = { expandedKeys: ['shipping'] };
group.addEventListener('ui-expanded-request', (event) => {
  if (event.target !== group) return;
  // event.detail: { value: string[], key: string | null, reason, originalEvent? }
  // value is the complete set that would result. Doing nothing is a refusal.
  if (allowed(event.detail)) group.options = { ...group.options, expandedKeys: event.detail.value };
});
```

Declarative attributes (scalar options only; a set is never an attribute):

```html
<ui-disclosure-group allows-multiple-expanded disabled> ... </ui-disclosure-group>
```

Dynamic children are ordinary DOM operations. There is no descriptor protocol and no render function:

```js
const item = document.createElement('ui-disclosure');
item.setAttribute('data-ui-key', 'warranty');
item.innerHTML = '<h3><button type="button" data-ui-part="trigger">Warranty</button></h3><div data-ui-part="panel">...</div>';
group.append(item);          // adopted automatically; its key decides whether it opens
group.refresh();             // optional: reconcile synchronously instead of in the next microtask
```

Direct attachment (same controller; callbacks instead of DOM events; no mutation observer, so call `refresh()` after DOM changes):

```js
import { attachDisclosureGroup } from '@keel/design-system/behaviours/disclosure-group';

const handle = attachDisclosureGroup(root, {
  allowsMultipleExpanded: true,
  defaultExpandedKeys: ['shipping'],
  onExpandedRequest: (request) => request.key !== 'locked',   // false cancels (uncontrolled only)
  onExpandedChange: (change) => console.log(change.value),
});
handle.toggleKey('returns');
handle.update({ allowsMultipleExpanded: false });   // complete snapshot
handle.refresh();
handle.destroy();                                   // idempotent
```

## 3. API mapping

### 3.1 Keel options

`DisclosureGroupOptions` is one complete snapshot. `update()` and `.options` replace it; an omitted field reverts to its default. All fields are optional.

| Option | Attribute (on `ui-disclosure-group`) | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `expandedKeys` | none (a set is never an attribute) | `Iterable<string>` or `undefined`. Each key a non-empty string. Duplicates collapse. A string, `null`, a number or an iterable with a non-string or empty key is invalid. Single mode accepts at most one key (P-G2) | `undefined` | Defined at first attachment selects **controlled** expansion. Control mode is fixed per attachment: an `update()` that switches it is rejected (conventions section 4). The group copies the iterable; later mutation by the host changes nothing. Keys with no mounted item are kept (section 4). | Host owns the committed set | 004, 104, 107 |
| `defaultExpandedKeys` | none | `Iterable<string>` or `undefined`; same key rules; single mode at most one key (P-G2) | `[]` | Initialises the uncontrolled set **once per attachment**, including reattachment after reconnect when nothing was preserved. Ignored when `expandedKeys` is defined. Never applied by `update()`. | Group owns the set | 001, 104 |
| `allowsMultipleExpanded` | `allows-multiple-expanded` (presence; `="false"` is still true) | boolean | `false` | `false`: opening a child closes the others in the same reconciliation. Closing is always allowed, so zero children may be open. An update from `true` to `false` while several are open is a snapshot problem: controlled hosts must supply a consistent snapshot (rejected otherwise, P-G2); an uncontrolled set is trimmed to its first committed key without notification (P-G4). | Host option | 002, 003, 009 |
| `disabled` | `disabled` (presence; `disabled="false"` is still disabled) | boolean | `false` | Blocks user, command and platform-initiated changes of every child and of the group's commands. Does not change the set and does not close an open child. Does not gate the host's own `expandedKeys` channel (P-G5). Composes with each child's own `disabled` (section 5.4). | Controller writes `disabled: true` into each item's options while true; `disabled` token on the root | 005 |
| `onExpandedRequest` | n/a (element: `ui-expanded-request`) | `(request: GroupExpandedRequest) => boolean \| void` | none | Direct attachment: returning `false` cancels (uncontrolled only). The element replaces it with the cancelable event. | Host | 101, 102, 112 |
| `onExpandedChange` | n/a (element: `ui-expanded-change`) | `(change: GroupExpandedChange) => void` | none | Direct attachment: called after an accepted **uncontrolled** commit. The element replaces it with the event. | Host | 103, 112 |

`GroupExpandedRequest` is `{ value: string[], key: string | null, reason: ExpandedReason, originalEvent?: Event }`. `value` is the **complete set that would result**, as an array: the keys of mounted items in document order, then keys with no mounted item in committed-set order (the same shape rule as `selectionDetail`). `key` is the key of the item whose request caused it, or `null` for `setExpandedKeys`. `reason` is the item's reason (`trigger`, `command`, `find`, `native`) or `command` for the group's own commands. `originalEvent` is the item's `originalEvent`; absent for commands. `GroupExpandedChange` is `{ value: string[], key: string | null, reason: ExpandedReason }`. `ExpandedReason` is imported from `behaviours/disclosure`.

Validation. A direct `attachDisclosureGroup()` or `update()` with an invalid value throws `TypeError` naming the option, and an invalid `update()` leaves state unchanged (the handle validates before it sends, so the machine never sees an invalid snapshot; the machine still rejects defensively). Invalid means: any rule marked invalid in the table above; a non-boolean `allowsMultipleExpanded` or `disabled`; a callback that is not a function; single mode (`allowsMultipleExpanded` false after defaults) with more than one key in `expandedKeys` or `defaultExpandedKeys`; a control-mode switch. Through the element an invalid property on `.options` throws from the setter and the previous accepted snapshot stays in force (D-038); an invalid first snapshot fails the attach (`reportError`, `data-ui-ready="false"`, retried on corrected options, D-025).

Identity. The key is the item's `data-ui-key` (string). The source's `id?: Key` allows numbers and generates one when absent; Keel keys are non-empty strings and a missing key is invalid structure (P-G1). The key is read at scan time; a key change on a mounted item is picked up by the next reconcile (section 6.3).

### 3.2 Source member mapping

Slice `slices/disclosure-group.json`: 32 records, 136 field rows. `DisclosureGroupProps` (react-aria-components) has 80 fields: 9 behavioural, id, 70 inherited DOM and global (6 + 64). Every behavioural member has its own row. Inherited DOM members are enumerated in native groups. Dispositions: `implement`, `native` (native equivalent), `derived` (a Keel output replaces the input), `integration-deferred`, `appearance-deferred`, `compat-difference` (needs a `P-Gnn`), `elsewhere` (belongs to another family).

#### Behavioural members

| Source member | Source behaviour and default | Class | Keel surface | Disposition and rule | Requirements |
| --- | --- | --- | --- | --- | --- |
| `DisclosureGroup` (component) | A `div` with `data-disabled`; provides `DisclosureGroupStateContext`; no role, no keyboard, no focus handling | behaviour | `ui-disclosure-group` + `attachDisclosureGroup` | implement (level 4). No role or keyboard is added (source parity, section 5.2). | all |
| `DisclosureGroupProps.allowsMultipleExpanded` (also `react-stately` `DisclosureGroupProps`, `DisclosureGroupState`) | `false` by default; single mode: opening replaces, closing may empty the set | behaviour | `allowsMultipleExpanded` / `allows-multiple-expanded` | implement | 002, 003, 009 |
| `DisclosureGroupProps.isDisabled` (also stately props and state) | Default `false`; disables all items (each item `isDisabled = own \|\| group`) | behaviour | `disabled`; group sets `disabled: true` on each item while true; token `disabled` on the root | implement; gating is wider than the source for commands and platform reveals (P-G5, as disclosure P-09) | 005, 109 |
| `DisclosureGroupProps.expandedKeys` (also stately props; state `expandedKeys`) | `Iterable<Key>`, controlled; falsy means uncontrolled; copied into a `Set` | behaviour | `expandedKeys` (property) | implement as the controlled channel through `ui-expanded-request`; `null` is invalid, not uncontrolled (P-G6); keys are strings (P-G1) | 004, 104, 107 |
| `DisclosureGroupProps.defaultExpandedKeys` (also stately props) | `Iterable<Key>`, uncontrolled initial; default empty set; more than one key in single mode is trimmed to the first after mount, with a notification | behaviour | `defaultExpandedKeys` (property) | implement; more than one key in single mode is refused instead of trimmed (P-G2), no mount-time notification (P-G4) | 001, 104 |
| `DisclosureGroupProps.onExpandedChange` (also stately props) | `(keys: Set<Key>) => any`; on request when controlled, on a real change when uncontrolled | behaviour | `ui-expanded-request` then, uncontrolled, `ui-expanded-change`; the payload is a `string[]` (P-G12) | implement as two events (P-G3, as disclosure P-01); an item's own `onExpandedChange` and request events do not leave the group (P-G11) | 101, 102, 103 |
| `DisclosureGroupState.expandedKeys` | `Set<Key>` readout | behaviour | `handle.expandedKeys` / `element.expandedKeys` (a fresh `ReadonlySet<string>` copy on each read) | implement. Empty set when not attached. | 106, 104 |
| `DisclosureGroupState.toggleKey(key)` | Single: `has ? [] : [key]`; multiple: flip | behaviour | `toggleKey(key)` | implement as a request with reason `command`. Ignored when the result equals the committed set; rejected while the group or the mounted item is disabled (P-G5); allowed for a key with no mounted item. | 106 |
| `DisclosureGroupState.setExpandedKeys(keys)` | Replaces the set; in single mode an effect later trims | behaviour | `setExpandedKeys(keys)` | implement as a request with reason `command` and `key: null`. Invalid or inconsistent sets throw `TypeError` before anything is sent (P-G2). Rejected while the group is disabled. | 106, 107 |
| `DisclosureGroupState.allowsMultipleExpanded`, `.isDisabled` | readouts | behaviour | `handle.update` options; `element.options`; token `disabled` | native: the options snapshot and the projection are the readout; no getter pair is added | 109 |
| `DisclosureGroupProps.id` | The group's `id` | native | host `id` | native, host-owned, never written (the group needs no relationship ids) | n/a |
| `DisclosureGroupRenderProps.isDisabled` | Selector `[data-disabled]` | behaviour | `data-ui-state` token `disabled` on the root | implement (the token is the CSS-facing name, P-G7) | 109, 005 |
| `DisclosureGroupRenderProps.state` | The state object | behaviour | the handle (`expandedKeys`, `toggleKey`, `setExpandedKeys`) | implement as commands and a readout above | 106 |
| `DisclosureGroupStateContext` | React context supplying group state to `Disclosure` | framework-integration | none | integration-deferred. Keel coordinates through the DOM contract: `data-ui-key`, `ui-expanded-request`, the item's `.options` (section 5.5). | n/a |
| `DisclosureGroupProps.children` / `ChildrenOrFunction` | Content or a render function of `DisclosureGroupRenderProps` | framework-integration | host child nodes | integration-deferred | n/a |
| `DisclosureGroupProps.className`, `style`; `ClassNameOrFunction`, `StyleOrFunction` | Class and inline style, string/object or function | appearance | host `class` and `style` | appearance-deferred. The group writes no style (section 5.6). | 011 |
| `DisclosureGroupProps.render`; `DOMRenderProps`, `DOMRenderFunction` | Replace the DOM element | framework-integration | none | integration-deferred | n/a |
| `RenderProps`, `StyleRenderProps` | React rendering types | framework-integration / appearance | none | integration-deferred or appearance-deferred | n/a |
| `Key` (react-aria-components, react-aria, react-stately) | `string \| number` | behaviour | non-empty string in `data-ui-key` | implement with P-G1 | 001, 107 |
| `Disclosure` and its props (`id`, `isDisabled`, `isExpanded`, `defaultExpanded`, `onExpandedChange`, render props, `slot`, ...), `DisclosureContext`, `DisclosureStateContext`, `DisclosureState`, `AriaDisclosureProps`, `LabelAriaProps`, `DisclosureProps` (stately) | The item the group coordinates; in a group `isExpanded` comes from `expandedKeys.has(id)`, `onExpandedChange` calls `toggleKey(id)` | behaviour (item) | `ui-disclosure` | elsewhere: the `disclosure` family. This family reads and writes only the interface in section 5.5. | 108 |
| `DisclosurePanel`, `DisclosurePanelProps`, `DisclosurePanelRenderProps` | The item's panel | behaviour (item) | the `panel` part of `ui-disclosure` | elsewhere: `disclosure` | n/a |

#### Inherited DOM and global members (grouped, none is a Keel surface)

Every group below has the same disposition: native and host-owned through ordinary DOM. Counts are the field rows of `DisclosureGroupProps`.

| Group | Members | Disposition |
| --- | --- | --- |
| G1 global attributes (6) | `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` | native and host-owned, never written by the group. `suppressHydrationWarning` is React-only (integration-deferred). The group has no direction-dependent behaviour (no roving focus, no arrow keys). |
| G2 mouse (20) | `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture`, `onMouseDown`, `onMouseDownCapture`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseMoveCapture`, `onMouseOut`, `onMouseOutCapture`, `onMouseOver`, `onMouseOverCapture`, `onMouseUp`, `onMouseUpCapture` | native: `addEventListener` on the root (a `...Capture` name is the capture-phase listener). The group does not stop these events. |
| G3 touch (8) | `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart` and their `Capture` forms | native, as G2 |
| G4 pointer (18) | `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` with their `Capture` forms; `onPointerEnter`, `onPointerLeave` | native, as G2 |
| G5 scroll (2) | `onScroll`, `onScrollCapture` | native, as G2 |
| G6 wheel (2) | `onWheel`, `onWheelCapture` | native, as G2 |
| G7 animation (6) | `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration` and `Capture` forms | native, as G2 |
| G8 transition (8) | `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart` and `Capture` forms | native, as G2 |
| Count check | 6 + 20 + 8 + 18 + 2 + 2 + 6 + 8 = 70 | `DisclosureGroupProps` = 70 + `id` + 9 behavioural and render members (`className`, `allowsMultipleExpanded`, `isDisabled`, `expandedKeys`, `defaultExpandedKeys`, `onExpandedChange`, `children`, `style`, `render`) = 80. |

### 3.3 Commands, events and readouts

| Surface | Contract |
| --- | --- |
| `toggleKey(key)`, `setExpandedKeys(keys)` | Handle and element. Each is a request with reason `command`. Uncontrolled: the controller emits `ui-expanded-request` and, unless cancelled, commits. Controlled: it emits the request and changes nothing until the host assigns the accepted snapshot. Rejected while the group is disabled (and `toggleKey` while its mounted item is disabled); ignored (no request) when the resulting set equals the committed one; ignored when not attached. Invalid arguments throw `TypeError` synchronously and send nothing. |
| `expandedKeys` | Readonly. The committed expansion as a fresh `ReadonlySet<string>`. Empty when not attached. |
| `update(options)` | Complete snapshot; never emits `ui-expanded-request` and never `ui-expanded-change`; a changed controlled `expandedKeys` is applied to the items synchronously. |
| `refresh()` | Rescans the items, binds new or changed items, re-asserts every owned projection and the items' group-written options. Emits nothing. Writes nothing when nothing differs. Never throws out of the element's microtask (section 6.3). |
| `destroy()` | Idempotent. Stops both owners, restores owned writes (section 5.8). Emits nothing. |
| `ui-expanded-request` (group level) | Registered, cancelable, bubbles, composed, dispatched **from the group root**. `detail: GroupExpandedRequest`. One per eligible user action, whatever the host then decides. Registry text already says `value` is "a key set for a group or tree"; its comment should add `key: string \| null` (CG-02). |
| `ui-expanded-change` (group level) | Registered, non-cancelable, bubbles, composed, dispatched from the group root. `detail: GroupExpandedChange`. Emitted once per accepted **uncontrolled** commit, in commit order, in the next task after the commit (section 6.1, rule 5, CG-03). Never emitted by `update()`, attach, reconnect, a controlled change or a cancelled request. |
| Item events inside a group | An item's own `ui-expanded-request` (boolean `value`) is **consumed** at the group root: the group calls `preventDefault()` and `stopPropagation()` on it, then handles it. Hosts above the group only ever see group-level requests, so the same event name never carries two value types to one listener (P-G3, CG-02). The group ignores, and does not consume, `ui-expanded-request` from elements that are not its items (a nested group's own request, a nested plain `ui-disclosure`). |
| Event order, uncontrolled | item request, group `ui-expanded-request` (committed set still the old one; `expandedKeys` getter reads the old value), commit, items updated, next task: `ui-expanded-change`. A cancelled request produces no later step and leaves the items as they are. |
| Event order, controlled | item request, group `ui-expanded-request`, nothing, host assigns `.options`, items updated. No `ui-expanded-change`. |

## 4. Value channels

The expanded key set is the only value channel. There is no form value, no submission entry of its own, no reset participation and no validity. Content inside panels keeps taking part in its form while collapsed (the item's rule; DISCLOSURE-GROUP-110 reads real `FormData`).

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Expanded key set | `expandedKeys: Iterable<string>`, defined at first attachment. Fixed for the attachment. | `defaultExpandedKeys` (default empty). Applied once per attachment, or the preserved set after reconnect. | group `ui-expanded-request`, cancelable; value is the complete resulting set. Uncontrolled: not cancelling proceeds. Controlled: nothing changes until the host answers. | Controlled: the host assigns `.options` or calls `update()` with a changed `expandedKeys`, the only acceptance. No timeout transfers ownership. Uncontrolled: commit after an uncancelled request. | A new attachment re-applies `defaultExpandedKeys` unless a preserved set exists (reconnect). No form reset participates. | none |
| Disabled | `disabled` | `false` | none | n/a | n/a | none |
| Multiplicity | `allowsMultipleExpanded` | `false` | none | n/a | n/a | none |
| Key identity | each item's `data-ui-key` | none | n/a | read at scan time | n/a | none |

Rules that make the channel coexist with its items:

1. **The committed set is the only expansion decision.** Each item is controlled by the group: its `expanded` option is always `expandedKeys.has(key)`. An item never decides alone. A user activation, a command, a find reveal or a native `details.open` change on an item becomes an item request, which the group turns into a group request (section 5.5).
2. **Unloaded-child policy: keys are retained, never inferred from mounted nodes.** A key in the set with no mounted item stays in the set, in `expandedKeys`, in event `value` arrays and in the preserved set. Removing an item does not remove its key; re-inserting an item with that key shows it expanded again. A host that wants a key dropped removes it from the set (controlled) or collapses it (`toggleKey`). Keys of unmounted items do not count against single mode's limit beyond being in the set (single mode holds at most one key, mounted or not).
3. **A request is sent whenever an enabled interaction asks for a set that differs from the committed one.** Two presses before a controlled host answers send two requests, both computed from the same committed set.
4. **Uncontrolled requests are in flight for one step.** The host callback or listener runs synchronously inside the effect. Calls it makes (`toggleKey()`, `update()`, ...) are queued behind the step. A queued `update()` invalidates the in-flight request (its `COMMIT` is stale and ignored). A cancelled request leaves the state unchanged.
5. **`update()` never changes the uncontrolled set**, except the silent trim when `allowsMultipleExpanded` changes to `false` with several keys committed (P-G4). A different `defaultExpandedKeys` in a later snapshot is stored and ignored until the next attachment.
6. **Disabled gates interaction, not ownership.** A disabled group keeps its set. The controlled host can still change `expandedKeys`.
7. **Single mode, atomic reconciliation.** An accepted next set is applied to every item in one synchronous pass: closings first, then openings, then disabled changes. No observer ever sees two single-mode children open because of one accepted request, and no intermediate request or event is emitted between the two writes.

## 5. DOM ownership and semantics

### 5.1 Ownership table

"Restore rule" is the shared conditional restore (`life.attr`, `life.style`): on destroy the controller reinstates the original value only if the current value still equals its last write; a later host write is kept.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root (`ui-disclosure-group` or the attach root) | Content, `class`, `id`, `role`, `aria-*`, labelling, `data-*` other than the two below, the element's attributes (`disabled`, `allows-multiple-expanded`) | `data-ui-root="disclosure-group"`; `data-ui-state` (tokens `disabled`, `empty`); on the element only, `data-ui-ready` (written by `UiElement`) | none | Removed or restored on destroy |
| Item root (`ui-disclosure`) | Everything the disclosure contract gives the host: `data-ui-key`, `class`, `id`, content, `disabled`, `default-expanded`, `panel-role`, `skip-animation` attributes, and its `.options` fields other than the two below | **Two fields of the item's `.options` snapshot only**: `expanded` (always, boolean) and `disabled` (the value `true`, only while the group is disabled). Nothing else of the item. The group writes no attribute, no style and no text on an item or on its trigger or panel; every attribute and projection on the item is the item's own. | The item's own controller | Section 5.8: `disabled` is restored to the host's value at once when the group stops being disabled and on destroy; `expanded` is removed only while the item is detached (a controlled item cannot become uncontrolled while attached; CG-08) |
| Item parts (trigger, panel) | All | Nothing | Native button and details | n/a |
| Elements outside the root | Everything | Nothing. No `inert`, `aria-hidden`, focus trap or scroll lock. | n/a | n/a |

The group has no accessible role of its own. A `ui-disclosure-group` element is generic; the host adds `role="group"` and a label when the set of disclosures should be announced as one unit.

### 5.2 Keyboard and pointer

There is none. Source parity (source fact 5): triggers are ordinary buttons or summaries in native Tab order; Enter and Space on a trigger activate it through the item; Arrow keys, Home and End do nothing and the group never calls `preventDefault()` on any keyboard event. Tab, Shift+Tab and focus are native. The group adds no `tabindex` and installs no `keydown` listener. Pointer activation is the item's (shared press service); the group only listens for the item's requests (section 3.3) and for `focusin` and `focusout` (section 5.3).

### 5.3 Focus

Focus is native. The group's contribution is two rules and one invariant.

**Collapse recovery belongs to the item.** When an item collapses while the document's active element is inside its panel, the item's own controller moves focus to its trigger (disclosure contract section 5.3). The group does not duplicate that. It **coordinates** by applying every closing before any opening in one synchronous pass (section 4, rule 7), so at most one item can contain the active element and at most one recovery write happens per accepted change. The group never writes focus during a collapse. (WebKit note, D-017/D-043: a mouse press on a button does not focus it, so after a pointer press on trigger B in single mode, focus may still be inside item A's panel; A then collapses and its recovery moves focus to A's trigger. Cases record the difference and assert focus ends on a trigger or the pressed element, never `body`.)

**Continuity on removal and reorder (new behaviour, P-G8).** The group tracks which of its items holds focus, using the listbox pattern: `focusin` on the root records the owning item's key and the focused element; a `focusout` whose `relatedTarget` is `null` records it as `lostFocus` until the next reconcile or the next task (`scope.task`). When a reconcile (the batched `refresh()` after a childList mutation, or an explicit `refresh()`) finds that DOM focus is on `body`, `documentElement` or `null`, and the group was `inside` (or `lostFocus` is set), it moves focus once with `focus({preventScroll: true})`:

1. If the item with the recorded key is still present (moved, or replaced by a new element with the same key): the recorded focused element when it is connected inside that item and focusable; else that item's trigger when it can take focus; else step 2.
2. If it is gone: the trigger of the nearest following item in the **previous** document order that still exists and whose trigger can take focus (not natively disabled), else the nearest preceding one, else nothing (focus stays where the platform put it).

An engine that fires no `focusout` on removal (Firefox, WebKit) leaves the group `inside`, which is why the rule also fires without `lostFocus`. Focus that is on any element outside the group, or on a descendant of an item, is never touched. A user who moves focus to `body` (clicking blank page) produces a `focusout` with a null `relatedTarget`; `lostFocus` expires at the next task, so an unrelated mutation later does not steal focus (case 006).

**Invariant.** The group writes focus in exactly one situation: the recovery above. It never moves focus on expand, on collapse, on request, on update or on attach.

Sequential navigation is the item's: a settled collapsed panel is out of Tab order natively, and an exiting panel is `inert`. The group adds nothing.

### 5.4 Disabled composition

Effective disabled state of an item is the item's own (`disabled` attribute or option) OR the group's. The group never computes or writes the effective state itself; it does the following with the item's snapshot:

* While the group is disabled it writes `disabled: true` into the item's options. When the group stops being disabled it restores the item's own value: the `disabled` field the host had in the snapshot before the group first wrote it, or no field if there was none (so the item's own `disabled` attribute governs again). The group remembers that original per item.
* The invariant "while the group is disabled every item carries the `disabled` token" is re-asserted by every reconcile: if an item's own `disabled` attribute is removed while the group is disabled (which would make the item's lifecycle compose `disabled` away), the group's next reconcile writes `disabled: true` again. An `OPTIONS` assignment resets the item's attribute overrides, which is what makes this repair work.
* A disabled item that is open stays open. A disabled item that is closed cannot be opened by the user, a command, a find reveal or a native change; a controlled host can still open it (`expandedKeys` is not gated). Opening another item in single mode closes a disabled open item, because the group's accepted set replaces the whole set (the item is not being interacted with).

### 5.5 Item coordination interface (what the group uses of `disclosure`)

Derived from disclosure contract section 9 and `src/elements/disclosure.ts`. The group uses only this:

| Surface | Use |
| --- | --- |
| `data-ui-key` on the item root | Identity. Read at scan time. |
| `item.options` getter and setter | The complete explicit snapshot. The group merges: `item.options = { ...item.options, expanded, ...disabledField }`. Writing before the item first connects (or before it upgrades: an own property is recovered by `UiElement`) makes the item controlled from its first attachment, with no flash and no request. |
| `ui-expanded-request` from the item | The request protocol (reasons `trigger`, `command`, `find`, `native`). The group never calls `item.expand()`, `item.collapse()` or `item.setExpanded()`. |
| `data-ui-state` tokens `disabled`, `expanded` and `item.expanded` | Read only, for the per-item disabled test of `toggleKey` and for cases. |

Items under a group are **controlled**: control mode is fixed per attachment (disclosure C-05, conventions section 4). The group assigns `expanded` from its own attach, which runs in its `connectedCallback` before its children's (parent first, tree order), so items that arrive with the group attach controlled. Items that are already attached uncontrolled when the group sees them (direct attachment over existing items, a group defined after its items, and any item inserted later) cannot be switched by the item as built; this is **CG-01**, the main contract issue. The draft below assumes the recommended resolution (option A: the item accepts a one-way uncontrolled to controlled `update()`); the fallbacks are described there.

A refused or unanswered item request needs no group action in controlled mode: the item restores the platform state itself (disclosure machine `reassert`). The group still calls `preventDefault()` on every item request it consumes, so an item that is somehow still uncontrolled never commits on its own.

### 5.6 Functional geometry (style ownership)

None. The group writes no inline style and no custom property anywhere. The harness `styleOwnership` for this file is `[]`.

### 5.7 Identity, naming and relationships (K12)

The group creates no IDs, no `aria-*` relationships and no labels. Item identity is `data-ui-key`; naming of triggers and panels is the item's.

### 5.8 Cleanup and restoration

| Event | Effect on owned writes |
| --- | --- |
| Group stops being disabled | Each item's `disabled` field is restored as in 5.4 at once. |
| Item removed from the group (still connected elsewhere) | Nothing: a controlled item cannot be released while attached (CG-08). It keeps its last `expanded`. If it is moved into another group, that group adopts it. |
| Item removed from the document and left detached | At the next reconcile the group restores the item's pre-group snapshot (drops `expanded`, restores `disabled`); a detached item may take any snapshot. A host that re-inserts it later starts from its own options. |
| Disconnect (the group element leaves the document) | The controller is destroyed; the element preserves an uncontrolled set (`preserve()` returns `{defaultExpandedKeys: [...expandedKeys]}`); a controlled group preserves nothing (the host owns the value). Items are detached with it, so their group-written fields are restored in full (as the previous row). Reconnect: the group attaches before its items (parent first), assigns options from the preserved set or the host snapshot, and the items reattach with the right state. |
| Destroy (direct handle) | Both owners are stopped, listeners are released, `data-ui-root` and `data-ui-state` are restored conditionally (a later host write to either is kept). Connected items keep controlled with their last `expanded` and get their `disabled` restored; detached items are restored in full. Requests from items after destroy bubble as ordinary item events for the host to answer (CG-08). Late events after destroy have no effect and cannot touch a replacement attachment on the same root. |

## 6. State machines

Two flat owners plus the element lifecycle provided by `base.ts` (`detached`, `waiting`, `attaching`, `ready`, `failed`; not redefined here):

| Owner | Purpose |
| --- | --- |
| **G** `expansion` | The committed key set, requests, command handling, disabled gating, the single-mode rule, binding of items, projection of the root, notifications. One transition authority for everything the group decides. Created by `attachDisclosureGroup`. |
| **F** `focus` | Focus memory and continuity on item removal or reorder (section 5.3). Holds no expansion state; G does not read it. Created by `attachDisclosureGroup`. |

The independent small machine of the shared press service is not used: the group has no trigger.

### 6.1 Machine G: `expansion`

States: `ready`, `destroyed`. The state names the lifecycle; the committed set is context (a set of keys is not a finite state). There are no transitional states: an uncontrolled request is in flight for one step through `inFlight`, as in the disclosure machine.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated snapshot without the key iterables: `allowsMultipleExpanded`, `disabled`, callbacks |
| `controlled` | `expandedKeys !== undefined` at first attachment, then fixed |
| `expanded` | the committed key set (`ReadonlySet<string>`, insertion ordered) |
| `items` | the last valid scan: `{key, disabled}[]` in document order (`disabled` is the item's own, from its attribute or options, not the group's) |
| `generation` | incremented on every change of the committed set. Guards `COMMIT`. |
| `requestId` | monotonic counter of requests |
| `inFlight` | uncontrolled only: `{id, next, key, reason}` of the one request whose host callback is running, else `null` |
| `reported` | the last dynamic-invalid message, so a distinct message is reported once |

DOM references (items, listeners, F) live in the controller closure, not in the context. They are written only by effects.

Events (plain data only):

| Event | Source |
| --- | --- |
| `UPDATE {options, keys, items, initial}` | attach (`initial: true`, `keys` from `expandedKeys` or `defaultExpandedKeys`, `items` from the first scan), `update()`, element `.options` or attribute reconciliation (`keys` from `expandedKeys` when controlled, else `null`) |
| `ITEMS {items}` | a valid rescan (refresh, element mutation reconciliation, on-demand scan from a request) |
| `INVALID {message}` | a rescan found a missing or duplicate key after attach |
| `REQUEST {key, value, reason, originalEvent}` | an item's `ui-expanded-request` consumed at the root |
| `COMMAND {kind: 'toggle', key}` or `{kind: 'set', keys}` | `toggleKey`, `setExpandedKeys` |
| `COMMIT {id}` | internal: the uncontrolled request `id` was not cancelled |
| `CANCELLED {id}` | internal: the uncontrolled request `id` was cancelled |
| `DESTROY` | `destroy()`, element release |

Effects (executed in listed order after the snapshot is committed and projected by the owner's `commit` hook, which writes `data-ui-state`):

`bind` (assign each item's `.options`: closings first, then openings, then disabled changes; writes only where the item's last group write differs; section 5.5), `request` (emit the group request through the callback or event; uncontrolled: then send `COMMIT` or `CANCELLED`), `notify` (schedule the change notification in the next task, guarded by generation order), `report` (`reportError` once per distinct message), `release`.

Helper routines used in the table:

* **NEXT(current, key, value, multiple)** (pure). `value` true: multiple, `current` plus `key`; single, only `key`. `value` false: `current` without `key`. `toggle`: `value = !current.has(key)`.
* **ASK(next, key, reason, event)** (the single request routine). `next` equal to the committed set (as sets) is `ignored('unchanged')`. Otherwise effect `request`; uncontrolled: `inFlight = {id, next, key, reason}`, `requestId + 1`; controlled: no in-flight (the request is a notification and the host answers with `update()`). Disposition `accepted`.
* **APPLY(next)**: `expanded = next`, `generation + 1`, `inFlight = null`. Effects `bind`, `notify` when requested by the row.

Transition table. Every unlisted state/event pair is `ignored('<event> has no transition in <state>')` by the runtime.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| (attach) | initial `UPDATE` | options valid, scan valid | `ready` | `controlled` set; `expanded` = `keys`; `items`; `generation = 0` | `bind`, project | accepted |
| (attach) | initial `UPDATE` | options invalid or scan invalid | (not attached) | none | the attach throws `TypeError` or `CollectionError` | rejected |
| `ready` | `UPDATE` | invalid | same | none | none | rejected |
| `ready` | `UPDATE` | control mode differs from `controlled` | same | none | none | rejected (`control mode cannot change during an attachment`) |
| `ready` | `UPDATE` | valid, controlled, `keys` differ from `expanded` | `ready` | `options` replaced; APPLY(`keys`) with no notify | `bind`, project | accepted |
| `ready` | `UPDATE` | valid, otherwise | `ready` | `options` replaced; `inFlight = null`; uncontrolled with single mode and `expanded.size > 1`: `expanded` trimmed to its first key, `generation + 1` (no notify, P-G4) | `bind` when the disabled field or the set changed, project | accepted |
| `ready` | `ITEMS` | valid | `ready` | `items` replaced; `reported = null`; `expanded` unchanged (unloaded-child policy) | `bind`, project | accepted |
| `ready` | `INVALID` | message differs from `reported` | `ready` | `reported = message`; `items` unchanged (last valid kept) | `report` | accepted |
| `ready` | `INVALID` | same message | same | none | none | ignored('already reported') |
| `ready` | `REQUEST` | `options.disabled` | same | none | none | rejected('disabled') |
| `ready` | `REQUEST` | `key` is not in `items` | same | none | none | ignored('unknown item') |
| `ready` | `REQUEST` | otherwise | per ASK | per ASK | per ASK(NEXT(`expanded`, `key`, `value`, `allowsMultipleExpanded`), `key`, `reason`, `originalEvent`) | per ASK |
| `ready` | `COMMAND toggle` | group disabled, or the mounted item `key` is disabled | same | none | none | rejected('disabled') |
| `ready` | `COMMAND toggle` | otherwise | per ASK | per ASK | per ASK(NEXT(...), `key`, `command`) | per ASK |
| `ready` | `COMMAND set` | group disabled | same | none | none | rejected('disabled') |
| `ready` | `COMMAND set` | otherwise (the handle already validated `keys` against single mode) | per ASK | per ASK | per ASK(`keys`, `null`, `command`) | per ASK |
| `ready` | `COMMIT` | `inFlight` matches `id` | `ready` | APPLY(`inFlight.next`) | `bind`, `notify` (value, key, reason of the request) | accepted |
| `ready` | `COMMIT` | stale or none | same | none | none | ignored('stale request') |
| `ready` | `CANCELLED` | `inFlight` matches `id` | `ready` | `inFlight = null` | none (an item that is still uncontrolled has been prevented from committing; a controlled item restores its own platform state) | accepted |
| `ready` | `CANCELLED` | stale or none | same | none | none | ignored('stale request') |
| `ready` | `DESTROY` | any | `destroyed` | none | `release` (stop F, restore writes, stop G) | accepted |
| `destroyed` | any | any | `destroyed` | none | none | ignored('destroyed') |

Effect ordering and reentrancy.

1. The owner commits the snapshot, projects `data-ui-state`, then runs the step's effects in the order listed. A host callback or listener invoked by `request` that calls `toggleKey()`, `setExpandedKeys()`, `update()`, `.options =` or `destroy()` is queued behind the current step and processed in order after it. During `ui-expanded-request` the committed set is still the old one.
2. For an uncontrolled user change: item request, `REQUEST`, ASK, effect `request` (the listener may `preventDefault()`), the effect sends `COMMIT` or `CANCELLED`, the commit's effects run in the next step of the same drain.
3. `bind` is synchronous. It assigns `.options` on every item whose last group write differs. For the originating item this assignment happens while the item is still inside its own `request` step, so the item applies it right after that step, before the original `click()` or command returns; the other items apply it immediately.
4. Closings come before openings inside `bind`, so the item that holds focus (at most one) recovers focus before any other write.
5. **`notify` is delivered in the next task** (`scope.task`, counted, guarded so it cannot fire after destroy). Reason: when a commit originates from an item request, the originating item has not yet applied its new state when G's step runs, so a synchronous `ui-expanded-change` could be observed with that item still showing the old expansion. Delivering in the next task guarantees that every item shows the committed state when the event fires. Changes arrive in commit order, one per commit (CG-03; the alternative is to emit synchronously and document the exception).
6. Late platform and item events from an earlier generation are harmless: items are controlled and re-assert their own state, `COMMIT` is guarded by `inFlight.id`, and after `DESTROY` the owner is stopped, so late sends are counted by the runtime (`lateCallbacks`) and dropped.
7. Reconnect and reattach always start a fresh G.

### 6.2 Machine F: `focus`

States: `outside`, `inside`, `destroyed`. Context: `key` (the owning item's key while `inside`), `element` (the focused element), `lost` (`{key, element}` recorded by a `focusout` with a null `relatedTarget`, cleared at the next reconcile or the next task), `order` (the item keys of the last reconcile in document order).

Events: `FOCUSIN {key, element}`, `FOCUSOUT {relatedNull, relatedOutside}`, `LOST_EXPIRED`, `RECONCILE {order, present, activeLost}` (from every refresh; `present` maps each key to the connected element and its trigger focusability; `activeLost` is true when `document.activeElement` is `null`, `body` or `documentElement`), `DESTROY`.

Effects: `expireLost` (schedule `LOST_EXPIRED` with `scope.task`), `refocus {target}` (`target.focus({preventScroll: true})`; a null target does nothing), `release`.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `outside` | `FOCUSIN` | the target belongs to one of the group's items | `inside` | `key`, `element` set; `lost = null` | none | accepted |
| `inside` | `FOCUSIN` | target belongs to an item | `inside` | `key`, `element` updated | none | accepted |
| `outside` or `inside` | `FOCUSIN` | target belongs to no item of this group (nested instance, other content) | same | none | none | ignored('not an item of this group') |
| `inside` | `FOCUSOUT` | `relatedNull` | `outside` | `lost = {key, element}` | `expireLost` | accepted |
| `inside` | `FOCUSOUT` | related target exists and is outside the group's items | `outside` | `key = element = null`; `lost = null` | none | accepted |
| `inside` | `FOCUSOUT` | related target exists inside an item | `inside` | none (the following `FOCUSIN` updates it) | none | accepted |
| `outside` | `FOCUSOUT` | any | `outside` | none | none | ignored('not inside') |
| `outside` or `inside` | `LOST_EXPIRED` | `lost` set | same | `lost = null` | none | accepted |
| `inside` or `outside` | `RECONCILE` | `activeLost` and (`inside` or `lost` set) | `outside` | `key = element = null`; `lost = null`; `order` replaced | `refocus` to the target chosen by the pure function `recoveryTarget(held, previousOrder, present)` (section 5.3), possibly none | accepted |
| `inside` or `outside` | `RECONCILE` | otherwise | same | `lost = null`; `order` replaced; when `inside` and the held key is gone while focus is still inside another item, `key` follows the next `FOCUSIN` | none | accepted |
| `destroyed` | any | any | `destroyed` | none | none | ignored('destroyed') |
| any | `DESTROY` | any | `destroyed` | none | `release` | accepted |

`recoveryTarget` is an ordinary pure function (no DOM access: it receives the held key and element, the previous and current key order and, per key, the connected trigger and whether it can take focus), unit-testable and covered through the browser cases of 006.

### 6.3 Initialisation, option changes, refresh, disconnect and destroy

* **Initialisation.** `attachDisclosureGroup` validates options, runs `lifetime(root, 'disclosure-group')`, scans the items (`scanCollection(root, 'ui-disclosure', ...)`, throwing `CollectionError` and destroying the lifetime on invalid keys), creates G and F, adds three listeners through the lifetime on the root (`ui-expanded-request` for consuming and routing item requests; `focusin`; `focusout`), binds every item (assigns its options; adoption of already-attached items per CG-01), then sends the initial `UPDATE`. The element's `UiElement` machine drives readiness and retry (D-025). `partsComplete()` is `true` (a group has no required part, so an empty group is ready and `data-ui-root` is present); `structure()` returns `[]` (items arriving or leaving never reattach the controller, so the uncontrolled set and focus memory survive).
* **Request routing.** The `ui-expanded-request` listener ignores events whose target is not one of the group's own items (`owned` membership at that moment, rescanning on demand when the target is an owned `ui-disclosure` the registry has not seen yet). For an owned item it calls `preventDefault()` and `stopPropagation()`, then sends `REQUEST`.
* **Option changes.** `update()` validates, then sends `UPDATE`. A refused update throws to the `.options` setter and the base restores the last accepted snapshot (D-038).
* **Refresh and dynamic children.** The element base batches childList and observed-attribute mutations in the subtree (including `data-ui-key` and `disabled`, both in `BASE_SUBTREE_ATTRIBUTES`) into one microtask and calls `refresh()`. `refresh()` rescans, sends `ITEMS` (or `INVALID`), then `RECONCILE` to F. Refresh is idempotent: it writes only what differs, which also prevents a feedback loop with the items' own writes to `disabled` on their triggers (observed by the same subtree observer). **Dynamic invalidity** (a key becomes missing or duplicate, or an item arrives without a key, after a successful attach) follows the listbox rule: reported once per distinct message with `reportError`, the last valid `items` kept and bound, `data-ui-ready` stays `"true"`, and the first valid refresh recovers. New items with invalid keys are not bound.
* **Disconnect.** `UiElement` calls `preserve(handle, options)` and destroys the handle. Uncontrolled: `{defaultExpandedKeys: [...handle.expandedKeys]}`; controlled: `{}`.
* **Destroy.** Sends `DESTROY` to both owners (idempotent). A destroyed handle's `update`, `toggleKey`, `setExpandedKeys` and `refresh` do nothing and cannot touch a replacement attachment on the same root (the old handle holds only its own closure and stopped owners).

### 6.4 Resources

Every listener (`ui-expanded-request`, `focusin`, `focusout`), the `lostFocus` task, the notify task and both owners go through the lifetime. `expectReleased` must return to baseline after the fixture is removed in every state, including with a notify task not yet run, a `lostFocus` task pending and items present, absent or mid-removal. The group acquires no observer in direct attachment and none of its own in element mode (the base's observer is counted separately).

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-disclosure-group` | `data-ui-ready` `"true"` or `"false"` | Attached and reconciled, or waiting or invalid at attach | `UiElement` lifecycle machine | none |
| Root | `data-ui-state` token `disabled` | The `disabled` option | G context | the items' disabled projections (source `data-disabled`) |
| Root | `data-ui-state` token `empty` | No mounted item (the scan found zero). Keys in the set do not matter. | G context (`items.length === 0`) | none (source: no counterpart; brief: "Empty may describe a group with no registered children") |
| Root | canonical order `disabled empty`; attribute absent when neither | | | |
| Root | `expanded`, `open` | **Never written.** An open child does not make the group open (brief; shared rules section 10: `open` is a surface, `expanded` is a relationship that belongs to each child). | n/a | n/a |
| Root | `data-ui-activity`, `data-ui-result` | **Not applicable.** No asynchronous operation belongs to this family. Never written. | n/a | n/a |
| Each item | `data-ui-state` tokens `disabled`, `expanded`; trigger and panel semantics | The item's own projections; they follow the group's set through the item's controlled `expanded` | the `disclosure` family | `aria-expanded`, `details.open` |
| Root and items | keyboard focus within | **Not a Keel attribute.** `:has(:focus-visible)` and `:focus-within` replace the source's `data-focus-visible-within`, as in disclosure. | the browser | source `data-focus-visible-within` |

No compatibility alias exists (the element is new). The source's `data-disabled` becomes the `disabled` token (P-G7). No new state extension is needed; `empty` and `disabled` are common tokens.

## 8. Acceptance matrix

One spec file, `tests/browser/disclosure-group.spec.js`, plain JavaScript, using `componentFile` and `expectReleased` as `verifyReleased`. Entry `/build/elements/disclosure-group.js` with `/build/elements/disclosure.js` imported alongside it in the page; tags `['ui-disclosure-group', 'ui-disclosure']`; `controlledClock: true` (the notify task and the focus tasks do not need the clock, but a controlled clock keeps the file deterministic). `styleOwnership` is `[]`. Direct-attachment cases import `/build/behaviours/disclosure-group.js` in the page. Port 43218.

Notation. `all` means the three required projects (chromium, firefox, webkit). `[N,C]` in a row means one case per item composition (native `<details>`/`<summary>`, custom button/panel), each title ending `[native]` or `[custom]`. Brief requirements keep their IDs `DISCLOSURE-GROUP-001` to `DISCLOSURE-GROUP-012`; each is expanded below into independently observable cases. Requirements newly resolved by this contract use `DISCLOSURE-GROUP-101` upward.

Fixtures (no authored CSS, no `style` attributes, per the browser contract):

* **Group fixture**: `ui-disclosure-group` with `role="group"` and `aria-label`, three items `a`, `b`, `c` (custom composition unless the case says `[N,C]`), each panel holding a text input `aria-label="Field <key>"` and a paragraph, plus a text input before and after the group for focus and Tab-order cases.
* **Event log**: listeners on the group for `ui-expanded-request` and `ui-expanded-change` recording `{type, target, detail copy, cancelable, bubbles, composed, defaultPrevented}`, and on `document` for the same names to prove what escapes the group. Cases filter on `event.target`.
* Controlled and option setup uses `suite.mount(markup, initialise)` so `.options` is set before the first connection (items then attach controlled, the intended path); update cases assign `.options` or call `update()` inside the case.
* Pointer cases use `pointerPress` from `tests/browser/support/input.js` (D-047); keyboard is preferred wherever a requirement is not about the pointer. Tab-order cases use text inputs inside expanded panels (D-017, D-043).
* Exit animations are **simulations**: a long finite Web Animation started by the test script on an item's panel (`panel.animate(...)`). No CSS is authored.
* Find-in-page is **simulated by fragment navigation** (`location.hash = '#id'` to an element inside a collapsed custom panel, with a case-owned cleanup). It exercises the real `beforematch` algorithm; Ctrl+F itself cannot be generated (G-01).
* The upgrade case (`009`) uses a reserved unregistered tag with a subclass of the exported production class, as the browser contract describes.
* Late definition and dynamic-insertion cases depend on the resolution of CG-01 and are marked `(CG-01)`; they assert behaviour that is the same under options A and B (the mechanism differs), and under option C they are replaced by cases that assert the reported error.

Known evidence gaps (recorded, not hidden, and not counted as passing): **G-01** real find-in-page (Ctrl+F) cannot be generated as trusted input in Playwright; fragment navigation stands in for it. **G-02** touch and pen presses need a touch project; the matrix uses mouse and keyboard. **G-03** assistive-technology behaviour (what a screen reader announces for a group of disclosures, whether `role="group"` with a label helps) is manual evidence only. **G-04** visual animation needs authored styles and is outside this phase. **G-05** Tab to buttons in WebKit on macOS is not generated by a plain Tab (D-043), so tab-order cases use text inputs. **G-06** the engine difference in focus events on removal (section 1) is recorded in the case; each engine asserts the same final focus.

### Matrix

| Requirement ID | Source or rationale | Setup and input | Observable result | Browser projects | Case title | Cases |
| --- | --- | --- | --- | --- | --- | --- |
| DISCLOSURE-GROUP-001 | Brief 001; K07, K08 | Zero children: `<ui-disclosure-group>` with no item, `.options = {}`. | `data-ui-ready="true"`, `data-ui-state="empty"`, `expandedKeys` is an empty set, no request or change event. | all | DISCLOSURE-GROUP-001 zero children initialise as empty | 1 |
| DISCLOSURE-GROUP-001 | Brief 001; unloaded-child policy | Zero children, `defaultExpandedKeys: ['a']`. | Ready, `empty`, `expandedKeys` is `{a}`, nothing rendered. | all | DISCLOSURE-GROUP-001 zero children keep a default key unloaded | 1 |
| DISCLOSURE-GROUP-001 | Brief 001 | [N,C] One child, no options. | Collapsed (`aria-expanded="false"` or `details.open` false); `item.options.expanded === false`; root has no `data-ui-state`; no events. | all | DISCLOSURE-GROUP-001 one child initialises collapsed | 2 |
| DISCLOSURE-GROUP-001 | Brief 001 | Three children, no options. | All collapsed and each item controlled by the group (`item.options.expanded === false`); no tokens on the root. | all | DISCLOSURE-GROUP-001 several children initialise collapsed | 1 |
| DISCLOSURE-GROUP-001 | Brief 001 "nonempty defaults" | [N,C] `defaultExpandedKeys: ['b']`, single mode. | Only `b` is expanded (`expanded` token, `aria-expanded="true"` / `details.open`); no request or change event; the item shows the final state at its first attachment (no collapse-then-open flash: the item's own `aria-expanded` is written once). | all | DISCLOSURE-GROUP-001 a default key expands its child at attach | 2 |
| DISCLOSURE-GROUP-001 | Brief 001 | `allowsMultipleExpanded`, `defaultExpandedKeys: ['a', 'c']`. | `a` and `c` expanded, `b` collapsed. | all | DISCLOSURE-GROUP-001 several default keys expand in multiple mode | 1 |
| DISCLOSURE-GROUP-001 | Source `defaultExpandedKeys: Iterable<Key>`; P-G1 | Defaults given as an array, a `Set`, a generator, and omitted versus `[]`. | Identical committed set and projections for each. | all | DISCLOSURE-GROUP-001 defaults accept any iterable and empty equals none | 1 |
| DISCLOSURE-GROUP-001 | P-G11; group owns the set | [N,C] An item authored with `default-expanded` (custom) or `<details open>` (native) inside the group, no group defaults. | The item is collapsed: the group's set decides; the authored defaults are ignored. | all | DISCLOSURE-GROUP-001 item-level defaults are ignored inside a group | 2 |
| DISCLOSURE-GROUP-001 | P-G2; section 3.1 | Single mode, `defaultExpandedKeys: ['a', 'b']`. | Attach fails: `reportError` matching `/at most one/` (consumed), `data-ui-ready="false"`, items work as independent uncontrolled disclosures; corrected options (`['a']`) retry and the group becomes ready. | all | DISCLOSURE-GROUP-001 several default keys are refused in single mode | 1 |
| DISCLOSURE-GROUP-001 | Section 2.2 invalid structure | Item with missing key; item with `data-ui-key=""`; two items with key `a` (3 cases). | Error matching `/requires a non-empty data-ui-key/` or `/duplicate data-ui-key "a"/`; unready; fixing the attribute makes the group ready and binds the items. | all | DISCLOSURE-GROUP-001 missing, empty or duplicate keys are rejected and recoverable | 3 |
| DISCLOSURE-GROUP-001 | P-G1; keys are opaque strings | Keys `"1"`, `"2"`, `"a b"`, `"é"`; `expandedKeys: ['2']`. | Item `2` expanded; events carry the same strings. | all | DISCLOSURE-GROUP-001 keys are opaque strings | 1 |
| DISCLOSURE-GROUP-002 | Brief 002 | [N,C] Single mode, keyboard Enter on trigger `a`. | One group request `{value: ['a'], key: 'a', reason: 'trigger'}` with `originalEvent` the click; `a` expanded; `b`, `c` collapsed; one change event with the same value and key. | all | DISCLOSURE-GROUP-002 single mode opens one child | 2 |
| DISCLOSURE-GROUP-002 | Brief 002 "at most one"; section 4 rule 7 | [N,C] `a` open; press `b`. | One request `{value: ['b'], key: 'b'}`; afterwards `a` collapsed and `b` expanded; exactly one change event, read inside the handler with both items already updated. | all | DISCLOSURE-GROUP-002 opening a second child closes the first in one reconciliation | 2 |
| DISCLOSURE-GROUP-002 | Brief 002 "permits all children to close"; source `toggleKey` | [N,C] `a` open; press `a`. | Request `{value: [], key: 'a'}`; all collapsed; `expandedKeys` empty. | all | DISCLOSURE-GROUP-002 the open child can close leaving none open | 2 |
| DISCLOSURE-GROUP-002 | Brief 002 | After closing all, press `c`. | `c` opens (an empty set is a valid state). | all | DISCLOSURE-GROUP-002 a child opens again after all closed | 1 |
| DISCLOSURE-GROUP-002 | K02 via item | Space on `a`; held Enter on `b` (repeat). | One request each; no duplicate from key repeat. | all | DISCLOSURE-GROUP-002 Space and held Enter produce one request | 1 |
| DISCLOSURE-GROUP-002 | Pointer; D-047 | Real mouse press (`pointerPress`) on trigger `b` (custom). | `b` opens; one request; the result is the same as keyboard. | all | DISCLOSURE-GROUP-002 a pointer press opens a child | 1 |
| DISCLOSURE-GROUP-002 | Item recovery, section 5.3 | Focus the input in `a`'s panel; `toggleKey('b')` from a script. | `a` collapses; focus lands on `a`'s trigger, never `body`; the group wrote no focus. (WebKit: recorded.) | all | DISCLOSURE-GROUP-002 closing the child that holds focus moves focus to its trigger | 1 |
| DISCLOSURE-GROUP-002 | Source fact 5: no roving focus | Focus trigger `a`; ArrowDown, ArrowUp, Home, End. | Focus does not move; no request; no state change; `keydown` not default-prevented by the group. | all | DISCLOSURE-GROUP-002 arrow keys do nothing on triggers | 1 |
| DISCLOSURE-GROUP-002 | Native Tab order | Single mode, `b` open; Tab from the input before the group to the input after it. | Order is the input in `b`'s panel only; collapsed panels' inputs are skipped. | all | DISCLOSURE-GROUP-002 Tab order follows the open panel | 1 |
| DISCLOSURE-GROUP-003 | Brief 003 | `allowsMultipleExpanded`; press `a`, then `b`. | Requests `['a']` then `['a','b']` (document order); both expanded; `c` untouched; changes match. | all | DISCLOSURE-GROUP-003 multiple mode opens independent children | 1 |
| DISCLOSURE-GROUP-003 | Brief 003 | `a`,`b` open; press `a`. | Request `['b']`; `a` collapsed; `b` still expanded and its input keeps focus if focused. | all | DISCLOSURE-GROUP-003 closing one child leaves the others open | 1 |
| DISCLOSURE-GROUP-003 | Brief 003 "without disturbing unrelated keys" | Focus input in `b`; toggle `a` open and closed by keyboard command. | `b` remains expanded; `document.activeElement` stays the input in `b`; no write to `b`'s options after the first bind (item records no new `UPDATE`). | all | DISCLOSURE-GROUP-003 unrelated children are not disturbed | 1 |
| DISCLOSURE-GROUP-003 | Section 3.1 multiplicity update (P-G4) | Uncontrolled, multiple, `a` and `b` open; `update` with `allowsMultipleExpanded: false`. | Set trimmed to the first committed key `a`; `b` collapsed; no request and no change event. | all | DISCLOSURE-GROUP-003 turning multiple mode off trims the set silently | 1 |
| DISCLOSURE-GROUP-003 | Section 3.1 | `a` open in single mode; `update` with the attribute `allows-multiple-expanded`; open `b`. | `a` and `b` both open; nothing changed by the update itself. | all | DISCLOSURE-GROUP-003 turning multiple mode on keeps the set | 1 |
| DISCLOSURE-GROUP-003 | K02 | Multiple mode, Enter on `a`. | Exactly one request and one change; no duplicate. | all | DISCLOSURE-GROUP-003 one request per user action | 1 |
| DISCLOSURE-GROUP-003 | Mixed compositions | One native and two custom items, multiple mode, press all three. | All three open independently; each item's own projection. | all | DISCLOSURE-GROUP-003 native and custom items mix in one group | 1 |
| DISCLOSURE-GROUP-004 | Brief 004 | [N,C] Controlled `expandedKeys: ['a']`, single; press `b`; host does nothing. | One request `{value: ['b'], key: 'b'}`; `a` stays expanded, `b` stays collapsed (`aria-expanded="false"`; native `details.open` false: the platform change is reverted); no change event. | all | DISCLOSURE-GROUP-004 a refused request leaves the accepted set | 2 |
| DISCLOSURE-GROUP-004 | Brief 004; no optimistic open | Same, assert at the instant of the request event and after a settle. | Inside the request handler and after it `b` is still collapsed (no optimistic opening) and `a` still open (previous child not closed). | all | DISCLOSURE-GROUP-004 nothing changes optimistically | 1 |
| DISCLOSURE-GROUP-004 | Controlled acceptance | Host assigns `expandedKeys: ['b']` in a later task. | `b` opens and `a` closes in the same reconciliation; no change event; no extra request. | all | DISCLOSURE-GROUP-004 a later acceptance is applied | 1 |
| DISCLOSURE-GROUP-004 | Shared rules section 7 | Host answers synchronously inside the request listener. | Applied once; one request; final state correct. | all | DISCLOSURE-GROUP-004 a synchronous answer is applied once | 1 |
| DISCLOSURE-GROUP-004 | Host owns the set | Multiple mode; request `['a','b']`; host assigns `['b']`. | Items follow the host: `b` open, `a` closed. | all | DISCLOSURE-GROUP-004 the host may accept a different set | 1 |
| DISCLOSURE-GROUP-004 | Competing requests | Two presses before the host answers; the host then assigns the first request's set last, and (second case) the second's last. | Final state equals the last assignment in each order; two requests were emitted, both computed from the same committed set. | all | DISCLOSURE-GROUP-004 competing requests resolve to the last accepted set | 2 |
| DISCLOSURE-GROUP-004 | Refusal is repeatable | Press `b` twice with no answer. | Two requests with equal `value`. | all | DISCLOSURE-GROUP-004 a refusal does not suppress later requests | 1 |
| DISCLOSURE-GROUP-004 | Shared rules section 7 | `update` with an identical `expandedKeys`. | No item option write, no event. | all | DISCLOSURE-GROUP-004 an identical update is a no-op | 1 |
| DISCLOSURE-GROUP-004 | Controlled ownership | `.options = { expandedKeys: ['c'] }` from the host. | `c` open, others closed, no request, no change event. | all | DISCLOSURE-GROUP-004 an external update applies without events | 1 |
| DISCLOSURE-GROUP-004 | Section 3.1 | Controlled with `defaultExpandedKeys: ['a']` and `expandedKeys: ['b']`. | `b` open; the default is ignored. | all | DISCLOSURE-GROUP-004 defaults are ignored when controlled | 1 |
| DISCLOSURE-GROUP-004 | Conventions section 4; D-038 | Uncontrolled to controlled, then controlled to uncontrolled `.options`. | Both throw from the setter; the previous snapshot stays; the group still works. | all | DISCLOSURE-GROUP-004 control mode cannot change | 2 |
| DISCLOSURE-GROUP-004 | Disclosure A-2 platform reveal | Controlled, `a` open, single. (custom) fragment navigation reveals `b`'s panel; (native) script sets `details.open = true` on `b`; the host does not answer. | A request with reason `find` or `native` and value `['b']`; `b` is hidden again from a later task; `a` stays open. | all | DISCLOSURE-GROUP-004 a refused platform reveal is reverted | 2 |
| DISCLOSURE-GROUP-004 | Same | Same reveal, host answers with `['b']`. | `b` stays open, `a` closes. | all | DISCLOSURE-GROUP-004 an accepted platform reveal stays | 1 |
| DISCLOSURE-GROUP-004 | Shared rules section 7 | Controlled; press `b`; host accepts. | No `ui-expanded-change` ever fires in controlled mode. | all | DISCLOSURE-GROUP-004 controlled groups never emit change | 1 |
| DISCLOSURE-GROUP-005 | Brief 005 | [N,C] Group `disabled` attribute; Enter on `a`. | Custom trigger `disabled` / native `aria-disabled="true"`; no request; nothing changes; root token `disabled`. | all | DISCLOSURE-GROUP-005 a disabled group blocks every child | 2 |
| DISCLOSURE-GROUP-005 | Brief 005 "disabled-open" | Group disabled with `a` open. | `a` stays open; its trigger is disabled; nothing closes it. | all | DISCLOSURE-GROUP-005 disabling does not close an open child | 1 |
| DISCLOSURE-GROUP-005 | P-G5 | Disabled controlled group; the host assigns `expandedKeys: ['b']`. | Items follow the host (`b` open) although disabled. | all | DISCLOSURE-GROUP-005 the host can still set a disabled group | 1 |
| DISCLOSURE-GROUP-005 | Section 5.4 | Item `b` has its own `disabled` attribute; group disabled then enabled. | After enabling, `a` and `c` work and `b` is still disabled (its own state restored). | all | DISCLOSURE-GROUP-005 group disabling composes with a child's own | 1 |
| DISCLOSURE-GROUP-005 | Brief 005 child-disabled | Closed child: `b` disabled and collapsed; press `b`, press `a`; then the host sets `['b']`. | `b` cannot be opened by the user; `a` can; the controlled host can open `b`. | all | DISCLOSURE-GROUP-005 a disabled closed child cannot be opened by the user | 2 |
| DISCLOSURE-GROUP-005 | Brief 005 "disabled-open" | `b` disabled and open; single mode: press `a`. Multiple mode: press `a`. | Single: `b` closes (the accepted set replaces it) and `a` opens. Multiple: `b` stays open. | all | DISCLOSURE-GROUP-005 an open disabled child follows the group's set | 2 |
| DISCLOSURE-GROUP-005 | P-G5 | `toggleKey('a')` while the group is disabled; `toggleKey('b')` with `b` disabled; `setExpandedKeys(['b'])` with only `b` disabled. | The first two are rejected (no request); the third succeeds. | all | DISCLOSURE-GROUP-005 commands honour disabled state | 3 |
| DISCLOSURE-GROUP-005 | Section 5.4 repair | Group disabled; remove `b`'s own `disabled` attribute. | After the batched refresh `b` still carries the `disabled` token and its trigger stays disabled. | all | DISCLOSURE-GROUP-005 a child cannot escape a disabled group | 1 |
| DISCLOSURE-GROUP-005 | Disclosure P-09 | Group disabled; fragment navigation into `a`'s collapsed panel. | No request; the panel is hidden again from a later task. | all | DISCLOSURE-GROUP-005 a platform reveal is refused while disabled | 1 |
| DISCLOSURE-GROUP-005 | Disclosure P-11 | Native item: group disabled; focus the summary. | The summary stays focusable and `aria-disabled="true"`; Enter does nothing. | all | DISCLOSURE-GROUP-005 a disabled native summary stays focusable | 1 |
| DISCLOSURE-GROUP-005 | Presence semantics | `disabled="false"` attribute. | Still disabled. | all | DISCLOSURE-GROUP-005 attribute presence means disabled | 1 |
| DISCLOSURE-GROUP-006 | Brief 006; K08 | Insert a new item `d` (collapsed key) at the end and one in the middle. | Each appears collapsed, is controlled by the group (`options.expanded === false`), and answers a press by opening. (CG-01) | all | DISCLOSURE-GROUP-006 an inserted child joins the group | 1 |
| DISCLOSURE-GROUP-006 | Unloaded-child policy | `expandedKeys` or default contains `d`; insert item `d`. | `d` appears expanded. (CG-01) | all | DISCLOSURE-GROUP-006 an inserted child takes its key's expansion | 1 |
| DISCLOSURE-GROUP-006 | Section 4 rule 2 | Open `b`; remove `b`; read set; re-insert an item with key `b`. | While absent the set still contains `b` (`expandedKeys`, request `value` arrays); on re-insert `b` is expanded. | all | DISCLOSURE-GROUP-006 removing an open child keeps its key | 1 |
| DISCLOSURE-GROUP-006 | Brief 006 | Remove collapsed `c`. | `a`, `b` unaffected; `empty` unchanged; no events. | all | DISCLOSURE-GROUP-006 removing a collapsed child changes nothing else | 1 |
| DISCLOSURE-GROUP-006 | Brief 006 "reordering must not reuse another child's expansion" | Multiple mode, `a` and `c` open; move `c` before `a`, then reverse the order of all three. | Each item keeps its own expansion by key; the closed `b` never becomes open; the set is unchanged; no events. | all | DISCLOSURE-GROUP-006 reordering keeps expansion with the key | 1 |
| DISCLOSURE-GROUP-006 | Section 5.3 | Focus trigger of an open item; move that item. | After the reconcile focus is on the same trigger; no focus write when focus was elsewhere. | all | DISCLOSURE-GROUP-006 focus on a moved trigger is restored | 1 |
| DISCLOSURE-GROUP-006 | Section 5.3 | Focus the input inside an open panel; move that item. | Focus returns to the same input. | all | DISCLOSURE-GROUP-006 focus inside a moved panel is restored | 1 |
| DISCLOSURE-GROUP-006 | Section 5.3 recovery order | Focus a trigger in the middle item; remove it. Repeat with the last item and with the only item. | Focus moves to the following item's trigger; to the preceding one when the last was removed; stays on `body` when none remains. | all | DISCLOSURE-GROUP-006 removing the focused child recovers focus | 3 |
| DISCLOSURE-GROUP-006 | Section 5.3 `lostFocus` expiry | Click blank page (focus to `body`); run a task; reorder items. | Focus is not moved back into the group. | all | DISCLOSURE-GROUP-006 a user blur is not undone by later mutations | 1 |
| DISCLOSURE-GROUP-006 | Section 5.3 | Focus the input before the group; reorder and remove items. | Focus does not move. | all | DISCLOSURE-GROUP-006 focus outside the group is never touched | 1 |
| DISCLOSURE-GROUP-006 | Dynamic invalidity, listbox precedent | Insert an item whose key duplicates `a`. | One reported error (consumed), `data-ui-ready` still `"true"`, existing items keep working and bound; removing the duplicate recovers and binds new items. | all | DISCLOSURE-GROUP-006 a duplicate key arriving later is reported once | 1 |
| DISCLOSURE-GROUP-006 | Identity changes | Change `b`'s `data-ui-key` to `x` where `x` is in the set; and to `y` which is not. | The item takes the expansion of its new key at the next refresh. | all | DISCLOSURE-GROUP-006 a changed key follows its new expansion | 1 |
| DISCLOSURE-GROUP-006 | Remount identity | Replace item `b` with a new element with the same key. | The new element appears with `b`'s expansion; no request or change event. (CG-01) | all | DISCLOSURE-GROUP-006 a re-created child inherits its key's expansion | 1 |
| DISCLOSURE-GROUP-006 | Brief 006 "without leaking listeners" | Insert and remove 20 items; call `refresh()` between rounds. | Resource diagnostics (read through the shared entry) equal the baseline after the rounds. | all | DISCLOSURE-GROUP-006 insert and remove cycles do not leak | 1 |
| DISCLOSURE-GROUP-006 | Stale item | Remove `a`; call `a.expand()` and click its detached trigger from a script. | No group request, no change, no error. | all | DISCLOSURE-GROUP-006 a removed child can no longer affect the group | 1 |
| DISCLOSURE-GROUP-007 | Brief 007 | Outer group, an item whose panel holds an inner group; press an inner item. | Only the inner group emits request and change (target is the inner group); the outer group's set and log are unchanged. | all | DISCLOSURE-GROUP-007 inner requests do not reach the outer group | 1 |
| DISCLOSURE-GROUP-007 | Brief 007 | Press an outer item with the inner group expanded. | The inner set is unchanged and no inner event fires. | all | DISCLOSURE-GROUP-007 outer requests do not change the inner set | 1 |
| DISCLOSURE-GROUP-007 | Section 5.4 | Outer group `disabled`; inner group not. | Inner items stay enabled (only the outer's own items are disabled). | all | DISCLOSURE-GROUP-007 disabling the outer group does not disable the inner | 1 |
| DISCLOSURE-GROUP-007 | Identity boundary | Same keys (`a`, `b`) in both groups; set `expandedKeys` on each independently. | Sets and projections are independent. | all | DISCLOSURE-GROUP-007 equal keys in nested groups do not collide | 1 |
| DISCLOSURE-GROUP-007 | Section 2.2 | A plain `ui-disclosure` (no group of its own) inside an outer item's panel; press it. | The outer group does not claim or write it, does not consume its request (boolean `value` reaches `document`), and its own uncontrolled commit proceeds. | all | DISCLOSURE-GROUP-007 a nested plain disclosure is not claimed | 1 |
| DISCLOSURE-GROUP-007 | Brief 007; preserved inner state | Collapse and re-expand the outer item holding an expanded inner group. | The inner set and projections are unchanged. | all | DISCLOSURE-GROUP-007 a collapsed outer panel keeps the inner set | 1 |
| DISCLOSURE-GROUP-007 | Section 5.3 | Focus an inner item's trigger; reorder the outer items. | Exactly one focus write restores the same element (the inner and outer groups do not compete). | all | DISCLOSURE-GROUP-007 nested groups restore focus once | 1 |
| DISCLOSURE-GROUP-008 | Brief 008 | Uncontrolled single: in one script call `a`'s and then `b`'s trigger `click()`. | Requests `['a']` then `['b']` (the second computed from the committed `{a}`); changes `['a']` then `['b']` in order; final `{b}`. | all | DISCLOSURE-GROUP-008 two requests in one turn serialise in single mode | 1 |
| DISCLOSURE-GROUP-008 | Brief 008 | Uncontrolled multiple: same. | Requests `['a']` then `['a','b']`; final both open. | all | DISCLOSURE-GROUP-008 two requests in one turn serialise in multiple mode | 1 |
| DISCLOSURE-GROUP-008 | Brief 008; shared rules section 4 | Controlled single: both clicks in one script; the host answers (1) synchronously inside each request listener, (2) afterwards with the first set then the second, (3) afterwards with the second then the first. | (1) final `{b}`, requests `['a']` then `['b']`; (2) final `{b}`; (3) final `{a}`; each final state is a valid single-mode set. | all | DISCLOSURE-GROUP-008 controlled requests in one turn resolve to the last answer | 3 |
| DISCLOSURE-GROUP-008 | Shared rules section 4 | The request listener calls `toggleKey('c')`. | The command is queued behind the current step: order is request A, commit A, request C, commit C; final set deterministic. | all | DISCLOSURE-GROUP-008 a command issued in a request listener is queued | 1 |
| DISCLOSURE-GROUP-008 | Shared rules section 7 | The request listener assigns `.options` with `allowsMultipleExpanded` toggled. | The in-flight commit is stale and ignored: no change event; the new snapshot is in force. | all | DISCLOSURE-GROUP-008 a synchronous update invalidates the pending commit | 1 |
| DISCLOSURE-GROUP-008 | Lifecycle race | The request listener removes the group from the document. | No commit, no change, no error; resource baseline after removal. | all | DISCLOSURE-GROUP-008 removal during a request commits nothing | 1 |
| DISCLOSURE-GROUP-008 | Competing event paths | Custom: fragment navigation reveal of `b` and a press on `a` in one task. | Both requests are emitted and each is computed from the committed set at the time; the final set is valid. | all | DISCLOSURE-GROUP-008 a reveal and a press in one turn both resolve | 1 |
| DISCLOSURE-GROUP-009 | Brief 009; browser contract upgrade | Reserved tag subclass: set `.options` (with `defaultExpandedKeys`) and item options before definition, then define. | The recovered options apply; items attach with the right state; no request. | all | DISCLOSURE-GROUP-009 properties assigned before upgrade are recovered | 1 |
| DISCLOSURE-GROUP-009 | Brief 009; CG-01 | Items attached and uncontrolled first; the group element (reserved tag) is defined afterwards. | The group adopts every item (set decides, requests are answered); or, under option C, a reported error and `data-ui-ready="false"`. (CG-01) | all | DISCLOSURE-GROUP-009 a group defined after its items adopts them | 1 |
| DISCLOSURE-GROUP-009 | Shared rules section 6 | `.options = { allowsMultipleExpanded: true, disabled: true }` then `.options = {}`. | Omitted fields revert: `disabled` false, multiplicity false (an uncontrolled multi-set trims). | all | DISCLOSURE-GROUP-009 an options replacement reverts omitted fields | 2 |
| DISCLOSURE-GROUP-009 | Conventions section 4 | `allows-multiple-expanded` attribute with explicit option `false`; later attribute removal and re-addition. | Explicit field wins at first attach; a later attribute change updates the field. | all | DISCLOSURE-GROUP-009 option and attribute precedence | 2 |
| DISCLOSURE-GROUP-009 | Brief 009 "synchronous reconciliation" | Assign `.options` (set change) and read each item's `aria-expanded` in the same script. | Already updated when the assignment returns. | all | DISCLOSURE-GROUP-009 an options update reconciles synchronously | 1 |
| DISCLOSURE-GROUP-009 | Brief 009 "without duplicate user requests" | Attach, update, refresh, move the group (disconnect and reconnect) with an event log. | No request and no change event is ever emitted by the lifecycle. | all | DISCLOSURE-GROUP-009 the lifecycle emits no requests | 1 |
| DISCLOSURE-GROUP-009 | Idempotent refresh | After a settle, call `refresh()` while recording mutations on the group and the items. | No attribute or option write happens (no mutation records from the group). | all | DISCLOSURE-GROUP-009 refresh without changes writes nothing | 1 |
| DISCLOSURE-GROUP-009 | `structure()` is empty; late parts | Group ready with zero items, then items arrive; uncontrolled set `['a']` default. | The group handle is not recreated (readiness never drops to `"false"`); the set is applied to the arriving `a`. (CG-01) | all | DISCLOSURE-GROUP-009 late children never reattach the group | 1 |
| DISCLOSURE-GROUP-010 | Brief 010; K28 | Uncontrolled group with `b` open; move the group element to another parent (disconnect and reconnect). | `b` is still open; items reattach with the right state; no request or change event. | all | DISCLOSURE-GROUP-010 an uncontrolled set survives reconnection | 1 |
| DISCLOSURE-GROUP-010 | Brief 010 | Controlled group, then reconnect after the host changed `expandedKeys` while detached. | The host's snapshot applies; nothing is preserved. | all | DISCLOSURE-GROUP-010 a controlled group preserves nothing | 1 |
| DISCLOSURE-GROUP-010 | Shared rules section 5 | Direct attachment on a connected root; attach again; attach on a detached element. | The second throws `disclosure-group is already attached`; the third throws `attachdisclosure-group requires a connected root`; no residue (`data-ui-root` absent after a failed attach). | all | DISCLOSURE-GROUP-010 duplicate and detached attachment are rejected | 2 |
| DISCLOSURE-GROUP-010 | Brief 010 "obsolete handle" | Destroy a handle, attach a new one on the same root, call the old handle's `update`, `toggleKey`, `refresh`, `destroy`. | The old handle does nothing and cannot affect the new attachment; destroy is idempotent. | all | DISCLOSURE-GROUP-010 an obsolete handle cannot affect a replacement | 1 |
| DISCLOSURE-GROUP-010 | Brief 010 stale async | Controlled group removed (fixture replacement) with the host's answer pending; mount a replacement with the same keys; then run the old answer. | The replacement is unaffected and has no duplicated request. | all | DISCLOSURE-GROUP-010 a late answer cannot reach a replacement | 1 |
| DISCLOSURE-GROUP-010 | Section 5.8 | Direct group disabled with `b` own-disabled; `destroy()` with items still connected. | The group's `disabled: true` is gone from every item, `b` stays disabled by its own; items keep their last expansion and stay controlled (documented limitation, CG-08). | all | DISCLOSURE-GROUP-010 destroy restores what the group wrote | 1 |
| DISCLOSURE-GROUP-011 | Brief 011 | Two sibling groups with the same keys; act on each. | Sets, events and focus are independent. | all | DISCLOSURE-GROUP-011 two groups stay isolated | 1 |
| DISCLOSURE-GROUP-011 | Brief 011 "last-owned writes" | Direct attach, host changes `data-ui-state` on the root, then `destroy()`. | The host's value is kept; the controller's own `data-ui-root` is removed; an untouched `data-ui-state` is removed. | all | DISCLOSURE-GROUP-011 destroy restores only last-owned writes | 1 |
| DISCLOSURE-GROUP-011 | Section 5.1 | Host-authored `role`, `aria-label`, `class`, `data-x` on the group and items through attach, updates and destroy. | Never changed by the group. | all | DISCLOSURE-GROUP-011 host attributes are never written | 1 |
| DISCLOSURE-GROUP-011 | Section 5.6 | Throughout a scenario, inspect `style` on the group and items and the harness style audit. | The group writes no inline style anywhere (item size properties belong to the items and appear only on panels). | all | DISCLOSURE-GROUP-011 the group writes no style | 1 |
| DISCLOSURE-GROUP-012 | Brief 012 | Six scenario functions S1 (single toggle), S2 (multiple), S3 (controlled refusal), S4 (disabled), S5 (dynamic children with focus), S6 (nested), each run as an independent case in the first pass in order S1 to S6, and again in a second pass in order S6 to S1, on the same page, replacing only `innerHTML`. | After each case the shared reset and resource assertions return to the recorded baseline, and the scenario's own end state is identical in both passes (same set, same projections). | all | DISCLOSURE-GROUP-012 scenario S<n> repeats cleanly in pass <1\|2> | 12 |
| DISCLOSURE-GROUP-101 | Section 3.3 | Press `a`; capture the group request on the group and on `document`. | Dispatched from the group root; `bubbles`, `composed`, `cancelable` true; `detail` has exactly `value`, `key`, `reason` and (item-originated) `originalEvent`. | all | DISCLOSURE-GROUP-101 the group request has the declared shape | 1 |
| DISCLOSURE-GROUP-101 | P-G3, CG-02 | Press `a`; a `document` listener records every `ui-expanded-request`. | Only the group-level event reaches `document` (`target` is the group, `value` is an array); the item's boolean request is consumed. | all | DISCLOSURE-GROUP-101 item requests do not leave the group | 1 |
| DISCLOSURE-GROUP-101 | Shared rules section 7 | Controlled, refused request pressed twice; and a refused uncontrolled one. | One request per eligible action even when the host refuses; none for a disabled one. | all | DISCLOSURE-GROUP-101 one request per eligible action | 1 |
| DISCLOSURE-GROUP-102 | Section 3.1 | Uncontrolled; the listener calls `preventDefault()` on the request. | Nothing changes, no change event, items unchanged. | all | DISCLOSURE-GROUP-102 a cancelled request changes nothing | 1 |
| DISCLOSURE-GROUP-102 | Disclosure P-02 | [N,C] Uncontrolled platform reveal (fragment or `details.open = true`) cancelled by the listener. | The platform state is restored (hidden again or `open` written back). | all | DISCLOSURE-GROUP-102 a cancelled platform reveal is reverted | 2 |
| DISCLOSURE-GROUP-102 | Section 3.1 direct attach | `onExpandedRequest` returns `false`, then `undefined`. | `false` cancels; `undefined` proceeds and commits. | all | DISCLOSURE-GROUP-102 a callback can cancel an uncontrolled request | 1 |
| DISCLOSURE-GROUP-102 | Shared rules section 7 | Controlled; the listener calls `preventDefault()`. | Ownership is unchanged: the group still waits for the host's `expandedKeys`. | all | DISCLOSURE-GROUP-102 cancelling in controlled mode does not replace the host | 1 |
| DISCLOSURE-GROUP-103 | Section 3.3 | Press `a`; capture the change. | Dispatched from the group, non-cancelable, `bubbles`, `composed`; `detail` `{value, key, reason}`; exactly one per accepted commit. | all | DISCLOSURE-GROUP-103 the change event has the declared shape | 1 |
| DISCLOSURE-GROUP-103 | Conventions section 4 | Attach, `update()`, reconnect, controlled acceptance, cancelled request. | No change event in any of them. | all | DISCLOSURE-GROUP-103 change fires only after an accepted commit | 1 |
| DISCLOSURE-GROUP-103 | Section 6.1 rule 5 | In the change handler read each item's `expanded`, `aria-expanded` and the group's `expandedKeys`. | All show the committed state, including the item that originated the request. | all | DISCLOSURE-GROUP-103 change is delivered after every item shows the commit | 1 |
| DISCLOSURE-GROUP-103 | Section 3.3 order | Request handler reads `expandedKeys`; change handler reads it again. | Old value in the request, new value in the change; the request precedes the change. | all | DISCLOSURE-GROUP-103 request precedes commit precedes change | 1 |
| DISCLOSURE-GROUP-103 | Section 3.3 | `toggleKey('a')`, `setExpandedKeys(['b'])`. | Reasons `command`; `key` `'a'` then `null`. | all | DISCLOSURE-GROUP-103 command changes carry the command reason | 1 |
| DISCLOSURE-GROUP-104 | Section 4 rule 2; section 3.1 ordering | Set `{z, b, a}` where `z` has no item; toggle `c`. | Event `value` is mounted keys in document order then unmounted keys: `['a','b','c','z']` (mounted `a`,`b`,`c`; unmounted `z`). `z` is never dropped. | all | DISCLOSURE-GROUP-104 unmounted keys are kept and ordered last | 1 |
| DISCLOSURE-GROUP-104 | Section 3.3 | Mutate the set returned by `expandedKeys`. | The group is unaffected; the next read returns a fresh set. | all | DISCLOSURE-GROUP-104 the readout is a copy | 1 |
| DISCLOSURE-GROUP-104 | Section 3.1 | Assign `expandedKeys` as an array, mutate the array. | No effect on the group. | all | DISCLOSURE-GROUP-104 host collections are copied | 1 |
| DISCLOSURE-GROUP-104 | Section 3.1 | Controlled multiple `['a','a','b']`. | Equivalent to `['a','b']`. | all | DISCLOSURE-GROUP-104 duplicate keys collapse | 1 |
| DISCLOSURE-GROUP-105 | Disclosure P-02 | Custom, single, `a` open: fragment navigation into `b`'s collapsed panel (uncontrolled). | Request reason `find`, value `['b']`; accepted: `b` open and `a` closed (single mode is enforced for a reveal). | all | DISCLOSURE-GROUP-105 a find reveal obeys single expansion | 1 |
| DISCLOSURE-GROUP-105 | Disclosure P-02 | Native, single, `a` open: script `details.open = true` on `b`. | Request reason `native`, value `['b']`; accepted: exchange as above. | all | DISCLOSURE-GROUP-105 a native open obeys single expansion | 1 |
| DISCLOSURE-GROUP-106 | Section 3.3 | Uncontrolled single and multiple: `toggleKey('a')` on, off; a different key. | Single replaces; multiple adds; reason `command`; one request and change each. | all | DISCLOSURE-GROUP-106 toggleKey toggles by key | 2 |
| DISCLOSURE-GROUP-106 | Section 3.3 | Controlled `toggleKey('a')`. | Only a request; no state change until the host answers. | all | DISCLOSURE-GROUP-106 toggleKey in controlled mode only asks | 1 |
| DISCLOSURE-GROUP-106 | Section 3.3 | `setExpandedKeys(['b'])`, then `setExpandedKeys(['b'])` again, then `setExpandedKeys([])`. | One reconciliation per change; `key` null; the repeat is ignored (no request). | all | DISCLOSURE-GROUP-106 setExpandedKeys replaces the set | 1 |
| DISCLOSURE-GROUP-106 | P-G2 | Single mode `setExpandedKeys(['a','b'])`. | Throws `TypeError`; no request; state unchanged. | all | DISCLOSURE-GROUP-106 an inconsistent set throws | 1 |
| DISCLOSURE-GROUP-106 | Section 3.3 | `toggleKey(1)`, `setExpandedKeys('ab')`, `setExpandedKeys([1])`. | Each throws `TypeError`. | all | DISCLOSURE-GROUP-106 invalid command arguments throw | 1 |
| DISCLOSURE-GROUP-106 | Section 3.3 | Commands on a group that is not attached (detached element, destroyed handle). | Ignored; `expandedKeys` is empty; no error. | all | DISCLOSURE-GROUP-106 commands on an unattached group are ignored | 1 |
| DISCLOSURE-GROUP-107 | Section 3.1 validation | Table: `expandedKeys` of `null`, `'a'`, `5`, `['a', 5]`, `['']` set in the first snapshot, and through `update` on a live group. | First snapshot: attach fails (`reportError`, unready). Live: the setter throws and the previous snapshot stays. | all | DISCLOSURE-GROUP-107 invalid expandedKeys are rejected | 5 |
| DISCLOSURE-GROUP-107 | Section 3.1 | `defaultExpandedKeys` of `null` and `'a'`. | Rejected as above. | all | DISCLOSURE-GROUP-107 invalid defaultExpandedKeys are rejected | 2 |
| DISCLOSURE-GROUP-107 | Section 3.1 | `allowsMultipleExpanded: 'yes'`, `disabled: 1`. | Rejected. | all | DISCLOSURE-GROUP-107 non-boolean flags are rejected | 2 |
| DISCLOSURE-GROUP-107 | Section 3.1 | `onExpandedRequest: 1`, `onExpandedChange: 'x'` (direct attachment). | `TypeError` naming the option. | all | DISCLOSURE-GROUP-107 non-function callbacks are rejected | 2 |
| DISCLOSURE-GROUP-107 | P-G2 | Controlled `expandedKeys: ['a','b']` with single mode; and `update` flipping `allowsMultipleExpanded` to `false` while the controlled keys still have two. | Rejected; the group keeps working. | all | DISCLOSURE-GROUP-107 a controlled snapshot must be consistent | 1 |
| DISCLOSURE-GROUP-107 | D-038 | After a refused `.options` assignment, press an item. | The previous snapshot is in force and the group works. | all | DISCLOSURE-GROUP-107 a refused update keeps the previous snapshot | 1 |
| DISCLOSURE-GROUP-108 | Section 5.5; K07 | Item with a mutation recorder from before the group connects (`suite.mount` initialise). | The item attaches once with its final `aria-expanded` (no flip); `item.options.expanded` is boolean from the first read. | all | DISCLOSURE-GROUP-108 items are controlled from their first attachment | 1 |
| DISCLOSURE-GROUP-108 | Section 5.1 write set | Items with `panelRole: 'region'`, `skipAnimation: true` and a host-set `disabled`; group disabled then enabled. | Those host fields survive every group write; only `expanded` and `disabled` are written. | all | DISCLOSURE-GROUP-108 the group writes only expanded and disabled | 1 |
| DISCLOSURE-GROUP-108 | Disclosure C-05 | Host assigns `item.options = { panelRole: 'region' }` (no `expanded`). | Rejected (control mode); the setter throws and the group's ownership persists. | all | DISCLOSURE-GROUP-108 a host cannot take control of an item | 1 |
| DISCLOSURE-GROUP-108 | Section 5.8 | Move an item from group 1 into group 2 (same task). | Group 2 adopts it with its own set's expansion; group 1 no longer answers it (CG-01). | all | DISCLOSURE-GROUP-108 an item moved between groups follows its new group | 1 |
| DISCLOSURE-GROUP-108 | Section 5.8 | Remove an item and leave it detached; read `item.options` after the reconcile. | The pre-group snapshot is restored (no `expanded`, host `disabled` back). | all | DISCLOSURE-GROUP-108 a detached item is released | 1 |
| DISCLOSURE-GROUP-109 | Section 7 | Toggle the group `disabled` attribute; change nothing else. | Root `data-ui-state` is `disabled` exactly while disabled; item tokens independent. | all | DISCLOSURE-GROUP-109 the root carries disabled | 1 |
| DISCLOSURE-GROUP-109 | Section 7 | Remove the last item, then insert one. | `empty` appears and disappears; with disabled: `disabled empty` in canonical order. | all | DISCLOSURE-GROUP-109 the root carries empty for zero children | 1 |
| DISCLOSURE-GROUP-109 | Brief "an open child does not make the group open" | Open items; read the root. | No `expanded`, `open`, `data-ui-activity` or `data-ui-result` on the root. | all | DISCLOSURE-GROUP-109 an open child does not project onto the group | 1 |
| DISCLOSURE-GROUP-109 | Section 7 | [N,C] Items follow the set. | Each item's `expanded` token and `aria-expanded` / `details.open` equal `expandedKeys.has(key)` after every scenario step. | all | DISCLOSURE-GROUP-109 item projections follow the set | 2 |
| DISCLOSURE-GROUP-110 | Disclosure retained DOM; shared rules section 9 | A `<form>` around the group with a text input in each panel; fill all, collapse everything, submit state via `new FormData(form)`. | All entries present with their values whether panels are expanded or collapsed; collapsing and expanding by the group clears nothing. | all | DISCLOSURE-GROUP-110 collapsed panels stay in the form | 1 |
| DISCLOSURE-GROUP-110 | Disclosure P-12 | A custom trigger inside a form in a group; press it. | The form does not submit and the item toggles. | all | DISCLOSURE-GROUP-110 a trigger in a group never submits | 1 |
| DISCLOSURE-GROUP-111 | Disclosure presence; section 5.3 | Start a long exit animation on `a`'s panel (script), then press `b` in single mode. | The set changes at once (`b` open, request and change not delayed by the animation); `a`'s transition is the item's own. | all | DISCLOSURE-GROUP-111 the group does not wait for item exit animations | 1 |
| DISCLOSURE-GROUP-112 | Conventions section 4 | Direct attachment with callbacks: press an item. | `onExpandedRequest` and `onExpandedChange` receive the same details as the events; item events never reach the host root's ancestors. | all | DISCLOSURE-GROUP-112 callbacks mirror the events | 1 |
| DISCLOSURE-GROUP-112 | Section 3.3 | `update` with a new complete snapshot; `refresh`; `destroy` twice. | Update replaces everything; refresh reconciles; destroy is idempotent. | all | DISCLOSURE-GROUP-112 the direct handle follows the shared shape | 1 |
| DISCLOSURE-GROUP-112 | CG-01 | Direct attach over items that are already attached and uncontrolled. | Adopted: set decides, requests answered. (CG-01; under option C attach throws and nothing is changed.) | all | DISCLOSURE-GROUP-112 direct attachment adopts existing items | 1 |
| DISCLOSURE-GROUP-112 | Section 6.3 | Direct attach, then insert an item without calling `refresh()`, then call it. | The item is untouched until `refresh()`, then adopted. | all | DISCLOSURE-GROUP-112 a direct group needs refresh for new children | 1 |
| DISCLOSURE-GROUP-112 | Shared rules section 5 | Attach, press an item, destroy; remove the fixture. | Resource baseline restored; a request after destroy reaches the host as an ordinary item event. | all | DISCLOSURE-GROUP-112 a destroyed direct group releases everything | 1 |
| DISCLOSURE-GROUP-113 | Section 2.2 | A non-item element with `data-ui-key` inside the group. | Ignored (not a `ui-disclosure`). | all | DISCLOSURE-GROUP-113 only ui-disclosure elements are items | 1 |
| DISCLOSURE-GROUP-113 | Disclosure waiting item | An item whose panel arrives late. | It is registered and bound by the group while waiting; once its parts arrive it works as a member. | all | DISCLOSURE-GROUP-113 an item waiting for parts is still a member | 1 |
| DISCLOSURE-GROUP-114 | Documentation | `docs/components/disclosure-group.md` covers anatomy, options, events, the item interface and CG-01. | Documentation evidence only, reviewed by the orchestrator; no Playwright case. | n/a | n/a | 0 |

## 9. Assignment boundary

Allowed files (from `assignments-disclosure-group.json`):

* `packages/design-system/src/behaviours/disclosure-group/` (more files in the directory are allowed: `index.ts`, `machine.ts`, `focus.ts`, `options.ts`)
* `packages/design-system/src/elements/disclosure-group.ts`
* `packages/design-system/tests/browser/disclosure-group.spec.js`
* `packages/design-system/docs/components/disclosure-group.md`
* `packages/design-system/docs/implementation/contracts/disclosure-group.md`
* `packages/design-system/docs/implementation/reports/disclosure-group.json`

Forbidden: everything in `forbiddenSharedPaths` of the assignment, including `src/internal/` (so the `events.ts` comment in CG-02 needs the orchestrator), `src/elements/base.ts`, `tests/browser/support/`, the `package.json` files, `src/index.ts`, the rest of `docs/implementation/`, and, by dependency rule, the integrated `disclosure` family (`src/behaviours/disclosure/`, `src/elements/disclosure.ts`: CG-01 option A needs the orchestrator). No React file is touched.

Element sketch (implementation phase, thin adapter): `DisclosureGroupElement extends UiElement<DisclosureGroupOptions, DisclosureGroupHandle>`; `static attributeOptions = { disabled: {key: 'disabled', type: 'boolean'}, 'allows-multiple-expanded': {key: 'allowsMultipleExpanded', type: 'boolean'} }`; `partsComplete()` returns `true`; `structure()` returns `[]`; `attachController` calls `attachDisclosureGroup(this, options)`; `eventOptions()` returns callbacks that `emit(this, 'ui-expanded-request', request)` (returning its boolean) and `emit(this, 'ui-expanded-change', change)`; `preserve()` returns `{defaultExpandedKeys: [...handle.expandedKeys]}` when uncontrolled and `{}` when controlled; commands `toggleKey`, `setExpandedKeys` and the `expandedKeys` getter proxy to `this.handle`; `register('ui-disclosure-group', DisclosureGroupElement)`. No `observedSubtreeAttributes` beyond the base set.

Commands (from a worktree root; `ln -s /Users/andy/dev/keel/node_modules node_modules` once):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43218 KEEL_TEST_OUTPUT=test-results/disclosure-group npx playwright test -c playwright.config.js tests/browser/disclosure-group.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43218 KEEL_TEST_OUTPUT=test-results/disclosure-group npx playwright test -c playwright.config.js tests/browser/disclosure-group.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/disclosure-group src/elements/disclosure-group.ts tests/browser/disclosure-group.spec.js
```

Required projects: chromium, firefox, webkit, one Playwright worker (D-048). Evidence outputs: the spec file, `docs/components/disclosure-group.md`, `reports/disclosure-group.json` in the `templates/worker-report.json` shape, and the passing three-engine run.

Blocked or contract-dependent items at dispatch: **CG-01** (items attached before the group) changes the integrated `disclosure` family under option A, or the group's own adoption mechanism under option B; without a decision the dynamic-insertion, late-definition and direct-attachment cases cannot be written. **CG-02** changes only the comment in `events.ts` (no new event name). **CG-03** fixes the timing of one notification. Nothing else needs a shared change.

## 10. Differences and approval

The worker cannot approve any of these. Authority is "proposed" until the orchestrator decides.

| ID | Difference or proposal | Source and Keel | Why | Authority | Affected cases |
| --- | --- | --- | --- | --- | --- |
| P-G1 | Keys are non-empty strings; a missing key is invalid; no generated key | Source `id?: Key` (`string \| number`), `id \|\|= useId()`. Keel: `data-ui-key` string, missing or empty or duplicate is `CollectionError` | Conventions section 3 (array position is never identity; keys required) | Existing convention | 001, 107 |
| P-G2 | A set that is inconsistent with single mode is refused | Source accepts more than one key in single mode and an effect trims to the first key (notifying `onExpandedChange`, also for a controlled group). Keel: `expandedKeys`, `defaultExpandedKeys` and `setExpandedKeys` with more than one key while `allowsMultipleExpanded` is false throw `TypeError`; a controlled snapshot must be consistent as a whole | `update()` may not emit requests (shared rules section 7), so a controlled group cannot ask the host to normalise; trimming silently would make the committed set differ from the host's value | Proposed (CG-04) | 001, 106, 107 |
| P-G3 | The source callback becomes a request and a change; item events are consumed | Source `onExpandedChange(Set)` fires on request when controlled and on a real change when uncontrolled and cannot refuse. Keel: cancelable `ui-expanded-request` always, plus `ui-expanded-change` for accepted uncontrolled commits only; both from the group root. An item's own `ui-expanded-request` is consumed at the group root | Shared rules sections 7 and 9; conventions section 4; one event name must not carry a boolean and a key set to the same listener | Proposed (CG-02) | 101, 102, 103 |
| P-G4 | No mount-time or update-time notification | Source's trim effect notifies after mount and after prop changes. Keel: `update()`, attach and reconnect emit nothing; flipping `allowsMultipleExpanded` to `false` with several keys committed trims the uncontrolled set silently | Conventions section 4 (notifications never come from `update()`) | Proposed | 003, 009 |
| P-G5 | Disabled gating is wider than the source's | Source: `isDisabled` only disables each trigger; `toggleKey`, `setExpandedKeys` and `beforematch` still change state. Keel: `disabled` also rejects commands and platform reveals; `toggleKey` on a disabled mounted item is rejected; the host's `expandedKeys` channel is not gated | Same rule as disclosure P-09 and the brief ("group disabling composes with child disabling") | Proposed | 005 |
| P-G6 | `expandedKeys: null` is invalid | Source: falsy `expandedKeys` is uncontrolled. Keel: only `undefined` is uncontrolled; `null` is a type error | Shared rules section 7 (`null` is controlled-empty only where the type permits it, and here it is not a key collection) | Proposed | 107 |
| P-G7 | Source selectors become tokens | `data-disabled` becomes the `disabled` token; `empty` is added for zero children; the source's `data-focus-visible-within` on items uses the platform selectors (disclosure P-06). No `expanded` or `open` on the group | Shared rules section 10; brief | Proposed | 109 |
| P-G8 | Focus continuity on removal and reorder | Source has none (React unmounts, focus falls to `body`). Keel: the group restores focus once when its holder is removed or moved (section 5.3) | Brief 006 ("recovers focus"); engines do not restore it (section 1) | Proposed (CG-06); new behaviour | 006, 007 |
| P-G9 | `ui-expanded-change` is delivered in the next task | Disclosure emits it synchronously. Keel group: next task, one per commit, in order | The originating item applies its state after the group's step (section 6.1 rule 5) | Proposed (CG-03) | 103, 008 |
| P-G10 | React-only members | `render`, `children` and render functions, `className` and `style` functions, `DisclosureGroupStateContext`, `suppressHydrationWarning` | Shared rules section 1 | Integration and appearance deferred | n/a |
| P-G11 | Items in a group are owned by the group | Item-level `default-expanded` and authored `open` are ignored; an item's own request and `onExpandedChange` host callback chain do not reach the host (the source calls `groupState.toggleKey(id)` and then the item's own `onExpandedChange`) | One owner of the expansion decision (brief: "Child disclosures report requests and observe the accepted group value") | Proposed | 001, 101 |
| P-G12 | The key set is a `string[]` in details and a `ReadonlySet<string>` in the readout | Source `Set<Key>` in the callback and the state | Event details are plain serialisable data; order is defined (section 3.1) | Proposed | 101, 104 |
| P-G13 | Dynamic invalid keys are reported, not thrown | After a successful attach a missing or duplicate key is reported once with `reportError`; the last valid state is kept | Listbox precedent (SD-12); an element cannot throw out of a microtask usefully | Proposed | 006 |

### Changes to existing Keel code

None in the group's own paths beyond new files. Registry and disclosure changes are only proposals (CG-01, CG-02). No React adapter, `src/index.ts` or `package.json` change is made by the worker; the orchestrator adds the `exports` entries.

## 11. Contract issues for the orchestrator

Each needs a decision before freeze. "Proposed interface" is exact.

### CG-01 Items that are already attached uncontrolled (blocking for dynamic children)

Control mode is fixed per attachment (disclosure C-05) and a `ui-disclosure` whose parts are complete attaches synchronously in its own `connectedCallback` (section 1). The group assigns `expanded` from its own `connectedCallback`, which runs first, so items that arrive **with** the group attach controlled. Three real cases arrive uncontrolled and cannot be switched with the item as built: (1) an item **inserted after** the group attached (dynamic children, brief 006, orchestrator note), (2) direct `attachDisclosureGroup` over items that are already connected, (3) the group element defined after its items (late module load). A group cannot be built for those without a change somewhere.

* **Option A (recommended): one-way migration in the item.** Disclosure machine row "`UPDATE`, control mode differs": accept when the item is uncontrolled and the new snapshot defines `expanded` (`controlled` becomes `true`, `inFlight = null`, APPLY(`expanded`, no request, no notify); the committed expansion becomes the host's value). The reverse (controlled to uncontrolled) stays rejected. Exact code touch: `behaviours/disclosure/machine.ts` line 125 guard and the handle's pre-send check; disclosure contract section 4 gains one sentence; `DISCLOSURE-111 an uncontrolled disclosure cannot become controlled` is rewritten to assert the migration and the opposite direction stays rejected. The group then adopts any item whose `item.options.expanded === undefined` at bind time by assigning `expanded`. Cost: a small change to a frozen family and its spec. Benefit: all three cases work with no DOM movement, no flash beyond the item's first uncontrolled paint, and the group needs no ordering contract between module imports.
* **Option B: adoption by a transient move, no disclosure change.** For an uncontrolled-attached item the group does `const next = item.nextSibling; parent.removeChild(item); item.options = {...item.options, expanded}; parent.insertBefore(item, next)`. The item disconnects (its controller is destroyed, preserving its uncontrolled value) and reconnects controlled. Cost: it moves host DOM (against "controllers do not reorder or replace host-owned children" in the letter), restarts anything stateful inside the panel (iframes, media, nested components), loses focus (the focus rule in 5.3 then restores it) and produces mutation churn that every observer sees.
* **Option C: do not support it.** Attach throws or reports `TypeError: disclosure-group item "k" attached before its group; assign options.expanded before it connects`, and dynamic children require the host to set `item.options = {expanded: false}` before inserting. The matrix rows marked `(CG-01)` become cases that assert the report. Cheapest, but brief 006 (dynamic insertion) is then only met for hosts that cooperate.
* **Option D (complements A or B, covers only insertion):** `DisclosureElement.attachController` asks `this.closest('ui-disclosure-group')?.itemOptions?.(this)` for `{expanded, disabled}` before attaching. No help for direct attachment or late definition, and adds a reverse dependency from the item to the group's tag.

Recommendation: option A. The matrix is written so that its cases are identical under A and B.

### CG-02 Event vocabulary: group request and change, and item events consumed

`ui-expanded-request` and `ui-expanded-change` are registered (D-051); no new name is needed. The registry text already says `value` may be "a key set for a group or tree". Proposed edit to the comment in `events.ts` (orchestrator-owned): `{value: boolean | string[], key: string | null, reason, originalEvent?}`; `value` is a `string[]` for a group (the complete resulting key set, mounted keys in document order then unmounted keys). Decision requested: the group **consumes** an item's own request (`preventDefault()` and `stopPropagation()` at the group root) so that listeners above the group never receive a boolean `value` for a grouped item. Alternative: let it propagate and require hosts to filter on `event.target` (as the disclosure contract's coordinator example does). The alternative leaves the same event name carrying two value types to one listener, and nested groups depend on host discipline. Cases 101 (item requests do not leave the group) and 007 (a nested plain `ui-disclosure` is not consumed) assert the recommended choice.

### CG-03 Timing of `ui-expanded-change`

Proposed: delivered in the next task after the commit (counted `scope.task`), one event per commit in commit order (section 6.1 rule 5). Reason: when the commit comes from an item request, the originating item is mid-step and applies its new expansion only after the group's step; a synchronous change event would be observed with that item still collapsed. Alternative: emit synchronously and document that the originating item has not yet projected the change (hosts read `expandedKeys`, not the item). Cases 103 and 008 assert the next-task rule.

### CG-04 Inconsistent sets in single mode

Proposed (P-G2): refuse with `TypeError`. The source trims to the first key with a notification, which a Keel `update()` cannot reproduce because `update()` never emits a request. Alternatives: trim defaults silently at attach and refuse only controlled snapshots and commands; or trim everything silently (then a controlled group's committed set differs from the host's value, contradicting shared rules section 7). Decision requested.

### CG-05 Keys

Proposed: non-empty strings only (P-G1). Alternative: also accept numbers and stringify them (the source's `Key`). The numeric-looking-string case would then collide with numbers. Not needed by any requirement.

### CG-06 Focus continuity is new behaviour

Brief 006 requires "recovers focus" for removing or reordering open children; the source does nothing. Proposed: section 5.3 (listbox pattern). It writes focus only when focus is lost to `body`, `documentElement` or `null`. Confirm the scope, in particular the recovery order after removal (following item, then preceding, then nothing) and that restoring the same element after a reorder is wanted.

### CG-07 Disabled composition through the item's snapshot

Proposed: the group writes `disabled: true` into the item's `.options` while disabled and restores the host's original field afterwards; it re-asserts the field on every reconcile (the item lifecycle composes an attribute change over an explicit option, and an `OPTIONS` assignment resets that override). Alternative: a `groupDisabled` option on the item (disclosure change) so an item's own `disabled` and the group's never share a field. Not needed if the proposal is accepted.

### CG-08 Releasing a controlled item

A controlled item cannot return to uncontrolled while attached. Consequences: after a direct `destroy()` with connected items, or an item moved out to a plain container, the item stays controlled at its last value and its requests are unanswered (they reach the host as ordinary item events). Section 5.8 restores everything except `expanded`, and restores `expanded` too when the item is detached. Proposed: accept as a documented limitation; a controlled to uncontrolled migration would need the same item change as CG-01 in the other direction. Decision requested only if the limitation is unacceptable.

### CG-09 Element module and import order

Proposed: `elements/disclosure-group.ts` does not import `elements/disclosure.ts`; the documentation tells hosts to import both. With CG-01 option A the order is irrelevant. With option C the group module must be imported before the disclosure module for pre-existing markup (the group upgrades first, parent before children).

### CG-10 Reserved tag subclass for the upgrade case

The upgrade case registers a subclass of the exported production class under a reserved tag. The element module must export `DisclosureGroupElement`, which it does (conventions section 6).

### Not issues

Keyboard: the source adds none, so none is added (confirmed from the verbatim source). Engine behaviour the contract relies on is recorded in section 1; if a case disagrees in an engine during implementation I will return the exact case and observation instead of weakening a requirement.

## 12. Status

Draft for review. `contract-ready` is not set.

Requirement coverage by browser case (computed from the matrix above):

**150 matrix rows, 149 of them browser rows producing 194 named browser cases** once `[N,C]`, table-driven and generated rows are expanded (DISCLOSURE-GROUP-114 is documentation evidence and has no Playwright case). Every title begins with its requirement ID. Brief requirements 001 to 012 are expanded into 135 independently observable cases; the requirements resolved by this contract are 59 cases: 101 request protocol, 102 cancellation, 103 change notification, 104 key-set semantics, 105 platform reveals under single expansion, 106 commands and readouts, 107 option validation, 108 item control assignment, 109 projections, 110 forms, 111 presence, 112 direct attachment, 113 item structure, 114 documentation evidence.

| Requirement | Rows | Cases |
| --- | --- | --- |
| DISCLOSURE-GROUP-001 | 11 | 16 |
| DISCLOSURE-GROUP-002 | 9 | 12 |
| DISCLOSURE-GROUP-003 | 7 | 7 |
| DISCLOSURE-GROUP-004 | 14 | 18 |
| DISCLOSURE-GROUP-005 | 11 | 16 |
| DISCLOSURE-GROUP-006 | 15 | 17 |
| DISCLOSURE-GROUP-007 | 7 | 7 |
| DISCLOSURE-GROUP-008 | 7 | 9 |
| DISCLOSURE-GROUP-009 | 8 | 10 |
| DISCLOSURE-GROUP-010 | 6 | 7 |
| DISCLOSURE-GROUP-011 | 4 | 4 |
| DISCLOSURE-GROUP-012 | 1 | 12 |
| DISCLOSURE-GROUP-101 | 3 | 3 |
| DISCLOSURE-GROUP-102 | 4 | 5 |
| DISCLOSURE-GROUP-103 | 5 | 5 |
| DISCLOSURE-GROUP-104 | 4 | 4 |
| DISCLOSURE-GROUP-105 | 2 | 2 |
| DISCLOSURE-GROUP-106 | 6 | 7 |
| DISCLOSURE-GROUP-107 | 6 | 13 |
| DISCLOSURE-GROUP-108 | 5 | 5 |
| DISCLOSURE-GROUP-109 | 4 | 5 |
| DISCLOSURE-GROUP-110 | 2 | 2 |
| DISCLOSURE-GROUP-111 | 1 | 1 |
| DISCLOSURE-GROUP-112 | 5 | 5 |
| DISCLOSURE-GROUP-113 | 2 | 2 |
| DISCLOSURE-GROUP-114 | 1 | 0 |

After the orchestrator resolves CG-01 to CG-10 and the differences in section 10, I will implement against the frozen text and produce the spec, the documentation and the report.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit e541a1d. These amendments override anything above that conflicts with them.

- **A-1 (CG-01, option A).** Implemented in the disclosure family (decision D-057, disclosure contract revision 3): an attached uncontrolled item accepts `update({expanded, ...})` and becomes controlled without a request or notification. Use it for items inserted later, a group defined after its items, and direct attachment over connected items. Merge the integration branch to get it.
- **A-2 (CG-02).** Approved: the group consumes item requests at its root and emits its own key-set request; the `ui-expanded-request` registry comment now documents `value` as boolean or `string[]`.
- **A-3.** CG-03 (change notification in the next task through `scope.task`), CG-05, CG-06 (recovery order: following item, preceding item, none), CG-07, CG-08 (documented limitation), CG-09 and CG-10 are approved.
- **A-4 (CG-04 changed, P-G2 withdrawn).** Source parity: in single mode a supplied set with more than one key is trimmed to its first key in document order (unmounted keys after mounted ones) rather than refused. Uncontrolled: commit the trimmed set and emit `ui-expanded-change` with reason `normalize`. Controlled: emit `ui-expanded-request` with the trimmed set and reason `normalize`, and keep the host's set until it answers. Add cases for both modes and for turning `allowsMultipleExpanded` off with several keys expanded.
- **A-5.** The remaining P-G items are recorded as orchestrator-classified compatibility differences, not user-approved deviations.
- **A-6.** Use `pointerPress`/`pointerPressAt` (D-047). Before implementing: delete your untracked draft of this contract, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control, from the implementation report.

- **R2-1 (style ownership).** The group writes no style. The spec's `styleOwnership` lists the items' own disclosure panel properties (`[data-ui-root="disclosure"] [data-ui-part="panel"]` → `--ui-disclosure-panel-width`, `--ui-disclosure-panel-height`), because the harness audits every inline style in the fixture.
- **R2-2 (A-4 timing).** The controlled `normalize` request and the uncontrolled `normalize` change are delivered in the next task, as for CG-03, guarded by generation.
- **R2-3 (transition table).** New row: a REQUEST or COMMAND arriving while an uncontrolled request is in flight is re-queued behind that request's COMMIT (`requeue` effect). The request effect always sends COMMIT or CANCELLED, even when a host listener throws.
- **R2-4.** On group release, detached items are restored in a microtask guarded by a per-attachment token so a same-task reconnect keeps its bindings; it holds nothing to release and cannot commit stale work.
