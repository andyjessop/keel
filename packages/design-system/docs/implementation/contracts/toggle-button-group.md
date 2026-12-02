# ToggleButtonGroup implementation contract

Status: **draft for orchestrator review, revision 0, not frozen.** Drafted by the `toggle-button-group` worker (attempt `toggle-button-group-1`) in Phase A. Nothing here is implemented or tested. The worker cannot approve its own omissions or differences. Every decision the orchestrator must make is labelled **G-n**, every shared-code change is labelled **S-n**, every proposed difference from the React Aria source is labelled **P-n**, and every engine fact that must be measured is labelled **EF-n**. They are collected in sections 0, 11 and 12.

Where the brief and the pinned source disagree, this contract follows the source unless a Keel policy document (conventions, decisions, frozen contracts) settles otherwise, and it names the disagreement in section 0.

## 0. Decisions needed from the orchestrator

Nothing in this list blocks drafting. Each item needs an answer before the contract is frozen. The recommendation is the worker's, not an approved position. The first three matter most, because they change what the group does with keyboard focus and with item ARIA.

| ID | Item | Recommendation | If rejected |
| --- | --- | --- | --- |
| G-1 | **Keyboard and tab-stop model.** The brief asks for roving focus and "one sequential tab stop". The source does not use roving `tabindex`. It keeps every enabled item in the native tab order (the items are `<button>` elements, and the source writes no `tabindex` on them: `useToggleButtonGroupItem` in `useToggleButtonGroup.ts` 121-156, and `ToggleButton.tsx` 128-130), moves focus with a focus manager on arrow keys (`useToolbar.ts` 72-122), makes Tab jump to the first or last item before the browser moves on (`useToolbar.ts` 96-107), and restores the last focused item on keyboard re-entry (`useToolbar.ts` 126-146). The net effect is one effective tab stop, but through focus memory rather than `tabindex`. The brief's family note says arrow roving should follow `navigation.ts`, as tabs does. Tabs does use roving `tabindex` (`tabs.md`), so the source and the brief differ here. | Adopt the source model (section 6.2). Reuse `navigation.ts` for the key-to-move index and RTL mapping (`moveIndex`, `directionOf`) and the shared focusable helper S-2, but do not use `projectRoving`. "One sequential tab stop" is then the observable result of the Tab hop and focus memory, and cases 002k to 002n prove it per engine. A roving design would be a deliberate difference (P-14) with its own tab-order cases. | Roving tabindex: `projectRoving` on every item, `tabindex="-1"` on all but the active item, and roving focus memory in context. Requires a new difference row and changes cases 002k to 002n. |
| G-2 | **Home, End, PageUp and PageDown.** The brief's case 002 lists Home and End. The source toolbar handles only the arrow keys and Tab (`useToolbar.ts` 78-111). `navigation.ts` `moveForKey` maps Home, End and the page keys to moves, so using it unfiltered would add behaviour the source does not have. | Do not handle them. Cases 002i and 002j assert the source behaviour: focus does not move and the key is not prevented, so the engine's native default runs. If the orchestrator wants Home and End, it is a deliberate addition with its own difference row. | Add Home, End, PageUp and PageDown as a recorded addition (P-15). Cases 002i and 002j change to moves. |
| G-3 | **Single-mode item role and `aria-checked`, which conflicts with the toggle's `aria-pressed`.** The source gives each item `role="radio"` and `aria-checked` in single mode, and removes `aria-pressed` (`useToggleButtonGroup.ts` 141-148). The frozen toggle-button controller always writes `aria-pressed` from the committed value (toggle contract section 6, and `behaviours/toggle-button/index.ts` `commit`, lines 147-151). Two owners cannot write the same attribute. | Add an **internal** projection mode to the toggle controller (S-1): `pressed` (the default and the public behaviour) or `checked`, which writes `role="radio"` and `aria-checked` and removes `aria-pressed`. The mode is passed only by a named internal export that the group uses and that the package entry does not re-export. The public `attachToggleButton` contract does not change. **This is blocking:** the group cannot meet its single-mode semantics until S-1 lands. | Do not give single-mode items radio semantics, which would break the brief's requirement. Alternatively, the group rewrites ARIA after every toggle commit. That is rejected: two owners write one attribute, and the write order depends on which commit runs last. |
| G-4 | **Group-wide disabled writes native `disabled` on items.** The source disables every item through `isDisabled || state.isDisabled` (`useToggleButtonGroup.ts` 136), which reaches the native button as `disabled`. The toggle contract says the toggle never writes `disabled` (its O-7). | The group writes native `disabled` on an item only when the group is disabled and the item has no `disabled` attribute of its own. It records that it did so and removes only its own write on enable or destroy (`life.attr` and `life.restoreAttrs`). The toggle observes the change through its existing observer and never writes it. | A group-disabled item would need a toggle option, which toggle O-7 rejected. The alternative, visual-only disabled state, would let pointer and programmatic `click()` still activate the item. |
| G-5 | **Item key attribute.** The brief's markup uses `data-ui-value`. The conventions say collection items carry `data-ui-key`, and the toggle reads `data-ui-key` (`behaviours/toggle-button/index.ts` line 108). | `data-ui-key` is the canonical key. `data-ui-value` is accepted as a lower-priority alias through `scanCollection`'s `keyAttributes` option, the pattern tabs uses (decision D-052). The toggle's `key` readout reads only `data-ui-key`, so for a `data-ui-value`-only item it returns `null`. That is harmless: the group, not the toggle, owns the key. | Brief markup changes to `data-ui-key` only. |
| G-6 | **Single mode holds at most one key.** The brief states this. The source accepts several keys in single mode, leaves them all selected, and does not reconcile (`useToggleGroupState.ts` 64, 89). | Reject with `TypeError` when a single-mode group receives more than one key, at attach, `update`, or a mode change from multiple to single. Silently dropping keys would change the committed value without a notice. | Keep the first key in collection order on attach, and reject only at `update`. The reconciliation then needs its own notice rule. |
| G-7 | **Activation that cannot change the set.** The source calls `setSelectedKeys` with a new `Set` even when the contents are unchanged. `useControlledState` compares by reference, so `onSelectionChange` fires (`useControlledState.ts` 66 and 77; `useToggleGroupState.ts` 83-89, 89). Keel's listbox states the opposite: "A gesture whose result equals the current selection emits nothing" (`listbox.md`, ordering rules). | Follow the listbox precedent. An activation whose result equals the current set emits no `ui-value-request`, changes nothing and does not move focus. This is recorded as P-2. Cases 003j and 003k prove it. | Emit a request with the unchanged set, as the source does. Then `ui-value-change` still fires only for a real change. |
| G-8 | **Value shape in events and readouts.** The source uses `Set<Key>` (`useToggleGroupState.ts` 31). Keel's collection vocabulary uses keys in collection order (decision D-046, `selectionDetail` in `collection.ts` 215-221). | `string[]` in collection order, in event details, the direct callbacks and the `selectedKeys` readout. Internally the accepted value is a `Set`. | `Set<string>` in direct callbacks and events, with the array only in the element readout. |
| G-9 | **Request reason.** The item's request reason is `press` (toggle contract). Decision D-046 lists pointer, touch, pen, keyboard and virtual for collection families. | `'press'`, because the group's activation is a toggle activation and the toggle already reports `press`. | Use D-046's collection reasons. The group then needs to derive a reason from the native `pointerType`, which the toggle does not report. |
| G-10 | **Control-mode migration.** The brief asks for the one-way adoption (O-3, D-057) so the group can take over uncontrolled items. Adoption of an item's own attachment is not reachable: `native-button.ts` claims the button for its first attachment, so a second attachment throws "Toggle button is already attached" (toggle matrix 011). Group-level migration is still reachable. | Group-level: an `update` that supplies `selectedKeys` on an uncontrolled group adopts controlled mode with no request and no notice; the reverse throws `TypeError` (mirroring D-057). Item-level: no adoption. A standalone attachment on a group item is an invalid structure, reported and unready (G-17), until the host destroys it. | Allow the group to destroy and re-create the item attachment on adoption. That loses the item's press session and its preserved value, and the brief does not ask for it. |
| G-11 | **Keys whose items are absent.** The source never prunes `selectedKeys` when items change (`useToggleGroupState.ts` has no such logic). | Keep them (source parity, and the brief's "without inventing host acceptance"). A removed selected item's key stays in the accepted set and in the readout, and it reappears as selected if an item with that key returns. | Prune on the next scan. That changes the committed value without a request, which the shared rules forbid for controlled values and which would be a silent change for uncontrolled ones. |
| G-12 | **Focus after removal.** The source performs no recovery. If the focused item is removed, focus falls to the document body, and the stored last-focused element stays unusable (`useToolbar.ts` 133-134 comment and 137-145). | No recovery. The stored last-focused element is a reference, not a key, so a replacement element with the same key does not inherit focus (shared rules section 5: removed work must not transfer). The stored element is used only while it is connected and focusable. The brief's `activeKey` is therefore replaced by this element reference. | Store the key and restore focus to whatever element now carries it. That transfers focus to a different element, which the shared rules forbid. |
| G-13 | **Modality service for memory restore.** The source restores memory only when the last interaction was a keyboard one (`getInteractionModality() === 'keyboard'`, `useToolbar.ts` 141). Keel's equivalent is the shared modality service (`internal/modality.ts`, capability K04). The brief's capability list does not include K04. | Add K04 to the group's capabilities. It is observed, never duplicated: the group subscribes through `observeModality` and reads `currentModality`. No new behaviour is added to the service. | Restore memory on any re-entry. That differs from the source for pointer re-entry, and it is recorded as P-6. |
| G-14 | **Group projections.** The brief says "project selected on selected items, not a meaningless group selected flag". Keel's `empty` token has a family definition (conventions section 10). | The group root projects only `disabled` as a state token, and never `selected`. `empty` is omitted because a toggle group has no field semantics that the token would describe. Items project `selected`, `pressed` and `disabled`, through the toggle. | Project `empty` when the accepted set is empty. Harmless, but it adds a meaning the brief does not ask for. |
| G-15 | **Selection indicator.** The source's `SharedElementTransition` and `SelectionIndicatorContext` are presentational transitions that the source wraps around the items (`ToggleButtonGroup.tsx` 99, `ToggleButton.tsx` 139). Keel has no appearance in this phase (shared rules section 1). | No indicator part and no indicator state. Case 006h tests what the brief actually needs: that committed values and events do not wait for, or depend on, a presentational animation. It uses a host-owned `element.animate()` on an item, interrupts it during a click, and asserts that the request and commit still happen synchronously. | Mark the indicator behaviour not applicable with the reason above. This is the same outcome with a smaller test. |
| G-16 | **Arrow keys in single mode do not check the target.** In single mode the items are `role="radio"`, but the source's arrow keys only move focus (`useToolbar.ts` 78-95 select nothing). The WAI-ARIA Authoring Practices radio-group pattern expects the arrow keys to move focus and check the focused radio. Keel's radio-group uses native radios, whose arrow keys check the target. This group's items are buttons, so the source's focus-only behaviour is the one reproduced here. | Keep the source's focus-only arrows (the brief also asks that focus movement and selection stay independent). Record the mismatch as P-16 for the orchestrator. A single-mode group whose arrows check the focused item would be a deliberate difference, and it is the better choice for an ARIA radio group. | Adopt arrow-checks-focus, with a new difference row and its own cases. |
| G-17 | **Invalid collection after attachment.** Shared rules section 6 say an invalid structure is reported and leaves the element unready. A group has no required structural part. Dynamic items should update in place. | `structure()` returns the validity of the owned items: `null` when the collection is valid, otherwise the error text. Items may still change in place while valid, and a change between valid and invalid reattaches the group, which then fails or succeeds. Direct `refresh()` on an invalid collection reports the error through `reportError` and keeps the last valid registry. | Report the error on every refresh without changing the lifecycle. The element would then stay ready while invalid, which breaks the shared rule. |
| G-18 | **No group focus method.** The source group has none, and a `div` root is not focusable. | No `focus()` on the group. Hosts focus an item directly. The inherited `HTMLElement.focus()` on the element is a no-op. Adding a method would be an invented API. | Add `focus()` that focuses the selected or first enabled item, as a recorded addition. |
| G-19 | **Key type.** The source `Key` is `string | number` (`@react-types/shared` `key.d.ts` 13). Keel identities are `data-ui-key` strings. | Keys are strings only. A number, including in `selectedKeys`, is a `TypeError`. | Accept numbers and convert them to strings. That makes `1` and `"1"` one key, which the source does not do. |
| G-20 | **Direction.** The source takes direction from `useLocale()` (`useToolbar.ts` 67). Keel's shared navigation reads the computed direction of an element (`directionOf` in `navigation.ts`, which follows `dir`). | Use `directionOf(root)` at each key press, so a `dir` change applies to the next key. This is recorded as P-12 because a locale with no `dir` attribute is not read the same way. | Read a locale from the document. That needs a locale source that the shared services do not provide. |
| G-21 | **`selectedKeys: null`.** The source treats `null` as uncontrolled (`useToggleGroupState.ts` 64 uses a truthiness test). Keel's rule (conventions section 4 and shared rules section 7) says `null` is a controlled empty value only where the channel's type permits it, and `Iterable<Key>` does not. | `null` is a `TypeError`. | Treat `null` as uncontrolled, as the source does. That would make a host's `null` silently uncontrolled, which the conventions avoid. |

## 1. Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `toggle-button-group` |
| Public name | ToggleButtonGroup |
| Owned parts | `ToggleButtonGroup`: the group root (`ui-toggle-button-group`, or a direct root). The item part `toggle` (`[data-ui-part="toggle"]`) is owned by the toggle-button family. The group consumes it and does not redefine it. |
| Tag | `ui-toggle-button-group` (element adapter). Items are native `<button>` elements, so the group needs no item tag. |
| Element and behaviour modules | `src/elements/toggle-button-group.ts` (registers the tag), `src/behaviours/toggle-button-group/index.ts` (exports `attachToggleButtonGroup`). No React, CSS, theme or DOM imports in the behaviour module at module load. |
| Contract revision and hash | Revision 0 (draft). Hash not computed; the orchestrator computes it at freeze. |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (matches the assignment). |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (matches). |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (matches). |
| Brief | `docs/component-kit/components/toggle-button-group.md`, sha256 `1b18aec672cea662598d1f9073d5cd10a2145e3bbe367fb5218bdcd428bcc7d8` (matches). |
| Base commit | `f60af0254476abcbd6a2b7c8aedb9d0a9a268ebd` on branch `comp/toggle-button-group`. The toggle-button integration (`13e34c2`, extraction `b05328b`, correction `35afcc8`) is an ancestor of this base; checked with `git merge-base --is-ancestor`. |
| Pinned Adobe commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `ToggleButtonGroup`, `ToggleButtonGroupProps`, `ToggleButtonGroupRenderProps` (seeds). Behaviour: `useToggleButtonGroup`, `AriaToggleButtonGroupProps`, `useToggleButtonGroupItem`, `useToggleGroupState`, `ToggleGroupProps`, `ToggleGroupState`, `useToolbar` (toolbar behaviour inherited through the group's `groupProps`). |
| Source files read | `packages/react-aria-components/src/ToggleButtonGroup.tsx` (104 lines), `packages/react-stately/src/toggle/useToggleGroupState.ts` (100), `packages/react-aria/src/button/useToggleButtonGroup.ts` (156), `packages/react-aria/src/toolbar/useToolbar.ts` (160), `packages/react-stately/src/utils/useControlledState.ts` (84), `packages/react-aria-components/src/ToggleButton.tsx` (144), `packages/react-aria/src/button/useToggleButton.ts` (130), `packages/react-stately/src/toggle/useToggleState.ts` (91), `packages/react-aria/src/focus/FocusScope.tsx` (read at lines 880-1060, which hold the walker and the focus manager), `packages/react-aria/src/utils/isFocusable.ts` (65), and the source test `packages/react-aria-components/test/ToggleButtonGroup.test.js` (214). Cited as `file line` below. |
| Audit sections | "### ToggleButton and ToggleButtonGroup" (C07, C08); "## Control state projection register"; "### Common contract for this family"; "## Shared contracts" (Values, Interaction and focus, Availability, Composition). |
| Source slice | `packages/design-system/docs/implementation/slices/toggle-button-group.json` (23 records, 108 field entries, seeds `ToggleButtonGroup`, `ToggleButtonGroupProps`, `ToggleButtonGroupRenderProps`). Every inherited member is enumerated in section 3.3. |
| Dependencies | `toggle-button` (frozen revision 2, integrated at `13e34c2`). The group composes the item controller through its public `attachToggleButton`, except for the internal projection mode in S-1. |
| Capabilities | K02 (press, per item, through the toggle), K05 (roving or focus-move keyboard navigation, here the focus model of section 6.2, using `navigation.ts` helpers), K07 (controlled and uncontrolled value channel), K08 (stable keys), K09 (selection policy, `applySelection` semantics without its `'all'` value), K29 (public projection). **K04 is added** (G-13). |
| Implementation level | Level 4 composite interaction (the group coordinates selection and focus among several toggles). Items are toggle-button level 3 attachments. There is no native-only variant of the group: plain HTML radios or buttons cannot reproduce the single-selection rule or the focus model. |

## 2. Public anatomy

### 2.1 Plain markup

The group is a light-DOM container. Each item is a native `<button>` marked `data-ui-part="toggle"` with a `data-ui-key`. The brief's `data-ui-value` is accepted as an alias (G-5). Items may sit directly in the group or inside plain wrapper elements (`<div>`, `<span>`), but never inside another instance root (a `ui-*` element or a `[data-ui-root]`). A `ui-toggle-button` wrapper is an instance root, so the group excludes it (matrix 008i).

```html
<ui-toggle-button-group aria-label="Text alignment" selection-mode="single" orientation="horizontal">
  <button type="button" data-ui-part="toggle" data-ui-key="left">Left</button>
  <button type="button" data-ui-part="toggle" data-ui-key="centre">Centre</button>
  <button type="button" data-ui-part="toggle" data-ui-key="right">Right</button>
</ui-toggle-button-group>
<script type="module">
  import '@keel/design-system/elements/toggle-button-group';
</script>
```

A plain-markup group without any script is not enhanced. Its items are ordinary buttons with no `role`, so they are not a radio group. That is the native level 1 variant the source does not offer, and it is not a supported variant of this family.

### 2.2 Element initialisation with structured values

Structured values are properties, never attributes (conventions section 4). A controlled group sets `selectedKeys` on `.options` before first connection, and the element recovers that value if the property was set before the element upgraded (base `#recover`).

```html
<ui-toggle-button-group id="align" selection-mode="multiple"></ui-toggle-button-group>
<script type="module">
  import '@keel/design-system/elements/toggle-button-group';
  const group = document.querySelector('#align');
  group.options = {
    selectedKeys: ['left'],
  };
  group.addEventListener('ui-value-request', (event) => {
    if (!editor.canAlign()) {
      event.preventDefault(); // refused: the value stays as it was
      return;
    }
    editor.setAlignment(event.detail.value); // an array of keys in collection order
    group.options = { ...group.options, selectedKeys: event.detail.value }; // accepted synchronously
  });
</script>
```

The element replaces the three callbacks with DOM events, so a callback placed in `.options` is ignored on the element.

### 2.3 Direct attachment

```js
import { attachToggleButtonGroup } from '@keel/design-system/behaviours/toggle-button-group';

const group = document.querySelector('#align');
const handle = attachToggleButtonGroup(group, {
  defaultSelectedKeys: ['left'],
  selectionMode: 'single',
  onValueRequest({ value }) {
    return editor.canAlign();   // returning false refuses an uncontrolled change
  },
  onValueChange({ value }) {
    editor.setAlignment(value);
  },
});
// later
handle.update({ selectedKeys: ['right'], selectionMode: 'single' }); // a complete snapshot
handle.refresh();   // after ordinary DOM changes to the items
handle.destroy();   // idempotent
```

Direct attachment dispatches no DOM `ui-*` events. It calls the callbacks, and the element dispatches the events.

### 2.4 Parts, identities and boundaries

| Part | Selector | Cardinality | Identity | Notes |
| --- | --- | --- | --- | --- |
| Group root | the element, or the direct root | one | the element | Instance root while attached (`data-ui-root="toggle-button-group"`). |
| Item | `[data-ui-part="toggle"]` owned by the group | zero or more | `data-ui-key`, or the `data-ui-value` alias | Must be a native `<button>`. Each item is also a toggle-button attachment with `data-ui-root="toggle-button"`. |
| Nested boundary | any `[data-ui-root]` or `ui-*` element inside the group | host-owned | n/a | Excluded from the group's item query through `owned()` (`controller.ts` 36-47). |

Missing or invalid structure follows section 8.4: zero items is valid (matrix 001a and 001b), and invalid keys, a non-button item, or a duplicate key is an invalid collection.

### 2.5 Options

```ts
export type ToggleButtonGroupReason = 'press';

export interface ToggleButtonGroupRequest {
  readonly value: string[];          // the proposed selected keys, collection order (G-8)
  readonly reason: 'press';
  readonly originalEvent?: MouseEvent;
}
export interface ToggleButtonGroupChange {
  readonly value: string[];          // the accepted selected keys, collection order
  readonly reason: 'press';
}

export interface ToggleButtonGroupOptions {
  /** Controlled selection when not `undefined`. An iterable of string keys. Default: uncontrolled. `null`, a number, a non-iterable or a non-string key is a TypeError (G-19, G-21). */
  selectedKeys?: Iterable<string>;
  /** Uncontrolled initial value only. Default: no keys. Changes after attachment are ignored (section 8.1). */
  defaultSelectedKeys?: Iterable<string>;
  /** `single` (default) holds at most one key (G-6). `multiple` holds any number. */
  selectionMode?: 'single' | 'multiple';
  /** Default false. When true, an activation cannot leave the set empty (section 6.1, rule 6). Initial empty data is allowed. */
  disallowEmptySelection?: boolean;
  /** Default `horizontal`. Controls the arrow keys (section 6.2) and `aria-orientation`. */
  orientation?: 'horizontal' | 'vertical';
  /** Default false. Group-wide availability. Each item is disabled too, through its native `disabled` attribute (G-4). */
  disabled?: boolean;
  /** Direct attachment only. Cancelable. Returning `false` refuses an uncontrolled change. A throw is reported with `reportError` and does not refuse. */
  onValueRequest?: (request: ToggleButtonGroupRequest) => boolean | void;
  /** Direct attachment only. Accepted uncontrolled change only. */
  onValueChange?: (change: ToggleButtonGroupChange) => void;
  /** Direct attachment only. Press phases of an item, with the item element. */
  onPressPhase?: (detail: PressDetail, item: HTMLElement) => void;
}

export interface ToggleButtonGroupHandle extends Controller<ToggleButtonGroupOptions> {
  /** The accepted selection in collection order. Keys of absent items remain (G-11). */
  readonly selectedKeys: string[];
}

export function attachToggleButtonGroup(root: HTMLElement, options?: ToggleButtonGroupOptions): ToggleButtonGroupHandle;
```

`PressDetail` is re-exported from `internal/press` through the toggle module, as the toggle does. Unknown keys are ignored. Invalid values throw `TypeError` before any state changes, both in `attachToggleButtonGroup` and in `update()`: a non-boolean `disallowEmptySelection`, `disabled`, or a non-function callback; a `selectionMode` or `orientation` outside its enum; `selectedKeys` or `defaultSelectedKeys` that is not an iterable of strings; and a single-mode value with more than one key (G-6).

The element exposes `options` (the complete snapshot without the three callbacks), `refresh()`, and the read-only `selectedKeys` (a string array while attached, `null` while not). It has no `focus()` override (G-18).

Element scalar attributes, with presence semantics for booleans:

| Attribute | Option field | Type | Notes |
| --- | --- | --- | --- |
| `selection-mode` | `selectionMode` | enum `single` or `multiple` | An unknown value is dropped, so the default applies (base `parseAttribute`). |
| `orientation` | `orientation` | enum `horizontal` or `vertical` | As above. |
| `disallow-empty-selection` | `disallowEmptySelection` | boolean (presence) | `disallow-empty-selection="false"` is still present, so it is `true`. |
| `disabled` | `disabled` | boolean (presence) | The same presence rule. `disabled="false"` means disabled. |

Structured values have no attribute: `selectedKeys` and `defaultSelectedKeys` are properties only, because a space-separated key list would lose the difference between absent and empty.

### 2.6 Events

| Event | Dispatched on | Cancelable | Detail | When |
| --- | --- | --- | --- | --- |
| `ui-value-request` | the group host (bubbles, composed) | yes | `ToggleButtonGroupRequest` | Once per eligible activation whose result would change the set (G-7). Not raised while the group or the activated item is disabled, nor while another request is outstanding. Raised whether or not a host later accepts. |
| `ui-value-change` | the group host (bubbles, composed) | no | `ToggleButtonGroupChange` | Uncontrolled mode only, after a request was not cancelled and the set actually changed. Never for `update()`, `refresh()`, an adoption, or in controlled mode. |
| `ui-press` | each item (bubbles, composed) | no | `PressDetail` from `internal/press` | Forwarded from the item's press phases, dispatched on the item itself (not the group), while the item is enabled. Not dispatched for a disabled item. |

All three names already exist in `UI_EVENTS` (`events.ts` 9-59: `ui-value-request` line 11, `ui-value-change` line 13, `ui-press` line 31). No new name, no state extension and no new token is needed. The group dispatches `ui-press` onto items because the item's `onPressPhase` is the only place press phases exist; this follows the radio-group's per-item press projection (radio-group RG-10).

Rules:

1. **One request per eligible activation.** An item activation is one native `click` that the toggle permits (toggle section 5.2). The group turns that into at most one group request, so the item's request and the group's request are not two notices.
2. **Order.** For an accepted uncontrolled activation, a host listener on the group sees `ui-value-request`, then `ui-value-change`. The native `click` has finished before the request, as the toggle's order rule states.
3. **Native events are untouched.** `click`, `keydown`, `keyup`, `focusin`, `focusout`, `pointerdown` and `pointerup` keep their names and counts. The group calls `preventDefault()` only for the arrow keys it handles (section 6.2).
4. **Direct attachments dispatch no DOM `ui-*` events.** They call the callbacks.
5. **`update()` never emits a request, a change or a press phase.**
6. **Item events do not bubble to the group as requests.** An item's toggle is a direct attachment, so it emits no `ui-value-request` at all. The group's `ui-value-request` is the only one a host sees.

## 3. API mapping

### 3.1 Behavioural and public members

| Source member | Source behaviour and default | Keel surface | Type and allowed values | Default | Initial, update and reset | Owner and reflection | Requirement IDs | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `selectionMode` (`ToggleGroupProps` `useToggleGroupState.ts` 23) | `'single' \| 'multiple'`, default `'single'` (line 61) | option `selectionMode`; attribute `selection-mode` | `'single' \| 'multiple'` | `single` | Initial and update. A change reconciles roles and item projection (section 8.2). Single with more than one key is refused (G-6). | controller; root `role` and item `role`/`aria-checked` or `aria-pressed` | 001, 006, 008, 102 | implement |
| `disallowEmptySelection` (line 25) | boolean, no default (undefined is false) | option `disallowEmptySelection`; attribute `disallow-empty-selection` | boolean | `false` | Initial and update. Initial empty data is allowed (section 6.1, rule 6). Removing an item does not enforce it (G-11). | controller | 001, 005, 008, 102 | implement |
| `selectedKeys` (line 27, controlled) | `Iterable<Key>`; controlled when the value is truthy (`useToggleGroupState.ts` 64) | option `selectedKeys` (property only) | `Iterable<string>` (not `null`) | `undefined` (uncontrolled) | Initial: the controlled value. Update: replaces the accepted value. Controlled to uncontrolled throws (section 8.1). `null` and non-iterables throw (G-21). | host (input); controller projects item selection | 003, 009, 102 | implement; G-21 difference (P-13) |
| `defaultSelectedKeys` (line 29, uncontrolled) | `Iterable<Key>`; default empty `Set` (line 68) | option `defaultSelectedKeys` (property only) | `Iterable<string>` | none (empty) | Initial only. A later change is ignored (`useControlledState` reads the default once). Preserved across reconnect (section 8.3). | host input; controller | 003, 008, 110 | implement |
| `onSelectionChange(keys: Set<Key>)` (line 31) | called on every `setSelectedKeys` whose `Set` is a new object (`useControlledState.ts` 66, 77) | `ui-value-request` (cancelable, before commit) and `ui-value-change` (after an accepted real change); callbacks `onValueRequest`, `onValueChange` | `ToggleButtonGroupRequest`, `ToggleButtonGroupChange` with `string[]` (G-8) | n/a | see section 4 and G-7 | controller emits; host consumes | 001, 003, 005, 117, 118 | implement; request-before-commit (P-1); equal-set rule (P-2); array shape (P-3) |
| `isDisabled` (line 33; `ToggleButtonGroupRenderProps.isDisabled`) | group-wide disabled; `aria-disabled` on the root, `data-disabled`, and each item disabled (`useToggleButtonGroup.ts` 62, 136; `ToggleButtonGroup.tsx` 97) | option `disabled`; attribute `disabled` | boolean | `false` | Initial and update. Writes the item native `disabled` attribute conditionally (G-4). | controller writes the root `aria-disabled` and the `disabled` token, and the items' native `disabled` (conditional) | 004, 101 | implement; G-4 |
| `orientation` (`AriaToggleButtonGroupProps` `useToggleButtonGroup.ts` 32; `ToggleButtonGroupRenderProps.orientation` `ToggleButtonGroup.tsx` 36) | `'horizontal' \| 'vertical'`, default `'horizontal'` (`useToolbar.ts` 58; `ToggleButtonGroup.tsx` 82) | option `orientation`; attribute `orientation` | `'horizontal' \| 'vertical'` | `horizontal` | Initial and update. Changes the arrow mapping at once (section 6.2). | controller writes `data-ui-orientation` (registered, D-015) and `aria-orientation` | 002, 119, 101 | implement |
| `aria-label` (`AriaLabelingProps`, dom.d.ts 41) | host attribute; the source's `useToolbar` copies it to the toolbar | host attribute, passed through | string | absent | host-owned; never written by the controller | host | 007, 112 | native equivalent (the controller copies nothing) |
| `aria-labelledby` (dom.d.ts 46) | host attribute; `useToolbar` writes it only when `aria-label` is absent (`useToolbar.ts` 154) | host attribute, passed through | id list | absent | host-owned. The controller never writes it (P-17). | host | 007, 112 | native equivalent; P-17 (the source's conditional copy is not reproduced) |
| `aria-describedby`, `aria-details` (dom.d.ts 51, 57) | host attributes, passed through | host attributes | id lists | absent | host-owned | host | 112 | native equivalent |
| `className` (`ToggleButtonGroupProps.className`, `ToggleButtonGroup.tsx` 61) | `react-aria-ToggleButtonGroup` default class | none | n/a | n/a | n/a | n/a | n/a | appearance deferred (shared rules section 1) |
| `style` (`StyleOrFunction`, `utils.tsx` 201) | inline style, function form | none | n/a | n/a | n/a | n/a | n/a | appearance deferred; the controller writes no style (section 5.3) |
| `children`, `render`, `slot` (`RenderProps`, `SlotProps`, `utils.tsx` 216, 437, 303) | render function, custom DOM render, slot name | host markup (`children` as content); the render function, `render` and `slot` are React | n/a | n/a | n/a | host | n/a | integration deferred (React only); content is native equivalent |
| `ToggleButtonGroupRenderProps.state` (`ToggleGroupState`) | state object with `selectionMode`, `isDisabled`, `selectedKeys`, `toggleKey`, `setSelected`, `setSelectedKeys` | the readouts `selectedKeys` and the root `disabled` token | n/a | n/a | the methods are not exposed; `setSelectedKeys`, `toggleKey` and `setSelected` are host commands the brief does not ask for | controller | 101 | integration deferred (the setters are React state commands; the value is exposed as `selectedKeys`) |
| `ToggleGroupState` methods `toggleKey`, `setSelected`, `setSelectedKeys` (`useToggleGroupState.ts` 47-53) | commands that change the selection without a request | none | n/a | n/a | A command would bypass the request protocol, so none is exposed | n/a | n/a | not exposed; a host changes selection by `update` or by a user request |
| `ToggleButtonGroupContext` and `ToggleGroupStateContext` (`ToggleButtonGroup.tsx` 64-67) | React context for children | none | n/a | n/a | n/a | n/a | n/a | framework-only (React context) |
| `ToggleButtonGroupProps` as a type (`ToggleButtonGroup.tsx` 49) | the props object | `ToggleButtonGroupOptions` (section 2.5) | n/a | n/a | n/a | n/a | n/a | the source type's behavioural members are mapped above; its DOM members are in 3.3 |

### 3.2 Item members, inherited from the toggle

The item is a toggle-button attachment (`AriaToggleButtonGroupItemProps` `useToggleButtonGroup.ts` 67-73; `ToggleButtonProps` `ToggleButton.tsx` 50-69). The group passes the item the options it needs and reads the toggle's own surface.

| Source member | Keel surface | Owner | Requirement IDs | Disposition |
| --- | --- | --- | --- | --- |
| `id: Key` (`AriaToggleButtonGroupItemProps` line 72; `ToggleButtonProps.id` `ToggleButton.tsx` 68) | `data-ui-key` on the item (G-5), read by the group; the native `id` is host-owned and not written | host attribute; the group reads it | 007, 113 | implement; the source's use of `id` as a group key is `data-ui-key` |
| `isSelected` (`useToggleButtonGroupItem` line 122) | the `selected` token and `aria-pressed` (multiple) or `aria-checked` (single) | toggle projection, from the group's accepted set | 001, 006, 101 | implement |
| `isDisabled` on the item (line 136) | native `disabled` on the item, host or group-written (G-4); the toggle's `disabled` token | host, group (conditional) | 004 | implement |
| `onPress` and `onPressStart`, `onPressEnd`, `onPressUp`, `onPressChange` (`useToggleButton.ts` 117) | `ui-press` on the item (section 2.6) | toggle press service | 104 | implement |
| `isPressed` and the `pressed` token | `data-ui-state` token `pressed` on the item | toggle | 104 | implement |
| `isFocusVisible`, `isFocused`, `isHovered` (`ToggleButton.tsx` 109-118) | native `:focus`, `:focus-visible`, `:hover` | browser | 002 | native equivalent (P-4, as the toggle contract) |
| `role` `radio` and `aria-checked` in single mode (`useToggleButtonGroup.ts` 141-145) | written by the toggle's `checked` projection (S-1) | toggle (internal projection) | 006, 101 | implement (G-3) |
| `aria-pressed` in multiple mode (`useToggleButton.ts` 126-128) | written by the toggle's `pressed` projection | toggle | 006, 101 | implement |
| `type`, `name`, `value`, `form`, `formAction` and the other form attributes (`AriaToggleButtonProps` omits them, `useToggleButton.ts` 46-56) | not exposed by the group; the item keeps the host's `type` and the toggle writes `type="button"` only when absent | host, toggle | 007, 009 | not exposed by source; the form attributes stay host-owned |
| `excludeFromTabOrder`, `preventFocusOnPress`, `autoFocus` (toggle options) | not used by the group | n/a | 002h | not applicable; the group uses the native tab order (G-1) |
| `ToggleButtonGroupItem` `render` and `children` (`ToggleButton.tsx`) | host markup inside the item | host | 007 | native equivalent |

### 3.3 Inherited DOM and global members (enumerated native groups)

The props record inherits 74 DOM members from `GlobalDOMAttributes<HTMLDivElement>` (`dom.d.ts`) and the four `aria-*` labelling members. Each member is in one of these groups.

| Group | Members | Disposition |
| --- | --- | --- |
| Global attributes | `dir`, `lang`, `hidden`, `inert`, `translate` | native equivalent. `dir` is the input to RTL (G-20). `hidden` and `inert` are host-owned. |
| `suppressHydrationWarning` | React hydration hint | integration deferred (React only) |
| Labelling | `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | native equivalent, section 3.1 |
| Mouse and pointer event props | `onClick`, `onClickCapture`, `onAuxClick`, `onContextMenu`, `onDoubleClick`, `onMouseDown`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseOut`, `onMouseOver`, `onMouseUp`, `onPointerDown`, `onPointerUp`, `onPointerMove`, `onPointerCancel`, `onPointerEnter`, `onPointerLeave`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` and their `Capture` variants | native equivalent. Host listeners on the group or its items observe the native events. |
| Touch event props | `onTouchStart`, `onTouchMove`, `onTouchEnd`, `onTouchCancel` and their `Capture` variants | native equivalent |
| Transition, animation, scroll, wheel and drag props | `onAnimation*`, `onTransition*`, `onScroll`, `onWheel` | native equivalent. The group uses no animation (G-15). |
| Focus props | `onFocus`, `onBlur` and their captures, when present in `GlobalDOMAttributes` | native equivalent. The group dispatches no focus event of its own (`checkbox-group` SD-9). Host listeners use native `focusin` and `focusout`. |
| Keyboard props | `onKeyDown`, `onKeyUp` and captures | native equivalent. The group's arrow handling runs on the native `keydown` (section 6.2). |
| Form-related props | none on the group | the group has no form participation (section 4) |

### 3.4 Types pulled in by the source closure

`RenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderFunction`, `DOMRenderProps`, `StyleRenderProps`, `SlotProps`, `ContextValue`, `Key`, `Orientation`, `ToggleGroupProps`, `ToggleGroupState`, `ToggleButtonProps`, `ToggleButtonRenderProps`, `AriaToggleButtonProps`, `PressEvent`, `HoverEvents`. These are either the family's own members (mapped above), the toggle family's (mapped in 3.2), or React runtime. Not applicable unless named above.

## 4. Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Selected keys (the set) | option `selectedKeys` (not `undefined`), property only | `defaultSelectedKeys`, else the empty set | `ui-value-request` `{value, reason: 'press', originalEvent}`, cancelable. `value` is the proposed set in collection order. | controlled: the host supplies the next set, either synchronously inside the request handler (section 8.1) or later. Uncontrolled: not cancelled, so the set is committed and `ui-value-change` is raised. | none. Form reset does not change a button (the toggle's rule, and matrix 009c). | **None.** The group has no name, no value and no form association. Items are `type="button"`, which never contributes a form entry, so `new FormData(form)` has no item entries whatever the selection (matrix 009b). |

Notes on the channel:

- **Edit buffer versus committed value.** None. A toggle group has no text buffer. The proposed set exists only during a request, in the group's proposal (section 6.1).
- **Query, focus and selection are separate.** Focus moves by the arrow keys without changing selection (matrix 002p). The brief's rule that focus movement and selected-set changes stay independently owned is met by the two owners in section 6.
- **Open intent and actual visibility.** Not applicable.
- **Normalisation.** A supplied iterable is copied into a `Set` at the boundary, so a host that mutates its own array or `Set` afterwards changes nothing until it calls `update()` again (matrix 003t). Duplicates collapse. Order is taken from the collection, not from the iterable.
- **Absent keys.** Keys whose items are absent remain in the accepted set and in the `selectedKeys` readout (G-11). They appear after the present keys in a request detail, in the order the set holds them (`selectionDetail`, `collection.ts` 215-221).
- **Submission.** None. Matrix 009b proves that no form entry exists for the group or its items.

## 5. DOM ownership and semantics

### 5.1 Ownership

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Group root (element or direct root) | children, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `dir`, `lang`, `hidden`, `inert`, `id`, `class`, `style` | `role` (single: `radiogroup`; multiple: `toolbar`, or `group` when nested in a toolbar, section 5.4), `aria-orientation`, `aria-disabled` (`"true"` or `"false"`), `data-ui-root`, `data-ui-orientation`, the `disabled` token in `data-ui-state` | none (a group has no native semantics of its own) | `role`, `aria-orientation`, `aria-disabled` and `data-ui-orientation` restored conditionally on destroy (the controller's last write still present). `data-ui-root` and the token by the lifetime and `projectTokens`. |
| Item `[data-ui-part="toggle"]` | text content, `id`, `data-ui-key`, `data-ui-value`, `class`, `style`, `name`, `value`, `form`, `type`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `tabindex`, `hidden`, `inert`, and `disabled` while the host has written it | `disabled` only while the group is disabled and the host has not written it (G-4); plus the toggle's `aria-pressed` or `role`/`aria-checked` (S-1), the `selected`, `pressed` and `disabled` tokens, `data-ui-root="toggle-button"`, and `type="button"` when absent | the native button for activation, focus and `disabled` | the group's `disabled` restored only if its last write is unchanged. The toggle restores its own writes (toggle section 7). |

### 5.2 Roles, names and relationships

- **Single mode.** The root is `role="radiogroup"` with `aria-orientation`. Each item is `role="radio"` with `aria-checked="true"` or `"false"`, and no `aria-pressed` (source `useToggleButtonGroup.ts` 141-148, and the source test asserting `aria-checked` and an absent `aria-pressed`, `ToggleButtonGroup.test.js` 87-111).
- **Multiple mode.** The root is `role="toolbar"` (or `group` when nested in a toolbar) with `aria-orientation`. Each item is an ordinary button with `aria-pressed="true"` or `"false"` (source `useToolbar.ts` 151-152; `ToggleButtonGroup.test.js` 137-140).
- **Names.** An item's name comes from its content or host labelling (aria-label, aria-labelledby). The group's name comes from host labelling. The controller adds no name, no description and no live region.
- **Disabled.** The root `aria-disabled` is `"true"` while disabled and `"false"` while enabled. The source writes `"false"` too (source `useToggleButtonGroup.ts` 62, with `ToggleButtonGroup.test.js` 59-70 checking the `"true"` case).
- **Native disabled wins.** A disabled item is `disabled` on the native button, so it is not focusable and not activatable. `aria-disabled="true"` on an item does not block activation, because the source treats it as ARIA only (the toggle's P-9 rule; the source has no test for it).

### 5.3 Functional style

None. The controller writes no inline style, so `styleOwnership: []` in the spec. A group has no popup, no virtual surface and no measured position.

### 5.4 Nested toolbar

The source checks whether the group's parent is inside a `[role="toolbar"]` (`useToolbar.ts` 60-66, 151). If it is, the group's `role` becomes `group` in multiple mode, and the group installs no key or focus listeners at all (`useToolbar.ts` 155-157). The outer toolbar then handles the arrow keys for its own focusables, which include the group's items. Single mode keeps `role="radiogroup"` even when nested, because `useToggleButtonGroup.ts` 61 overrides the role. The check runs at attach and at each `refresh()`. An ancestor role change is noticed only at those points (P-5, as the toggle's P-9).

### 5.5 Keyboard

Section 6.2 gives the complete keyboard rule. In short: the arrow keys move focus among the group's focusable descendants in document order, without wrapping; Tab and Shift+Tab leave the group from any item; keyboard re-entry restores the last focused item; and Enter and Space activate the focused item natively, through the toggle.

### 5.6 Pointer and touch

Mouse, pen and touch activate an item through the toggle's native `click` (toggle section 5.2). A press that starts on one item and ends on another does nothing. Non-primary buttons produce no activation (the toggle's primary-release filter). Focus on mouse press follows the engine (EF-2).

## 6. State machines

Two flat owners run the group, plus the element lifecycle and one item toggle per item. Each owner has one serial queue (`createOwner`, `machine.ts` 155-227). Guards and transitions are pure. Effects touch the DOM and report back with `send`.

| Owner | Responsibility | Reason it is separate |
| --- | --- | --- |
| `toggle-button-group` (6.1) | The accepted set, the registry of items, proposals, options, the disabled projection and the lifecycle. | Selection is one independent lifecycle with its own request protocol. |
| `group-navigation` (6.2) | Arrow and Tab handling, and the last-focused element used on keyboard re-entry. | The brief says focus movement and selected-set changes remain independently owned, and the source keeps them apart (`useToolbar.ts` is a separate hook from `useToggleGroupState.ts`). |
| Element lifecycle (6.3, the shared `UiElement`) | Upgrade, readiness, option precedence, mutation batching, preserved values. | Shared base (`elements/base.ts`). |
| Item toggle (6.4, toggle-button machine) | Activation, press, the item's own proposal, and `aria-pressed` or `role`/`aria-checked`. | Each item is one toggle attachment, as the toggle contract defines. |

### 6.1 Owner `toggle-button-group` (selection)

States: `attaching`, `ready`, `stopped`.

Context:

| Field | Meaning |
| --- | --- |
| `options` | The validated complete snapshot, with defaults applied. Callbacks are kept here too, for the effects. |
| `controlled` | Fixed at attachment, except the one-way adoption in G-10. |
| `accepted` | The committed set (a `Set<string>`). Controlled: the last `selectedKeys`. Uncontrolled: the last committed value. |
| `keys` | The item keys in document order from the last valid scan, used for collection-order details. |
| `invalid` | `null` when the collection is valid, otherwise the error text (G-17). |
| `proposal` | `{id, next, originalEvent}` while a request is outstanding, else `null`. |
| `nextId` | Monotonic proposal identity. |

Events:

| Event | Sent by |
| --- | --- |
| `INIT` | The attachment, once, after the initial scan succeeded. |
| `OPTIONS {options}` | `update()`, after validation. Also the element's `options` setter and attribute changes. |
| `SCAN {keys, invalid}` | The `scan` effect, after `refresh()`, after a batched mutation, and after the element's probe. |
| `ITEM_REQUEST {key, originalEvent}` | An item's `onValueRequest` callback (the item's request is never refused by the item itself, section 6.4). |
| `REQUEST_RESULT {id, cancelled}` | The `dispatchRequest` effect, after its callback or event has returned. |
| `DESTROY` | `destroy()`, or the owner's lifetime ending. |

Effects, run in order after a commit:

| Effect | Work |
| --- | --- |
| `scan` | Read the owned items with `scanCollection` (`isDisabled` is the native `:disabled` test only, so `aria-disabled` items stay activatable, G-1 and section 5.2), validate, and send `SCAN`. |
| `reconcile` | Attach toggles for new items, destroy toggles for removed items or changed elements, update each remaining toggle's `selected` (with the complete item option object), and write or restore the group-owned `disabled` on items (G-4). |
| `dispatchRequest` | Call `onValueRequest` (direct) or dispatch `ui-value-request` (element) with `{value: selectionDetail(next, keys), reason: 'press', originalEvent}`. A throw is reported with `reportError`. Then send `REQUEST_RESULT`. |
| `notifyChange` | Call `onValueChange` or dispatch `ui-value-change` with the committed array. |
| `forwardPress` | Dispatch `ui-press` on the item (element) or call `onPressPhase(detail, item)` (direct). |
| `release` | Destroy every item toggle, release the lifetime, and stop the navigation owner. |

Transition table:

| State | Event | Guard | Next | Context change | Effects, in order | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| attaching | INIT | — | ready | `accepted` from `selectedKeys` (controlled) or `defaultSelectedKeys` (uncontrolled) | reconcile | accepted |
| ready | OPTIONS | controlled, `selectedKeys` absent | — | none | none | rejected `mode` (the API throws `TypeError` before queueing; the element restores the accepted options) |
| ready | OPTIONS | uncontrolled, `selectedKeys` supplied (G-10) | ready | `controlled` = true; `accepted` = the supplied set | reconcile | accepted (adoption; no request, no notice) |
| ready | OPTIONS | `selectionMode` changes to `single`, and the set would hold more than one key | ready | none | none | rejected `several keys in single mode` (G-6, `TypeError`) |
| ready | OPTIONS | otherwise | ready | `options` replaced; `accepted` = supplied set when controlled | reconcile (a mode change re-attaches the items with the new projection, S-1) | accepted |
| ready | SCAN | `invalid` is `null` | ready | `keys` replaced | reconcile | accepted |
| ready | SCAN | `invalid` is text | ready | none (last valid registry kept) | `reportError` | ignored `invalid` (the element's structure change reattaches, G-17) |
| ready | ITEM_REQUEST | `proposal` is not `null` | ready | none | none | rejected `request in progress` |
| ready | ITEM_REQUEST | the group is disabled | ready | none | none | rejected `disabled` |
| ready | ITEM_REQUEST | the key is not in `keys` | ready | none | none | ignored `unknown item` |
| ready | ITEM_REQUEST | the policy result equals `accepted` (G-7) | ready | none | none | ignored `unchanged` |
| ready | ITEM_REQUEST | otherwise | ready | `proposal` = `{id: nextId, next, originalEvent}`; `nextId` + 1 | dispatchRequest | accepted |
| ready | REQUEST_RESULT | `proposal.id` matches, `cancelled` or `controlled` | ready | `proposal` = `null` | none | accepted (clears the proposal only) |
| ready | REQUEST_RESULT | `proposal.id` matches, not cancelled, uncontrolled | ready | `accepted` = `proposal.next`; `proposal` = `null` | reconcile, notifyChange | accepted |
| ready | REQUEST_RESULT | `proposal` is `null` or another id | ready | none | none | ignored `stale` |
| ready | REFRESH | — | ready | none | scan | accepted |
| attaching, ready | DESTROY | — | stopped | `proposal` = `null` | release | accepted |
| stopped | any | — | stopped | none | none | ignored `stopped` |

Rules that the table relies on:

1. **Ordering of the item's own request.** The item's `ACTIVATE` sends its request callback synchronously, inside its own effect. The group's `ITEM_REQUEST` is processed in the group's queue during that callback. The group's `dispatchRequest` runs during the same callback. A host that calls `update()` inside its handler queues the `OPTIONS` behind the step, and the `REQUEST_RESULT` then arrives after it. This is the same reentrancy rule the toggle uses (toggle section 3.3).
2. **Controlled groups never commit from a request.** The accepted set changes only through `OPTIONS` (the host's update). Matrix 003a to 003d prove the four controlled outcomes.
3. **Items follow the group, never the reverse.** Items are attached controlled, so an item never commits its own value. The group's `reconcile` is the only writer of an item's `selected` flag.
4. **One proposal at a time.** A second activation while the group's proposal is outstanding is rejected. Because the toggle also rejects its own second activation, the user sees no second request.
5. **Stale results are ignored by id.** A `REQUEST_RESULT` whose id does not match the current proposal changes nothing.
6. **Empty-selection rule.** With `disallowEmptySelection`, an activation whose result would leave the set empty is not a change. The policy result is the set itself, so ITEM_REQUEST returns `ignored unchanged` (G-7). Initial empty data is accepted at INIT, and a removal does not enforce the rule (G-11).
7. **Selection policy** (pure, the rule the transition calls `nextSelection`):
   - Single mode, activation on key `k`. If `accepted` has `k`: with `disallowEmptySelection` the result is `{k}` (unchanged); without it the result is the empty set. If `accepted` does not have `k`: the result is `{k}`.
   - Multiple mode, activation on key `k`. If `accepted` has `k`: when `disallowEmptySelection` is set and `accepted` has only `k`, the result is unchanged; otherwise the result removes `k`. If `accepted` does not have `k`: the result adds `k`.
   - The source's rules are `useToggleGroupState.ts` 81-89, which this matches. The source's single-mode branch never sees more than one key because of G-6.

### 6.2 Owner `group-navigation` (focus)

States: `live`, `stopped`. The owner exists only when the group is not nested in a toolbar (section 5.4).

Context: `lastFocused`, the element last focused before focus left the group, or `null`. It is an element reference, not a key (G-12).

Listeners (on the group root, owned by the lifetime):

- `keydown`, capture phase. Runs only when the event target is inside the group (`nodeContains`, source `useToolbar.ts` 74). It computes the key's move from `orientation` and `directionOf(root)` (a DOM read, reported as part of the event), and the candidates from the S-2 helper, and sends `KEY`.
- `focusin`, capture phase. Sends `FOCUS_IN` with `fromOutside` (the `relatedTarget` is outside the group or `null`), `keyboard` (`currentModality(doc) === 'keyboard'`), and `restorable` (lastFocused is connected and focusable).
- `focusout`, capture phase. Sends `FOCUS_OUT` with `toOutside` (`relatedTarget` outside or `null`).

Events: `KEY {key, shiftKey, move, candidates, active}`, `FOCUS_IN {target, fromOutside, keyboard, restorable}`, `FOCUS_OUT {target, toOutside}`, `DESTROY`.

Keyboard mapping (from `useToolbar.ts` 78-111; the RTL rule is `shouldReverse`, line 68, which applies only to horizontal):

| Key | Horizontal, LTR | Horizontal, RTL | Vertical | Effect |
| --- | --- | --- | --- | --- |
| `ArrowRight` | next | previous | none | move, or consume when no move exists |
| `ArrowLeft` | previous | next | none | move, or consume |
| `ArrowDown` | none | none | next | move, or consume |
| `ArrowUp` | none | none | previous | move, or consume |
| `Tab` | — | — | — | record `lastFocused` = active element; focus the last candidate (or the first for Shift+Tab); do not prevent the default, so the browser moves on from there |

Any other key is ignored and not prevented. Modifier keys are not checked, so `Shift+ArrowRight` moves like `ArrowRight` (`useToolbar.ts` checks only `e.key`). The keys are not checked for `isComposing` either, because the group has no text input (matrix 002q).

Transition table:

| State | Event | Guard | Next | Context change | Effects, in order | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| live | KEY | `key` is an arrow with a move | live | none | consume, focus(target) if the move found one | accepted |
| live | KEY | `key` is an arrow with no move (edge, or only disabled items beyond) | live | none | consume | accepted (the key is consumed, focus stays; source parity) |
| live | KEY | `key` is `Tab` | live | `lastFocused` = active element | focusEdge(shift) | accepted |
| live | KEY | any other key | live | none | none | ignored `unhandled` (not prevented) |
| live | FOCUS_IN | not `fromOutside` | live | none | none | ignored `inside` |
| live | FOCUS_IN | `fromOutside`, `lastFocused` is `null` | live | none | none | ignored `no memory` |
| live | FOCUS_IN | `fromOutside`, `lastFocused` set, keyboard, restorable | live | `lastFocused` = `null` | restore(lastFocused) | accepted (restored) |
| live | FOCUS_IN | `fromOutside`, `lastFocused` set, otherwise | live | `lastFocused` = `null` | none | accepted (cleared, not restored) |
| live | FOCUS_OUT | `toOutside`, `lastFocused` is `null` | live | `lastFocused` = target | none | accepted |
| live | FOCUS_OUT | otherwise | live | none | none | ignored `kept` |
| live, stopped | DESTROY | — | stopped | `lastFocused` = `null` | release | accepted |
| stopped | any | — | stopped | none | none | ignored `stopped` |

Rules:

1. **The restore clears memory before it focuses.** `lastFocused` becomes `null` in the transition, and the `restore` effect then calls `focus()`. The nested `focusin` that the browser raises is queued behind this step and finds no memory, so it is ignored. This is the source's intent (its `lastFocused.current = null` follows the focus call in the same handler), with the order made explicit.
2. **The memory is an element.** A replacement element with the same key does not inherit focus, because the memory holds the old element (G-12). `restorable` requires `isConnected` and the S-2 focusable test.
3. **Edges do not wrap.** The move comes from `moveIndex(count, current, move, () => true, {wrap: false})` (`navigation.ts` 43-84). `wrap` is off, so the first and last candidates are the ends (matrix 002e).
4. **Candidates include non-items.** The candidate list is every focusable descendant in document order, as the source walker does (`FocusScope.tsx` 893-950). A `tabindex="-1"` element is focusable and is included; a native `disabled` element is not (`isFocusable.ts` 17-46).
5. **No selection on focus.** Moving focus never changes the set (matrix 002p).

### 6.3 Element lifecycle (shared `UiElement`)

The element follows the shared lifecycle (`elements/base.ts`). The group-specific choices are these.

| Hook | Choice |
| --- | --- |
| `partsComplete()` | Always `true`. An empty group is valid (matrix 001a and 001b). |
| `structure()` | The validity text, `null` when the owned items form a valid collection. A change between valid and invalid reattaches the group; a change within the valid state does not (G-17). |
| `attachController(options)` | `attachToggleButtonGroup(this, {...options})`. |
| `eventOptions()` | `onValueRequest: (r) => emit(this, 'ui-value-request', r)`, which returns the boolean for `preventDefault()`. `onValueChange: (c) => { emit(this, 'ui-value-change', c) }`. `onPressPhase: (d, item) => { emit(item, 'ui-press', d) }`. |
| `preserve(handle, options)` | `{defaultSelectedKeys: handle.selectedKeys}` when uncontrolled, `{}` when controlled (D-051). |
| `observedSubtreeAttributes` | `['data-ui-value']` in addition to the base's `id`, `disabled`, `data-ui-part`, `data-ui-key`, `data-ui-value`, `label`, `for`, `name`. The base's `disabled` observation covers the item disabled changes that feed `scan`. |
| `attributeOptions` | `selection-mode`, `orientation` (enums); `disallow-empty-selection`, `disabled` (booleans). |
| `refresh()` | Forwarded to the handle, which sends `REFRESH` (`scan`). |

### 6.4 Item toggles

Each item is attached with `attachToggleButton` (or, after S-1, the internal `checked` projection entry for single mode), with options `{selected: accepted.has(key), onValueRequest: (r) => { group.send({type:'ITEM_REQUEST', key, originalEvent: r.originalEvent}); return undefined; }, onPressPhase: (d) => forwardPress(...)}`. The group keeps one handle per item element in its registry, outside the context.

Consequences:

- Each item is controlled, so its own `ui-value-*` never commits (toggle section 3.5).
- The item's callback returns `undefined`. The item's own `cancelled` is therefore `false`, and the item's controlled `REQUEST_RESULT` only clears its proposal.
- The group attaches an item after it has written the group-owned `disabled` for that item, so the toggle's `INIT` reads the correct `:disabled` state.
- An item whose `data-ui-key` changes is a re-keyed item: the group destroys the old toggle and attaches a new one with the new key's `selected` value. The old key stays in `accepted` (G-11).

### 6.5 Messages between owners

| From | To | Message | Purpose |
| --- | --- | --- | --- |
| item toggle (callback) | `toggle-button-group` | `ITEM_REQUEST` | The user activated an item. |
| `toggle-button-group` (effect) | item toggles | `update` (complete option object) | Sets `selected` on every item after a commit, or after an adoption. |
| `group-navigation` (listener) | — | (no message to the group) | Focus changes never change selection. The two owners share no state. |
| `toggle-button-group` (effect) | `group-navigation` | `DESTROY` through the shared lifetime | Stops navigation with the group. |

### 6.6 Lifetime and resources

Every listener (`keydown`, `focusin`, `focusout`, the mutation observer on the root), every item toggle, every modality subscription and both owners are acquired through the group's `lifetime(root, 'toggle-button-group')` or its child scope. Expected counts while attached: one attachment, the group owner and the navigation owner (`machines`), the three listeners plus the toggles' listeners, one mutation observer, one modality subscription, and no timers, frames, services other than the shared modality service, or captures. `expectReleased` must find every counter at its detached baseline after each case (browser contract, reset order). Each item toggle is its own attachment, so the item counts return to baseline on the group's destroy.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Group root | `role` | `radiogroup` (single), `toolbar` (multiple), or `group` (multiple, nested in a toolbar) | selection mode and nesting | itself (ARIA) |
| Group root | `aria-orientation` | `horizontal` or `vertical` | options | itself (ARIA) |
| Group root | `aria-disabled` | `"true"` or `"false"` | options | itself (ARIA) |
| Group root | `data-ui-orientation` | `horizontal` or `vertical` (registered extension, D-015) | options | `aria-orientation` |
| Group root | `data-ui-state` token `disabled` | the group is disabled | options | `aria-disabled="true"` |
| Group root | `data-ui-root="toggle-button-group"` | instance boundary while attached | lifetime | none |
| Element | `data-ui-ready` | `"true"` after a successful attachment, `"false"` while failed | element lifecycle | none |
| Item | `aria-pressed` `"true"` or `"false"` | the accepted selection in multiple mode | accepted set | itself (ARIA) |
| Item | `role="radio"` and `aria-checked` `"true"` or `"false"` | the accepted selection in single mode (S-1) | accepted set | itself (ARIA) |
| Item | `data-ui-state` token `selected` | the accepted selection | accepted set | `aria-pressed` or `aria-checked` |
| Item | `data-ui-state` token `pressed` | a press gesture is in progress | the press service | none |
| Item | `data-ui-state` token `disabled` | native `disabled` (group-written or host-written) | native `:disabled` | native `disabled` |
| Item | `data-ui-root="toggle-button"` | instance boundary of the item toggle | the toggle's lifetime | none |

Not projected, and why:

- `data-ui-activity` and `data-ui-result`: a group has no operation.
- `selected` on the group root: the brief's rule (section 0, G-14).
- `empty` on the group root: omitted (G-14).
- `readonly`, `invalid`, `required`, `checked`, `mixed`, `open`, `expanded`, `current`, `highlighted`, `dirty`, `touched`: none is a fact about a toggle group (matrix 103).
- `hovered` and `focused`: the vocabulary has no such tokens. Hover is `:hover`, and focus is `:focus` and `:focus-visible`.
- `data-selected`, `data-disabled`, `data-orientation`, `data-focused` and the other source data attributes: not reproduced (P-4, as the toggle). Nothing in the repository styles this tag.

## 8. Lifecycle, options, refresh and disconnect

### 8.1 Options replacement and control mode

`update()` replaces the complete snapshot. An omitted field reverts to its default. The control mode is fixed for an attachment, with one way out of uncontrolled (G-10):

| Update | Result |
| --- | --- |
| uncontrolled to uncontrolled | accepted. `defaultSelectedKeys` is ignored after attachment, so the committed set does not change. |
| uncontrolled to controlled (`selectedKeys` supplied) | accepted (G-10). The committed set becomes the supplied set, with no request and no notice. |
| controlled to controlled | accepted. The committed set becomes the new `selectedKeys`. No notice. |
| controlled to uncontrolled (`selectedKeys` omitted) | throws `TypeError`. The previous snapshot stays in force, and the element restores the last accepted options and throws to the caller (base `UPDATE_FAILED`). |

A host that accepts a request synchronously calls `update` with the new `selectedKeys` inside its handler. The update queues behind the activation (rule 1, section 6.1), and the request's result is then processed with the controlled flag, so it only clears the proposal.

### 8.2 Mode changes and items

| Update | Result |
| --- | --- |
| `selectionMode` single to multiple | Accepted. Each item is re-attached with the `pressed` projection (S-1): `role` and `aria-checked` are removed, and `aria-pressed` is written. The root `role` becomes `toolbar` (or `group` when nested). The set is unchanged. |
| `selectionMode` multiple to single, with at most one key | Accepted, with the same reattachment in the other direction. `aria-pressed` is removed, and `role="radio"` with `aria-checked` is written. |
| `selectionMode` multiple to single, with more than one key | Throws `TypeError` (G-6). The previous snapshot stays in force. |
| `disallowEmptySelection` changes | Accepted. A change to `true` with an empty set does not change the set. Later removal of the last key is refused. |
| `orientation` changes | Accepted. The arrow mapping and `aria-orientation` change at once. |
| `disabled` changes | Accepted. The group writes or restores the native `disabled` on each item, and the root `aria-disabled` and `disabled` token. |

### 8.3 Reconnect and preservation

An uncontrolled selection is semantic state, so it survives a disconnect and a structural re-attachment, as the base class requires for declared values (base `preserve`, D-051). The preserved value is `defaultSelectedKeys`, applied after the explicit options, so it wins over the host's changed attribute. Items are not preserved as separate values: they come from the set.

On disconnect, the group destroys its items' toggles (which restore their own attributes), restores its own attributes, stops both owners, and clears the navigation memory (matrix 010e). On reconnect, the group attaches again from the document, with the preserved value. Keyboard memory does not survive, because it refers to an element that may no longer be the same one.

### 8.4 Invalid collection

`structure()` is the validity text. A duplicate or missing key, an empty `data-ui-key`, or a non-button item makes the collection invalid (G-17):

| Situation | Element | Direct attachment |
| --- | --- | --- |
| Initial attachment with an invalid collection | `reportError`, `data-ui-ready="false"`, no items attached | `CollectionError` or `TypeError` thrown; nothing attached; the lifetime is destroyed first (toggle section 2.4 pattern) |
| A collection becomes invalid while attached | the structure changes, so the element reattaches and fails: `reportError`, `data-ui-ready="false"`, items released | `refresh()` reports through `reportError` and keeps the last valid registry until the collection is fixed |
| Fixed | reattaches and becomes ready, with the preserved value | the next `refresh()` succeeds |

A standalone `ui-toggle-button` or `attachToggleButton` on a group item claims the native button, so the group's attachment fails with the toggle's "already attached" error. It is reported as an invalid collection (G-10).

### 8.5 Refresh

`refresh()` re-reads the owned items, validates them, and reconciles the registry: it attaches new items, destroys removed items and re-keyed items, updates the `selected` flag of each remaining item, and writes or restores the group-owned `disabled`. A refresh with no DOM change emits nothing (matrix 008d).

### 8.6 Destroy

`destroy()` is idempotent. It destroys every item toggle, restores the group's own writes that still equal their last write, releases the lifetime, and stops both owners. A handle that has been destroyed ignores `update`, `refresh` and any late callback, so it cannot affect a replacement with the same keys (matrix 115).

## 9. Acceptance matrix

Every row runs in `chromium`, `firefox` and `webkit`, one worker, one file page. A row that is not applicable in an engine says so in its observable result. Titles begin with the requirement ID. Pointer presses use `pointerPress` or `pointerPressAt` from `tests/browser/support/input.js` (D-047). Keyboard activation uses the browser's own keys. Each row names the engine fact it depends on (section 11.2). "Source" cites the file and line for behaviour, and "Brief" cites the requirement or decision that asks for the case.

Requirement IDs 001 to 012 are the brief's. Requirement IDs 101 and above are new, resolved from the source and from the decisions in section 0.

### 9.1 TOGGLE-BUTTON-GROUP-001: selection modes, zero to several items, nonempty enforcement

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 001a | zero items in single mode: ready, radiogroup, no error | group with no items, `selectionMode` single | `data-ui-ready="true"`; `role="radiogroup"`; no request on any key press; no `reportError` |
| 001b | zero items in multiple mode: ready, toolbar, no error | group with no items, `selectionMode` multiple | `data-ui-ready="true"`; `role="toolbar"`; no error |
| 001c | one item, single, uncontrolled: click selects; a second click clears it when empty is allowed | one item A; disallow false; click A twice | A selected after click 1 (`aria-checked="true"`, value `['A']`); empty after click 2; two requests and two changes |
| 001d | one item, single, disallow true: the selected item cannot be cleared | one item A selected by default; disallow true; click A | no request (G-7); no change; still selected |
| 001e | several items, single: clicking B then A leaves only A selected | items A, B, C; click B, then A | `aria-checked` true only on A; value `['A']`; two changes |
| 001f | single, disallow true, empty initial data is allowed; the first click selects | no default; disallow true; click B | initial value empty with no error; after click, `['B']` |
| 001g | one item, multiple: toggles on and off | one item A; click twice | `aria-pressed` on then off; two requests and two changes |
| 001h | several items, multiple: each toggles independently and value is in collection order | items A, B, C; click C, then A | value `['A','C']` (collection order, not click order) |
| 001i | multiple with disallow true: the last selected key cannot be removed | items A, B; default `['A']`; disallow true; click A | no request; no change; still `['A']` |
| 001j | multiple with disallow true: one of two selected keys can be removed | default `['A','B']`; disallow true; click A | request and change with `['B']` |
| 001k | defaults with duplicates and iterables (array, Set, generator) are normalised | `defaultSelectedKeys` given as `['A','A']`, then a `Set`, then a generator | readout has no duplicates and is in collection order |
| 001l | controlled empty array is controlled and empty | `selectedKeys: []`; click A; host ignores | request `['A']` once; `aria-pressed` stays `"false"` |

### 9.2 TOGGLE-BUTTON-GROUP-002: orientation, arrow keys, RTL, edges, disabled items, tab stop, memory

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 002a | horizontal LTR: ArrowRight and ArrowLeft move focus among items and are prevented | items A, B, C; focus A; ArrowRight, ArrowLeft | focus B then A; `defaultPrevented` true for both; no selection change, no request |
| 002b | horizontal RTL: ArrowLeft moves forward and ArrowRight moves back | group with `dir="rtl"` on an ancestor; focus A; ArrowLeft, ArrowRight | focus B then A (direction follows `dir`, G-20) |
| 002c | vertical: ArrowDown and ArrowUp move; ArrowLeft and ArrowRight are not handled | `orientation` vertical; focus A; ArrowDown, ArrowUp, then ArrowRight | focus B, A, then A unchanged; ArrowRight `defaultPrevented` false (source `useToolbar.ts` 78-95) |
| 002d | vertical with `dir="rtl"`: ArrowDown and ArrowUp are not reversed | as 002c with `dir="rtl"` | focus moves as in 002c |
| 002e | no wrap: the arrow at the last item keeps focus, and the key is consumed | focus last item; ArrowRight; focus first item; ArrowLeft | focus unchanged in both; `defaultPrevented` true (wrap off, `navigation.ts` 43-84, `FocusScope.tsx` 960-985) |
| 002f | native-disabled items are skipped by the arrows in both directions | items A, B (disabled), C; focus A; ArrowRight | focus C; then ArrowLeft back to A |
| 002g | an `aria-disabled="true"` item is focusable and reached by the arrows | items A, B (aria-disabled), C; focus A; ArrowRight | focus B (source `isFocusable`, `isFocusable.ts` 17-46) |
| 002h | an item with `tabindex="-1"` is reached by the arrows and never takes Tab focus | items A, B (tabindex -1), C; focus A; ArrowRight; then Tab from C | focus B after ArrowRight; Tab from C leaves the group (the Tab hop lands on C, the last candidate, and B is never a Tab stop, G-1) |
| 002i | Home and End are not handled | focus B; Home; End | focus unchanged; `defaultPrevented` false (G-2) |
| 002j | PageUp and PageDown are not handled | focus B; PageDown; PageUp | focus unchanged; `defaultPrevented` false (G-2) |
| 002k | Tab from outside enters at the first enabled item | focusable element before the group; Tab | focus is on the first enabled item (native order) |
| 002l | Tab from any item leaves the group | focus A, Tab; then from B, Tab | focus leaves the group after each Tab; the Tab keydown is not prevented |
| 002m | Shift+Tab from the second item leaves the group backwards | focus B; Shift+Tab | focus moves to the element before the group |
| 002n | keyboard re-entry restores the last focused item | focus B, ArrowRight to C, Tab out; Shift+Tab back in | focus returns to C (memory restore, modality keyboard) |
| 002o | pointer re-entry does not restore memory | focus C by keyboard, Tab out; click B with the pointer | focus is on B, the clicked item (engine: EF-2, WebKit focus on click) |
| 002p | arrows move focus but never change selection | items A, B; A selected; ArrowRight to B | `aria-checked`/`aria-pressed` unchanged; no request |
| 002q | modifier arrows behave as plain arrows | focus A; Shift+ArrowRight; Control+ArrowRight | focus moves as for plain arrows (source does not check modifiers) |
| 002r | a focusable non-item inside the group takes its document-order place in the arrow walk | group with a host `<input>` between items A and B; ArrowRight from A | focus reaches the input before B (source walker, `FocusScope.tsx` 893-950) |
| 002s | keys inside the group do not reach ancestors | host keydown listener on an ancestor; ArrowRight on an item | the ancestor's listener is not called for the arrow keydown (`stopPropagation`, source `useToolbar.ts` 120) |
| 002t | changing `orientation` at update changes the arrow mapping at once | horizontal; update to vertical; ArrowDown | focus moves; `aria-orientation` and `data-ui-orientation` read `vertical` |

### 9.3 TOGGLE-BUTTON-GROUP-003: controlled and uncontrolled channels, refusal and acceptance

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 003a | controlled, host ignores the request: the set is unchanged | `selectedKeys: []`; click A; no update | one request `['A']`; `aria-pressed` `"false"`; no change event |
| 003b | controlled, accepted synchronously inside the handler | host calls `update` with the proposed set inside the handler | one request; items follow; no change event |
| 003c | controlled, accepted later by the host | click A; host calls `update` after a delay | nothing changes until the update; then items follow; the update emits no request |
| 003d | controlled, `preventDefault()` refuses | handler calls `preventDefault()` | unchanged; no change event |
| 003e | controlled, focus moves after a refused request and selection stays | refused click on A; ArrowRight to B | focus on B; `aria-checked` still false on B and A (brief: reject after focus moves) |
| 003f | uncontrolled, `preventDefault()` refuses | `defaultSelectedKeys: []`; handler prevents | unchanged; no change event |
| 003g | direct uncontrolled callback returning `false` refuses | direct attachment; `onValueRequest` returns `false` | unchanged; `onValueChange` not called |
| 003h | uncontrolled accepted: one change event with the array | uncontrolled; click B | one `ui-value-change` `{value: ['B'], reason: 'press'}` |
| 003i | uncontrolled, the request handler throws: reported, and the change still commits | direct attachment; `onValueRequest` throws | `reportError` called; the set commits; one change |
| 003j | single, disallow true, activation of the selected item emits no request | one item selected; disallow true; click it | no request, no change (G-7, listbox precedent) |
| 003k | multiple, disallow true, removing the last key emits no request | one key selected; disallow true; click it | no request, no change |
| 003l | uncontrolled group adopted as controlled by an update | uncontrolled; `update({selectedKeys: ['A']})` | value `['A']`; no request; no change (G-10) |
| 003m | controlled to uncontrolled throws and keeps the previous snapshot | controlled; `update` without `selectedKeys` | `TypeError`; the element restores the accepted options and throws to the caller; value unchanged |
| 003n | non-iterable, `null`, number or non-string keys throw | `selectedKeys` as `null`, `5`, `{}`, `[1]` on attach and on `update` | `TypeError` each time; previous state kept (G-19, G-21) |
| 003o | host changes the value inside the request handler to something else | handler sets the set to `['C']` when `['A']` was proposed | final committed value `['C']`; one request |
| 003p | a second activation while the proposal is outstanding is rejected | controlled host holds the first proposal; click B | one request total; B's click changes nothing |
| 003q | a host adopts control during an uncontrolled request | uncontrolled; the handler calls `update({selectedKeys: []})` | the proposal clears without a commit; no change event (rule 1, section 6.1) |
| 003r | `defaultSelectedKeys` is ignored after attachment and in controlled mode | `selectedKeys: []` with `defaultSelectedKeys: ['A']`; then update the default | nothing selected; no change |
| 003s | an options update never emits a request or a change | both modes; several `update` calls | no `ui-value-request`, no `ui-value-change`, no `ui-press` |
| 003t | the supplied iterable is copied | pass a `Set`, mutate it, read readout | the readout is the copy until `update` is called again |

### 9.4 TOGGLE-BUTTON-GROUP-004: group disabled, item disabled, every activation route

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 004a | group disabled at attach: every item is native-disabled and the root is marked | `disabled` attribute on the element | every item has `disabled`; root `aria-disabled="true"`; root token `disabled`; a press on any item produces no request |
| 004b | a pointer press on a disabled group item produces no press phase | group disabled; press on an item | no `ui-press`; no request |
| 004c | keyboard activation is not possible on disabled items | focus an enabled item, then disable the group; press Space and Enter | no request (EF-4 on focus after disabling is recorded per engine) |
| 004d | a programmatic `click()` on a disabled item produces no request | group disabled; `item.click()` | no request |
| 004e | group disabled during a pointer press: the release does nothing | press on A; disable the group; release on A | no request; no change |
| 004f | re-enabling the group restores activation with one request per click | disabled, then enabled; click A | one request |
| 004g | a host-disabled item stays disabled when the group is disabled then enabled | item B has `disabled` in markup; group disabled, then enabled | B still `disabled`; A usable |
| 004h | destroy keeps the host-written `disabled` and removes only the group's write | group disabled; destroy | the host's `disabled` remains on B; the group's write on A is removed |
| 004i | an individually disabled item: others work, the arrows skip it, its click does nothing | item B disabled; click B; click A | no request for B; one for A; arrows skip B |
| 004j | `aria-disabled="true"` alone on an item does not block activation | item A with `aria-disabled="true"`, not `disabled`; click | one request (ARIA only, P-9 of the toggle) |

### 9.5 TOGGLE-BUTTON-GROUP-005: removal, reorder and reinsertion; re-verification of toggle 005 and 006

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 005a | removing the focused item does not move focus to another item | focus B; remove B | `document.activeElement` is `body`; no request; no error (G-12, source `useToolbar.ts` 133-134) |
| 005b | removing a selected item keeps its key in the readout | A selected; remove A | no request or change; readout still `['A']` (G-11); other items unchanged |
| 005c | reinserting an item with the same key selects it again without a request | 005b, then re-insert A | A shows selected; no request |
| 005d | removing the last enabled item with disallow true makes no request | single item selected; disallow true; remove it | no request; no change |
| 005e | removing the selected item and adding a different key keeps the old key | A selected; remove A; add D | readout `['A']`; D unselected |
| 005f | reordering items changes `keys` order and arrow order, not the selection | items A, B, C selected B; move C before A | readout `['B']`; ArrowRight from C follows the new order |
| 005g | removal while the pointer is down: the release does nothing (toggle 006 row 3) | press on B; remove B; release at the same point | no request; no change |
| 005h | removal inside the request handler commits nothing | handler removes the item | no change; no error; the item's toggle is destroyed |
| 005i | a replacement element with the same key gets no focus memory | focus C, Tab out; remove C; insert a new C; Shift+Tab back | focus lands on the first enabled item, not the new C (G-12, element reference) |
| 005j | an initial key that matches no item is retained | `selectedKeys: ['Z']` with no Z item | readout `['Z']`; no request; no error |
| 005k | TOGGLE-BUTTON-005 re-verified against the group: one activation sends one group request, no item change event | items with keys; click A | one `ui-value-request` on the group; no `ui-value-change` from any item |
| 005l | TOGGLE-BUTTON-005 re-verified: the group accepts by updating the items; items follow | the host accepts inside the handler | item `aria-pressed` follows the group; no item change |
| 005m | TOGGLE-BUTTON-005 re-verified: a group refusal leaves every item unchanged | group `preventDefault()` | no item value changes |
| 005n | TOGGLE-BUTTON-005 re-verified: one item's request does not change another item | click A with B present | only A's state is proposed; B unchanged |
| 005o | TOGGLE-BUTTON-006 re-verified: removal inside the request handler commits nothing, and the old handle is gone | remove the item in the handler | no change; no error (as 005h) |
| 005p | TOGGLE-BUTTON-006 re-verified: the old handle cannot change a replacement with the same key | remove A, insert A, call the old handle's `update` | the replacement keeps its value |
| 005q | TOGGLE-BUTTON-006 re-verified: destroying the old handle after replacement leaves the replacement's attributes alone | destroy the old attachment after the new one attaches | new item keeps `aria-pressed` and `data-ui-root` |

### 9.6 TOGGLE-BUTTON-GROUP-006: roles, projections by mode, and presentation independence

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 006a | single: radiogroup root, items role radio with aria-checked, no aria-pressed | single, items A, B | root `role="radiogroup"`; each item `role="radio"`, `aria-checked` `"true"` or `"false"`, no `aria-pressed` attribute |
| 006b | multiple: toolbar root, items are buttons with aria-pressed, no aria-checked | multiple, items A, B | root `role="toolbar"`; items have no `role` attribute, `aria-pressed` set, no `aria-checked` |
| 006c | single to multiple with one selected: roles reconcile and obsolete attributes are removed | update `selectionMode` to multiple | root `toolbar`; items lose `role` and `aria-checked`; `aria-pressed` reflects the set |
| 006d | multiple to single with two selected is refused | two selected; update to single | `TypeError`; roles and set unchanged (G-6) |
| 006e | multiple to single with one selected reconciles roles | one selected; update to single | items `role="radio"` and `aria-checked`; `aria-pressed` removed; set unchanged |
| 006f | the root's host `role` is restored on destroy when the controller's write is still present | host `role="presentation"` before attach; destroy | host role restored (the write is the controller's last one) |
| 006g | multiple mode nested in a toolbar: the root is `group` and the group handles no arrows | group inside `<div role="toolbar">` | root `role="group"`; arrows do not move focus through the group's own handler (see 108) |
| 006h | a host-owned animation on an item does not delay or change the committed value | host `element.animate()` on item A during a click; `cancel()` the animation mid-click | the request and the commit are synchronous; one request; the value is committed before the animation finishes (G-15, presentation independence) |
| 006i | the root never carries `selected`; items carry `selected` | a selected item | root `data-ui-state` has no `selected`; the item has `selected` |

### 9.7 TOGGLE-BUTTON-GROUP-007: markup, initialisation, upgrade and identity

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 007a | markup initialised by innerHTML: ready, names from content, root label passes through | the brief's markup with `aria-label` on the root | `data-ui-ready="true"`; item names from content; root `aria-label` unchanged |
| 007b | `aria-labelledby` on the root and on items passes through attach, refresh and destroy | host `aria-labelledby` on each | unchanged after each operation |
| 007c | options assigned before upgrade are recovered | reserved tag subclass of the exported class with `selectedKeys` set before registration | the recovered selection is committed at first attach |
| 007d | a non-button item reports an error and stays unready until fixed | a `<div data-ui-part="toggle">`; then replace with a button | error consumed; unready; then ready |
| 007e | duplicate keys report an error and stay unready until one is removed | two items with key A; remove one | error consumed; unready; then ready |
| 007f | a missing key reports an error and stays unready | an item with no `data-ui-key` or `data-ui-value` | error consumed; unready; then ready after fixing |
| 007g | an empty `data-ui-key` is a `TypeError` in direct attachment and an error on the element | `data-ui-key=""` | `TypeError` (direct); element reports it and stays unready |
| 007h | `data-ui-value` is used when `data-ui-key` is absent | item with only `data-ui-value="left"`; `selectedKeys: ['left']` | the item is selected; readout `['left']` (G-5) |
| 007i | `data-ui-key` wins over `data-ui-value` when both are present | item with `data-ui-key="a"` and `data-ui-value="b"` | readout uses `a` |
| 007j | the group writes no `id`, `name`, `value` or `form` on items | markup with `name` and `value` on items | attributes unchanged; `type` is `button` only when absent (the toggle's rule) |
| 007k | the element is ready with zero items and stays ready when items are appended | empty group; append items; refresh | `data-ui-ready="true"` throughout; the items join after the refresh |

### 9.8 TOGGLE-BUTTON-GROUP-008: options replacement, refresh and child changes

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 008a | a complete snapshot replaces the old one: omitted fields revert to their defaults | multiple, orientation vertical, disallow true; `update({})` | single mode, horizontal, disallow false; roles reconcile |
| 008b | an update with the same options changes nothing | `update` with identical options | no request, no change, no press phase |
| 008d | refresh with no DOM change: no request, roles unchanged | `refresh()` | no events; roles and states as before |
| 008e | an item appended after attach joins on refresh, unselected unless its key is in the set | append D; `refresh()` | D unselected; readout unchanged |
| 008f | a replaced child item joins with the current selection; the old toggle is destroyed | remove A (selected) and insert a new A; `refresh()` | the new A is selected; the old attachment cannot change it |
| 008g | changing an item's text keeps the value; one request on click | change text content; click | value unchanged; one request |
| 008h | one user action produces exactly one group request, with several items | three items; click one | one `ui-value-request` |
| 008i | a `ui-toggle-button` wrapper inside a group item container is not a group item | `ui-toggle-button` inside a `<div>` in the group; group's own item beside it | the group ignores the wrapper's toggle; the wrapper is not in the readout |
| 008j | `disallowEmptySelection` set at update with an empty set changes nothing; later removal is refused | empty set; update disallow true; then select and deselect | no change at update; the last removal refused |
| 008k | changing an item's `data-ui-key` re-keys it: old key kept, new key unselected | selected A; change A's key to E | readout keeps `A`; E unselected; no request |

### 9.9 TOGGLE-BUTTON-GROUP-009: controlled channel agreement and form behaviour

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 009a | refuse, accept, then external replacement: items, readout and attributes agree at each step | controlled; refuse one click; accept one click; the host replaces the set | after each step `aria-pressed` or `aria-checked`, the `selected` token and `selectedKeys` agree |
| 009b | items in a form with `name` and `value`: `FormData` has no entries for the group or its items | `<form>` with items `type="button"`, `name="align"`, `value="l"`; several selections | `Array.from(new FormData(form))` is empty for the items |
| 009c | form reset leaves the selection unchanged | selection set; `form.reset()` | selection unchanged; no request; no change |
| 009d | an external replacement after refusal shows the host value; no change event | refuse; host sets `['B']` later | items show B; no change event |
| 009e | multiple controlled agreement with items in a different order from the key list | items in order C, A, B; host sets `['A','C']` | readout `['A','C']` in collection order; items agree |

### 9.10 TOGGLE-BUTTON-GROUP-010: disconnect and reconnect during interaction

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 010a | pointer held, group removed, released at the same point: no request | press on A; remove the group; release at the point | no request; no change; `expectReleased` clean |
| 010b | Space held on an item, group removed, keyup: no request | Space down on B; remove; Space up | no request; no change |
| 010c | reconnecting the same group keeps the uncontrolled set without a request | uncontrolled; accept a change; remove and re-insert | set preserved; no request on reconnect (D-051) |
| 010d | reconnecting a controlled group uses the host's set | controlled `['B']`; remove and re-insert | items show B from the host, not a preserved value |
| 010e | disconnect clears keyboard memory | focus C, Tab out; remove and re-insert the group; Shift+Tab back | focus lands on the first enabled item, not C |
| 010f | replacing the fixture while the pointer is down on the old group: release on the new group does nothing | press on the old group; replace fixture; release on the new group | no request on the new group |
| 010g | a host `update` after removal is ignored | controlled proposal outstanding; remove the group; the host calls `update` on the removed element | no error; no event; no change |
| 010h | fixing an invalid collection reattaches with the preserved set | duplicate key present; uncontrolled set `['A']`; fix the duplicate | group ready; set `['A']` preserved |

### 9.11 TOGGLE-BUTTON-GROUP-011: independence, nesting and restoration on destroy

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 011a | two groups on one page, both with keys A and B | activate in group 1 only | group 2's set, events, memory and focus are unchanged |
| 011b | Tab between two groups: one stop each | Tab from group 1's last item | focus enters group 2 at its first item |
| 011c | a group inside a host container beside an outer group | the outer group's listener sees the inner group's event bubble, but the outer group does nothing | outer set unchanged; inner set changed by its own activation only |
| 011d | a host change to `role` and `aria-orientation` survives destroy | host writes the root `role` and `aria-orientation` after attach; destroy | host values kept (the write no longer equals the controller's last write) |
| 011e | destroy removes the controller's attributes and tokens | attach; destroy | `data-ui-root`, `data-ui-orientation` and the `disabled` token removed; items' `data-ui-root` removed |
| 011f | host `aria-label` survives destroy | host label set | unchanged |
| 011g | destroy is idempotent and the handle becomes inert | destroy twice; `update` and `refresh` after destroy | no error; ignored (see 115) |

### 9.12 TOGGLE-BUTTON-GROUP-012: repetition, leak regressions and order

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 012a | the sequence 001c, 002a and 003b runs twice on one page | run the three cases, then again | the same results both times; `expectReleased` clean after each |
| 012b | create, destroy, create, press, destroy: one request per press | sequence on one page | one request per press; no leftover listener or observer |
| 012c | a deterministic alternative order: controlled cases before uncontrolled | run 003a to 003d, then 003f to 003h | same results as the canonical order |
| 012d | twenty connect and disconnect cycles leave the counters at baseline | repeat connect, activate, remove | counters return to baseline after each cycle |

### 9.13 New requirements (101 and above)

| ID | Case title | Setup and input | Observable result |
| --- | --- | --- | --- |
| 101a | root projections: `aria-disabled` is written both ways; `data-ui-orientation` follows orientation | enabled, then disabled, then horizontal, then vertical | `aria-disabled` `"false"`, then `"true"`; `data-ui-orientation` follows |
| 101b | the root has only the `disabled` token; items have `selected`, `pressed` and `disabled` only when true | a selected, pressed (held) and disabled item | root tokens exactly `disabled` or none; item tokens as stated |
| 101c | no activity or result attributes, and no source data attributes | any state | no `data-ui-activity`, `data-ui-result`, `data-selected`, `data-disabled` on the root; none on items except the toggle's own |
| 102a | invalid `selectionMode` on the element drops the attribute; on the option it throws | `selection-mode="radio"`; `selectionMode: 'radio'` | the attribute is ignored (default single); the option throws `TypeError` |
| 102b | invalid `orientation` is dropped on the element and throws on the option | `orientation="diagonal"` | default horizontal; option throws `TypeError` |
| 102c | non-boolean `disallowEmptySelection` and `disabled` throw on the option | `disabled: 'yes'`, `disallowEmptySelection: 1` | `TypeError`; previous state kept |
| 102d | non-function callbacks throw | `onValueRequest: 'x'` | `TypeError` |
| 102e | more than one key in single mode throws on attach and update | `defaultSelectedKeys: ['A','B']`, single | `TypeError` (G-6) |
| 102f | unknown option keys are ignored | `{foo: 1, selectionMode: 'multiple'}` | multiple; no error |
| 103 | no ARIA or state attributes the group does not own | any state | no `aria-readonly`, `aria-invalid`, `aria-required`, `aria-busy`, and no `data-ui-activity` or `data-ui-result` on any element |
| 104a | `ui-press` is dispatched on the item in phase order | pointer press on A | `start`, `change` (pressed true), `up`, `end`, `change` (pressed false), each once, on A |
| 104b | pointer press phases carry `x`, `y`; keyboard phases carry `key` | pointer press; Space on focused item | pointer phases have `x` and `y`; keyboard phases have `key` |
| 104c | no press phase while the item is disabled | disabled item; press | no `ui-press` |
| 104d | `ui-press` is dispatched on the item, never on the group | any press | the group element does not receive `ui-press` |
| 105 | the group has no focus method of its own | `group.focus()` | the element is not focused and focus does not move |
| 106 | no autoFocus option on the group | `autoFocus` passed on the group | ignored; focus does not move (the group has no such option, so this proves it is not read) |
| 107 | a script-moved focus into the group does not restore memory (modality `virtual`) | focus C by keyboard, Tab out; `group.querySelector(B).focus()` by script | focus on B; no restore to C |
| 108 | nested in a toolbar: the group installs no key or focus listener | group inside `<div role="toolbar">` with an outer arrow handler | the outer toolbar's handler moves focus; the group's listeners do not run |
| 109 | a host write to `aria-pressed` or `aria-checked` is not an input and is overwritten on refresh | host writes the wrong value; `refresh()` | value restored; no request; no change |
| 110a | `selectedKeys` beats `defaultSelectedKeys` | both supplied | the controlled value is shown |
| 110b | item markup `aria-pressed="true"` does not select the item | item with `aria-pressed="true"`, no group value | unselected (the group ignores item markup) |
| 111 | Shift-click and Control-click (non-Apple) toggle once each and carry the modifier flags | Shift-click A; Control-click B | one request each; `originalEvent.shiftKey` and `ctrlKey` true for the matching requests |
| 112 | host ARIA passes through attach, refresh and destroy | `aria-describedby` and `aria-details` on root and items | unchanged after each operation |
| 113 | key identity: duplicates across groups are allowed; duplicates within one group are not | two groups with key A; one group with two A items | the two-group case works; the one-group case is invalid (007e) |
| 114 | a touch tap toggles once | `hasTouch` context; `tap()` on A | one request; one change (Chromium and WebKit; Firefox records the emulation gap, EF-11) |
| 115 | destroy is idempotent; the handle is inert afterwards; the element can reattach | destroy twice; `update`, `refresh` after; reconnect | no error; ignored; reattaches |
| 116 | event flags: `ui-value-request` is cancelable, bubbles and is composed; `ui-value-change` is not cancelable | listeners on the root | the flags match; no `ui-action` event is dispatched |
| 117 | the request detail is exact | click B with A selected | `{value: ['B'], reason: 'press', originalEvent}`; a fresh array each time |
| 118 | the direction follows a `dir` change at the next key press | horizontal; ArrowRight; set `dir="rtl"` on an ancestor; ArrowRight | the second press moves the other way (G-20) |
| 119 | the default orientation is horizontal, shown on the root | no `orientation` given | `aria-orientation="horizontal"`; `data-ui-orientation="horizontal"` |

### 9.14 Count

The counts below come from grepping the tables in this section. Row 008c was removed because it repeated 003s. The matrix has 163 rows with unique IDs.

- Requirements 001 to 012: 133 rows. 001: 12; 002: 20; 003: 20; 004: 10; 005: 17; 006: 9; 007: 11; 008: 10; 009: 5; 010: 8; 011: 7; 012: 4. Cases 005k to 005q re-verify toggle cases 005 and 006 against the real group, as the toggle's revision 2 asks (A-R2-4).
- Requirements 101 to 119: 30 rows. 101: 3; 102: 6; 103: 1; 104: 4; 105 to 119: 16 (110 is split into 110a and 110b).

Total: 133 + 30 = 163.

## 10. Assignment boundary

- **Allowed paths** (from the assignment): `packages/design-system/src/behaviours/toggle-button-group/`, `packages/design-system/src/elements/toggle-button-group.ts`, `packages/design-system/tests/browser/toggle-button-group.spec.js`, `packages/design-system/docs/components/toggle-button-group.md`, `packages/design-system/docs/implementation/contracts/toggle-button-group.md` (this file), and `packages/design-system/docs/implementation/reports/toggle-button-group.json`.
- **Shared paths the worker must not edit:** `package.json`, `package-lock.json`, `packages/design-system/package.json`, `packages/design-system/src/internal/`, `packages/design-system/src/elements/base.ts`, `packages/design-system/tests/browser/support/`, `packages/design-system/vite.browser.config.ts`, `packages/design-system/playwright.config.js`, `packages/design-system/biome.json`, `packages/design-system/src/index.ts`, and the rest of `packages/design-system/docs/implementation/`. The toggle controller (`src/behaviours/toggle-button/`) belongs to the toggle family and is outside this assignment, so S-1 needs the orchestrator or the toggle family to make it.
- **One browser test file:** `tests/browser/toggle-button-group.spec.js`, using `componentFile` with `entry: '/build/elements/toggle-button-group.js'`, `tags: ['ui-toggle-button-group']`, `controlledClock: false` (the group has no timers), `styleOwnership: []`, `verifyReleased: expectReleased`, and `contextOptions: { hasTouch: true }` for case 114. The direct-attachment cases import `/build/behaviours/toggle-button-group.js`.
- **Commands** (from the worktree after the one-time `node_modules` symlink, in `packages/design-system`), with port 43249 from the assignment:

  ```sh
  npm run build:browser
  KEEL_TEST_PORT=43249 KEEL_TEST_OUTPUT=test-results/toggle-button-group npx playwright test -c playwright.config.js tests/browser/toggle-button-group.spec.js --workers=1 --project=chromium
  KEEL_TEST_PORT=43249 KEEL_TEST_OUTPUT=test-results/toggle-button-group npx playwright test -c playwright.config.js tests/browser/toggle-button-group.spec.js --workers=1 --project=firefox
  KEEL_TEST_PORT=43249 KEEL_TEST_OUTPUT=test-results/toggle-button-group npx playwright test -c playwright.config.js tests/browser/toggle-button-group.spec.js --workers=1 --project=webkit
  npx tsc -p tsconfig.json --noEmit
  npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/toggle-button-group src/elements/toggle-button-group.ts tests/browser/toggle-button-group.spec.js
  ```

  Engines run one at a time with one worker (D-048). The whole three-engine file runs before the worker returns.
- **Browser projects:** `chromium`, `firefox`, `webkit`.
- **Documentation output:** `docs/components/toggle-button-group.md` (the public contract in prose, including the migration note from the brief's markup to `data-ui-key`, and the difference list), and the worker report `docs/implementation/reports/toggle-button-group.json`.
- **Blocked dependencies:** **S-1 blocks implementation of single mode** (G-3). The rest can start once the orchestrator answers section 0. S-2 is needed before the keyboard code is written (G-1). S-3 (capability K04) is needed before the modality subscription is written (G-13).

## 11. Differences, engine facts and evidence gaps

### 11.1 Differences from React Aria

Nothing below is approved. Each row is a proposal until the orchestrator accepts it. Authority is "pending orchestrator". A difference that is only the shape of a value (P-3) does not change behaviour. A difference that changes what the user sees, or what a host can do, is named as such.

| ID | Source behaviour (file, line) | Keel behaviour | Reason | Affected cases |
| --- | --- | --- | --- | --- |
| P-1 | `onSelectionChange` is called on the set update, which happens in the activation (`useToggleGroupState.ts` 79-93; `useControlledState.ts` 62-79). The source has no request before commit. | `ui-value-request` is cancelable and comes first. Uncontrolled refusal leaves the set unchanged. | K07 and the toggle's own P-2. A host needs to refuse an uncontrolled change. | 003f, 003g |
| P-2 | `onSelectionChange` fires for a new `Set` even when its contents are unchanged (`useControlledState.ts` 66, 77). | No request and no change when the result equals the set (G-7, listbox precedent). | Listbox states "A gesture whose result equals the current selection emits nothing" (`listbox.md`). A no-op request would tell a host that a change was asked for. | 001d, 003j, 003k |
| P-3 | `onSelectionChange(keys: Set<Key>)` (`useToggleGroupState.ts` 31). | `string[]` in collection order in the detail and in the readout (G-8, D-046). | Keel collection vocabulary. The change is in the value's shape, not the behaviour. | 117, 003h |
| P-4 | `data-orientation`, `data-disabled`, `data-selected`, `data-hovered`, `data-focused` and `data-focus-visible` (`ToggleButtonGroup.tsx` 96-97). | Not reproduced. `data-ui-orientation` and the `disabled` token replace them. Nothing in the repository styles this tag. | The shared projection replaces these, as for the toggle (P-4 there). | 101a, 101b, 101c |
| P-5 | The nested-toolbar check runs on each render (`useToolbar.ts` 60-66). | Runs at attach and at `refresh()`. An ancestor role change is noticed only then. | No browser event for an ancestor role change, as for the toggle's P-9. | 108 |
| P-6 | Memory is restored only when the last interaction was a keyboard one (`useToolbar.ts` 141). | Same rule. The difference is only that Keel reads the shared modality service. | None. Listed so a reader does not assume the source's modality is a different mechanism. | 002n, 002o, 107 |
| P-7 | Items' `ToggleButton` falls back to a standalone toggle when the item has no `id` (`ToggleButton.tsx` 86, `groupState && props.id != null`). | Missing key is an invalid collection (conventions section 3). The group reports it and stays unready. | Conventions section 3 is binding. | 007f |
| P-8 | No `disallowEmptySelection` enforcement on initial data (`useToggleGroupState.ts` 83-89 applies to toggles only). | Same. Initial empty data is allowed. | Parity. Listed because the brief asks for the rule to be defined. | 001f |
| P-9 | `aria-disabled` on items is not a disabled state (`isFocusable.ts` 17-46 checks only native `disabled`). | Same. `aria-disabled` items are focusable and activatable. | Parity, and the toggle's rule. | 002g, 004j |
| P-10 | Group `isDisabled` disables items through React props (`useToggleButtonGroup.ts` 136). | Writes the item's native `disabled`, conditionally, and restores only its own write (G-4). | The native attribute is the only way the toggle's observer and the platform see the disabled state. | 004a, 004g, 004h |
| P-11 | Items' `type` and form attributes are not exposed (`AriaToggleButtonProps` omits them, `useToggleButton.ts` 46-56). | The host's `type` stays; the toggle writes `type="button"` only when absent. An explicit `submit` submits natively. | The toggle's P-11. | 007j |
| P-12 | Direction comes from `useLocale()` (`useToolbar.ts` 67). | Direction comes from the computed direction of the group (`directionOf`, which follows `dir`). | Keel has no locale service in the shared runtime. A locale with no `dir` attribute is read differently. | 002b, 002d, 118 |
| P-13 | `selectedKeys: null` is uncontrolled (`useToggleGroupState.ts` 64). | `null` throws `TypeError` (G-21). | Conventions section 4 and shared rules section 7. | 003n |
| P-14 | (Only if G-1 is rejected) roving `tabindex` is not in the source toolbar. | Not in this contract. Recorded so that a roving alternative is visibly a difference. | G-1. | 002h, 002k to 002n (would change) |
| P-15 | (Only if G-2 is rejected) Home, End, PageUp and PageDown are not handled by the source. | Not in this contract. Recorded so that an addition is visibly a difference. | G-2. | 002i, 002j (would change) |
| P-16 | Single-mode items are `role="radio"`, but arrow keys only move focus (`useToolbar.ts` 78-95), which the WAI-ARIA radio pattern does not do. | Kept as the source (G-16). | Parity, and the brief's rule that focus and selection stay independent. The mismatch is a visible accessibility issue. | 002p, 003e |
| P-17 | `aria-labelledby` is copied when `aria-label` is absent (`useToolbar.ts` 154). | Not copied. The host owns labelling. | Keel does not add ARIA the host did not write (the controller copies nothing). | 007b |
| P-18 | The source's `SharedElementTransition` and `SelectionIndicatorContext` (`ToggleButtonGroup.tsx` 99, `ToggleButton.tsx` 139). | No indicator (G-15). | Appearance is deferred. | 006h |

### 11.2 Engine facts to measure

Each row becomes a case or an assertion with a comment, measured in each engine. An engine difference keeps an assertion for every engine.

| ID | Fact | Why it matters | Cases |
| --- | --- | --- | --- |
| EF-1 | WebKit on macOS keeps buttons out of the Tab order (D-043, Option+Tab). Tab from a focused button in WebKit may not move to the next button, and the group's Tab hop depends on the browser's next focusable. | Cases 002k to 002n and 002l rely on the native Tab default after the hop. | 002k, 002l, 002m, 002n |
| EF-2 | WebKit focuses a button on mouse press only with a `tabindex` (D-017, D-043). | Pointer focus assertions (002o) differ by engine. | 002o, 107 |
| EF-3 | Enter activates on `keydown` and Space on `keyup` (toggle D-006). | Item activation timing in key cases. | 004c, 010b |
| EF-4 | Focus on a button that becomes disabled while focused: whether it stays the active element differs by engine. | Case 004c records focus per engine before asserting no request. | 004c |
| EF-5 | `element.click()` on a disabled button dispatches no click (the specification). | Programmatic route in 004d. | 004d |
| EF-6 | `preventDefault()` on an arrow key stops the page from scrolling in each engine. | Edge cases (002e) assert the prevented default, not the scroll. | 002e, 002a |
| EF-7 | Home, End, PageUp and PageDown default to page scrolling in each engine. | Cases 002i and 002j assert only that focus is unchanged and the key is not prevented. | 002i, 002j |
| EF-8 | Computed `direction` follows the `dir` attribute on an ancestor in each engine. | RTL cases rely on `directionOf`. | 002b, 002d, 118 |
| EF-9 | A nested `focusin` raised by `focus()` inside a `focusin` handler is delivered synchronously in each engine. | The queue rule in section 6.2 assumes it is queued, not lost. | 002n |
| EF-10 | `element.animate()` and its `cancel()` run in each engine, and `finish` is not raised on cancel. | Case 006h depends on the animation API. | 006h |
| EF-11 | Firefox emulation of `hasTouch` for `tap()`. | Case 114 may be an explicit gap in Firefox (toggle 114 precedent). | 114 |

### 11.3 Evidence gaps and worker limits

- **Keyboard geometry.** The source calls `scrollIntoViewport` (`useToolbar.ts` 113-117) so that a partly visible item scrolls fully into view in an overflowing toolbar. Keel has no equivalent in the shared runtime, and the browser contract forbids authored overflow to create the case. Native focus scrolling is the only behaviour available. This is a gap: the case cannot be written without authored layout. It is recorded here, not counted.
- **Assistive technology.** No claim is made about screen-reader behaviour in single mode, given P-16. Cases prove DOM and ARIA exposure only.
- **Touch and locale.** Case 114 covers Playwright's touch emulation only, not a physical device.
- **Source tests.** The pinned source test file `ToggleButtonGroup.test.js` covers rendering, disabled state, single and multiple selection, arrow navigation and labelling. It has no Home, End or page-key tests, no RTL test, and no removal test. The matrix's extra cases are the Keel rules and the brief's requirements, not copies of source tests.
- **Source behaviour not inspected.** The source's `useToolbar` hover and focus callbacks, and the `SharedElementTransition` implementation, are presentational and were read only for their references. Their internal behaviour is not part of the contract.

## 12. Shared changes requested and dependency notes

| ID | Change | Owner | Needed for | Blocking |
| --- | --- | --- | --- | --- |
| S-1 | **Internal projection mode for the toggle controller.** Add an internal entry, for example `attachToggleButtonItem(root, options, {projection: 'pressed' \| 'checked'})`, in `src/behaviours/toggle-button/item.ts`. It is not re-exported from the package entry. In `checked` mode the commit writes `role="radio"` and `aria-checked` (from `accepted`) and removes `aria-pressed`. In `pressed` mode it behaves exactly as today. The public `attachToggleButton` is unchanged. | toggle-button family or orchestrator (the group may not edit the toggle directory) | single mode (G-3), projections 006a, 006c, 006e, 101a to 101c | **yes** |
| S-2 | **Shared focusable helper.** `navigation.ts` (or a new `internal/focusables.ts`, orchestrator-owned) exports `focusables(container): HTMLElement[]`, the source's `isFocusable` test: the selector covers native controls without `disabled`, anchors with `href`, `summary`, media with `controls`, contenteditable, and any `[tabindex]` without `disabled`, filtered by visibility and inertness. `overlay.tabbables` is narrower: it excludes `tabindex` values below zero and requires layout boxes (`overlay.ts` 38-45). Reusing it would drop case 002h, so the group needs the wider set. | orchestrator | the arrow walk (G-1, section 6.2) | yes, before the keyboard code |
| S-3 | **Capability K04 added to the assignment.** The group uses `observeModality` (subscription) and `currentModality` (the read) from `internal/modality.ts`. No change to the service. | orchestrator (assignment capability list) | memory restore (G-13) | no, but the assignment must list it |
| S-4 | **No new registered event, state token or extension.** The group uses `ui-value-request`, `ui-value-change` and `ui-press` (`UI_EVENTS`), the `disabled`, `selected` and `pressed` tokens, and `data-ui-orientation` (registered, D-015). | none (confirmed) | section 2.6, 7 | no |
| S-5 | **`scanCollection` options.** The group uses `isDisabled` (native test only) and `keyAttributes` (`data-ui-key`, then `data-ui-value`), both existing options (`collection.ts` 36-48). | none (existing) | 007h, 007i, 002g | no |
| S-6 | **Element base.** `preserve()`, `structure()`, `partsComplete()` and the attribute options are all existing hooks. No change to `base.ts`. | none (existing) | sections 6.3, 8.3 | no |
| S-7 | **Native-button wiring.** The item's claim, disabled observation and `type` default come from the toggle through `native-button.ts` (D-066). The group does not import it directly. | none (existing) | G-10, 007j | no |

**Breaking changes to existing Keel code:** none. The family adds three files and the element registration. The orchestrator adds the package exports `./behaviours/toggle-button-group` and `./elements/toggle-button-group` at integration. S-1 adds an internal entry to the toggle directory without changing the toggle's public behaviour or its matrix, so the toggle's cases must still pass unmodified.

**Brief conflicts, listed so the orchestrator can decide them together:** the brief's "one sequential tab stop" and "roving focus" (G-1); the brief's "Home and End" (G-2); the brief's "selection indicator" (G-15); the brief's "takes over an uncontrolled item by one-way adoption" (G-10); the brief's `activeKey` context (replaced by an element reference, G-12); and the brief's `data-ui-value` markup (G-5).

## 13. Freeze

Not frozen. The orchestrator decides G-1 to G-21, approves or rejects P-1 to P-18 and the engine-fact plan EF-1 to EF-11, lands or schedules S-1 and S-2, adds K04 to the assignment (S-3), and then sets `contract-ready` with a contract hash. The worker does not implement until that happens.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 5c05a3c. These amendments override anything above that conflicts with them. Rule: the source governs over preference; where the brief explicitly requires something the source does not do, the brief governs and the source difference is recorded.

- **A-1 (G-1, brief governs).** The brief requires "one sequential tab stop" (TOGGLE-BUTTON-GROUP-002) and roving focus (section 3). Implement a roving tab stop as the tabs family does: exactly one enabled item has `tabindex="0"` (the last-focused item, else the first selected, else the first enabled), the others `-1`, owned and restored conditionally; arrows move focus within the group following orientation and RTL through `navigation.ts`; Tab leaves the group. Record the source's all-items-tabbable toolbar model as an SD. Keyboard re-entry lands on the roving item.
- **A-2 (G-2, brief governs).** Home and End move focus to the first and last enabled item. Record the source's omission as an SD. Page keys are not handled.
- **A-3 (G-3, S-1 accepted).** Single mode projects `role="radio"` and `aria-checked` on items, multiple mode `aria-pressed`, as the brief and source require. Add an internal projection mode to the toggle-button controller (`checked` versus `pressed`), reachable only through an internal entry the group imports, not a public option. Implement it as your first, separate commit; every existing TOGGLE-BUTTON case must pass unmodified in all three engines. `src/behaviours/toggle-button/` is in your allowed paths for that commit only.
- **A-4 (S-2 rejected).** No shared focusable helper. Navigate over the group's own registered items, skipping disabled ones, as tabs does with its tab parts.
- **A-5 (G-13, S-3).** K04 (focus observation and modality) is added to the capabilities for the keyboard-only memory restore.
- **A-6.** G-4 to G-12 and G-14 to G-21 are approved as recommended. G-7 follows the listbox precedent (a request only for a real change) and G-16 keeps the source's focus-only arrows in single mode (P-16), both recorded as differences. G-10: adoption is group-level only; a standalone toggle attachment on an item makes the collection invalid.
- **A-7.** P-1 to P-18 are recorded compatibility differences. Adjust the matrix for A-1 and A-2 (the tab-stop and Home/End rows follow the brief) before writing cases, and state the final total. Cases 005k to 005q re-verify toggle-button cases 005 and 006 against this group. Run engines one at a time with one worker (D-048) on port 43249.
- **A-8.** Before implementing: delete your untracked draft, merge `components/implementation` into `comp/toggle-button-group`, and confirm the frozen hash.

## Matrix revision 2 (worker, for amendments A-1, A-2 and A-4)

Recorded by the worker in Phase B before any case was written. The body above is the frozen revision 1 text, kept for the record. Where this section and the body differ, this section governs.

**Model applied.** Roving tab stop (A-1): exactly one enabled item has `tabindex="0"`, the last focused enabled item, else the first selected enabled item, else the first enabled item. Every other item has `tabindex="-1"`. The group owns `tabindex` on items and restores it conditionally on destroy. Arrow keys move focus over the group's own registered items, skipping native-disabled items, without wrapping. Home and End move focus to the first and last enabled item. Page keys are not handled (A-2). Tab leaves the group, and the focused item is the only Tab stop. Keyboard re-entry lands on the roving item. No focus memory is kept outside the roving item, and no modality is read (A-5: K04 is listed, but nothing reads the modality service, because keyboard re-entry is native once the roving tab stop is correct).

**Recorded differences from the source (SD, A-1 and A-2).** SD-1: the source's toolbar keeps every enabled item in the native tab order and uses a Tab hop with memory (`useToolbar.ts` 96-107, 126-146). SD-2: the source does not handle Home or End (`useToolbar.ts` 78-111). Both replace P-14 and P-15 of the body.

**Superseded rows, rewritten or removed.**

| ID | Change |
| --- | --- |
| 002h | Rewritten: exactly one enabled item has `tabindex="0"` (roving), others `-1`. A host `tabindex` is restored on destroy (see 011h). |
| 002i | Rewritten: Home and End move to the first and last enabled item and are prevented. |
| 002j | Rewritten: PageUp and PageDown are not handled. Focus is unchanged and the key is not prevented. |
| 002k | Rewritten: Tab from outside enters at the roving item. |
| 002l | Rewritten: after an arrow move, the new item is the roving item, and Tab leaves the group from it. |
| 002m | Rewritten: Shift+Tab from the roving item leaves the group backwards. |
| 002n | Rewritten: keyboard re-entry lands on the last focused (roving) item. |
| 002o | Rewritten: pointer focus on an item makes it the roving item. |
| 002r | Rewritten: a nested item in a plain wrapper takes its registered position. A focusable that is not an item is not part of the arrow walk. |
| 002u | New: when every item is disabled, no item has `tabindex="0"`. |
| 005a | Rewritten: removing the focused item moves focus to `body`, and the roving item is recomputed from the remaining items. |
| 005i | Rewritten: a replacement with the same key does not inherit the roving item. The roving item falls back to the first selected, else the first enabled. |
| 010e | Rewritten: disconnect clears the roving item. Reconnect uses the fallback rule. |
| 011h | New: destroy restores a host `tabindex` that the group overwrote, when the group's write is still in place. |
| 107 | Rewritten: script focus on item B makes B the roving item. |

**Totals after revision 2.** 001: 12. 002: 21. 003: 20. 004: 10. 005: 17. 006: 9. 007: 11. 008: 10. 009: 5. 010: 8. 011: 8. 012: 4. Requirements 001 to 012: 135 rows. Requirements 101 to 119: 30 rows (101: 3; 102: 6; 103: 1; 104: 4; 105 to 119 with 110 split: 16). **Total: 165 rows.** Cases 005k to 005q re-verify toggle-button cases 005 and 006 against the real group.

## Orchestrator correction (revision 3)

Recorded at integration of `0c20756` (toggle-button internal projection `281fd60`). The worker's "revision 2" matrix section above (165 rows, merged into 61 parameterised cases) is accepted.

- **A-R3-1 (K04).** Listed but not used: with a roving tab stop, keyboard re-entry is native, so no modality subscription is needed. Accepted.
- **A-R3-2 (follow-up, known gap).** A `selectionMode` change issued from inside an item's own request handler reattaches that item before the toggle's queued release completes, so the reattach throws "toggle-button is already attached". The source allows a mode change at any time, so the fix is to defer the remount until the release completes, not to reject the change. No matrix row covers it yet; recorded in `ORCHESTRATION.md` follow-ups.
- **A-R3-3.** G-16 (focus-only arrows in single mode, source behaviour) stays a recorded difference with its accessibility note.

## Orchestrator correction (follow-up A-R3-2)

Applied on branch `comp/followups`, after the A-R3-1 to A-R3-3 corrections above.

- **A-R3-2 (fixed).** A `selectionMode` change issued from inside an item's own request handler is accepted, as the source allows, and no longer throws. The item's toggle still holds its native button until its queued release runs, which happens only after its request returns. The group therefore leaves that one item unattached on the current pass, and it schedules its own `REMOUNT` event as a microtask. That event runs after the release has completed, and the item is then remounted in the new mode. A remount that still finds the button claimed after its release is reported as an error rather than retried, so a real conflict cannot loop.
- Case: `TOGGLE-BUTTON-GROUP-003 (A-R3-2) a selectionMode change made inside an item's own request waits for that item's release, then remounts every item in the new mode`. It failed before the fix with `toggle-button is already attached` and passes after it.
