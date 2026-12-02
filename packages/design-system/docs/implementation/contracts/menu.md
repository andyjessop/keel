# Menu implementation contract

Status: **DRAFT revision 0, written by the assigned worker. Not frozen.** The orchestrator freezes this file, records its hash in `status.json` and then tells the worker to implement. Everything marked **PROPOSAL (P-n)**, **SIMULATION**, **ISSUE (MN-nn)** or **source difference (SD-n)** needs an orchestrator decision; the worker cannot approve its own omissions (section 13).

Reading order: sections 1 to 4 describe Menu as a component: what it is, the markup, the options and events, and how every source member maps. Section 5 defines the value channels. Section 6 is the interaction contract (triggers, opening, keyboard, activation, submenus, dismissal, links, selection, loading), written as decision tables so the machines in section 8 can be checked against it. Section 7 gives DOM ownership and semantics, section 8 the state machines, sections 9 and 10 the public projections and resources. Section 11 is the acceptance matrix. Sections 12 and 13 are the assignment boundary and the differences, proposals, issues and breaking changes. The collection vocabulary, focus model and selection algebra deliberately follow the frozen listbox contract (`contracts/listbox.md`, revision 1); where Menu differs, the difference is stated.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `menu`, Menu |
| Owned parts | `MenuTrigger` (the `trigger` part and its press, long-press and context-menu modes), `Menu` (the `popup` part, its `item` parts, `separator`, `header`, `empty`, `status`), `MenuItem` (`item`, with `label`, `description`, `shortcut` and `indicator` text parts), `MenuSection` (`section` with its `header`), `SubmenuTrigger` (the `submenu` wrapper part holding a `trigger` item and a nested `popup`), `MenuLoadMoreItem` (`load-more`) |
| Capabilities | K02 (press, long press), K03 (hover intent, departure grace; see MN-01), K04 (modality), K05 (roving focus, typeahead), K06 (keyboard policy, composition), K07 (controlled and uncontrolled channels), K08 (stable collection identity), K09 (selection policy), K14 and K15 (popup visibility, dismissal, positioning, through the popover), K17 (announcements), K18 (host-owned async loading), K19 (locale, direction), K28 (attachment lifecycle), K29 (public state projection) |
| Tag, entries | `ui-menu`; browser entry `/build/elements/menu.js`; direct attachment `/build/behaviours/menu.js` |
| Implementation level | 4 (composite interaction). The popup surface is the integrated popover family (level 3); the declarative baseline has no equivalent (a native menu needs script) |
| Contract revision, hash | revision 0, hash `null` (set at freeze) |
| Target repository base | `18c6c5c3edba0ce8e637bf80d3f3c95fc00fc802` (assignment `baseCommit`), branch `comp/menu`; the worktree was fast-forwarded to `f32f847` (integration branch: the shared collection services of decisions D-045 and D-046, the pointer-input helpers of D-047 and the sequential engine runner of D-048) before the contract was finished |
| Integrated dependency | `popover` (frozen contract revision 1 with amendments A-1 to A-11; code `src/behaviours/popover/`, `src/elements/popover.ts`; consumer page `docs/components/popover.md`) and the shared services of D-045 (`extendSelection` is not used, `createListDelegate`, `createTypeahead` with a locale, `observeSentinel`, `PressOptions.longPress`, `scanCollection(..., { isDisabled })`, `isApplePlatform`) |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Shared rules hash | `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (verified against the worktree) |
| Browser contract hash | `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (verified) |
| Conventions hash | `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (verified) |
| Brief hash | `59f009aa63d4d73aa287dbbc4c56db1486cd296b3b8cd5c1e9c1b868410461b2` (verified) |
| Source slice | `packages/design-system/docs/implementation/slices/menu.json` (113 records, 706 field rows) |
| Test port, output | 43226, `test-results/menu` |

Source files read for this contract (all at the pinned commit, under `packages/`): `react-aria-components/src/Menu.tsx`; `react-aria/src/menu/useMenuTrigger.ts`, `useMenu.ts`, `useMenuItem.ts`, `useMenuSection.ts`, `useSubmenuTrigger.ts`, `useSafelyMouseToSubmenu.ts`; `react-stately/src/menu/useMenuTriggerState.ts`, `useSubmenuTriggerState.ts`; `react-aria/src/interactions/useContextMenu.ts`, `useLongPress.ts`; `react-aria/src/selection/useSelectableCollection.ts`, `useTypeSelect.ts`; `react-aria/src/utils/useLoadMoreSentinel.ts`; `react-aria/intl/menu/en-US.json` and its 33 siblings. Audit chapters: "Shared collection contract" and "Menu and submenus" in `docs/component-kit/reference/react-aria-audit.md`. The slice holds declarations only, so behaviour (open focus strategies, close-on-select rule, submenu keys, transit corridor) comes from those files; where Keel differs, section 13 says so.

### 1.1 What is being built, in one paragraph

Menu is a light-DOM enhancement of a host-rendered trigger and a host-rendered popup of actions or options. The host owns the data, the markup and each item's stable `data-ui-key`; the controller owns the ARIA roles and states on those elements, the roving tab stop inside each open level, keyboard and pointer interaction, typeahead, the selection value channels, submenu opening and closing, load-more signalling and the way the popup is opened and dismissed (through the popover). It never fetches, navigates, deletes or routes: a selection is a request, an action is a notification, a link is followed by the browser, and loading more is a request the host answers. One controller instance (the **tree owner**) owns the whole menu tree: the root level and every nested submenu level, so the open submenu path is one value in one machine. Each level's popup is an attachment of the popover family (`attachPopover`) so visibility, placement, dismissal and focus restoration are not reimplemented.

### 1.2 Evidence kinds used in this contract

Every acceptance row carries one of these labels and the report must repeat them. Playwright cannot produce physical touch, an operating-system IME, a keyboard-invoked context menu on every platform or assistive technology; those are named simulations or gaps, not passes.

| Label | Meaning |
| --- | --- |
| `real` | Trusted Playwright input (`keyboard`, `mouse`, `touchscreen`). The page does not dispatch the input events. |
| `sim-pointer` | **SIMULATION.** The case dispatches `PointerEvent`/`MouseEvent` sequences (pointer type `touch`, `pen`, a cancelled pointer) from page code. Real handlers run; the events are untrusted. Used only where Playwright cannot generate the input in that engine (touch long press, touch cancel, pen). |
| `sim-ime` | **SIMULATION.** `KeyboardEvent`s with `isComposing: true`, `keyCode: 229` or `key: 'Process'`. Proves the composition guard, not an operating-system IME. |
| `sim-platform` | **SIMULATION.** A `contextmenu` event dispatched from page code after a real key press, standing for the keyboard-invoked context menu (Shift+F10, the Menu key, macOS Control+Enter), which Playwright cannot generate on every platform. |
| `geometry` | The case measures the real layout of an unstyled fixture at run time and derives its expectation from the measurement (never from hard-coded pixels), after asserting its own layout guard. |
| `clock` | Uses the file's controlled clock (`suite.advance`). Combined with any label above. |
| `unit` | A pure exported function called inside the page with literal arguments. |
| `static` | Not a browser case: typecheck or import graph evidence, listed so the row is not lost. |

Rows whose real input cannot be produced in an engine list the labelled twin that runs there. The twin is reported as simulation evidence only.

### 1.3 Engine facts measured for this draft

I ran throwaway experiments (not part of the repository) in Playwright Chromium, Firefox and WebKit on this machine. The contract depends on these results; the implementation worker re-proves each one in the spec (the cases named in brackets) and returns a contract issue with the exact observation if an engine disagrees.

1. **Opening on pointer down, releasing on the trigger.** A popup opened from a `pointerdown` handler on its trigger stays open through the matching `pointerup` and the trailing `click` in all three engines when the trigger is the popup's `popovertarget` invoker. A manual popup (which has no light dismiss at all) is the design used here, so the question does not arise (fact 3). [MENU-001]
2. **Press on the trigger, release over an item.** (Measured with an `auto` popup and an invoker trigger; the click target is a dispatch rule that does not depend on the popup mode.) `pointerup` is dispatched on the item under the pointer; the trailing `click` is dispatched on the nearest common ancestor of the press and release targets (here `body`), **not** on the item, in all three engines. A menu that wants "press the trigger, drag to an item, release to activate" therefore cannot rely on the item's `click`: it needs the press service's `up` phase on the item. [MENU-003]
3. **Context menu opened from a native `auto` popup.** A popup shown from a `contextmenu` handler (right button) is closed again by the matching pointer release in Firefox and WebKit and survives it in Chromium (measured with Playwright's synthetic right click; the order of `contextmenu`, release and light dismiss differs per engine). A manual popup with the popover's managed outside-press dismissal ignores a pointer-up whose pointer-down was not recorded while open, so it survives in all three. This is why every Menu level uses managed (manual) dismissal (section 6.6). [MENU-001, MENU-010]
4. **Hiding a parent popup does not hide a showing manual descendant.** `hidePopover()` on a manual parent leaves a showing manual child open in all three engines; hiding an `auto` parent also leaves a manual child open (it only hides `auto` descendants). Menu levels are all manual, so the tree owner closes the levels itself, deepest first (section 6.6). [MENU-007, MENU-013]
5. **Escape and nested popups.** Established by the popover contract (engine facts 4 and 10 there): `preventDefault()` on the Escape `keydown` stops native dismissal, and a document-level handler that finds an open overlay inside its popup leaves the key to that inner overlay. Menu relies on the popover's managed Escape for every level and adds no Escape handler of its own. [MENU-009]

## 2. Public anatomy

### 2.1 Element form

```html
<ui-menu>
  <button type="button" data-ui-part="trigger" class="actions-trigger">Actions</button>
  <div id="actions" data-ui-part="popup" aria-label="Actions">
    <div role="none"><button type="button" data-ui-part="item" data-ui-key="rename">
      <span data-ui-part="label">Rename</span>
      <kbd data-ui-part="shortcut">F2</kbd>
    </button></div>
    <div role="none"><button type="button" data-ui-part="item" data-ui-key="duplicate">Duplicate</button></div>
    <hr data-ui-part="separator">
    <div data-ui-part="section" data-ui-key="view" data-ui-selection-mode="single">
      <span data-ui-part="header">View</span>
      <div role="none"><button type="button" data-ui-part="item" data-ui-key="list">List</button></div>
      <div role="none"><button type="button" data-ui-part="item" data-ui-key="grid">Grid</button></div>
    </div>
    <div data-ui-part="submenu">
      <div role="none"><button type="button" data-ui-part="trigger" data-ui-key="share">Share</button></div>
      <div id="share-menu" data-ui-part="popup" aria-label="Share">
        <div role="none"><a data-ui-part="item" data-ui-key="mail" href="mailto:">Email</a></div>
        <div role="none"><button type="button" data-ui-part="item" data-ui-key="copy" disabled>Copy link</button></div>
      </div>
    </div>
    <div data-ui-part="empty" hidden>No actions.</div>
    <div data-ui-part="load-more" data-ui-key="more"></div>
  </div>
  <div data-ui-part="status"></div>
</ui-menu>
```

The element is the menu **tree root**. Its single top-level `trigger` and `popup` parts are the root level. The controller writes `role="menu"` on every `popup`, `role="menuitem"`, `menuitemradio` or `menuitemcheckbox` on every item (section 7), `role="group"` on sections and `role="presentation"` on headers. A `submenu` wrapper is one nested level: its `trigger` is also an item of the level that contains the wrapper, and its `popup` is the submenu. The popup must be a DOM descendant of the parent popup, which the wrapper guarantees; the native stacking and focus rules of the popover depend on it. Items in the unstyled fixture sit in `div role="none"` rows so they stack vertically; real hosts use whatever layout they have.

```js
import '/build/elements/menu.js';

const menu = document.querySelector('ui-menu');
menu.options = {
  trigger: 'press',
  selectedKeys: ['list'],            // the root channel; defined at first attachment means controlled
  channels: { view: { selectionMode: 'single', selectedKeys: new Set(['list']) } },
  disabledKeys: ['duplicate'],
};
menu.addEventListener('ui-action', (event) => run(event.detail.key));      // dispatched on the item, bubbles
menu.addEventListener('ui-value-request', (event) => {
  // event.detail: { value: 'all' | string[], reason, key, channel: string | null, originalEvent? }
  const { channel, value } = event.detail;
  menu.options = { ...menu.options, channels: { ...menu.options.channels, [channel]: { ...menu.options.channels[channel], selectedKeys: new Set(value) } } };
});
menu.addEventListener('ui-open-change', (event) => track(event.detail));   // { open, level, key }
menu.addEventListener('ui-load-more', (event) => loadMore(event.target.dataset.uiKey));
```

Host rendering of a dynamic menu needs no descriptor protocol. The host adds, removes, reorders or hides `item`, `section`, `submenu` and `load-more` elements with ordinary DOM operations; the element base batches the mutations (one microtask) and calls `refresh()`, which re-runs the structure pass and the scan (section 8.6), repairs focus and projects.

### 2.2 Direct attachment form

```js
import { attachMenu } from '/build/behaviours/menu.js';

const handle = attachMenu(document.querySelector('#plain-root'), {
  trigger: 'longPress',
  selectionMode: 'multiple',
  defaultSelectedKeys: ['bold'],
  onValueRequest: (request) => request.value !== 'all' && request.value.length <= 2, // false refuses (uncontrolled only)
  onAction: (detail) => run(detail.key),
  onOpenChange: (open) => console.log(open),
});
handle.open('last');            // open and focus the last eligible item
handle.update({ trigger: 'press' });  // a complete snapshot; omitted fields revert to defaults
handle.refresh();
handle.destroy();               // idempotent
```

`attachMenu` requires a connected root and rejects a second attachment of the same behaviour on the same root (`Error: menu is already attached`). The behaviour module has no top-level `window`, `document` or `HTMLElement` use and no registration. The same call attaches the popover for every level (section 8.6), so a host never calls `attachPopover` for a menu.

### 2.3 Parts and selectors

All selectors are tree-scoped. Part queries use `owned`, `part` and `optionalPart` from `controller.ts` for the root level; for a nested level they are scoped to its `submenu` wrapper and `popup`. A `ui-*` element or `[data-ui-root]` that is not a `submenu` wrapper of this tree is a nested instance and invisible to the menu (MENU-016).

| Part | Selector | Required | Repeated | Rules |
| --- | --- | --- | --- | --- |
| Root | the `ui-menu` element, or the connected element passed to `attachMenu` | yes | no | Receives the root popover attachment, the trigger and keyboard listeners and the root projections. `data-ui-root="menu"` is written by the lifetime. |
| `trigger` (root) | `[data-ui-part="trigger"]` outside every `submenu` wrapper | yes | exactly one | `trigger: "press"` or `"longPress"`: a native `<button>` (or `<input type="button\|submit\|reset\|image">`). `trigger: "contextMenu"`: any element (the region that answers the context menu). A non-native trigger in the first two modes is invalid structure. |
| `popup` (root) | `[data-ui-part="popup"]` outside every `submenu` wrapper | yes | exactly one | A stable, non-empty `id` (popover rule). Role `menu`, named by `aria-label` or `aria-labelledby`; when it has neither, the controller writes `aria-labelledby` pointing at its trigger (generating the trigger id when missing, section 7). |
| `item` | `[data-ui-part="item"]` or, as a compatibility alias, `[data-ui-item]` | no | any number (zero is valid: the empty state) | A native `<button>` or an `<a href>` (a link item). `data-ui-key` required, non-empty, unique in the **whole tree** (items, submenu triggers, sections, load-more parts). The alias `data-ui-item="id"` supplies the key when `data-ui-key` is absent (the controller writes `data-ui-key` with the same value, restored on destroy). Text label: `data-ui-text` if present, else normalised text content. Disabled when it has native `disabled`, host `aria-disabled="true"` or `data-ui-disabled`. Never contains interactive content (MN-09). |
| `submenu` | `[data-ui-part="submenu"]` | no | any number | The `SubmenuTrigger`. Exactly one `trigger` and exactly one `popup` owned by it (nested wrappers excluded). The trigger is an item of the enclosing level and carries `data-ui-key`; the popup is a level of its own with its own items. A wrapper may carry `data-ui-delay` (number, ms) overriding the menu's submenu delay, and the channel attributes of 3.2. Submenus nest to any depth. |
| `trigger` (submenu) | `[data-ui-part="trigger"]` inside a `submenu` | yes (per wrapper) | exactly one | A native `<button>` only: a submenu trigger opens its submenu and never navigates, so a link is invalid here. It is an item of the enclosing level and carries that level's `data-ui-key`. |
| `popup` (submenu) | `[data-ui-part="popup"]` inside a `submenu` | yes (per wrapper) | exactly one | As the root popup. Labelled by its trigger when it has no name. |
| `label`, `description` | `[data-ui-part="label"]`, `[data-ui-part="description"]` inside an item | no | at most one each | Name and description text slots. The controller generates an id for a missing one (`ui-menu-<n>`) and writes `aria-labelledby` or extends `aria-describedby` on the item. Without a `label` part the item's name comes from its content. |
| `shortcut` | `[data-ui-part="shortcut"]` inside an item | no | at most one | Display text only (source `Keyboard`). It registers no shortcut. The controller gives it an id and appends it to the item's `aria-describedby`. |
| `indicator` | `[data-ui-part="indicator"]` inside an item | no | at most one | Host-rendered selection indicator. The controller only writes `aria-hidden="true"` on it; the host styles it from the item's `selected` token. |
| `section` | `[data-ui-part="section"]` | no | any number | Groups items inside one popup level. `data-ui-key` required **only** when the section has its own selection channel (3.2); otherwise optional. Sections do not nest. A wrapper or popup inside a section is invalid. |
| `header` | `[data-ui-part="header"]` | no | at most one per section | Visible heading of its section. The controller writes `role="presentation"`, an id and the section's `aria-labelledby`. Not focusable, not an item. |
| `separator` | `[data-ui-part="separator"]`, or a native `<hr>` inside a popup | no | any number | Host element; the controller writes `role="separator"` on a non-`<hr>` part and nothing on an `<hr>`. Not an item. |
| `empty` | `[data-ui-part="empty"]` inside a popup | no | at most one per popup | Host content shown when that level has no items. The controller owns its `hidden` attribute and, while shown, `role="menuitem"` with `aria-disabled="true"`. |
| `load-more` | `[data-ui-part="load-more"]` inside a popup | no | at most one per popup | The sentinel and optional progress content (6.10). `data-ui-key` required. Not an item while idle. |
| `status` | `[data-ui-part="status"]` directly under the root, **outside every popup** | no | at most one | Persistent empty container for announcements (decision D-005). Missing means silent; nothing is injected. It is outside the popups because a closed popup is not rendered and a live region that is not rendered is not announced. |

### 2.4 Invalid structure, identity and what happens

- **Missing, empty or duplicate `data-ui-key`** on an item, a submenu trigger, a load-more part or a keyed section, **or the same key used by two different parts anywhere in the tree** (an item and a section, an item in the root and an item in a submenu): invalid input (`CollectionError`, naming the key). Direct attachment throws and leaves no lifetime behind. The element reports it with `reportError`, stays `data-ui-ready="false"`, and retries on any subtree change, `.options` assignment or attribute change (decision D-025).
- **Wrong structure** (`MenuStructureError`, a subclass of `CollectionError`): no or two root `trigger` or `popup` parts; a `submenu` without exactly one trigger and popup; a non-native item or trigger (section 2.3); a `submenu` trigger that is not a `<button>`; a popup without an `id`; two `load-more`, `empty` or `header` parts in one level or section; a section inside a section; interactive content inside an item (MN-09). Handling as above.
- **Dynamic invalidity** (a key becomes duplicate or empty, an interactive descendant is inserted, after a successful attach): reported once per distinct message with `reportError`; the controller keeps the last valid collection snapshot, skips the invalid elements' projections and recovers on the first refresh that finds valid input. `data-ui-ready` stays `true` (it describes attachment, not content). This is the listbox rule (SD-12 there).
- **Keys are strings.** A host passing numbers in options is coerced with `String(key)` and de-duplicated; a value that is neither string nor number is a `TypeError`.
- **Required structural identity.** `structure()` returns the elements `[rootTrigger, rootPopup, ...for each submenu: wrapper, trigger, popup]` in document order. Adding or removing a submenu wrapper changes it, so the element **reattaches** (destroying the tree and its open path) rather than patching it; items, sections, headers, separators and the optional parts never change it. This keeps one tree attachment per structure, and is why a removed wrapper cannot leave a popover attachment behind (MENU-013).

### 2.5 Interactive descendants (MN-09)

ARIA forbids interactive content inside a menu item. Menu rejects it exactly as listbox does (listbox 2.5, same selector list), except that the item itself may be the `<button>` or `<a href>`, and the submenu trigger's own contents follow the same rule. A violation at attach is a `MenuStructureError` naming the key and the element.

### 2.6 Accessible name

The host names the root `popup` and submenu `popup`s with `aria-label` or `aria-labelledby`. When a popup has neither, the controller writes `aria-labelledby` pointing at its trigger (source `useMenuTrigger` and `useSubmenuTrigger` both do) and removes it on destroy. Items are named by their content or `label` part, sections by their `header` or `aria-label`. The controller never writes visible text.

## 3. Public options, attributes, commands and events

### 3.1 Options (`MenuOptions`)

All options are optional. `update(options)` replaces the complete snapshot; an omitted field reverts to its default. Notification callbacks (`onOpenRequest`, `onOpenChange`, `onValueRequest`, `onValueChange`, `onAction`, `onLoadMore`) exist only on direct attachment; the element replaces them with the events in 3.4. Options marked **P** pass through to the popover with its semantics unchanged (popover consumer page); see the mapping column.

| Option | Attribute | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `trigger` | `trigger` | `'press' \| 'longPress' \| 'contextMenu'` | `'press'` | Source `MenuTriggerProps.trigger`. Invalid: `TypeError` (direct) or ignored attribute (element). |
| `disabled` | `disabled` | boolean | `false` | Legacy. Disables the trigger (the controller writes `disabled` on a native trigger, as before), vetoes every way of opening, and closes an open tree (P). |
| `defaultOpen` | `default-open` | boolean | `false` | Legacy. Applied once per attachment (including after reconnect). Ignored when `open` is defined. The menu opens with the popup (not an item) focused, like the source's `autoFocus: true`. |
| `open` | none | boolean \| `undefined` | `undefined` | Source `isOpen`. Host open **intent** for the root level; defined at first attachment selects controlled mode, fixed per attachment. Never an attribute. Popover protocol (section 5.1). |
| `side`, `align` | none | as popover | `bottom`, `start` | Legacy. Ignored when `placement` is defined. |
| `placement` | `placement` | one of the 22 `Placement` strings | `'bottom start'` (`'bottom start'` is also what `side`/`align` default to) | Source default. Root level only (P). With `trigger: 'contextMenu'` the default offset is 0. |
| `offset`, `crossOffset`, `containerPadding`, `maxHeight` | `offset`, `cross-offset`, `container-padding`, `max-height` | numbers | popover defaults; `offset` is `0` for `contextMenu` | Root level only (P). |
| `shouldFlip`, `boundaryElement`, `shouldUpdatePosition`, `skipAnimation` | `skip-animation` for the last | boolean, `Element \| null`, boolean, boolean | popover defaults | Applied to **every** level (P). |
| `restoreFocus` | none | popover `RestoreFocus` | `true` | Root level only; submenu levels always restore to their trigger (6.6) (P). |
| `onOpenChange(open)` | element: `ui-open-change` | `(open: boolean) => void` | none | Direct: root level only. Element: every level (3.4). |
| `onOpenRequest(request)` | element: `ui-open-request` | popover `PopoverOpenRequest` | none | Root level only. Returning `false` cancels (uncontrolled only). |
| `selectionMode` | `selection-mode` | `'none' \| 'single' \| 'multiple'` | `'none'` | The **root channel** (6.8): applies to items of the root level that are not in a section with its own mode. |
| `selectedKeys` | none | `Iterable<string \| number> \| 'all' \| undefined` | `undefined` | Root channel. Defined at first attachment selects controlled mode for this channel, fixed per attachment. |
| `defaultSelectedKeys` | none | `Iterable<string \| number> \| 'all'` | empty | Applied once per attachment, ignored when `selectedKeys` is defined, never applied by `update()`. |
| `disallowEmptySelection` | `disallow-empty-selection` | boolean | `false` | Root channel. |
| `channels` | none | `Readonly<Record<string, ChannelOptions>>` | `{}` | One independent selection channel per **section key** or **submenu trigger key** (6.8). `ChannelOptions` is `{ selectionMode?, selectedKeys?, defaultSelectedKeys?, disallowEmptySelection?, shouldCloseOnSelect? }` with the same types and semantics as the root options. A section with an entry whose `selectionMode` is defined, or the attribute `data-ui-selection-mode`, owns its items; a submenu entry applies to the items of that submenu level. |
| `disabledKeys` | none | `Iterable<string \| number>` | empty | Items disabled in the whole tree, in addition to markup-disabled items. Source `MenuProps.disabledKeys` (per menu there; one tree-wide set here because keys are tree-unique, SD-3). |
| `shouldCloseOnSelect` | none | `boolean \| undefined` | `undefined` | Menu level of the close-on-select cascade (6.4). Section level: `ChannelOptions` or `data-ui-close-on-select`; item level: `data-ui-close-on-select` (values `true`, `false`). |
| `shouldFocusWrap` | none | boolean | `true` | Source `useMenu` default. ArrowDown on the last item wraps to the first and ArrowUp to the last. A default-true boolean has no presence attribute. |
| `escapeKeyBehavior` | `escape-key-behavior` | `'clearSelection' \| 'none'` | `'clearSelection'` | Source default. Accepted and validated; **inert**, as in the source: `useMenu` never forwards Escape to the selection handler unless virtual focus is used, which Menu does not support (SD-4). |
| `submenuDelay` | `submenu-delay` | number ≥ 0 | `200` | Source `SubmenuTrigger.delay`. Hover intent delay in ms. A wrapper's `data-ui-delay` overrides it for that submenu. |
| `loading` | `loading` | `boolean \| Iterable<string>` | `false` | Source `MenuLoadMoreItemProps.isLoading`, host-owned. `true`: every `load-more` part is loading; an iterable of `load-more` keys: those parts. Attribute form is boolean only (all parts). |
| `scrollOffset` | `scroll-offset` | number ≥ 0 | `1` | Source default. Fraction of the scroll region's height looked ahead by the sentinel (6.10). A `load-more` part may override it with `data-ui-scroll-offset`. |
| `messages` | none | `Partial<MenuMessages>` | English / ported | `loadingMore` (default `"Loading more."`), `noResults` (default `"No results."`), `longPress` (default: the ported source string for the locale of the trigger, 6.1). Host-supplied for other locales of the first two (the source has no strings for them, MN-10). |
| `onValueRequest(request)` | element: `ui-value-request` | `(request: SelectionRequest) => boolean \| void` | none | Returning `false` refuses an uncontrolled commit. |
| `onValueChange(change)` | element: `ui-value-change` | `(change: SelectionChange) => void` | none | After an accepted change only. |
| `onAction(detail)` | element: `ui-action` | `(detail: ActionDetail) => void` | none | The legacy `onAction(id: string)` becomes `onAction(detail)`; the React adapter keeps its string signature (13.6). |
| `onLoadMore(detail)` | element: `ui-load-more` | `(detail: LoadMoreDetail) => void` | none | |

```ts
interface ChannelOptions {
  selectionMode?: 'none' | 'single' | 'multiple';
  selectedKeys?: Iterable<string | number> | 'all';
  defaultSelectedKeys?: Iterable<string | number> | 'all';
  disallowEmptySelection?: boolean;
  shouldCloseOnSelect?: boolean;
}
interface MenuMessages { loadingMore: string; noResults: string; longPress: string }
```

Validation (identical for `attachMenu` and `update`): an invalid enum value, a non-finite or negative `submenuDelay` or `scrollOffset`, `selectedKeys`/`defaultSelectedKeys`/`disabledKeys` that is neither `'all'` (for the first two) nor an iterable of strings and numbers, a `channels` entry that is not an object or whose fields are invalid, a `loading` that is neither a boolean nor an iterable of strings, any popover option the popover itself rejects, or a control-mode switch (for the root channel, for a named channel, or for `open`) throws `TypeError` and leaves state unchanged (disposition `rejected`). An element reports the same error through `reportError` from an attribute change and throws it from the `.options` setter (decision D-038).

### 3.2 Attributes and precedence

Scalar attributes in the table map to one option field each. Precedence, as the base implements it: explicit `.options` field, then attribute, then default; a later attribute change updates its field; a later `.options` assignment is a new complete snapshot. Booleans use presence. An attribute with an invalid enum value is ignored.

Host-owned markup attributes read by the controller (not options; they are observed through `observedSubtreeAttributes`): on an `item`, `data-ui-text`, `data-ui-disabled`, `aria-disabled`, `disabled` (base), `data-ui-close-on-select`, `href`; on a `section` or `submenu`, `data-ui-selection-mode` (`none`, `single`, `multiple`), `data-ui-disallow-empty-selection` (presence), `data-ui-close-on-select`; on a `submenu`, `data-ui-delay`; on a `load-more`, `data-ui-scroll-offset`; on a legacy item, `data-ui-item`; on any part, `hidden`. An option on `channels[key]` wins over the attribute of the same name, like any other option.

### 3.3 Commands and readouts

| Name | Where | Meaning |
| --- | --- | --- |
| `update(options)`, `refresh()`, `destroy()` | handle | Standard shape. `refresh()` reconciles synchronously (structure pass, then scan) and takes no argument. |
| `open(focus?)` | handle and element | Requests that the root level open. `focus` is `'first'`, `'last'` or `null` (the popup itself takes focus); default `'first'`. Uncontrolled: acts directly. Controlled: emits `ui-open-request` with reason `command` and waits (popover rule). Rejected while `disabled`. |
| `show(invoker?)`, `hide()` | handle and element | `show()` is `open('first')`; `hide()` closes the whole tree (deepest level first). Same request rules. `show` keeps the shared `Visibility` signature; its argument is ignored. |
| `openSubmenus` | readout | The open submenu path: the trigger keys, outermost first (source `expandedKeysStack`). Read-only and derived at the call from each nested popup's `:popover-open` (native authority), so it never lags the machine's observed path by a popover notification task. |
| `isOpen` | readout | Whether the root level is actually open (`:popover-open`). |
| `focusedKey` | readout | The key of the item that has DOM focus, or `null`. |
| `selectedKeys(channel?)` | readout | The committed selection of the root channel (no argument) or of the named channel: `'all'` or a `ReadonlySet<string>`. |

A command on a destroyed handle returns without effect; a readout keeps its last value.

```ts
interface MenuHandle extends Controller<MenuOptions>, Visibility {
  open(focus?: 'first' | 'last' | null): void;
  readonly isOpen: boolean;
  readonly openSubmenus: readonly string[];
  readonly focusedKey: string | null;
  selectedKeys(channel?: string): 'all' | ReadonlySet<string>;
}
```

### 3.4 Events (exact)

All events bubble, are composed and use only names registered in `UI_EVENTS`. **No new event name is needed.**

```ts
type SelectionReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';        // subset of the collection vocabulary (D-046)
interface SelectionRequest { value: 'all' | string[]; reason: SelectionReason; key: string; channel: string | null; element: HTMLElement; originalEvent?: Event }
interface SelectionChange  { value: 'all' | string[]; reason: SelectionReason; key: string; channel: string | null; element: HTMLElement }
interface ActionDetail {                     // D-046
  key: string; reason: 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';
  element: HTMLElement; href: string | null;
  shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; originalEvent?: Event;
}
interface OpenChange  { open: boolean; level: number; key: string | null }        // level 0 is the root, key is the submenu trigger key
interface LoadMoreDetail { reason: 'sentinel'; key: string }
```

`channel` is `null` for the root channel and otherwise the section or submenu trigger key. `value` is `'all'` or the channel's keys in collection order: present items in document order, then keys that are not present, in the order they already had (listbox 5.2).

| Event | Cancelable | Detail | Dispatched on |
| --- | --- | --- | --- |
| `ui-open-request` | yes | popover `{value, reason, originalEvent?}`; reasons `trigger`, `command`, `escape`, `outside-press`, `focus-out`, `scroll`, `native` | root |
| `ui-open-change` | no | `OpenChange` | root for level 0, the `submenu` wrapper for level ≥ 1 |
| `ui-value-request` | yes | `SelectionRequest` | the item |
| `ui-value-change` | no | `SelectionChange` | the item |
| `ui-action` | no | `ActionDetail` | the item (bubbles to the root; one dispatch) |
| `ui-load-more` | no | `LoadMoreDetail` | the `load-more` part |

**Ordering and counts.** A user opening emits one `ui-open-request` (reasons per 6.1), then after the popover observes the open exactly one `ui-open-change {open: true, level: 0}`. One item activation emits, in this order: at most one `ui-value-request` (only when it would change a selection channel), at most one `ui-value-change` (uncontrolled and not cancelled), exactly one `ui-action`, then (when the close policy says so) the close of the tree, which produces `ui-open-change {open: false}` for each open level, deepest first. A gesture whose selection result equals the current selection emits no request. A submenu trigger activation emits no action and no value request: it opens its submenu. `update()`, `refresh()`, option changes and reconnect never emit a request. `ui-value-change` is emitted only for a change that began as a request in this attachment. A listener on the root hears the open changes of nested levels too (they bubble); `event.target` and `detail.level` tell them apart.

## 4. API mapping (source member to Keel)

Classifications: `behaviour`, `native-platform`, `host-rendering`, `framework-integration`, `appearance`, `compatibility`, `internal-extension`. Dispositions: **implement**, **native equivalent**, **integration deferred**, **appearance deferred**, **difference** (an SD-n or P-n in section 13), **other family** (4.8). Every behavioural member has its own row; inherited DOM and global members are enumerated in the native groups of 4.7 with their counts.

### 4.1 `MenuTrigger`, `MenuTriggerProps` and the trigger state

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `MenuTrigger` | Context provider: opens the popover, wires trigger and menu; renders no element | behaviour | `ui-menu` root with its `trigger` and `popup` parts, and `attachMenu` | One tree controller plus thin element | 001, 014 | implement |
| `MenuTriggerProps.children` | The trigger and the popover | host-rendering | the markup of 2.1 | Host | none | native equivalent |
| `trigger` (`react-aria/MenuTriggerType` `'press' \| 'longPress' \| 'contextMenu'`) | Default `'press'` | behaviour | option and attribute `trigger` | Option snapshot; rewires the trigger listeners on `update()` (6.1) | 001, 109 | implement |
| `isOpen` | Controlled open | behaviour | option `open` (host intent), request `ui-open-request`, observation `ui-open-change` | Popover protocol (5.1); browser dismissal is request-based through managed dismissal, so a controlled host can refuse it (SD-2) | 102, 108 | implement; difference (SD-2, D-018) |
| `defaultOpen` | Uncontrolled initial open | behaviour | option `defaultOpen`, attribute `default-open` | Once per attachment | 001 | implement |
| `onOpenChange` | Called when the open state changes | behaviour | `ui-open-change` / `onOpenChange` | Actual visibility, per level (3.4) | 001, 110 | implement |
| `OverlayTriggerState.isOpen`, `setOpen`, `open`, `close`, `toggle` | State and commands | behaviour | readout `isOpen`; commands `open`, `show`, `hide` | Handle (3.3) | 001 | implement |
| `OverlayTriggerState.point`, `setPoint` | Cursor position when a context menu is opened, relative to the viewport | behaviour | internal context `point`, set by the `contextmenu` event, written nowhere; used through the popover's `getTargetRect` | Cleared when the root closes | 001, 112 | implement |
| `MenuTriggerState.focusStrategy` | `'first' \| 'last' \| null`, which item is focused on open | behaviour | internal context `entry`; `open(focus)` argument | 6.2 | 001, 002 | implement |
| `MenuTriggerState.open(focusStrategy?)`, `toggle(focusStrategy?)` | Open with a strategy | behaviour | handle `open(focus)`; the trigger press toggles (6.1) | | 001 | implement |
| `RootMenuTriggerState.openSubmenu(key, level)`, `closeSubmenu(key, level)` | Open or close a submenu tied to an item at a level | behaviour | internal tree events `SUBMENU_OPEN`, `SUBMENU_CLOSE` (8.1) | One open path in the tree owner | 007 | implement |
| `RootMenuTriggerState.expandedKeysStack` | Open submenu trigger keys, index = level | behaviour | readout `openSubmenus` | Read-only | 007, 106 | implement |
| `RootMenuTriggerState.close()` | Close the menu and all submenus | behaviour | command `hide()` and the close policy (6.4) | Deepest first | 006, 013 | implement |
| `RootMenuTriggerStateContext`, `MenuStateContext`, `MenuContext` | React contexts | framework-integration | none | Replaced by the tree owner's internal state; readouts of 3.3 | none | integration deferred |
| `AriaMenuTriggerProps.type` (`menu`, `listbox`) | Menu or listbox popup | behaviour | none: `menu` only (the select family owns `listbox`) | | none | other family |
| `AriaMenuTriggerProps.isDisabled` | Disables the trigger | behaviour | option `disabled` | 6.1 | 001, 104 | implement |
| `MenuTriggerAria.menuTriggerProps` | `id`, `aria-haspopup`, `aria-expanded`, `aria-controls`, press and keyboard handlers | behaviour | the trigger attributes of section 7; press, keyboard and long-press behaviour of 6.1 | Controller | 001, 105 | implement |
| `MenuTriggerAria.menuProps` | `aria-labelledby` (the trigger), `autoFocus`, `onClose`, overlay props | behaviour | popup `aria-labelledby` fallback, entry focus (6.2), the close policy (6.4) | Controller | 002, 105 | implement |
| `useMenuTrigger` keyboard shortcuts | Enter, Space, ArrowDown open first; ArrowUp opens last; `Alt+Enter`, `Alt+Space` open in long-press mode; `Alt+ArrowDown`, `Alt+ArrowUp` open in both | behaviour | 6.1 | | 001 | implement |
| `useMenuTrigger` press handling | Open on mouse and virtual press **start**, on touch press **end**; focus the trigger first | behaviour | 6.1, through the shared press service | | 001 | implement; the Enter and Space opening comes from the native click (D-006) |
| `useMenuTrigger` long press | `useLongPress`, 500 ms, mouse and touch; accessibility description from the `longPressMessage` string | behaviour | `PressOptions.longPress` and `aria-description` (6.1) | | 001, 111 | implement |
| `useMenuTrigger` context menu | `useContextMenu` (right click, Shift+F10, macOS Control+Enter, iOS long press); `state.setPoint`; close on a right click outside | behaviour | 6.1 | | 001 | implement; iOS long press is the press service's touch long press |
| `MenuTriggerAction`, `ComboBoxValidationValue` and the other combobox records | | | | | none | other family (4.8) |

### 4.2 `Menu`, `MenuProps` and the menu hook

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `Menu` | Collection renderer plus `role="menu"` list with selection, typeahead and focus management | behaviour | the `popup` part and its `item`, `section`, `separator`, `empty`, `load-more` parts | Host elements, controller attributes | 002, 011 | implement |
| `MenuProps.children`, `items`, `dependencies`, `idScope`, `addIdAndValue` (`CollectionProps`) | Dynamic collection rendering | host-rendering | none: the host renders DOM and keys; `idScope` has no counterpart (keys are tree-unique) | | 014 | native equivalent |
| `MenuProps.selectionMode`, `selectedKeys`, `defaultSelectedKeys`, `disallowEmptySelection` | Menu selection | behaviour | root channel options and attributes (3.1) | 5.1 | 005 | implement |
| `MenuProps.onSelectionChange` | Called with `Selection` | behaviour | `ui-value-request` then `ui-value-change` | Cancelable request is a difference (SD-5) | 005 | implement; difference (SD-5) |
| `MenuProps.disabledKeys` | Items that cannot be selected, focused or interacted with | behaviour | option `disabledKeys` | 6.3 | 002, 104 | implement; tree-wide set (SD-3) |
| `MenuProps.onAction(key, value)` | One action per item activation | behaviour | `ui-action` on the item | `value` has no counterpart: the host maps `key` to its data | 003, 110 | implement |
| `MenuProps.onClose` | The menu should close after a selection | behaviour | the close policy (6.4) and `hide()`; in controlled mode a `ui-open-request` with reason `command` | | 006, 102 | implement |
| `MenuProps.autoFocus` | `boolean \| 'first' \| 'last'` | behaviour | entry focus strategy (6.2); `open(focus)` | Set by the opener, not an option | 001, 002 | implement; not an option (SD-6) |
| `MenuProps.shouldFocusWrap` | Default `true` in `useMenu` | behaviour | option `shouldFocusWrap` (default `true`) | | 002 | implement |
| `MenuProps.escapeKeyBehavior` | Default `'clearSelection'`; inert in `useMenu` | behaviour | option and attribute `escape-key-behavior`, validated, inert | | 109 | implement; difference (SD-4) |
| `MenuProps.shouldCloseOnSelect` | Menu level of the cascade | behaviour | option `shouldCloseOnSelect` | 6.4 | 006 | implement |
| `MenuProps.renderEmptyState` | Content when the menu has no items, wrapped in a `menuitem` | host-rendering | the `empty` part, shown by the controller when the level has no item (6.9) | The controller owns `hidden` and `role` | 002, 011 | implement |
| `MenuRenderProps.isEmpty` | `[data-empty]` | behaviour | popup `data-ui-state="empty"` | Level collection snapshot | 002, 106 | implement |
| `AriaMenuProps.id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | Naming | native-platform | host attributes on the popup (2.6) | Host-owned, with the `aria-labelledby` fallback | 105 | native equivalent |
| `AriaMenuOptions.isVirtualized`, `keyboardDelegate`, `shouldUseVirtualFocus` | Virtual scrolling, custom delegate, virtual focus (Autocomplete) | behaviour | none | | none | not applicable: no virtual focus in Menu (SD-4); a virtualised menu is the virtualizer's scenario (G-1) |
| `MenuProps.className`, `style`, `render`, `slot` | | appearance, framework-integration | none | | none | appearance deferred |
| `useMenu` role and keyboard | `role="menu"`, arrows, Home, End, PageUp, PageDown, typeahead (1000 ms); Escape not forwarded | behaviour | 6.3 | | 002 | implement |
| `useSelectableCollection` Tab handling | Tab leaves through the first or last tabbable so the browser continues from there | behaviour | 6.6 Tab rule | | 010 | implement |
| `Selection`, `SelectionMode`, `SelectionBehavior`, `Key`, `Node` | Vocabulary | behaviour | `Selection` is `'all' \| ReadonlySet<string>` (`collection.ts`); keys are strings (SD-1); `Node` has no counterpart (scan snapshot) | | 005 | implement |

### 4.3 `MenuItem`, `MenuItemProps` and render props

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `MenuItem` | Leaf; `<a>` when `href`; `menuitem`, `menuitemradio` or `menuitemcheckbox` by selection mode | behaviour | `[data-ui-part="item"]`, native `<button>` or `<a href>` | Host element, controller attributes | 003 to 006 | implement; native elements only (P-3) |
| `MenuItemProps.id` | Key | behaviour | `data-ui-key` (alias `data-ui-item`) | Host, tree-unique, non-empty | 005, 113 | implement; string (SD-1) |
| `value` | Source object | host-rendering | none | | none | native equivalent |
| `textValue` | Typeahead and announcement text | behaviour | `data-ui-text`, else text content | Host | 002 | implement |
| `aria-label` | Item name | native-platform | host `aria-label` | Host | 011 | native equivalent |
| `isDisabled` | Item disabled | behaviour | native `disabled`, host `aria-disabled="true"`, `data-ui-disabled`, plus `disabledKeys` | 7.2 | 003, 104 | implement |
| `onAction` | Item action | behaviour | listener for `ui-action` on the item | Host; one dispatch | 003, 110 | implement |
| `shouldCloseOnSelect` | Item level of the cascade | behaviour | `data-ui-close-on-select="true\|false"` | Host-owned | 006 | implement |
| `href`, `hrefLang`, `target`, `rel`, `download`, `ping`, `referrerPolicy` (`LinkDOMProps`) | Link attributes | native-platform | the same attributes on an `<a data-ui-part="item">` | Host | 004 | native equivalent |
| `routerOptions` | Client router options | framework-integration | none | | none | integration deferred (SD-7) |
| `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp`, `onClick` | Press phases | native-platform | native pointer, key and `click` events; the press service's phases are internal | | 003 | native equivalent (D-006) |
| `onHoverStart`, `onHoverEnd`, `onHoverChange` | Hover | native-platform | native `pointerenter`, `pointerleave`, `:hover` | | 002 | native equivalent |
| `onFocus`, `onBlur`, `onFocusChange` | Item focus | native-platform | native `focus`, `blur` | | 002 | native equivalent |
| `MenuItemRenderProps.isHovered` | `[data-hovered]` | native-platform | `:hover` | | none | native equivalent |
| `isPressed` | `[data-pressed]` | behaviour | item token `pressed` | Press service | 003, 106 | implement |
| `isSelected` | `[data-selected]` | behaviour | item token `selected`, `aria-checked` | Selection channels | 005, 106 | implement |
| `isFocused`, `isFocusVisible` | `[data-focused]`, `[data-focus-visible]` | native-platform | `:focus`, `:focus-visible`; token `highlighted` on the focused item | DOM focus | 002, 106 | native equivalent plus `highlighted` |
| `isDisabled` | `[data-disabled]` | behaviour | item token `disabled`, `aria-disabled="true"` | 7.2 | 104 | implement |
| `selectionMode`, `selectionBehavior` | `[data-selection-mode]`, render value | appearance | none: the host owns its mode attribute; the role and `aria-checked` express it | | none | appearance deferred (SD-8) |
| `allowsDragging`, `isDragging`, `isDropTarget` | Drag and drop | behaviour | none: Menu has no drag and drop | | none | not applicable (SD-9) |
| `hasSubmenu` | `[data-has-submenu]` | behaviour | `aria-haspopup="menu"` on the submenu trigger | Controller | 007, 105 | implement; semantic attribute is the selector (SD-10) |
| `isOpen` | `[data-open]` | behaviour | trigger token `expanded` and `aria-expanded` | Tree owner | 007, 106 | implement |
| `ItemProps` (react-stately), `AriaMenuItemProps` | Hook props: `onClose`, `closeOnSelect`, `isVirtualized`, deprecated `isDisabled`, `isSelected`, `onAction` | behaviour | the same members above; the deprecated ones have no counterpart | | none | not applicable (deprecated) |
| `className`, `style`, `children`, `render` (item) | | appearance, host-rendering | none | | none | appearance deferred |

### 4.4 `MenuSection`, `SectionProps`

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `MenuSection` | `<section role="group">` with a `Header`; own selection state when `selectionMode` is defined | behaviour | `[data-ui-part="section"]` with `[data-ui-part="header"]` | Host element, controller `role="group"`, `aria-labelledby` | 005, 011 | implement |
| `MenuSectionProps.id` | Section key | behaviour | `data-ui-key`, required only for a section with its own channel (SD-16) | Host | 005 | implement |
| `selectionMode`, `selectedKeys`, `defaultSelectedKeys`, `disallowEmptySelection`, `onSelectionChange` | Section channel (`Omit<MultipleSelection, 'disabledKeys'>`) | behaviour | `channels[sectionKey]` options and the attributes `data-ui-selection-mode`, `data-ui-disallow-empty-selection`; `ui-value-request` with `channel` | 5.1 | 005 | implement |
| `shouldCloseOnSelect` | Section level of the cascade | behaviour | `channels[key].shouldCloseOnSelect`, `data-ui-close-on-select` | | 006 | implement |
| `value`, `children`, `dependencies`, `items`, `aria-label` | Dynamic rendering, name | host-rendering, native-platform | host content; host `aria-label` | | 011 | native equivalent |
| `className`, `style`, `render` | | appearance, framework-integration | none | | none | appearance deferred |
| `useMenuSection`, `Header` | Heading `role="presentation"`, group `aria-labelledby`, `aria-label` | behaviour | `header` part (2.3, 7) | | 011 | implement |
| `Separator` | `role="separator"` (`<div>` in menus) | behaviour | `separator` part or `<hr>` | | 011 | implement |
| `Keyboard` | Shortcut text, id linked through `aria-describedby`; registers no shortcut | behaviour | `shortcut` part | | 011 | implement |
| `Text` (`label`, `description` slots) | Slot ids | behaviour | `label`, `description` parts | | 011 | implement |
| `SelectionIndicator` | Selected indicator with shared element transition | appearance | `indicator` part (host-rendered); no transition | | 011 | appearance deferred (the `selected` token is the hook) |

### 4.5 `SubmenuTrigger`

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `SubmenuTrigger` | Branch node: the first child is the trigger item, the second the popover | behaviour | `[data-ui-part="submenu"]` wrapper with a `trigger` and a `popup` | Host element; the controller attaches a popover to it | 007 | implement |
| `SubmenuTriggerProps.children` | `[item, popover]` | host-rendering | the wrapper's children | | 007 | native equivalent |
| `SubmenuTriggerProps.delay` | Default 200 ms | behaviour | option and attribute `submenu-delay`; wrapper `data-ui-delay` | | 007 | implement |
| `SubmenuTriggerProps.triggerKey` (stately) | Key of the trigger item | behaviour | the trigger's `data-ui-key` | | 007 | implement |
| `useSubmenuTrigger` hover | `onHoverChange` starts a `delay` timeout; leaving cancels it; opening on hover does not move focus | behaviour | 6.5 | Hover owner H | 007 | implement |
| `useSubmenuTrigger` press | Keyboard and virtual press open with `'first'`; mouse and touch open on press end | behaviour | 6.5 | | 007 | implement |
| `useSubmenuTrigger` keys | `ArrowRight` opens (LTR), `ArrowLeft` opens (RTL); the other closes; Escape closes | behaviour | 6.5; Escape through the popover | | 007, 008, 009 | implement |
| `useSubmenuTrigger` `focusin` rule | Focus on a different item of the parent menu closes the submenu | behaviour | tree event `ITEM_FOCUSED` (8.1) | | 007 | implement |
| `useSafelyMouseToSubmenu` | Transit corridor: angle test with 2 allowed invalid moves, 50 ms throttle, 1000 ms timeout, 15 degrees padding, `pointer-events: none` on the parent | behaviour | 6.5 | Same algorithm, **no style write** (SD-11) | 007 | implement; difference (SD-11) |
| `SubmenuTriggerContext`, `useSubmenuTriggerState` | Context and state | framework-integration | tree owner | | none | integration deferred |
| `AriaSubmenuTriggerProps.type` (`dialog`) | A submenu trigger that opens a dialog | behaviour | none: `menu` only | | none | not applicable (SD-12) |
| `shouldUseVirtualFocus` (submenu) | Autocomplete | behaviour | none | | none | not applicable (SD-4) |

### 4.6 `MenuLoadMoreItem`

| Source member | Source behaviour or default | Classification | Keel surface and type | Ownership | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `MenuLoadMoreItem` | Zero-size inert sentinel plus a loading `menuitem` row while `isLoading` | behaviour | `[data-ui-part="load-more"]` | Host element; the controller observes it and, while loading, gives it `role="menuitem"` and `tabindex="-1"` | 012 | implement |
| `onLoadMore` | Called on every intersecting report | behaviour | `ui-load-more` (3.4), single-flight | 6.10 | 012 | implement; difference (P-4, as listbox P-3) |
| `isLoading` | Renders the loading row | behaviour | option `loading` (boolean or key list); projection `data-ui-activity` on the part and the popup | Host-owned | 012 | implement |
| `scrollOffset` | Default 1 | behaviour | option and attribute `scroll-offset`; part `data-ui-scroll-offset` | | 012 | implement |
| `children`, `className`, `style`, `render`, `StyleProps`, `DOMRenderProps` | Spinner content, appearance | host-rendering, appearance | host content of the part | | 012 | native equivalent / appearance deferred |
| `LoadMoreSentinelProps.collection`, `direction` | Omitted by `MenuLoadMoreItemProps` | behaviour | none: `end` only | | none | not applicable |
| `useLoadMoreSentinel` | IntersectionObserver rebuilt when the collection changes | behaviour | `observeSentinel` (D-045) | | 012 | implement |

### 4.7 Inherited DOM and global members (enumerated)

| Group | Members | Disposition |
| --- | --- | --- |
| G1 labelling (4) | `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` (Menu only) | native, host-owned on the popup |
| G2 identity (1) | `id` (Menu) | native; the popup's `id` is required for the popover relationship |
| G3 global attributes (6) | `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` (Menu, Section, LoadMoreItem, and Item with the link group) | native, host-owned except `suppressHydrationWarning` (React-only, integration deferred). The controller reads the computed `direction` and the `lang` ancestry; `hidden` on `empty` is controller-owned (7.1) |
| G4 link attributes (8) | `href`, `hrefLang`, `target`, `rel`, `download`, `ping`, `referrerPolicy`, `routerOptions` (Item only) | native on an `<a>` item; `routerOptions` integration-deferred |
| G5 mouse (20, 19 for Item) | `onClick`, `onClickCapture` (Item has no `onClick`), `onAuxClick`, `onContextMenu`, `onDoubleClick`, `onMouseDown`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseOut`, `onMouseOver`, `onMouseUp` and the `Capture` forms | native `addEventListener`; no Keel surface |
| G6 touch (8) | `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart` and `Capture` forms | native |
| G7 pointer (18) | `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` with `Capture` forms; `onPointerEnter`, `onPointerLeave` | native |
| G8 scroll and wheel (4) | `onScroll`, `onWheel` and `Capture` forms | native |
| G9 animation (6) | `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration` and `Capture` forms | native |
| G10 transition (8) | `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart` and `Capture` forms | native |
| G11 item events (12) | `onHoverStart`, `onHoverEnd`, `onHoverChange`, `onFocus`, `onBlur`, `onFocusChange`, `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp`, `onClick` (Item) | native or internal, mapped in 4.3 |

Count check. `MenuProps` has 95 fields: 10 own members and aria members of 4.2, 75 in `dom.d.ts` (4 + 1 + 6 + 20 + 8 + 18 + 4 + 6 + 8 = 75), 5 selection, 2 collection (`children`, `dependencies`), `style`, `render`, `slot`. `MenuItemProps` has 100: 77 in `dom.d.ts` (8 link + 6 global + 19 mouse + 8 touch + 18 pointer + 4 scroll and wheel + 6 animation + 8 transition = 77), 12 item events, and `className`, `id`, `value`, `textValue`, `aria-label`, `isDisabled`, `onAction`, `shouldCloseOnSelect`, `children`, `style`, `render` = 11. `MenuSectionProps` (85) and `MenuLoadMoreItemProps` (77) have 70 `dom.d.ts` members each (6 + 20 + 8 + 18 + 4 + 6 + 8) plus their behavioural and appearance members above. The groups account for every inherited member.

### 4.8 Slice records that belong to other families or are vocabulary

The slice's "conservative referenced public-type closure" pulled in records Menu does not own. Each has an owner so none is silently dropped.

| Records | Owner or disposition |
| --- | --- |
| `Popover`, `PopoverProps`, `PopoverRenderProps`, `Placement`, `Point`, `AriaPopoverProps`, `AriaPositionProps`, `PositionProps`, `PlacementAxis`, `Axis`, `PortalProviderProps`, `UNSAFE_PortalProvider`, `OverlayTriggerProps` (both), `FocusableOptions`, `FocusableProps`, `FocusWithinProps`, `FocusEvents`, `HoverEvent(s)`, `PressEvent(s)`, `Modality` | popover family (integrated) or native events; consumed through `attachPopover` (6.12) |
| `Select`, `SelectProps` (both), `SelectRenderProps`, `AriaSelectProps` | select |
| `ComboBox`, `ComboBoxProps` (both), `ComboBoxRenderProps`, `AriaComboBoxProps`, `ComboBoxValidationValue`, `MenuTriggerAction` | combobox |
| `DialogTrigger`, `DialogTriggerProps` | modal |
| `PreviewTrigger`, `PreviewTriggerProps`, `AriaPreviewTriggerProps`, `TooltipTriggerProps` (both) | preview-trigger, tooltip |
| `Filter`, `useFilter` (both) | autocomplete |
| `Collection`, `CollectionProps`, `Item`, `ItemProps`, `SectionProps`, `Node`, `Key`, `SelectionMode`, `SelectionBehavior`, `ValueType`, `ChangeValueType`, `ValidationState`, `ValidationResult`, `TreeState` | collection vocabulary (4.2 to 4.4) and field services |
| `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderProps`, `DOMRenderFunction`, `PossibleLinkDOMRenderProps`, `ContextValue`, `RenderProps`, `StyleRenderProps`, `SlotProps`, `KeyboardEvent`, `FocusableElement` | React rendering types and platform types: integration deferred |

## 5. Value channels, selection algebra and the form contract

### 5.1 Channels

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Open intent (root level only) | `open` (not `undefined`) at first attachment, fixed for the attachment | `defaultOpen`, applied once per attachment | `ui-open-request` (cancelable), reasons `trigger`, `command`, `escape`, `outside-press`, `focus-out`, `scroll`, `native` | Controlled: the host assigns `.options` or calls `update()` with a changed `open`; that is the only acceptance, there is no timeout. Uncontrolled: not cancelling the request proceeds | A new attachment re-applies `defaultOpen` and clears any pending request | none |
| Actual visibility, one per level | not settable | each popup's `:popover-open`, observed by its popover attachment | none (observed, never requested) | `ui-open-change {open, level, key}` after observation | cleared by destroy | none |
| Selection, root channel | `selectedKeys` (not `undefined`) at first attachment | `defaultSelectedKeys` | `ui-value-request` (`channel: null`) | Controlled: a changed `selectedKeys` in `.options` or `update()`. Uncontrolled: not cancelling the request commits it, then `ui-value-change` | Re-applied by a new attachment, except that an uncontrolled committed selection survives disconnect and reconnect (`preserve`, 8.5) | none |
| Selection, one channel per section or submenu | `channels[key].selectedKeys`, mode decided when the channel first appears in a snapshot | `channels[key].defaultSelectedKeys` | `ui-value-request` (`channel: key`) | As the root channel | As the root channel | none |
| Open path | none | empty | none | Derived from the observed state of every nested popup; `openSubmenus` readout | cleared when the root closes | none |
| Focused key | none | none | none | Controller-owned: moved by user input, hover, commands and recovery (6.2, 6.3). Never a host value | A new attachment starts with none | none |
| Loading intent | `loading` | `false` | none (host input only) | The host sets it; the controller reflects it (6.10) | New attachment | none |
| Context point | none | none | none | Controller-owned: set by a `contextmenu` event, used for placement, cleared when the root closes | New attachment | none |

Open intent and actual visibility follow the popover protocol (popover contract section 4, rules 1 to 6) unchanged. In particular intent is edge-triggered: a controlled host whose menu was dismissed by Escape, an outside press or focus-out while its `open` is still `true` can assign the same `true` again without reopening it; it must move `open` to `false` and back. A trigger press whose requested value already equals the host's intent proceeds without a request.

**Control mode of a named channel.** A channel's mode is decided the first time its key appears in a snapshot's `channels` (at attach or in a later `update()`): `selectedKeys` defined means controlled, undefined means uncontrolled, and the mode is then fixed for the attachment. A later snapshot that changes the mode of a known channel (including omitting a controlled channel's entry) is rejected. A channel that is never mentioned is uncontrolled with mode `none` unless the markup attribute gives it a mode.

Selection and focus are independent. A refused or pending selection request never blocks focus movement, and a focus movement never selects (Menu has no select-on-focus: its selection behaviour is `toggle`).

### 5.2 Representation

- Committed selection is `'all'` or a set of string keys. A supplied number is `String(n)`; duplicates collapse; anything else is a `TypeError` (SD-1).
- A supplied set may contain keys that are not present in the DOM (a section not rendered yet, an item not loaded) and keys of disabled items. They are kept as supplied and never pruned. `aria-checked` and the `selected` token are projected only on present items. This is what lets a selection reach items that arrive later (MENU-012).
- `'all'` is a policy: every selectable item now present or loaded later. `isSelected(key)` under `'all'` is `present(key) && selectable(key)`.
- In `single` mode a supplied set with several keys is kept as supplied; the next gesture produces one key.
- Request and change `value` is `'all'` or an array in the order of 3.4.

### 5.3 The selection algebra (pure)

`selectable(key)` is: the key's channel has mode other than `none`, the item is present, not a submenu trigger, `key` not in `disabledKeys`, and the item not host-disabled (7.2). Menu uses `applySelection(policy, selection, anchor, key, 'toggle', order, selectable)` from `collection.ts` with `policy = { mode, behavior: 'toggle', disallowEmpty, disabledKeys }` and `order` the document order of the channel's present items. It never uses `'replace'` or `'extend'` (no select-on-focus, no range selection in a menu).

| Mode | Result of activating `key` | Refused when |
| --- | --- | --- |
| `single` | if `key` is the only selected key and empty selection is allowed: the empty set; otherwise only `key` | the key is not selectable; or deselecting the last key with `disallowEmptySelection` |
| `multiple` | `'all'` is first materialised from the selectable present keys; then `key` is added or removed | not selectable; removing the last key with `disallowEmptySelection` |
| `none` | nothing | always (no request) |

A result equal to the committed selection (same keys, or both `'all'`) produces no request.

### 5.4 Request, commit and change (K07)

1. A gesture computes a result for the item's channel. If it equals the committed selection nothing happens.
2. Otherwise exactly one `ui-value-request` is dispatched on the item (reason from the press pointer kind: `pointer` for a mouse, `touch`, `pen`, `keyboard`, `virtual`). **Controlled channel:** the committed selection does not change; the request is remembered as `pending` for that channel with a serial number. **Uncontrolled:** if the request is not cancelled the result is committed, projections are written and `ui-value-change` is dispatched once.
3. Controlled acceptance: an `update()` whose channel `selectedKeys` equals `pending.value` commits it and dispatches `ui-value-change` once. Any other changed `selectedKeys` commits silently (a host decision) and clears `pending`. An unchanged `selectedKeys` leaves `pending` in place; it neither accepts nor refuses. A second gesture on the same channel replaces `pending`. Refusal is not an event: the host simply never assigns.
4. A host that assigns synchronously inside the `ui-value-request` listener is accepted before the original dispatch returns; the commit happens once (the stale settlement is recognised by its serial and ignored).
5. In an uncontrolled channel `update()` never changes the committed selection; a `selectedKeys` appearing for a known uncontrolled channel is rejected (mode switch).
6. `ui-value-change` is only for a change that began as a request in this attachment.

### 5.5 Form contract

Menu is not a form control. It writes no `name`, no hidden input and no `ElementInternals` value, takes no part in `FormData`, validity, reset or disabled-fieldset behaviour, and the trigger button is written `type`-neutral (the controller cancels its click default, 6.1, so a `type="submit"` trigger does not submit its form). A form containing a Menu submits exactly what it submitted without it (MENU-114).

## 6. Interaction contract

### 6.1 The trigger: press, long press and context menu

The root `trigger` part is driven by the shared press service for the first two modes and by a `contextmenu` listener for the third. The popover is attached with `triggerAction: "none"` (it neither claims `popovertarget` nor listens for presses): the menu owns the trigger because opening on pointer down, drag-release and long press need behaviour the popover's toggle press does not have.

In the first two modes the controller first makes sure the trigger holds DOM focus (`trigger.focus({ preventScroll: true })` when it is a native button and is not the active element) so the popover's default focus restoration returns there, as the source does (WebKit and Safari do not focus a button on a mouse press, D-017). A host-authored `popovertarget` on the trigger is removed while attached and restored on destroy (as the legacy controller did), so the platform's own toggle cannot also act.

| Mode | Input (phase from the press service) | Menu closed | Menu open |
| --- | --- | --- | --- |
| `press` | mouse or pen, primary button, `start` | **open** with focus strategy `null` (the popup holds focus); trigger press state `held` | **close** (reason `trigger`); the press state is `consumed` |
| `press` | touch `start` | nothing | nothing |
| `press` | `activate` (the native click) from touch | open, strategy `null` | close |
| `press` | `activate` from keyboard (Enter or Space on the native button) or virtual (assistive technology, `element.click()`) | open, strategy `first` | close |
| `press` | `activate` from mouse or pen | ignored: the press already acted at `start` | ignored |
| `press` | any `click` on the trigger | its default is cancelled (`preventDefault()`, no propagation change): no form submission, no native popover toggle | same |
| `press`, `longPress` | `ArrowDown` keydown on the trigger, unmodified or with Alt only | open, strategy `first`; the key is prevented | ignored |
| `press`, `longPress` | `ArrowUp` likewise | open, strategy `last` | ignored |
| `longPress` | press held 500 ms (`PressOptions.longPress`, `threshold: 500`, `pointerTypes: ['mouse', 'touch']`) | open, strategy `first`; mouse: state `held`; the click ending the press is suppressed by the service | the long press is ignored |
| `longPress` | release or cancel before 500 ms | nothing; the host's click handler runs untouched | nothing |
| `longPress` | plain click, Enter, Space, `ArrowDown`, `ArrowUp` | nothing: the trigger keeps its own meaning | nothing |
| `longPress` | `Alt+Enter`, `Alt+Space` keydown | open, strategy `first`; prevented | ignored |
| `contextMenu` | `contextmenu` event on the trigger | `preventDefault()`, `stopPropagation()`; record the point; open, strategy `null` | `preventDefault()`, `stopPropagation()`; record the new point; reposition (the popover's `refresh()`), no close and no new request |
| `contextMenu` | `pointerdown` on the trigger that is not a context gesture (`button !== 2` and not Control with button 0) | nothing | close (reason `trigger`) |
| `contextMenu` | left click, Enter, Space, arrows | nothing | nothing |
| any | `disabled` | every row above is rejected and no event is dispatched | the tree is already closed by the popover (`disabled` closes) |

**The point.** A pointer-originated `contextmenu` event gives the point `{x: clientX, y: clientY}` in viewport coordinates. A keyboard-originated one (the last interaction recorded by the modality service, `currentModality`, is `keyboard`) gives the centre of the trigger's rectangle, which is a valid focus-relative anchor (the source's macOS Control+Enter workaround uses the same centre). The controller supplies the popover with `getTargetRect: () => point ? new DOMRect(point.x, point.y, 0, 0) : null` and, in this mode, `offset: 0` unless the host set one. The point is cleared when the root closes. Right clicks and the Menu key reach the same path; a macOS Control+click arrives as a `contextmenu` with `button 0` and is the same event.

**Hold and drag-release.** When a mouse press opened the menu (`press` mode at `start`, `longPress` mode when the long press fires), the trigger press state is `held` until the press ends. While it is held, releasing the button over an enabled item activates that item once (engine fact 2: the item receives `pointerup`; no `click` reaches it); releasing anywhere else changes nothing and does not close the menu; releasing over a disabled item or a submenu trigger does nothing (a submenu trigger opens its submenu on a normal press, not on a release). The state ends in the task after the release so the item under the pointer, which receives the same `pointerup` afterwards, still sees it. A press that ends without ever having opened the menu is not held.

**Changing the mode.** `update()` that changes `trigger` closes an open tree (an observed close) and re-attaches the press handle, the key and `contextmenu` listeners for the new mode. `disabled`, `trigger` and the structure are the only things that do.

### 6.2 Opening and focus entry

An open is requested by a trigger input, a command, `defaultOpen` or the host's `open`; the popover shows the root popup (`show()`) and reports it. The tree owner moves focus when the popover reports the root open (`ui-open-change {open: true}`, which the popover delivers after the first placement), never before, so the target element is rendered and positioned.

| Source of the open | Focus strategy |
| --- | --- |
| mouse or pen press, touch tap, context menu, `defaultOpen`, controlled `open` becoming `true`, an open by something other than this controller (reason `native`) | `null`: the popup element takes focus (`tabindex="-1"`), no item is active (source `autoFocus: true`) |
| keyboard (Enter, Space), virtual click, `ArrowDown`, `Alt+ArrowDown`, long press, `Alt+Enter`, `Alt+Space`, `open()`, `show()` | `first` |
| `ArrowUp`, `Alt+ArrowUp`, `open('last')` | `last` |

With strategy `first` or `last` the target is the first or last **eligible** item of the root level: present, enabled, and not a `load-more` part (a submenu trigger is eligible). If no item is eligible (an empty menu, or every item disabled) the **popup** takes focus: that is the named empty target the brief asks for (MENU-002). Focus moves with `focus()` for keyboard-originated opens (so the browser scrolls the item into view) and `focus({ preventScroll: true })` for the others.

A nested level opened with strategy `first` focuses its first eligible item (or its popup when it has none); with strategy `null` focus does not move at all: it stays on the trigger item, the source's behaviour for hover and mouse opens.

**Roving tab stop.** While a level is open exactly one of its items has `tabindex="0"`: the focused one (and, when the focused key is none, no item). Every other item has `tabindex="-1"`, and the popup has `tabindex="-1"`. A submenu trigger whose submenu is open has `tabindex="-1"` (source: so Shift+Tab leaves the menu rather than landing on the parent item). When the menu is closed every item has `tabindex="-1"`. The controller moves DOM focus; it never uses `aria-activedescendant`.

### 6.3 Keyboard, typeahead and hover focus

Keyboard events are handled on the root popup in the bubbling phase, for targets inside any level popup (the controller resolves the level from the nearest `popup` part). Events from nested instance roots or from editable elements are ignored. A handled key calls `preventDefault()` and `stopPropagation()`; unhandled keys keep propagating (so Escape reaches the popover's own handler and an enclosing dialog).

| Key (modifiers) | Effect |
| --- | --- |
| `ArrowDown` | `below(focusedKey)` of the level's `createListDelegate` (`layout: 'stack'`, `orientation: 'vertical'`, `disabledBehavior: 'all'`); the first eligible item when nothing is focused; at the end wraps to `first()` when `shouldFocusWrap` |
| `ArrowUp` | `above(focusedKey)`; the last eligible item when nothing is focused; wraps to `last()` |
| `Home`, `End` | `first()`, `last()` of the level |
| `PageDown`, `PageUp` | `pageBelow`, `pageAbove` when an item is focused (a non-scrolling popup answers with the last or first item) |
| `ArrowRight`, `ArrowLeft` | submenu keys (6.5); otherwise not handled |
| `Enter`, `Space` on an item | the item's native activation (6.4), not this table. While a typeahead search is active, `Space` is a search character (capture phase, as the source) and activates nothing |
| `Tab`, `Shift+Tab` | not prevented. The tree moves focus to the root trigger first (6.6) so the browser continues from there |
| `Escape` | not handled here: the popover's managed Escape closes the innermost open level (6.6) |
| a printable character | typeahead |
| any other | not handled |

Navigation keys require no Ctrl, Meta or Alt and are ignored while composing. Navigable entries are the level's present items that are not disabled, in document order across sections; separators, headers, `empty` and `load-more` parts are never navigable. Focus recovery follows the listbox rule (6.5 there): a focused item that is removed or hidden moves focus to the next surviving item of the previous order, else the previous one, else the level's popup; a focused item that becomes disabled moves focus to the popup.

**Typeahead.** `createTypeahead(life, 1000, { locale: () => localeOf(root) })` from `navigation.ts`: a keydown with `event.key.length === 1`, no Ctrl, Meta or Alt, not composing, whose target is inside the level. Labels are `data-ui-text` or normalised text. Matching is a prefix match with the shared `Intl.Collator` (case- and accent-insensitive), over the level's enabled items, starting after the focused item and wrapping, so one repeated character cycles. A match moves focus only. The buffer resets 1000 ms after the last character (the file's controlled clock; the legacy value was 500 ms, B-12).

**Hover focus.** A `pointermove` of a mouse or pen over an enabled item whose position differs from the previous recorded pointer position focuses that item (`focus({ preventScroll: true })`), except an item that is the trigger of an already open submenu (the source keeps focus in the dialog). Touch pointers are ignored. Hover never selects and never activates. The `pointermove` rule replaces the listbox's `pointerenter` plus keyboard-modality rule because the modality service does not treat pointer movement as pointer modality, and a menu opened with the keyboard must follow the mouse the moment it moves (MN-04).

### 6.4 Item activation and the close policy

An item activation is the `activate` callback of the item's own press handle (one `attachPress` per item, as listbox 6.3): the native `click` from a mouse, touch, pen, Enter (on keydown, D-006), Space (on keyup, native for a button; the controller issues the click for an `<a>`) or assistive technology. It is also the drag-release of 6.1. One physical interaction produces one activation: the press service already suppresses repeated Enter, and a drag-release has no click.

Order of effects for an activation of an enabled item that is not a submenu trigger:

1. Selection: if the item's channel mode allows it and the result changes the channel, one `ui-value-request` (5.4).
2. `ui-action` on the item with the detail of 3.4.
3. If the close policy says so, the whole tree closes (deepest level first). For a link item the close is requested in a later task (`scope.task`) so the browser's own activation behaviour runs first.

A **submenu trigger** activation emits no action and no value request: it opens its submenu (6.5). A disabled item is not pressable at all: the press service has `disabled: true`, the click is cancelled and stopped, nothing is dispatched and focus is unchanged.

**The close-on-select cascade.** `close = item ?? channel ?? menu ?? default`, where each level that is not `undefined` wins in this order: the item's `data-ui-close-on-select`, the item's channel (`channels[key].shouldCloseOnSelect` for a section or submenu channel, or the section's `data-ui-close-on-select`), the menu option `shouldCloseOnSelect`, then the default of the source:

| Interaction | Default |
| --- | --- |
| keyboard, key `Enter` | close |
| keyboard, key `Space` | close only when the channel mode is `none` or the item is a link |
| mouse, pen, touch, virtual | close unless the channel mode is `multiple`, or the item is a link (which always closes) |

`Space` and `Enter` are told apart by the key carried by the press service's keyboard phase. Selecting without closing keeps focus on the item, and the activation still emits one `ui-action`. A level `shouldCloseOnSelect: true` on a `multiple` channel closes after every toggle.

In controlled mode closing is `hide()`: the popover emits `ui-open-request {value: false, reason: 'command'}` and the host decides (the registry has no `select` reason, and the popover's `hide()` cannot carry one; SD-2).

### 6.5 Submenus

A submenu is opened and closed by the tree owner; each level's popup is one popover attachment on its `submenu` wrapper. The tree has one open path (`openSubmenus`): opening a submenu at level `L` first closes every open level deeper than `L - 1` (siblings and their descendants, deepest first), so there is never more than one open submenu per level.

| Input | Condition | Effect |
| --- | --- | --- |
| hover: `pointermove` of a mouse or pen onto an enabled submenu trigger | its submenu is closed | start the intent timer for `delay` ms (wrapper `data-ui-delay`, else `submenuDelay`, else 200); at expiry open it with strategy `null` (focus stays on the trigger item) |
| pointer leaves the trigger, or moves onto another item | the timer is running | cancel it (moving onto another submenu trigger starts that one's timer) |
| mouse, pen or touch press ends on the trigger (`activate`) | enabled | open now, strategy `null`, cancel any timer |
| `activate` from keyboard (Enter, Space) or virtual | enabled | open now, strategy `first` |
| `ArrowRight` (`ArrowLeft` in RTL) on the trigger | enabled, submenu closed | open, strategy `first` |
| the same key | submenu open and focus on the trigger | focus the submenu's first eligible item (the source focuses the submenu element; SD-13) |
| `ArrowLeft` (`ArrowRight` in RTL) with the target inside the submenu popup | | close that submenu; the popover restores focus to its trigger item |
| the opposite key on the trigger | submenu open | close it |
| `Escape` | innermost open level is the submenu | the popover closes it (managed Escape) and restores focus to its trigger item; the parent stays open (MENU-009). This holds when focus is on the trigger item of a hover-opened submenu too |
| focus (including hover focus) moves to a different item of the level that contains an open submenu's trigger | | close the open submenu (source `focusin` rule) |
| any input on a **disabled** trigger | | rejected: no timer, no open |
| a submenu whose trigger or wrapper is removed while open | | closed by the next scan (8.1, row M-27), without notification beyond `ui-open-change` |

**Direction.** Left and right keys follow `directionOf(popup)` read at the time of the key, so a runtime `dir` change applies at once. Up and down keys never change.

**Transit corridor (hover owner H).** While a submenu is open and the last pointer was a mouse or pen, document `pointermove` samples (throttled to one per 50 ms using `performance.now()`, so the file's clock governs it) run the source's test: with `prev` the previous sample and the submenu rectangle on the `side` it opened towards, `angleTop = atan2(prev.y - sub.top, toSubmenuX) + 15deg`, `angleBottom = atan2(prev.y - sub.bottom, toSubmenuX) - 15deg`, `anglePointer = atan2(prev.y - cur.y, ±(cur.x - prev.x))`, and the pointer is "moving towards the submenu" when `angleBottom < anglePointer < angleTop`. A counter starts at 2, rises on a move towards the submenu up to 2 and falls on any other move down to 0; while it is at 2 the pointer is in **transit**: hover focus and the sibling-close rule of 6.3 and 6.5 are suppressed for the parent level. The state ends (the counter resets) when the pointer leaves the parent popup, when no movement happens for 1000 ms after a move towards the submenu (then, 100 ms later, the hover rule is re-evaluated at the pointer's position, which closes the submenu if the pointer is over another item), and when the submenu closes. The source achieves suppression with `pointer-events: none` on the parent menu; Menu writes **no style** and instead ignores the hover input in the machine (SD-11), so a deliberate click on a parent item during transit still works. `towardsSubmenu(prev, cur, rect, side)` is a pure exported function (unit cases).

**Pointer exit grace.** Leaving a trigger towards its submenu never closes the submenu by itself; the submenu closes by one of: another item of the parent level gaining focus (outside transit), Escape or ArrowLeft, an outside press, focus leaving the popup, or the tree closing.

### 6.6 Dismissal and focus restoration

Every level's popup is **managed** by its popover attachment: the controller passes `shouldCloseOnInteractOutside: () => true`, so the popover derives `popover="manual"` and handles Escape, outside presses, focus-out and scroll itself, each as a cancelable `ui-open-request` (popover contract 5.4). The reasons for this choice are engine facts 3 and 4 and decision D-018's own admission that browser dismissal is not vetoable: managed dismissal lets a controlled host refuse it, and it is the only mode in which a context menu survives its own pointer-up. It overwrites a host `popover="auto"` (restored on destroy; B-2).

| Input | Result |
| --- | --- |
| `Escape` | the innermost open level closes (popover rule: a level with an open overlay inside it leaves the key to that overlay; a handler that already called `preventDefault()` keeps it open; composition never dismisses); focus returns to that level's trigger |
| outside press (pointer down and up both outside every popup and the root trigger) | the innermost level that the press is outside of closes; a press outside the whole tree closes every level; a press inside the root popup but outside a submenu closes that submenu only. Focus keeps the destination the press established |
| focus moves from inside a level's popup to an element outside it | that level closes (reason `focus-out`) with no focus restoration |
| scroll in an ancestor scroll container of a level's trigger, or the document, but not inside its own popup | that level closes (reason `scroll`) |
| trigger press while open | the tree closes (reason `trigger`) |
| `Tab`, `Shift+Tab` | focus moves to the root trigger (a context menu, whose trigger is not focusable, restores to the element focused at open) and the key is **not** prevented: the browser continues from there, including its own keyboard-navigation preferences. The focus move closes the tree (focus-out) |
| `disabled` becomes true | the popover closes the tree |
| removal of the root | the attachment is destroyed silently (8.6) |

**Closing the tree.** Because hiding a manual popup does not hide its manual descendants (engine fact 4) the tree owner closes levels itself. A close request for level `L` that is not refused (every uncontrolled level, and the root when the host accepts) first hides every open level deeper than `L`, deepest first, then lets level `L` close. When a controlled host refuses the root's request, nothing was hidden. As a safety net, observing a level closed hides any deeper level still open. A level closing for any reason updates the open path.

**Focus restoration.** Root: the popover's default restoration (`restoreFocus: true`): the element focused when the root opened if it is connected and not the body, else the trigger. Because the first two trigger modes focus the trigger before opening, that is the trigger; a context menu restores to the previously focused element. Submenu: the popover is given `restoreFocus: () => triggerItem`, so closing a submenu while focus is inside it returns focus to its trigger item; a close caused by focus moving elsewhere restores nothing (popover rule). The host's `restoreFocus` option applies to the root only.

### 6.7 Links

A link item is an `<a href>` item. Its click is **never** cancelled by the controller (except when it is disabled, where the press service cancels and stops it): the browser follows `href` and `target` and honours modifier keys (Ctrl or Meta opens a new tab, Shift a new window), and the same click produces the one `ui-action` through the press `activate` callback. `Enter` is the browser's own click on keydown. `Space` on an anchor has no native click, so the controller calls `anchor.click()` on keyup of an unprepared Space (the key is prevented on keydown so the page does not scroll); a button gets the native click. A middle click (`auxclick`) produces no `click`, no action, and the menu stays open: the browser's behaviour. A link item always closes the tree after its action, in a later task (6.4). `ActionDetail.href` is the anchor's `href`, `ctrlKey` and the other modifiers are those of the click. No synthetic click is dispatched for pointer activations: Menu has no router (SD-7).

### 6.8 Selection channels and roles

**Channel resolution.** An item belongs to the channel of its nearest enclosing `section` (in its own popup level) that **has a mode**: `channels[sectionKey].selectionMode` or, failing that, the section's `data-ui-selection-mode`; a section whose mode resolves to `none` is a channel of mode `none` (it overrides the parent, as the source's `props.selectionMode != null` test does). Otherwise the item belongs to the channel of its level: the root channel for the root level, `channels[triggerKey]` (with the submenu wrapper's `data-ui-selection-mode`, `data-ui-disallow-empty-selection` as attribute fallbacks) for a nested level, whose absence means mode `none`. The channel id in events is `null` for the root channel and the section or trigger key otherwise.

**Roles and ARIA.** In a channel of mode `single` its items are `menuitemradio`, in `multiple` they are `menuitemcheckbox`, otherwise `menuitem`. A submenu trigger is always `menuitem`. `aria-checked="true"` or `"false"` is written on items whose channel mode is not `none`; the item token `selected` follows `isSelected`. A mode change in a later snapshot rewrites roles and `aria-checked` in the same pass and keeps `selectedKeys` as supplied.

### 6.9 Sections, headers, separators, empty state and text slots

- `section`: `role="group"`. With a `header`, the header gets `role="presentation"` and an id (host or generated) and the section's `aria-labelledby` points at it; otherwise the section keeps the host's `aria-label`. A `mousedown` on a header is prevented so it never moves focus. A section is never an item.
- `separator`: `role="separator"` for a part that is not an `<hr>`. Not navigable, not typeahead.
- `item` text slots: `label` (name; `aria-labelledby`), `description` and `shortcut` (appended to `aria-describedby` in document order), each with a generated id when missing. The shortcut text does not register any shortcut and the controller binds no key for it (MENU-011).
- `indicator` inside an item: `aria-hidden="true"`.
- `empty`: shown (its `hidden` removed, `role="menuitem"` and `aria-disabled="true"` written) only while its level has **no item at all**; hidden (`hidden=""`) otherwise. It is outside the collection: not focusable, not typeahead. The popup gets the token `empty` in the same case. An all-disabled level is not empty.

### 6.10 Loading (K18, `MenuLoadMoreItem`)

The host owns data acquisition; Menu owns noticing that the user is near the end of a level and saying so once. This is listbox 6.11 with one sentinel owner per `load-more` part (a level may have one; the tree may have several).

- **Part.** `[data-ui-part="load-more"]` with a required `data-ui-key`, rendered after the last item of its level (the host's responsibility). It is the sentinel, outside the collection, observed even while loading or empty.
- **Observer.** `observeSentinel(scope, part, { scrollOffset, onChange })` (D-045): root is the nearest ancestor with computed `overflow` `auto` or `scroll` (the popup is one whenever the positioning service constrains it to the viewport), else the viewport, `rootMargin` `0px M% M% M%` with `M = 100 * scrollOffset`; `scrollOffset` comes from the part's `data-ui-scroll-offset`, else the option, else 1. It is rebuilt (`rebuild()`) when the level's ordered key list changes or the offset changes. A sentinel of a closed popup is not rendered and reports not intersecting; it reports again when its popup opens, which is how a short first page fills the popup.
- **Single flight.** Machine S (8.4). `ui-load-more {reason: 'sentinel', key}` is dispatched on the part at most once per request cycle. A cycle starts with the emission; while the part is loading, or a cycle is open, further reports are ignored. A cycle ends when its `loading` goes `true` to `false`, or the level's key list changes, or the sentinel reports not intersecting while not loading. Ending because loading fell with the keys unchanged (a failed or exhausted load) does **not** rebuild the observer, so a persistently visible sentinel does not re-request in a loop; scrolling away and back requests again.
- **Failure and retry.** The host sets `loading` back to `false` and leaves its items alone; Menu keeps items and selection untouched and has no failure state and no `data-ui-result` (the source has none).
- **Arrival.** When items arrive the next scan keeps the focused key (by key, not position), rewrites the roving tab stop, applies `aria-checked` and the `selected` token to arrived items whose keys are in a channel's selection, and changes no selection. Navigation keys use the new order immediately.
- **Late completion.** A host `update()` after the menu was removed reaches a destroyed handle or a stopped element lifecycle and is counted as a late callback; a replacement menu with the same keys is unaffected.
- **Projection.** `data-ui-activity` on the part and on its popup is `loading` while the part is loading and `idle` otherwise. While loading and the part has child content, the controller also writes `role="menuitem"` and `tabindex="-1"` on it and removes them afterwards.

### 6.11 Announcements (K17) and the long-press description

All announcements go to the optional root `status` part through `createAnnouncer`; without the part nothing is announced and nothing is injected (D-005). `messages.loadingMore` is announced once when any part's loading becomes true (default "Loading more."); `messages.noResults` once when a level becomes empty after having had items while open (default "No results."). Neither is announced at attach. They are proposals shared with listbox (P-5). The long-press description is not an announcement: in `longPress` mode the controller writes `aria-description` on the trigger (replacing the source's described-by node, as decision D-030 did for drag and drop), with `messages.longPress` or the source string for the locale of the trigger (`localeOf`), from a ported table `behaviours/menu/strings.ts` of the 34 source locales (`"Long press or press Alt + ArrowDown to open menu"` in `en-US`); a host `aria-description` is left alone. The attribute is removed when the mode changes. Porting the table needs approval (MN-05).

### 6.12 Placement and the popover mapping

Each level is `attachPopover(root | wrapper, options)` with these options. Everything else keeps the popover default.

| Option | Root level | Submenu level |
| --- | --- | --- |
| `triggerType`, `popupType`-equivalent | `'menu'`; the controller writes `aria-haspopup="menu"` itself (the legacy value; the popover would write `"true"`) | same |
| `triggerAction` | `'none'` | `'none'` |
| `placement` | option `placement`, else `side`/`align`, else `bottom start` | `'end top'` (resolved for direction by the popover) |
| `offset`, `crossOffset`, `containerPadding`, `maxHeight` | options; `offset` defaults to 0 for `contextMenu` | `containerPadding` only; the token defaults for the rest |
| `shouldFlip`, `boundaryElement`, `shouldUpdatePosition`, `skipAnimation` | options | options |
| `getTargetRect` | the context point (6.1), else none | none |
| `restoreFocus` | option, default `true` | `() => triggerItem` |
| `shouldCloseOnInteractOutside` | `() => true` (managed) | `() => true` |
| `closeOnFocusOut` | `true` | `true` |
| `initialFocus` | `'none'` (the tree owner moves focus, 6.2) | `'none'` |
| `disabled` | option | the effective disabled state of the trigger item, so a host-disabled trigger keeps its attribute (MN-02) |
| `open`, `defaultOpen` | options | none: submenus are never host-controlled |
| `onOpenRequest`, `onOpenChange` | forwarded to the host, and `onOpenChange` is also an event for the tree owner | event for the tree owner only; the owner dispatches `ui-open-change` on the wrapper |

## 7. DOM ownership and semantics

### 7.1 Ownership table

Every controller write goes through `life.attr` or `life.style` (restored on destroy only if the current value still equals the last write; a later host write is kept) or through a popover attachment's own lifetime. The controller creates no element, moves no element, replaces no host content and writes no class. "Popover" below means a write made by the integrated popover attachment of that level, which Menu configures but does not duplicate.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root (`ui-menu`) | `id`, `class`, `dir`, `lang`, `hidden`, `inert`, content, the option attributes | `data-ui-root="menu"`, `data-ui-ready` (element only); popover: `data-ui-state` tokens `open` and `disabled` | none | Conditional restore. The lifetime and the root popover both write `data-ui-root`; the controller writes `menu` last and destroys the popover first, as the legacy menu did, so the final restore is correct |
| Root `trigger` | content, `type`, `id`, `class`, labelling, `aria-description` (left alone when present) | `aria-haspopup="menu"` (modes press and longPress; omitted in contextMenu), `aria-description` (longPress, only when the host wrote none), `id` (generated `ui-menu-<n>` only when the popup needs a label fallback), `disabled` (written through the popover, legacy), `popovertarget` (removed if authored); popover: `aria-expanded`, `aria-controls` | Native button activation, native `disabled`, focus | Conditional restore of every one. In `contextMenu` mode `aria-expanded` and `aria-controls` are popover writes (MN-02) |
| Root `popup` | content, `id`, `class`, `aria-label`, `aria-labelledby`, `aria-describedby`, `hidden`, `inert`, `dir` | `role="menu"`, `tabindex="-1"`, `aria-labelledby` (only when the host gave neither a label nor a labelledby), `data-ui-state="empty"`, `data-ui-activity` (only on a popup that contains a `load-more` part); popover: `popover` (`manual`), `data-ui-placement`, `data-ui-transition`, `data-ui-trigger="menu"`, the geometry of 7.4 | Actual visibility (`:popover-open`), top layer | Conditional restore. `popover` is restored to its original value (a legacy `auto`) or removed |
| `item` | `data-ui-key`, `data-ui-item`, `data-ui-text`, `data-ui-disabled`, `data-ui-close-on-select`, native `disabled`, host `aria-disabled`, `aria-label`, `id`, `href` and the other `<a>` attributes, `type`, content | `role` (`menuitem`, `menuitemradio`, `menuitemcheckbox`), `aria-checked` (channel mode not none), `aria-disabled="true"` (disabled by `disabledKeys` and not host-authored), `aria-labelledby`, `aria-describedby` (extended) when label, description or shortcut parts exist, `tabindex` (roving, 6.2), `data-ui-key` (only from the legacy `data-ui-item` alias), `data-ui-state` tokens `selected`, `disabled`, `pressed`, `highlighted` | Focus, click and link activation | Conditional restore. Generated ids are removed on destroy |
| `submenu` wrapper | `data-ui-key`-free; `data-ui-delay`, `data-ui-selection-mode`, `data-ui-disallow-empty-selection`, `data-ui-close-on-select`, content | `data-ui-root="menu"`; popover: `data-ui-state` tokens `open` and `disabled` | none | Conditional restore, same ordering rule as the root |
| `trigger` (submenu) | `data-ui-key`, `disabled`, `aria-disabled`, `id`, content | everything an `item` gets (it is an item of the enclosing level) with `role="menuitem"` fixed, plus `aria-haspopup="menu"`, `tabindex="-1"` while its submenu is open and the token `expanded`; popover: `aria-expanded`, `aria-controls`, `disabled` (MN-02) | Native button | Conditional restore |
| `popup` (submenu) | as the root popup | as the root popup, with `aria-labelledby` pointing at its trigger item when unnamed | as the root popup | As the root popup |
| `section` | `data-ui-key`, `aria-label`, `data-ui-selection-mode`, `data-ui-disallow-empty-selection`, `data-ui-close-on-select`, content | `role="group"` (when the host wrote none), `aria-labelledby` (when a `header` exists) | none | Conditional restore |
| `header`, `label`, `description`, `shortcut` | text, `id` (optional) | `role="presentation"` (header only), `id` (generated when missing) | none | Conditional restore |
| `separator` | content | `role="separator"` (not on `<hr>`) | none | Conditional restore |
| `indicator` | content | `aria-hidden="true"` | none | Conditional restore |
| `empty` | content | `hidden` (present while the level has items), `role="menuitem"` and `aria-disabled="true"` (while shown) | none | Conditional restore |
| `load-more` | content, `id`, `data-ui-key`, `data-ui-scroll-offset` | `role="menuitem"` and `tabindex="-1"` (only while loading and the part has content), `data-ui-activity` | IntersectionObserver reports | Conditional restore |
| `status` | the empty container | `role="status"`, `aria-live`, `aria-atomic`, text (the current announcement) | Live-region behaviour | Attributes restored, text cleared on destroy |
| `html` and everything outside the root | everything | nothing. Menu writes no `inert`, `aria-hidden` or scroll lock (SD-14) | n/a | n/a |

### 7.2 The disabled-state loop and how it is broken

The controller writes `aria-disabled="true"` on items disabled by `disabledKeys`, and a host may author `aria-disabled="true"` itself. Reading the attribute back would turn the controller's own write into a host signal. The controller keeps the set of elements on which it wrote `aria-disabled` and classifies an item as host-disabled only if the attribute is present **and the controller did not write it** (or the host rewrote it after the controller's last write); it passes that classifier to `scanCollection(..., { isDisabled })` (D-045). When a key leaves `disabledKeys` the controller removes its own write only if the current value still equals what it wrote (`restoreAttrs`). A host that wants an item disabled later uses `data-ui-disabled`, native `disabled` or `disabledKeys`, not an `aria-disabled` it also expects the controller to leave alone after writing it.

A submenu trigger additionally receives `disabled` from its popover attachment (the popover writes the trigger's `disabled` from its own `disabled` option). The controller therefore passes `disabled: effectiveDisabled(trigger)` to that attachment and remembers which triggers the controller made disabled, classifying their `disabled` attribute as a host signal only when the controller did not cause it. This is the fallback of MN-02; with MN-02 accepted the popover writes nothing on trigger elements and the loop does not exist.

### 7.3 Semantics, focus and input (summary)

- Roles: root `popup` and submenu `popup` `menu`; items `menuitem`, `menuitemradio` or `menuitemcheckbox`; sections `group`; headers `presentation`; separators `separator`; the shown empty and loading rows `menuitem`.
- Focus is real DOM focus on items (roving, 6.2), never `aria-activedescendant`. Mouse hover moves focus (6.3). Selection and focus are independent.
- Pointer: the press service is attached to the trigger and to each item. `mousedown` on a submenu trigger is default-prevented (focus stays on it, source). A `mousedown` on a header is prevented.
- Touch: a tap on the trigger opens on release; a scroll gesture cancels the press and activates nothing.
- Composition: composing keys and Ctrl, Meta or Alt combinations are not typeahead; events from editable elements are ignored.
- RTL: the left and right keys, the submenu placement (`end top`) and the transit corridor use the resolved direction of the level's popup (`directionOf`).

### 7.4 Style ownership

Menu writes no inline style of its own. The inline geometry on a menu popup is the popover's, written only while the level is open and restored on close:

| Selector (harness `styleOwnership`) | Properties | Writer |
| --- | --- | --- |
| `[data-ui-part="popup"]` | `position`, `top`, `right`, `bottom`, `left`, `margin-top`, `margin-right`, `margin-bottom`, `margin-left`, `max-width`, `max-height`, `overflow-x`, `overflow-y`, `position-area` (`POSITION_STYLE_PROPERTIES`), and the custom properties `--ui-trigger-width`, `--ui-trigger-anchor-point` | the popover attachment of that level, through the shared positioning service |

The source's `pointer-events: none` on the parent menu during transit (SD-11) and the sentinel's `position`, `width` and `height` are not written (the sentinel is host markup). No arrow part exists in Menu.

## 8. State machines

Flat machines only, one serial queue per owner, effects through the shared runner, no state outside a machine. Pure parsing, the selection algebra, the item policy, the navigation delegate, hit testing, the transit test and eligibility are ordinary functions called by guards and effects. DOM reads (scanning, geometry, `activeElement`, `elementFromPoint`) happen in effects that report an observation as an event. The owners:

| Owner | Scope | Defined in | Resources |
| --- | --- | --- | --- |
| Element lifecycle (`detached`, `waiting`, `attaching`, `ready`, `failed`) | one per `ui-menu` | `src/elements/base.ts` (reused unchanged) | observer, scope |
| **M**, the tree owner (`closed`, `opening`, `open`, `closing`, `destroyed`) | one per attachment | 8.1 | listeners on the root popup, modality subscription, typeahead, announcer, per-item press handles |
| **X**, the trigger owner (`idle`, `held`, `consumed`, `releasing`, `stopped`) | one per attachment | 8.2 | press handle and listeners on the root trigger, one task |
| **H**, the hover and transit owner (`idle`, `arming`, `watching`, `transit`, `stopped`) | one per attachment (one pointer) | 8.3 | the intent timer, document `pointermove`, quiet and recheck timers |
| **S**, the load-more owner (`off`, `armed`, `requested`, `destroyed`) | one per `load-more` part | 8.4 | one sentinel observer |
| Popover visibility `V` and presence `P` | one pair per level | popover contract 6.1, 6.2 (reused, not restated) | as there |
| Press (`idle`, `pointer-inside`, `pointer-outside`, `keyboard`, `stopped`) | per item and for the root trigger | `press.ts` | as there |

Messages between owners (all through `send`, never shared flags): X sends M `OPEN`, `CLOSE`, `CONTEXT`, `HELD`, `RELEASED`; M sends X `MODE` and `OBSERVED`; M sends H `OPENED`, `CLOSED`, `HOVER_ENTER`, `RESET`; H sends M `SUBMENU_OPEN`, `TRANSIT`, `REHOVER`; M sends S `PART`, `OPTIONS`, `KEYS`, `LEVEL_OPEN`; S sends nothing back (its output is the `ui-load-more` event). Each popover attachment reports to M through its two callbacks (`onOpenRequest` as `LEVEL_REQUEST`, `onOpenChange` as `LEVEL_OBSERVED`); M drives each level through the attachment's handle (`show`, `hide`, `update`, `refresh`). Independent lifecycles are not multiplied into M: a pending submenu timer, a held trigger press and an open load cycle each live in their own owner.

### 8.1 Machine M (tree)

Context: `options` (complete normalised snapshot), `controlled` (root `open`, and per channel, fixed per attachment), `selection` (committed, one entry per channel id), `pending` (per channel `{serial, value, reason}` or absent), `serial`, `model` (immutable collection snapshot: levels with their ordered entries `{key, element, text, disabledHost, section, kind}`, channels, `signature`, `empty` per level), `path` (open submenu trigger keys, outermost first), `focused` (`{level, key}` or null), `entry` (the pending focus strategy per level `{level, strategy}`), `generation` (counts root opens), `point` (context point or null), `held` (the trigger press that opened the tree is still down: `{pointerId}` or null), `lastKey` (the key of the latest keyboard press phase), `transit` (H's flag), `ownedDisabled`, `reported` (last dynamic-invalid message).

Events: `UPDATE{options}`, `REFRESH`, `SCANNED{model | error, dom}`, `OPEN{focus, source, point?}`, `CLOSE{reason}`, `LEVEL_REQUEST{level, value}`, `LEVEL_OBSERVED{level, key, open}`, `ITEM_FOCUSED{level, key | null}`, `HOVER{level, key}`, `NAV{level, move}`, `NAV_TO{level, key}`, `TYPE{level, char}`, `ACTIVATE{level, key, reason, via, mods, event}`, `RELEASE_OVER{level, key}`, `SUBMENU_OPEN{key, focus, gen?}`, `SUBMENU_KEY{level, key}`, `SUBMENU_CLOSE{key}`, `REQUEST_DONE{channel, serial, cancelled}`, `TAB{shift}`, `HELD{pointerId | null}`, `TRANSIT{on}`, `REHOVER{x, y}`, `DESTROY`.

Effects: `structure` (attach and destroy the nested popover attachments of the `submenu` wrappers, innermost first, then reconcile the root attachment; 8.6), `scan` (read the DOM, send `SCANNED`), `project` (write every owned attribute and token from the snapshot, only on change), `levelShow{level, key}`, `levelHide{level, key}`, `hideDeeper{level}`, `focusKey{level, key | null, preventScroll}`, `focusTrigger`, `search{level, char}` (typeahead service, sends `NAV_TO`), `request{channel, serial, request}` (call the host, then send `REQUEST_DONE`), `change{...}`, `action{detail}`, `closeTree{defer}`, `announce{text}`, `reportError{error}`, `notify{X, H, S}`.

Invariants: `path[i]` is the key of an enabled submenu trigger that exists in level `i` and whose popup is actually open (after each commit, observed); `focused` is null or an enabled, present item (after each commit); at most one item per open level has `tabindex="0"`; a level's `show` is never requested unless its parent level is open; `selection` is never changed by focus recovery; `pending` is non-null only for a controlled channel; `serial` strictly increases; the root closed implies `path` is empty and every nested popup closed.

| Id | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M-01 | (attach) | initial `UPDATE` then `scan` | options valid | `closed` | options; `controlled`; per channel `selection` from `selectedKeys` or `defaultSelectedKeys` | `structure`, `project`, `scan`; notify X `MODE`, S `OPTIONS` | accepted |
| M-02 | `closed` | `UPDATE` | valid, control modes unchanged | `closed` | options replaced; a controlled channel's `selectedKeys` equal to `pending.value` commits it (one change) else a differing value is set silently and clears `pending`; an uncontrolled channel keeps its committed selection | `project`, `scan`; popovers `update`; X `MODE`, S `OPTIONS`; `change` if accepted | accepted |
| M-03 | `closed`, `opening`, `open`, `closing` | `UPDATE` | invalid option, or any control mode (root `open`, root channel, a known channel) changes | same | none | none | rejected |
| M-04 | `closed` | `OPEN` | `disabled` | `closed` | none | none | rejected |
| M-05 | `closed` | `OPEN` | enabled | `opening` | `entry` = `{0, focus}`, `point` from the event when present, `generation` + 1 | `focusTrigger` (press modes), popover `show` for level 0 | accepted |
| M-06 | `closed` | `CLOSE`, `LEVEL_OBSERVED{open: false}` | none | `closed` | none | none | ignored: already closed |
| M-07 | `closed` | `LEVEL_OBSERVED{level 0, open: true}` | none (the popover opened without an `OPEN` from M: `defaultOpen`, a controlled `open`, a native invoker) | `open` | `entry` = `{0, null}` unless set, `generation` + 1 | `project`; arm S (`LEVEL_OPEN`); `focusKey` per `entry` | accepted |
| M-08 | `closed` | `REFRESH` | none | `closed` | none | `structure`, `scan` | accepted |
| M-09 | `closed`, `opening`, `closing` | `SCANNED{model}` | none | same | model replaced | `project`; S `KEYS`; announcements are not made while closed | accepted |
| M-10 | `closed` | `ITEM_FOCUSED`, `HOVER`, `NAV`, `NAV_TO`, `TYPE`, `ACTIVATE`, `RELEASE_OVER`, `SUBMENU_*`, `TAB`, `LEVEL_REQUEST{open}` | none | `closed` | none | none | ignored: not open |
| M-11 | `closed` | `DESTROY` | none | `destroyed` | none | `release` (8.6) | accepted |
| M-12 | `opening` | `LEVEL_OBSERVED{level 0, open: true}` | none | `open` | none | `project`; arm S; `focusKey` per `entry` (6.2); H `RESET` | accepted |
| M-13 | `opening` | `LEVEL_OBSERVED{level 0, open: false}` | none | `closed` | `entry`, `point` cleared | `project` | accepted (a host veto, a failed show or a cancelled `beforetoggle`; no notification) |
| M-14 | `opening` | `UPDATE` | valid, controlled `open` is not `true` and the popup is not open | `closed` | as M-02 | as M-02 | accepted (the host refused) |
| M-15 | `opening` | `OPEN`, `CLOSE`, `HOVER`, `NAV`, `ACTIVATE`, … | none | `opening` | none | none | ignored: transition in progress |
| M-16 | `opening`, `closing`, `open` | `DESTROY` | none | `destroyed` | none | `release` | accepted |
| M-17 | `open` | `SCANNED{model}` | model valid | `open` | model replaced; `path` pruned of triggers that are gone or disabled; `focused` repaired (6.3 recovery) | `project`; `hideDeeper` for pruned levels; S `KEYS`; `focusKey` when the focused element was replaced or removed; `announce noResults` when a level became empty | accepted |
| M-18 | `open` | `SCANNED{error}` | none | `open` | model kept; `reported` set | `reportError` once per distinct message | accepted |
| M-19 | `open` | `REFRESH` | none | `open` | none | `structure`, `scan`; popovers `refresh` | accepted |
| M-20 | `open` | `UPDATE` | valid | `open` | as M-02; `disabled` newly true or `trigger` changed schedules a close | `project`, `scan`; popovers `update`; S `OPTIONS`; X `MODE`; `CLOSE` when scheduled | accepted |
| M-21 | `open` | `CLOSE{reason}` | none | `closing` | none | `closeTree` (hide levels deepest first, then level 0); the popover restores focus | accepted |
| M-22 | `open` | `LEVEL_REQUEST{level, value: false}` | the request is not already cancelled and the level's mode is uncontrolled (every submenu; the root when `open` is undefined) | `open` | none | `hideDeeper{level}` before the popover commits the close | accepted |
| M-23 | `open` | `LEVEL_REQUEST{level 0, value: false}` | root controlled | `open` | none | none (the host decides; nothing hidden) | accepted |
| M-24 | `open` | `LEVEL_OBSERVED{level 0, open: false}` | none | `closed` | `path`, `focused`, `entry`, `held`, `point`, `transit` cleared | `hideDeeper{0}` (safety net), `project` (tab stops all `-1`, tokens cleared), disarm S, H `CLOSED`; typeahead reset | accepted |
| M-25 | `open` | `LEVEL_OBSERVED{level n >= 1, key, open: true}` | the parent level is open and `key` is the trigger of level `n` | `open` | `path` = `path[0..n-1]` + `key` | `project` (`expanded`), `focusKey` per `entry` of level `n`, H `OPENED{rect, side}`, S `LEVEL_OPEN` | accepted |
| M-26 | `open` | `LEVEL_OBSERVED{level n >= 1, key, open: false}` | none | `open` | `path` = `path[0..n-1]` | `hideDeeper{n}` (safety net), `project`, H `CLOSED` | accepted |
| M-27 | `open` | `SUBMENU_OPEN{key, focus, gen}` | an enabled submenu trigger `key` exists at level `L`, level `L` is open, `gen` is H's current generation or absent | `open` | `entry` = `{L + 1, focus}` | `hideDeeper{L}` for a different open submenu at `L`; popover `show` for the submenu | accepted |
| M-28 | `open` | `SUBMENU_OPEN` | trigger missing, disabled or its level not open, or stale `gen` | `open` | none | none | rejected (disabled), ignored (stale or missing) |
| M-29 | `open` | `SUBMENU_CLOSE{key}` | `key` is in `path` | `open` | none | popover `hide` for that submenu after `hideDeeper` | accepted |
| M-30 | `open` | `SUBMENU_KEY{level, key}` | the key is the opening key for the trigger (direction from `directionOf`) | `open` | none | as M-27 with strategy `first`, or focus the open submenu's first eligible item | accepted |
| M-31 | `open` | `SUBMENU_KEY{level, key}` | the key is the closing key and the target is inside submenu `level` | `open` | none | popover `hide` for level `level` | accepted |
| M-32 | `open` | `SUBMENU_KEY` | any other combination | `open` | none | none | ignored: not handled |
| M-33 | `open` | `ITEM_FOCUSED{level, key}` | none | `open` | `focused` = `{level, key}` | `project` (tab stops, `highlighted`); when `path.length > level` and `path[level] !== key` and `!transit`: self-send `SUBMENU_CLOSE{path[level]}` | accepted |
| M-34 | `open` | `ITEM_FOCUSED{level, null}` | focus is on a popup | `open` | `focused` = null | `project` | accepted |
| M-35 | `open` | `HOVER{level, key}` | item enabled, not already focused, not the trigger of an open submenu, `!transit` | `open` | none | `focusKey{level, key, preventScroll}`; if a submenu trigger: H `HOVER_ENTER{level, key, delay}` | accepted |
| M-36 | `open` | `HOVER` | any guard false | `open` | none | none | ignored: hover not applicable |
| M-37 | `open` | `NAV{level, move}` | a target exists (6.3) | `open` | none | `focusKey{level, target}` | accepted |
| M-38 | `open` | `NAV{level, move}` | no eligible item | `open` | none | none | ignored: no target |
| M-39 | `open` | `TYPE{level, char}` | none | `open` | none | `search{level, char}` | accepted |
| M-40 | `open` | `NAV_TO{level, key}` | the key is eligible | `open` | none | `focusKey{level, key}` | accepted |
| M-41 | `open` | `ACTIVATE{key}` | `key` is a submenu trigger | `open` | none | self-send `SUBMENU_OPEN{key, focus: reason in {keyboard, virtual} ? first : null}` | accepted |
| M-42 | `open` | `ACTIVATE{key}` | enabled item | `open` or `closing` | per 5.4: selection request recorded as `pending` (controlled) or committed after `REQUEST_DONE`; `serial` + 1 | `request` (when the channel result changed), `action`, then `closeTree` per the cascade (deferred a task for a link) | accepted |
| M-43 | `open` | `ACTIVATE` | disabled item | `open` | none | none | rejected: disabled |
| M-44 | `open` | `RELEASE_OVER{level, key}` | `held` is non-null, the item is enabled and not a submenu trigger | `open` | none | self-send `ACTIVATE{via: 'press-release', reason: pointer}` | accepted |
| M-45 | `open` | `RELEASE_OVER` | `held` is null, or the item disabled or a submenu trigger | `open` | none | none | ignored: no drag-release |
| M-46 | `open` | `REQUEST_DONE{channel, serial, cancelled}` | `serial` is the latest for the channel | `open` | uncontrolled and not cancelled: commit; controlled: nothing (waits) | `project`; `change` (uncontrolled commit only) | accepted |
| M-47 | `open` | `REQUEST_DONE` | stale `serial` | `open` | none | none | ignored: stale request (counted as a late callback) |
| M-48 | `open` | `TAB{shift}` | none | `open` | none | `focusTrigger` (the root trigger, or for a context menu the element focused at open); the key is not prevented | accepted |
| M-49 | `open`, `closed` | `HELD{pointerId}` | none | same | `held` set or cleared (a null pointer id clears it) | none | accepted |
| M-50 | `open`, `closed` | `TRANSIT{on}` | none | same | `transit` = on | none | accepted |
| M-51 | `open` | `REHOVER{x, y}` | the point is over an enabled item of a level | `open` | none | self-send `HOVER` for that item | accepted |
| M-52 | `open` | `OPEN` | any | `open` | none | none | ignored: already open |
| M-53 | `closing` | `LEVEL_OBSERVED{level 0, open: false}` | none | `closed` | as M-24 | as M-24 | accepted |
| M-54 | `closing` | `LEVEL_OBSERVED{level 0, open: true}` | none | `open` | none | `project` | accepted (the hide failed) |
| M-55 | `closing` | `UPDATE` | valid | `closing` | as M-02 | `project` | accepted |
| M-56 | `closing` | everything else | none | `closing` | none | none | ignored: transition in progress |
| M-57 | `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed (late sends counted) |

**Effect ordering and reentrancy.** Each popover attachment's `onOpenRequest` wrapper first calls the host (the cancelable `ui-open-request` or the direct callback) and only when the request is not cancelled sends `LEVEL_REQUEST`, so deeper levels are never hidden for a refused close. The owner commits the snapshot, runs `project`, then the step's other effects in the order listed. A host callback invoked by `request`, `action` or an open notification that calls `open()`, `hide()`, `update()` or `destroy()` is queued behind the current step. For an activation the order is `request`, `action`, `closeTree`; a host that assigns a controlled selection inside the `ui-value-request` listener is processed (as a queued `UPDATE`) before `action` runs, and the stale `REQUEST_DONE` is then recognised by its serial. `closeTree` hides deeper levels before level 0 so no orphaned submenu is ever left open, and each hide runs inside its own popover attachment's serial queue.

### 8.2 Machine X (root trigger)

Context: `options` (`trigger`, `disabled`), `pointerId`, `opened` (this press opened the tree), `generation`.

Events: `PRESS_START{pointerType, pointerId, button, primary}`, `PRESS_END`, `ACTIVATE{pointerType, event}`, `LONG_PRESS`, `KEY{key, alt, ctrl, meta, composing, event}`, `CONTEXT{event}`, `POINTER_DOWN{event}` (context mode), `SETTLE{generation}`, `MODE{options}`, `OBSERVED{open}`, `DESTROY`. Events from the trigger arrive only while `trigger` is `press` or `longPress` (press handle) or `contextMenu` (listener); the others are removed on `MODE`.

| Id | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| X-01 | `idle` | `PRESS_START` | `press` mode, mouse or pen, primary, enabled, tree closed | `held` | `pointerId`, `opened` = true, `generation` + 1 | focus the trigger; M `OPEN{null, 'press'}`; M `HELD{pointerId}` | accepted |
| X-02 | `idle` | `PRESS_START` | `press` mode, mouse or pen, primary, enabled, tree open | `consumed` | `pointerId` | M `CLOSE{'trigger'}` | accepted |
| X-03 | `idle` | `PRESS_START` | disabled | `idle` | none | none | rejected: disabled |
| X-04 | `idle` | `PRESS_START` | touch, non-primary, or not `press` mode | `idle` | none | none | ignored: not an opening press |
| X-05 | `idle`, `held`, `consumed`, `releasing` | `ACTIVATE` | `press` mode, touch, enabled | same | none | focus the trigger; M `OPEN{null}` when closed, `CLOSE` when open | accepted |
| X-06 | same | `ACTIVATE` | `press` mode, keyboard or virtual, enabled | same | none | focus the trigger; M `OPEN{first}` when closed, `CLOSE` when open | accepted |
| X-07 | same | `ACTIVATE` | `press` mode, mouse or pen | same | none | none (its default is cancelled in every `press` case) | ignored: acted at `start` |
| X-08 | same | `ACTIVATE` | `longPress` or `contextMenu` mode | same | none | none; the click is untouched | ignored: this mode does not use it |
| X-09 | `idle` | `LONG_PRESS` | `longPress` mode, enabled, tree closed | `held` for a mouse, else `idle` | `pointerId`, `opened` | focus the trigger; M `OPEN{first, 'longpress'}`; M `HELD` (mouse) | accepted |
| X-10 | `idle` | `LONG_PRESS` | disabled | `idle` | none | none | rejected: disabled |
| X-11 | `idle` | `KEY{ArrowDown}` | `press` or `longPress`; enabled; tree closed; no Ctrl, Meta; not composing | `idle` | none | prevent the key; focus the trigger; M `OPEN{first}` | accepted |
| X-12 | `idle` | `KEY{ArrowUp}` | as X-11 | `idle` | none | prevent; M `OPEN{last}` | accepted |
| X-13 | `idle` | `KEY{Alt+Enter}`, `KEY{Alt+Space}` | `longPress` mode, enabled, closed | `idle` | none | prevent; M `OPEN{first}` | accepted |
| X-14 | `idle` | `KEY{Alt+ArrowDown}`, `KEY{Alt+ArrowUp}` | either mode, enabled, closed | `idle` | none | prevent; M `OPEN{first}` or `OPEN{last}` | accepted |
| X-15 | `idle` | `KEY` | disabled, or any other key or combination, or the tree is open | `idle` | none | none | rejected (disabled), ignored (other) |
| X-16 | `idle` | `CONTEXT` | `contextMenu` mode, enabled | `idle` | none | prevent and stop the event; M `CONTEXT{point}`; M `OPEN{null, 'context'}` when closed, reposition when open | accepted |
| X-17 | `idle` | `CONTEXT` | disabled | `idle` | none | none (the browser's own menu appears) | rejected: disabled |
| X-18 | `idle` | `POINTER_DOWN` | `contextMenu` mode, not a context gesture, tree open | `idle` | none | M `CLOSE{'trigger'}` | accepted |
| X-19 | `held` | `PRESS_END` | none | `releasing` | none | schedule `SETTLE{generation}` as a task (`scope.task`) | accepted |
| X-20 | `consumed` | `PRESS_END` | none | `idle` | none | none | accepted |
| X-21 | `releasing` | `SETTLE{generation}` | generation current | `idle` | `opened` = false | M `HELD{null}` | accepted |
| X-22 | `releasing` | `SETTLE` | stale generation | `releasing` | none | none | ignored: stale (late callback counted) |
| X-23 | `held`, `releasing` | `PRESS_START` | none | same | none | none | ignored: a press is in progress |
| X-24 | any not `stopped` | `OBSERVED{open: false}` | none | `idle` | `opened` = false | M `HELD{null}` | accepted (the tree closed under a held press) |
| X-25 | any not `stopped` | `MODE{options}` | `trigger` or `disabled` changed | `idle` | options replaced | destroy and recreate the press handle and the mode's listeners; set or remove `aria-description` and `aria-haspopup` | accepted |
| X-26 | any not `stopped` | `MODE{options}` | nothing relevant changed | same | options replaced | none | accepted |
| X-27 | any not `stopped` | `DESTROY` | none | `stopped` | cleared | press handle and listeners released | accepted |
| X-28 | `stopped` | any | none | `stopped` | none | none | ignored: stopped |

### 8.3 Machine H (hover intent and transit)

Context: `generation`, `target` (`{level, key}` or null), `rect` and `side` of the open submenu, `counter` (0 to 2), `previous` (last pointer sample), `last` (time of the last processed sample), `pointerKind`.

Events: `HOVER_ENTER{level, key, delay}`, `HOVER_LEAVE{key}`, `TIMER{generation}`, `OPENED{level, key, rect, side}`, `CLOSED{level, key}`, `MOVE{x, y, now, pointerType, insideParent}`, `QUIET{generation}`, `RECHECK{generation, x, y}`, `RESET`, `DESTROY`.

| Id | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H-01 | `idle`, `watching` | `HOVER_ENTER` | enabled submenu trigger whose submenu is closed | `arming` | `generation` + 1, `target` | start timer (`delay`, scope-owned) sending `TIMER{generation}` | accepted |
| H-02 | `arming` | `HOVER_ENTER` | a different submenu trigger | `arming` | new `generation`, `target` | cancel the old timer, start the new | accepted |
| H-03 | `arming` | `HOVER_ENTER` | an item that is not a submenu trigger | `idle` | `target` cleared | cancel the timer | accepted |
| H-04 | `arming` | `HOVER_LEAVE{key}` | `key` is the target | `idle` | `target` cleared | cancel the timer | accepted |
| H-05 | `arming` | `TIMER{generation}` | current | `idle` | `target` cleared | M `SUBMENU_OPEN{key, focus: null, gen}` | accepted |
| H-06 | `arming`, `idle`, `watching`, `transit` | `TIMER{generation}` | stale | same | none | none | ignored: stale timer (late callback counted) |
| H-07 | `idle`, `arming` | `OPENED{rect, side}` | none | `watching` | `rect`, `side`, `counter` = 2, `previous` = null | cancel the timer; subscribe document `pointermove` (child scope) | accepted |
| H-08 | `watching`, `transit` | `MOVE` | `now - last >= 50`, pointer mouse or pen, inside the parent popup | `transit` when `counter` reaches 2 after the update, else `watching` | `counter` updated by the towards-test, `previous`, `last` | clear and (when moving towards the submenu) restart the 1000 ms quiet timer sending `QUIET`; M `TRANSIT{on}` when it changed | accepted |
| H-09 | `watching`, `transit` | `MOVE` | throttled (under 50 ms) or touch or pen touch | same | none | none | ignored: throttled |
| H-10 | `watching`, `transit` | `MOVE` | pointer outside the parent popup | `watching` | `counter` = 2, `previous` = null | cancel timers; M `TRANSIT{off}` | accepted |
| H-11 | `transit` | `QUIET{generation}` | current | `watching` | `counter` = 2 | M `TRANSIT{off}`; start a 100 ms timer sending `RECHECK{generation, x, y}` | accepted |
| H-12 | `watching` | `RECHECK{generation, x, y}` | current | `watching` | none | M `REHOVER{x, y}` | accepted |
| H-13 | `watching`, `transit` | `CLOSED{level, key}` | the closed submenu is the watched one | `idle` | cleared | unsubscribe `pointermove`, cancel timers; M `TRANSIT{off}` if on | accepted |
| H-14 | any not `stopped` | `RESET` | none | `idle` | cleared | cancel everything | accepted |
| H-15 | any not `stopped` | `DESTROY` | none | `stopped` | cleared | cancel everything | accepted |
| H-16 | `stopped` | any | none | `stopped` | none | none | ignored: stopped |

The towards-test is the pure function `towardsSubmenu(previous, current, rect, side)` of 6.5: a move towards the submenu raises `counter` (to a maximum of 2), any other move lowers it (to a minimum of 0).

### 8.4 Machine S (load-more sentinel, one per part)

Context: `loading`, `scrollOffset`, `epoch` (observer generation), `visible`, `element`, `key`, `open` (its popup is open).

Events: `PART{element | null}`, `OPTIONS{loading, scrollOffset}`, `KEYS{changed}`, `LEVEL_OPEN{open}`, `INTERSECT{visible, epoch}`, `DESTROY`.

| Id | State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S-01 | `off` | `PART{element}` | element present | `armed` | `element`, `key`, `epoch` + 1, `visible` = false | `observeSentinel`, `project` (activity, role) | accepted |
| S-02 | `off` | any other | none | `off` | none | none | ignored: no sentinel |
| S-03 | `armed`, `requested` | `PART{element}` | a different element | `armed` | `element`, `epoch` + 1 | `rebuild`, `project` (an open cycle ends) | accepted |
| S-04 | `armed`, `requested` | `PART{null}` | none | `off` | cleared | destroy observer, `project` | accepted |
| S-05 | `armed` | `INTERSECT{visible: true, epoch}` | epoch current, `!loading` | `requested` | `visible` = true | dispatch `ui-load-more {reason: 'sentinel', key}` on the part | accepted |
| S-06 | `armed` | `INTERSECT{visible: true, epoch}` | epoch current, `loading` | `armed` | `visible` = true | none | ignored: the host load is in flight |
| S-07 | `armed` | `INTERSECT{visible: false, epoch}` | epoch current | `armed` | `visible` = false | none | accepted |
| S-08 | `requested` | `INTERSECT{visible: true, epoch}` | epoch current | `requested` | `visible` = true | none | ignored: a cycle is open |
| S-09 | `requested` | `INTERSECT{visible: false, epoch}` | epoch current, `!loading` | `armed` | `visible` = false | none | accepted (scrolled away; the cycle ends) |
| S-10 | `requested` | `INTERSECT{visible: false, epoch}` | epoch current, `loading` | `requested` | `visible` = false | none | ignored: in flight |
| S-11 | `armed`, `requested`, `off` | `INTERSECT{epoch}` | epoch stale | same | none | none | ignored: stale report (late callback counted) |
| S-12 | `armed`, `requested` | `OPTIONS{loading: false}` after `true` | none | `armed` | `loading` = false | `project`; no rebuild (a persistently visible sentinel does not re-request) | accepted (the cycle ends) |
| S-13 | `armed`, `requested` | `OPTIONS{loading: true}` after `false` | none | same | `loading` = true | `project`; `announce loadingMore` | accepted |
| S-14 | `armed`, `requested` | `OPTIONS{scrollOffset}` | changed | same | `epoch` + 1 | `rebuild` | accepted |
| S-15 | `armed` | `KEYS{changed: true}` | none | `armed` | `epoch` + 1 | `rebuild` (a fresh report may emit again) | accepted |
| S-16 | `requested` | `KEYS{changed: true}` | none | `armed` | `epoch` + 1 | `rebuild` | accepted (items arrived; the cycle ends) |
| S-17 | `armed`, `requested` | `LEVEL_OPEN{open}` | none | same | `open` | none: the observer reports the popup's visibility itself | accepted |
| S-18 | `armed`, `requested`, `off` | `DESTROY` | none | `destroyed` | cleared | destroy observer | accepted |
| S-19 | `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed |

The observer callback sends `INTERSECT` carrying the epoch it was created for, so a callback from a disconnected observer, a destroyed attachment or a replaced element cannot start a cycle. Owners S are created, replaced and stopped by `scan` as `load-more` parts appear and disappear.

### 8.5 Element adapter

`MenuElement extends UiElement<MenuOptions, MenuHandle>`:

- `family = 'menu'`; `attributeOptions`: `trigger` (enum `press`, `longPress`, `contextMenu`), `disabled`, `default-open`, `placement` (enum of `PLACEMENTS`), `offset`, `cross-offset`, `container-padding`, `max-height`, `skip-animation`, `selection-mode` (enum), `disallow-empty-selection`, `escape-key-behavior` (enum), `submenu-delay`, `scroll-offset`, `loading` (booleans and numbers as listed in 3.1).
- `observedSubtreeAttributes`: `data-ui-item`, `data-ui-text`, `data-ui-disabled`, `aria-disabled`, `data-ui-close-on-select`, `data-ui-selection-mode`, `data-ui-disallow-empty-selection`, `data-ui-delay`, `data-ui-scroll-offset`, `hidden`, `href`. The base already observes `id`, `disabled`, `data-ui-part`, `data-ui-key`. The controller does not observe attributes it writes (`role`, `aria-checked`, `tabindex`, `data-ui-state`, `aria-expanded`), with the one exception of 7.2 (`aria-disabled`).
- `partsComplete()`: the root `trigger` and root `popup` exist. Root part queries exclude every `submenu` wrapper explicitly (`closest('[data-ui-part="submenu"]')` inside the root), because a wrapper that is not yet attached is not yet a `data-ui-root`. `structure()`: 2.4. A change reattaches.
- `attachController(options)`: `attachMenu(this, options)`; a `CollectionError` or `MenuStructureError` is what the base reports.
- `eventOptions()`: callbacks that `emit` (3.4): `onOpenRequest` (returns `emit(...)`, so `preventDefault()` refuses; dispatched on the root), `onOpenChange` (`detail.level`/`key` decide the dispatch target), `onValueRequest` (returns `emit(...)` on `detail.element`, the item, so `preventDefault()` refuses), `onValueChange` (on `detail.element`), `onAction` (on `detail.element`), `onLoadMore` (on the part; the detail carries the `key` the adapter resolves it with).
- `preserve(handle, options)`: for each uncontrolled channel, `{ defaultSelectedKeys: committed selection }` (root) or `{ channels: { [key]: { defaultSelectedKeys } } }`, so uncontrolled committed selections survive disconnect and reconnect; nothing for controlled channels. Open state, the open path, focus, pending requests, the loader cycles and any held press are not preserved.
- Commands proxy to the handle: `open`, `show`, `hide`; readouts `isOpen`, `openSubmenus`, `focusedKey`, `selectedKeys(channel?)`.
- Registered once with `register('ui-menu', MenuElement)`. The module imports nothing that touches React, Redux or CSS.

### 8.6 Initialisation, update, structure pass, disconnect and stale work

`attachMenu(root, options)`: validate options (throw `TypeError`); `lifetime(root, 'menu')`; resolve the root `trigger` and `popup` and verify them (throw `MenuStructureError`, destroying the lifetime); run the **structure pass**; scan (throws `CollectionError` or `MenuStructureError` after destroying the lifetime); subscribe to modality; create the announcer from `status`; create the owners X, H, M and one S per `load-more` part; register the popup listeners (`keydown`, `keydown` capture for the typeahead space, `focusin`, `pointermove`, `mousedown`) and per-item press handles; send M the initial `UPDATE`. Everything is acquired through the lifetime or a child scope.

**Structure pass.** (1) Find the `submenu` wrappers under the root popup, deepest first. (2) For each, resolve its trigger and popup (owned by the wrapper, excluding deeper wrappers), validate, and call `attachPopover(wrapper, …)` with the options of 6.12; innermost first matters: an attached wrapper carries `data-ui-root`, which is what makes the shared `owned()` query of its parent exclude its items and parts, and a wrapper not yet attached would otherwise leak its trigger and popup into the parent's `part()` result. (3) Re-write `data-ui-root="menu"` on the wrapper. (4) Attach the root popover to the root. (5) Register `onOpenChange` and `onOpenRequest` of each attachment. Destruction runs the reverse order (the last attached destroyed first) so every conditional restore sees the value it wrote last. The structure pass is also the first half of `refresh()`; it creates attachments for new wrappers and destroys those of removed ones, but a **changed set of wrappers is a structure change** (2.4), so under the element it is handled by reattachment and under direct attachment `refresh()` performs the same pass in place for hosts that use it.

**Scan.** Per level, `scanCollection(popup, '[data-ui-part="item"], [data-ui-item]', '[data-ui-part="section"]', { isDisabled })` yields that level's own items (the wrapper boundary excludes nested ones). Each wrapper's submenu trigger is scanned separately (`scanCollection(wrapper, '[data-ui-part="trigger"]')`) and merged into the enclosing level in document order, with its section taken from the enclosing level. Keys are verified unique across the whole tree. The result is the immutable `model` M stores.

Disconnect destroys the attachment (the base sends `DESTROY` through `release`): M stops X, H and every S, destroys the press handles, the popover attachments (each closes silently, no notification), the sentinel observers, the timers and the modality subscription, and the lifetime restores its writes. Reconnect creates a new attachment with a new serial space, new owners, no pending request, no open path, no held press and the preserved uncontrolled selections. A completion, timer, frame, observer report or event that arrives for a destroyed attachment reaches a stopped owner or an `ignored` row and is counted as a late callback; it cannot change a replacement attachment on the same element or with the same keys.

## 9. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root (element) | `data-ui-ready="true\|false"` | Attachment readiness | element lifecycle | none |
| Root, submenu wrapper | `data-ui-state` tokens `open`, `disabled` (popover) | The level is actually open; the root is disabled | popover visibility owner of that level | `:popover-open` on the popup |
| Popup (any level) | `data-ui-state="empty"` | The level has no item (source `[data-empty]`) | M `model` | the `empty` part is shown |
| Popup (any level) | `data-ui-trigger="menu"`, `data-ui-placement`, `data-ui-transition` | The opening component, resolved side, presence phase | popover | none |
| Popup containing a `load-more` part, and that part | `data-ui-activity="idle\|loading"` | Loading state of that level or part | S | `role="menuitem"` while loading |
| `item` | `data-ui-state` tokens `selected`, `disabled`, `pressed`, `highlighted` | selected: `isSelected`; disabled: disabled by any route; pressed: an active press; highlighted: the item that has DOM focus | M, press service | `aria-checked`, `aria-disabled`; `:focus` |
| Submenu `trigger` item | token `expanded` (and `open` is the wrapper's) | The submenu is open | M `path` | `aria-expanded` |
| Submenu `trigger` item | `aria-haspopup="menu"` | The item has a submenu (source `[data-has-submenu]`) | markup structure | itself |
| Root `trigger` | `aria-expanded`, `aria-controls` (popover); `aria-haspopup="menu"` (controller) | Actual visibility and relationship | popover; options | itself |
| Any level | no `data-ui-result` | Not applicable: Menu has no operation of its own with an outcome | n/a | n/a |

Not projected, by decision: hover (`:hover`), focus (`:focus`, `:focus-visible`), the open path (a readout, not an attribute), the selection mode (the host owns its attribute; roles and `aria-checked` express it), the source's `data-hovered`, `data-focused`, `data-focus-visible`, `data-selection-mode`, `data-has-submenu`, `data-open`, `data-empty`, `data-pressed`, `data-selected`, `data-disabled`, `data-trigger`, `data-placement` (Menu has no earlier CSS hooks for them; the legacy ones, `[popover]`, `:popover-open`, `[aria-expanded]`, `role`, `aria-disabled`, are unchanged). No state extension is added.

## 10. Resource ownership and cleanup

| Resource | Owner | Ends on |
| --- | --- | --- |
| Popover attachments (one per level) | the lifetime, created and destroyed by the structure pass | structure change, destroy |
| Press handle and listeners of the root trigger (`keydown`, `click`, `contextmenu`, `pointerdown` by mode) | the lifetime | mode change, destroy |
| Root popup listeners (`keydown`, `keydown` capture, `focusin`, `pointermove`, `mousedown`) | the lifetime | destroy |
| Per-item press handles (shared `attachPress`) and the item's `mousedown` | the item's child scope | item removed, becomes unpressable, destroy |
| Modality subscription | the lifetime | destroy |
| Typeahead buffer timer (1000 ms) | the attachment scope | reset, destroy |
| Long-press timer (500 ms) | the press service on the trigger | press end, fire, mode change, destroy |
| Hover intent timer, quiet timer (1000 ms), recheck timer (100 ms), document `pointermove` | H, child scope | fire, supersede, submenu close, root close, destroy |
| Settle task after a held press | X | fire, destroy |
| Deferred link close task | M | fire, destroy |
| `IntersectionObserver` per `load-more` part | S, child scope | rebuild, part removed, destroy |
| Announcer | the `status` part | destroy (text cleared) |

A leak is a failure of `expectReleased` (every count zero after the fixture is cleared) and of the explicit black-box regressions of MENU-015 and MENU-013, which prove that after removal: no submenu timer fires and no popup opens, document `pointermove` is not listened to, the sentinel reports nothing, no `ui-action`, `ui-open-change` or `ui-load-more` reaches a removed instance, a late `loading` update does nothing, and a replacement menu with the same ids and keys receives nothing from the old one.

## 11. Acceptance matrix

### 11.1 Spec conventions

One file, `tests/browser/menu.spec.js`, plain JavaScript, using `componentFile` with `entry: '/build/elements/menu.js'`, `tags: ['ui-menu']`, `controlledClock: true` (hover intent, long press, typeahead, transit, settle and the popover's frame-driven repositioning), `styleOwnership` as 7.4, `contextOptions: { hasTouch: true }` (a case that needs a touch pointer uses `locator.tap()` where the engine supports it and its labelled twin where it does not) and `verifyReleased: expectReleased`. Test port 43226, output `test-results/menu`. Direct-attachment cases import `/build/behaviours/menu.js` and may call `destroy()`; they are separate from the element cases that rely on disconnection. Cases are named tests whose titles start with the requirement ID; generated cases have distinct titles.

**Fixtures** (strings built in the spec; none touches private state). All contain only content and attributes: no `style`, no `<style>`, no scripts. Every item sits in a `div role="none"` row so rows stack vertically in the unstyled document; separators are `<hr>`.

| Name | Content |
| --- | --- |
| `F-menu` | `ui-menu` with a `<button type="button" data-ui-part="trigger">`, popup `#m` named "Actions" and four items `rename`, `duplicate`, `archive`, `delete` (text `Rename`, `Duplicate`, `Archive`, `Delete`: two share the initial D for cycling) |
| `F-sections` | `F-menu` items followed by an `<hr>` and two sections `view` (`list`, `grid`) and `sort` (`name`, `date`), each with a `header` |
| `F-select` | `F-sections` with `data-ui-selection-mode="single"` on both sections, plus a menu-level `multiple` variant (`selection-mode="multiple"`, items `bold`, `italic`, `underline`) |
| `F-links` | items as `<a data-ui-part="item" data-ui-key href="#a">` with hash targets only, one with `target="_blank"` and `rel="noopener"` pointing at a same-origin hash URL |
| `F-sub` | `F-menu` plus a `submenu` wrapper `share` (trigger key `share`) whose popup holds `mail`, `copy` and a nested wrapper `more` with items `a`, `b` |
| `F-sub3` | three levels, each with two items and one submenu |
| `F-ctx` | `ui-menu` with `trigger="contextMenu"`, a `<canvas data-ui-part="trigger" width="300" height="200" tabindex="0">` region and the `F-menu` popup |
| `F-rich` | items with `label`, `description`, `shortcut` and `indicator` parts, with and without `data-ui-text` |
| `F-load` | a popup of 40 items (the popup becomes scrollable because the positioning service constrains it to the viewport), a final `load-more` part keyed `more` and a root `status` part |
| `F-dialog` | `<dialog>` containing `F-sub`, opened with `showModal()` in the `initialise` hook |
| `F-legacy` | the markup the legacy documentation and the React adapter render: `data-ui-item` items without `data-ui-key`, popup `popover="auto" role="menu" aria-label`, items `role="menuitem" tabindex="-1"`, trigger `disabled aria-haspopup="menu" aria-controls aria-expanded="false"` |
| `F-two` | two `ui-menu` elements with the same item keys |
| `F-nested` | `F-menu` whose popup also contains a spec-defined `ui-test-nested` element with its own `[data-ui-part="item"]` markup |

**Page-side helpers.** An event log: the `initialise` hook adds listeners for every `ui-*` event of 3.4 on the element while it is detached and pushes `{type, target, detail, defaultPrevented}` to `element.__log`. Host patterns: `accept`, `refuse`, `delayed` and `sync` for controlled selection and open intent. Geometry helpers read `getBoundingClientRect()` and compare with a 1 px tolerance. A platform probe `apple = isApplePlatform()` (the same rule as the controller) chooses the control modifier where a case needs one.

**Spec-defined elements** (registered once per file attempt, the reserved test tag rule of the browser contract): `ui-test-upgrade` (a subclass of the production class, defined after properties were set, for MENU-014) and `ui-test-nested` (a plain `ui-*` element, an instance boundary).

**Input.** `real` input is Playwright `keyboard`, `mouse`, `touchscreen`. Every real mouse press on a target (trigger, item, outside element, canvas region) goes through `pointerPress(page, locator, { release })` or `pointerPressAt(page, x, y, { release })` from `tests/browser/support/input.js` (D-047), which repeats a press only when the page received no `pointerdown` at all, so the menu never sees two presses for one call; `release: false` holds the button for the hold, long-press and drag-release rows, and the case then moves and releases with `page.mouse`. Each redelivery is a test annotation the report lists. Hover, transit and right-click rows use `page.mouse.move` steps and `click({ button: 'right' })` directly. The engines run in sequence (D-048), so the suite runs one engine at a time. A spike at the start of implementation reports per engine whether `touchscreen.tap` and a right click run, and re-proves each fact of 1.3. An engine that cannot run a `real` row runs its labelled twin and the report says so (D-039, D-043: pointer cases that are not about the pointer use the keyboard).

**Detached baseline and sequencing.** Every case ends through the harness cleanup (`innerHTML = ''`, microtasks, `expectReleased`). MENU-017 re-runs a fixed list of scenarios twice and in a reversed order. Browser projects: `all` means Chromium, Firefox and WebKit, one first-run pass each, zero retries.

### 11.2 Matrix

Column `n` is the number of generated cases the row stands for.

**MENU-001 Triggers: press, long press, context menu, keyboard**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-001 | `useMenuTrigger` onPressStart | press, mouse | `F-menu`; mouse press and hold on the trigger, release on it | opens at press down; exactly one `ui-open-request {true, 'trigger'}` and one `ui-open-change {open, level 0}`; popup holds focus (no item active); trigger `aria-expanded="true"`; menu still open after release and the trailing click | all, real | MENU-001 mouse press opens on pointer down once with the popup focused | 1 |
| MENU-001 | toggle | press, second press | open; mouse press the trigger | closes once; trailing click does not reopen; focus on the trigger; requests `[true, false]`; changes `[true, false]` | all, real | MENU-001 second mouse press closes without reopening | 1 |
| MENU-001 | native click authority | press, keyboard | focus the trigger; Enter, then Space (a case each) | opens once with the first enabled item focused; request reason `trigger` | all, real | MENU-001 Enter and Space on the trigger open with the first item focused | 2 |
| MENU-001 | `useMenuTrigger` arrows | press, ArrowDown, ArrowUp, Alt+ArrowDown, Alt+ArrowUp | focus the trigger; press each key | first item for Down and Alt+Down, last item for Up and Alt+Up; key default prevented | all, real | MENU-001 arrow keys on the trigger open at the first or last item | 4 |
| MENU-001 | guard | press, ignored keys | Ctrl+ArrowDown; a composing ArrowDown; ArrowDown while `disabled` | nothing opens; no request | all, real and sim-ime | MENU-001 modified, composing and disabled arrow keys do not open | 3 |
| MENU-001 | `onPress` touch | press, touch | `locator.tap()` on the trigger | opens on release, not on touch start; popup focused; second tap closes | all, real touch or sim-pointer | MENU-001 touch tap opens on release and a second tap closes | 1 |
| MENU-001 | virtual press | press, assistive technology | `trigger.click()` from page code (`detail 0`) | opens with the first item focused | all, real | MENU-001 a virtual click opens with the first item focused | 1 |
| MENU-001 | source | press, single request | count `ui-open-request` and `ui-open-change` over one open and one close | one request and one change each; no duplicate from the trailing click | all, real | MENU-001 one press produces one request and one change | 1 |
| MENU-001 | rapid input | press | mouse down, up, down, up on the trigger | opened then closed; each press once; no stray reopen | all, real | MENU-001 rapid presses toggle once each | 1 |
| MENU-001 | trigger click default | press | a trigger `type="submit"` in a form; press and Enter | the form is not submitted | all, real | MENU-001 the trigger click default is cancelled so a submit trigger does not submit | 1 |
| MENU-001 | legacy `popovertarget` | press | trigger authored with `popovertarget="m"`; press once, destroy | toggles once (no double toggle); the attribute is restored on destroy | all, real | MENU-001 a host popovertarget does not cause a second toggle | 1 |
| MENU-001 | `useLongPress` | longPress, mouse hold | `trigger="longPress"`; mouse down, advance 500 ms, release | opens at 500 ms with the first item focused; not at 499 ms | all, real, clock | MENU-001 long press opens after 500 ms with the first item focused | 1 |
| MENU-001 | cancel | longPress, early release | hold 499 ms then release; then a plain click | nothing opens; the host click listener ran untouched and not default-prevented | all, real, clock | MENU-001 a release before the threshold does not open and the click is untouched | 2 |
| MENU-001 | click after long press | longPress | hold until open, release | the click that ends the press is suppressed (`defaultPrevented`); the host primary action does not run; the menu stays open | all, real, clock | MENU-001 the click ending a long press is suppressed | 1 |
| MENU-001 | touch | longPress, touch hold; cancel | dispatch touch pointer events, hold 500 ms; second case: `pointercancel` at 300 ms | opens; second does not | all, sim-pointer, clock | MENU-001 a touch long press opens and a cancelled one does not | 2 |
| MENU-001 | `Alt` shortcuts | longPress, keyboard | focus the trigger; Alt+Enter, Alt+Space, Alt+ArrowDown (first), Alt+ArrowUp (last) | opens at the first or last item | all, real | MENU-001 Alt shortcuts open a long-press menu | 4 |
| MENU-001 | trigger keeps its meaning | longPress, plain keys | Enter, Space, ArrowDown, ArrowUp | nothing opens; the host click listener runs for Enter and Space | all, real | MENU-001 plain keys do not open a long-press menu | 3 |
| MENU-001 | `useContextMenu` | contextMenu, right click | `F-ctx`; right click at a known point in the canvas | opens; popup's top-left within 1 px of the point (offset 0); `contextmenu` default prevented; popup focused | all, real, geometry | MENU-001 a right click opens the menu at the pointer | 1 |
| MENU-001 | keyboard route | contextMenu, keyboard | focus the canvas, press a key, dispatch `contextmenu` (clientX/Y 0) | anchors at the canvas centre | all, sim-platform | MENU-001 a keyboard-originated context menu anchors at the trigger centre | 1 |
| MENU-001 | re-anchor | contextMenu, second right click | open at A; right click at B | stays open, now at B; no extra open-change; one request total | all, real, geometry | MENU-001 a second right click moves the open menu to the new point | 1 |
| MENU-001 | modes isolated | contextMenu, left click, Enter | left click and Enter on the region | nothing opens | all, real | MENU-001 a left click or Enter does not open a context menu | 1 |
| MENU-001 | close on trigger press | contextMenu, left press while open | open; left press on the region | closes | all, real | MENU-001 a left press on the region closes an open context menu | 1 |
| MENU-001 | outside | contextMenu, outside right click | open; right click outside the region | closes; the contextmenu event is not prevented | all, real | MENU-001 a right click outside closes the context menu | 1 |
| MENU-001 | survives pointer-up | contextMenu | right click, release | still open after release in every engine (engine fact 3) | all, real | MENU-001 a context menu survives its own pointer release | 1 |
| MENU-001 | disabled | every mode | `disabled`; press, long press, arrows, right click | nothing opens, no request, no event; trigger `disabled` | all, real | MENU-001 a disabled menu cannot be opened in any mode | 4 |
| MENU-001 | `defaultOpen` | once | `default-open`; listener attached before connection | opens at attach, popup focused; one `ui-open-change`; no request | all, real | MENU-001 defaultOpen opens once and notifies once | 1 |
| MENU-001 | commands | `open(focus)` | `open()`, `open('last')`, `open(null)`, `show()`, `hide()` | first, last, popup focused, first, closes; one request each in controlled mode only | all, real | MENU-001 the open and hide commands choose the entry target | 4 |
| MENU-001 | mode change | rewire | `update({trigger: 'longPress'})` while open; then press | closes on update; press no longer opens; long press does | all, real, clock | MENU-001 changing the trigger mode closes the tree and rewires the trigger | 1 |

**MENU-002 Targets, navigation, typeahead, hover**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-002 | first eligible | leading disabled item | first item disabled by markup, by `disabled`, by `aria-disabled`, by `disabledKeys` (a case each); open with ArrowDown | focus on the first enabled item | all, real | MENU-002 the first enabled item is the entry target | 4 |
| MENU-002 | last eligible | trailing disabled | open with ArrowUp | last enabled item | all, real | MENU-002 the last enabled item is the entry target for ArrowUp | 1 |
| MENU-002 | arrows | move, skip | Down and Up through items, a disabled item, an `<hr>`, a section header | focus skips disabled, separator and header; crosses sections | all, real | MENU-002 arrows skip disabled items, separators and headers across sections | 3 |
| MENU-002 | wrap | default and off | default: Down on last, Up on first; `shouldFocusWrap: false` | wraps; with wrap off focus stays | all, real | MENU-002 focus wraps by default and stops at the ends when wrap is off | 3 |
| MENU-002 | Home, End | endpoints | Home, End; disabled endpoint | first and last enabled | all, real | MENU-002 Home and End reach the first and last enabled items | 2 |
| MENU-002 | paging | PageDown, PageUp | not scrollable; then 40 items so the popup scrolls | first or last when not scrollable; one visible page otherwise | all, real, geometry | MENU-002 PageDown and PageUp move by a visible page | 3 |
| MENU-002 | typeahead | one character | open, press `a` | focus moves to the next item starting with A | all, real | MENU-002 a typed character moves to the next match | 1 |
| MENU-002 | typeahead | prefix | `d` then `u` within 1000 ms | `Duplicate` | all, real, clock | MENU-002 typed characters accumulate into a prefix | 1 |
| MENU-002 | typeahead | repeat | `d`, `d` | cycles `Duplicate` then `Delete` | all, real | MENU-002 a repeated character cycles through matches | 1 |
| MENU-002 | typeahead | case and accent | `Éclair`; type `e`, `E` | matches regardless of case and accent | all, real | MENU-002 typeahead ignores case and accents | 2 |
| MENU-002 | typeahead | reset | `d`, advance 1000 ms, `a` | second search starts afresh (`Archive`) | all, real, clock | MENU-002 the typeahead buffer resets after 1000 ms | 1 |
| MENU-002 | `data-ui-text` | override | item with `data-ui-text="Zebra"` and other text | matches the override | all, real | MENU-002 data-ui-text overrides the typeahead label | 1 |
| MENU-002 | disabled | skipped; no match | disabled item with a matching initial; unmatched character | disabled not reached; unmatched leaves focus and is not prevented | all, real | MENU-002 typeahead skips disabled items and ignores no match | 2 |
| MENU-002 | Space | search versus activate | typing `d` then Space; Space alone on an item | Space extends the search; Space alone activates | all, real | MENU-002 Space extends an active search and otherwise activates | 2 |
| MENU-002 | guards | modifiers, composition | Ctrl+a; composing `d` | no typeahead | all, real and sim-ime | MENU-002 modified and composing keys are not typeahead | 2 |
| MENU-002 | levels | typeahead in a submenu | focus in a submenu, type | searches only that level | all, real | MENU-002 typeahead searches the level that holds focus | 1 |
| MENU-002 | empty | zero items | popup with no items (and an `empty` part) | popup focused on open; Arrow keys do nothing; `empty` token and part shown | all, real | MENU-002 an empty menu focuses the named popup | 2 |
| MENU-002 | all disabled | no eligible item | every item disabled; open by Enter | popup focused; no item has `tabindex="0"` | all, real | MENU-002 an all-disabled menu focuses the popup | 1 |
| MENU-002 | hover focus | mouse | move the mouse over item 3; then over item 1 | focus follows; not selection; no action | all, real | MENU-002 hovering an item focuses it | 1 |
| MENU-002 | hover guard | stationary pointer; disabled; touch | scroll under a still pointer; hover a disabled item; touch pointer move | no focus change in each case | all, real and sim-pointer | MENU-002 stationary, disabled and touch hovers do not move focus | 3 |
| MENU-002 | keyboard then mouse | modality | open by keyboard, navigate, then move the mouse | focus follows the pointer from the first real move | all, real | MENU-002 the mouse takes over from the keyboard on the first move | 1 |
| MENU-002 | roving | tab stop | open; navigate; close | exactly one item has `tabindex="0"` while a key is active; all `-1` when closed; popup `-1` | all, real | MENU-002 exactly one item is the tab stop while open | 2 |
| MENU-002 | recovery | focused item removed | remove the focused item; remove the last item; remove all items | focus to the next surviving item, else the previous, else the popup | all, real | MENU-002 removing the focused item moves focus to a neighbour or the popup | 3 |
| MENU-002 | recovery | focused item disabled | `update({disabledKeys})` on the focused key | focus moves to the popup | all, real | MENU-002 disabling the focused item moves focus to the popup | 1 |

**MENU-003 Activation and press cancellation**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-003 | `onAction` once | mouse | click an item | one `ui-action` on the item with `reason 'pointer'`; tree closes; focus on the trigger | all, real | MENU-003 a mouse click fires one action and closes | 1 |
| MENU-003 | keyboard | Enter, Space | focus an item; Enter, then (reopen) Space | one action each; `reason 'keyboard'` | all, real | MENU-003 Enter and Space each fire one action | 2 |
| MENU-003 | repeat | held Enter | keydown Enter with repeat | one action | all, real | MENU-003 a held Enter fires one action | 1 |
| MENU-003 | touch, virtual | tap, `click()` | `tap()` an item; `item.click()` | one action each with reasons `touch`, `virtual` | all, real touch or sim-pointer | MENU-003 a tap and a virtual click each fire one action | 2 |
| MENU-003 | pointer cancel | move off | mouse down on an item, move off it, release | no action; menu stays open; the item is no longer pressed | all, real | MENU-003 pressing then leaving an item fires no action | 1 |
| MENU-003 | touch cancel | cancelled | `pointerdown` then `pointercancel` on an item | no action | all, sim-pointer | MENU-003 a cancelled touch press fires no action | 1 |
| MENU-003 | keyboard cancel | Space then blur | Space down on an item, move focus away, Space up | no action | all, real | MENU-003 a Space press interrupted by blur fires no action | 1 |
| MENU-003 | disabled | four routes | disabled by markup, `aria-disabled`, `data-ui-disabled`, `disabledKeys`; click and Enter | no action, no value request, menu stays open, focus unchanged | all, real | MENU-003 a disabled item cannot be activated | 4 |
| MENU-003 | disabled while pressed | update | press down, `update({disabledKeys})`, release | no action | all, real | MENU-003 an item disabled during a press fires no action | 1 |
| MENU-003 | drag release | down on trigger, up on item | mouse down on the trigger, move onto item 2, release | opens at press; releasing on the item fires one action; no click reaches the item (engine fact 2) | all, real | MENU-003 releasing on an item after pressing the trigger activates it | 1 |
| MENU-003 | drag release | up elsewhere, disabled, submenu trigger | release over blank space; a disabled item; a submenu trigger | no action; menu stays open (submenu trigger: not opened by release) | all, real | MENU-003 releasing elsewhere after pressing the trigger activates nothing | 3 |
| MENU-003 | drag release | long press | long press open, then release over an item | one action | all, real, clock | MENU-003 releasing on an item after a long press activates it | 1 |
| MENU-003 | no duplicate | counter | press, release and click on the same item | exactly one action and one close | all, real | MENU-003 one activation never produces two actions | 1 |

**MENU-004 Links**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-004 | native navigation | click | `F-links`; click a link item | `location.hash` changes once; one action with `href`; menu closes after navigation; the click is not default-prevented | all, real | MENU-004 clicking a link item navigates natively once | 1 |
| MENU-004 | keyboard | Enter, Space | Enter on a link; Space on a link | one navigation and one action each (Space through the controller's click) | all, real | MENU-004 Enter and Space on a link each navigate once | 2 |
| MENU-004 | modifiers | Ctrl or Meta, Shift | click with the modifier on a `target="_blank"` link | the browser's own new-tab or new-window behaviour runs (a popup event); one action with the modifier set in `detail`. WebKit: the modifier detail is asserted instead of the popup (engine difference) | all, real | MENU-004 a modified click on a link keeps native modifier behaviour | 2 |
| MENU-004 | target | `_blank` | click the `target="_blank"` link | opens a new page; the page keeps its URL; one action | all, real | MENU-004 a target blank link opens a new page without duplicate actions | 1 |
| MENU-004 | middle click | no `click` | middle-click a link | no action, menu stays open | all, real | MENU-004 a middle click produces no action | 1 |
| MENU-004 | close rule | multiple channel | `selection-mode="multiple"` menu with a link | the link closes the tree anyway | all, real | MENU-004 a link item closes the tree even in a multiple menu | 1 |
| MENU-004 | disabled link | cancelled | disabled link; click | no navigation, no action | all, real | MENU-004 a disabled link neither navigates nor acts | 1 |
| MENU-004 | deferred close | task | a host `click` listener on the anchor records `popup` visibility | the popup is still open during the click dispatch and closed afterwards | all, real | MENU-004 closing after a link waits for the browser's activation | 1 |

**MENU-005 Selection channels**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-005 | roles | single, multiple, none | three channels | `menuitemradio`, `menuitemcheckbox`, `menuitem`; `aria-checked` present only in the first two; submenu triggers always `menuitem` | all, real | MENU-005 roles and aria-checked follow the channel mode | 3 |
| MENU-005 | single, uncontrolled | select | click `grid` in the `view` section | one request `{['grid'], 'pointer', key grid, channel 'view'}`, one change; `aria-checked`/`selected` move; menu closes (pointer, single) | all, real | MENU-005 single selection commits and closes | 1 |
| MENU-005 | single | deselect, disallowEmpty | click the selected key; with `data-ui-disallow-empty-selection` | request `[]`; with disallowEmpty no request | all, real | MENU-005 clicking the selected radio item deselects unless empty is disallowed | 2 |
| MENU-005 | multiple | toggle, order | click `italic`, `bold`, `italic` | requests `['italic']`, `['bold','italic']`, `['bold']`; menu stays open | all, real | MENU-005 multiple selection toggles and reports collection order | 1 |
| MENU-005 | multiple | disallowEmpty | one selected, disallowed empty; click it | refused: no request | all, real | MENU-005 multiple refuses to remove the last key when empty is disallowed | 1 |
| MENU-005 | `'all'` | policy | `defaultSelectedKeys: 'all'`, one disabled | enabled items checked, disabled not; readout `'all'`; toggling one yields explicit enabled keys without it | all, real | MENU-005 select-all marks every enabled item and collapses on toggle | 2 |
| MENU-005 | controlled | request, accept, refuse | `selectedKeys` defined; click; host `accept`; second click host `refuse`; third `delayed` | no change until the host assigns; refusal leaves the old value; a second gesture replaces the pending one | all, real | MENU-005 a controlled channel changes only when the host accepts | 3 |
| MENU-005 | sync host | assigns inside the listener | host assigns in the request listener | one commit, one change, no stale second commit | all, real | MENU-005 a synchronous host assignment commits once | 1 |
| MENU-005 | uncontrolled veto | `preventDefault` | cancel the request | no commit, no change, no `selected` token | all, real | MENU-005 cancelling an uncontrolled request keeps the previous selection | 1 |
| MENU-005 | absent keys | unloaded or hidden | `selectedKeys` holding a key not in the DOM; then add that item | kept untouched; checked once present; selection unchanged | all, real | MENU-005 selected keys that are not rendered are kept and projected on arrival | 1 |
| MENU-005 | sections | independent | `view` single, `sort` single; select in each | each channel changes alone; `channel` identifies it | all, real | MENU-005 sections hold independent selections | 2 |
| MENU-005 | inheritance | no own mode; mode none | a section without a mode inside a multiple menu; a section `none` inside it | the first shares the menu channel (`channel: null`); the second items are plain | all, real | MENU-005 a section without its own mode shares the menu channel and `none` overrides | 2 |
| MENU-005 | submenu | own channel | `channels[share]` with `single` | a submenu item select request carries `channel 'share'`; closes the whole tree | all, real | MENU-005 a submenu level has its own selection channel | 1 |
| MENU-005 | mode change | runtime | `update({selectionMode})` none to multiple to none | roles and `aria-checked` rewritten in one pass; `selectedKeys` kept | all, real | MENU-005 changing the selection mode rewrites roles and keeps the keys | 1 |
| MENU-005 | control switch | rejected | uncontrolled to controlled root; controlled to uncontrolled; same for a named channel | `update` throws `TypeError`; state unchanged | all, real | MENU-005 a control-mode switch is rejected for the root and named channels | 2 |
| MENU-005 | defaults | once | `defaultSelectedKeys` then `update()` without it | applied once; the later `update` keeps the committed selection | all, real | MENU-005 defaultSelectedKeys applies once | 1 |
| MENU-005 | `ui-value-change` | only after a request | host `update()` changing `selectedKeys` with no gesture | no `ui-value-change` | all, real | MENU-005 a host update emits no value change | 1 |
| MENU-005 | keys | strings | numeric and punctuated keys (`1`, `a b`, `x/y`) | preserved as strings in details | all, real | MENU-005 keys are strings and survive punctuation | 1 |

**MENU-006 Close on select**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-006 | default, pointer | none, single, multiple | click an item in each mode | closes, closes, stays open | all, real | MENU-006 pointer default closes unless the channel is multiple | 3 |
| MENU-006 | default, Enter | none, single, multiple | Enter on an item in each mode | closes in all three | all, real | MENU-006 Enter always closes | 3 |
| MENU-006 | default, Space | none, single, multiple | Space on an item in each mode | closes only in none; stays open in single and multiple | all, real | MENU-006 Space closes only a menu without selection | 3 |
| MENU-006 | item override | true, false | `data-ui-close-on-select` on the item | overrides the default both ways | all, real | MENU-006 an item attribute overrides the default | 2 |
| MENU-006 | section and menu override | cascade | section attribute and option, menu option; conflicting levels | item beats section beats menu beats default | all, real | MENU-006 the cascade is item, then section, then menu, then default | 2 |
| MENU-006 | stays open | action still fires | activation that does not close | one action; focus stays on the item; no open-change | all, real | MENU-006 a selection without dismissal still fires one action | 1 |
| MENU-006 | controlled open | refused | host controls `open`; select; host ignores the close request | request `{false, 'command'}`; stays open | all, real | MENU-006 a controlled host can refuse the close after selection | 1 |
| MENU-006 | submenu | whole tree | activate an item in a nested submenu | every level closes, deepest first | all, real | MENU-006 selecting in a submenu closes the whole tree | 1 |

**MENU-007 Submenus**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-007 | delay | default 200 | `F-sub`; open; move the mouse onto `share`; advance 199 ms, then 1 ms | closed at 199 ms, open at 200 ms; focus stayed on the trigger item | all, real, clock | MENU-007 hovering a submenu trigger opens it after 200 ms | 2 |
| MENU-007 | delay | option and attribute | `submenuDelay: 50`; wrapper `data-ui-delay="500"` | 50 ms and 500 ms respectively | all, real, clock | MENU-007 the delay follows the option and the wrapper override | 2 |
| MENU-007 | cancel | leave early | hover `share`, leave at 100 ms | never opens (advance 1000 ms) | all, real, clock | MENU-007 leaving the trigger before the delay cancels the open | 1 |
| MENU-007 | sibling switching | two submenu triggers | hover `share`, wait open, hover the second trigger | first closes, second opens after its delay; one open path | all, real, clock | MENU-007 switching to another submenu trigger keeps one open path | 1 |
| MENU-007 | sibling item | plain item | share open; hover a plain item | submenu closes at once; focus on the item | all, real | MENU-007 hovering a plain sibling closes the open submenu | 1 |
| MENU-007 | click | mouse | click `share` | opens now with no delay; focus stays on the trigger item; no action, no value request | all, real | MENU-007 clicking a submenu trigger opens it immediately without an action | 1 |
| MENU-007 | keys | ArrowRight; Enter; Space | focus the trigger item; each key | submenu opens with its first item focused | all, real | MENU-007 keyboard opens the submenu at its first item | 3 |
| MENU-007 | already open | ArrowRight | hover-opened, press ArrowRight | focus moves to the first submenu item | all, real | MENU-007 ArrowRight on an open submenu trigger enters it | 1 |
| MENU-007 | close | ArrowLeft | in the submenu | submenu closes; focus on the trigger item; parent stays open | all, real | MENU-007 ArrowLeft closes the submenu and returns focus | 1 |
| MENU-007 | transit | towards the submenu | share open; move the mouse diagonally from the trigger over a sibling item toward the submenu in steps | no focus change on the sibling, submenu stays open | all, real, geometry, clock | MENU-007 moving towards the submenu does not close it | 1 |
| MENU-007 | transit | away | move the mouse away to a sibling | focus moves, submenu closes | all, real, geometry, clock | MENU-007 moving away from the submenu closes it | 1 |
| MENU-007 | transit | quiet timeout | move towards, stop over a sibling, advance 1000 ms and 100 ms | the hover rule re-evaluates and the submenu closes | all, real, geometry, clock | MENU-007 a stalled transit re-evaluates the hover after the timeout | 1 |
| MENU-007 | unit | angle test | `towardsSubmenu` with literal points on both sides | true inside the corridor, false outside | all, unit | MENU-007 the transit test classifies moves | 2 |
| MENU-007 | disabled | no open | disabled trigger by markup and by `disabledKeys`; hover, click, ArrowRight | never opens; no timer | all, real, clock | MENU-007 a disabled submenu trigger cannot open | 2 |
| MENU-007 | nested | three levels | `F-sub3`; open each by keyboard | `openSubmenus` is `['a','b']`; closing level 2 keeps level 1; closing the root closes both, deepest first, none orphaned | all, real | MENU-007 nested submenus keep one path and close deepest first | 2 |
| MENU-007 | late timer | tree closed first | hover `share`, close the tree at 100 ms, advance 500 ms | nothing opens; no error; the late callback is counted | all, real, clock | MENU-007 a hover timer firing after the tree closed does nothing | 1 |
| MENU-007 | projections | trigger | open and close `share` | trigger `aria-haspopup="menu"`, `aria-expanded`, `aria-controls`, token `expanded`; wrapper token `open`; not `highlighted` while the child holds focus | all, real | MENU-007 the submenu trigger projects its open state | 1 |
| MENU-007 | focus-out | child focus leaves | focus a parent item from inside the submenu | the submenu closes and focus is not restored over the new target | all, real | MENU-007 focus leaving a submenu closes it without stealing focus | 1 |

**MENU-008 RTL**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-008 | logical keys | `dir="rtl"` | `F-sub`; ArrowLeft on the trigger item; ArrowRight inside | ArrowLeft opens; ArrowRight closes; LTR keys do nothing | all, real | MENU-008 submenu keys follow RTL | 2 |
| MENU-008 | vertical keys | unchanged | Down, Up, Home, End in RTL | same targets as LTR | all, real | MENU-008 vertical navigation is unchanged in RTL | 1 |
| MENU-008 | placement | submenu side | open the submenu in RTL | it sits to the left of the trigger item | all, real, geometry | MENU-008 the submenu opens on the inline-end side | 1 |
| MENU-008 | transit | mirrored | the corridor test in RTL | moving left towards the submenu keeps it open | all, real, geometry, clock | MENU-008 the transit corridor mirrors in RTL | 1 |
| MENU-008 | runtime change | `dir` flips | open a menu, set `dir="rtl"` on the root, press the keys | the next key uses the new direction | all, real | MENU-008 a runtime direction change applies to the next key | 1 |

**MENU-009 Escape**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-009 | innermost first | focus in a submenu | Escape | only the submenu closes; focus on its trigger item; the root stays open | all, real | MENU-009 Escape closes only the active child menu | 1 |
| MENU-009 | root | second Escape | Escape again | the root closes; focus on the trigger | all, real | MENU-009 a second Escape closes the root and restores focus | 1 |
| MENU-009 | hover-opened | focus on the trigger item | Escape with the submenu open by hover | only the submenu closes | all, real | MENU-009 Escape closes a hover-opened submenu from its trigger item | 1 |
| MENU-009 | dialog | parent dialog | `F-dialog`; open a submenu; Escape; Escape; Escape | submenu, then root, then the dialog | all, real | MENU-009 a parent dialog stays open until its own dismissal | 1 |
| MENU-009 | consumed | no leak | a document listener sees Escape's `defaultPrevented` | true while a level closed it | all, real | MENU-009 Escape that closes a level is consumed | 1 |
| MENU-009 | composition | IME | composing Escape | nothing closes | all, sim-ime | MENU-009 a composing Escape does not close the menu | 1 |
| MENU-009 | request | reason | uncontrolled Escape | one `ui-open-request {false, 'escape'}` | all, real | MENU-009 Escape is requested with reason escape | 1 |

**MENU-010 Outside press, Tab, focus destination, controlled intent**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-010 | outside press | focusable target | an `<input>` outside; mouse press on it while open | closes; focus is on the input, not restored to the trigger | all, real | MENU-010 an outside press on a focusable element keeps that focus | 1 |
| MENU-010 | outside press | non-focusable | press on plain text | closes; focus is not forced to the trigger | all, real | MENU-010 an outside press on non-focusable content leaves focus alone | 1 |
| MENU-010 | drag out | down inside, up outside | press in the popup, release outside | stays open | all, real | MENU-010 a press that starts inside the menu does not dismiss it | 1 |
| MENU-010 | nested | outside press in the parent | submenu open; press a parent item | the submenu closes; the item activates | all, real | MENU-010 a press on the parent menu closes only the submenu first | 1 |
| MENU-010 | nested | outside the tree | submenu open; press outside | both levels close | all, real | MENU-010 a press outside the tree closes every level | 1 |
| MENU-010 | Tab | forward | focus in the menu, Tab | menu closed; focus on the next tabbable after the trigger; Tab again continues; key not prevented | all, real | MENU-010 Tab closes the menu and continues from the trigger | 2 |
| MENU-010 | Shift+Tab | backward | Shift+Tab | focus on the previous tabbable before the trigger | all, real | MENU-010 Shift+Tab closes and continues backwards | 1 |
| MENU-010 | Tab in a submenu | whole tree | Tab inside a submenu | every level closes | all, real | MENU-010 Tab in a submenu closes the whole tree | 1 |
| MENU-010 | context menu Tab | no focusable trigger | `F-ctx`, opened after focusing an outside input | Tab continues from the element that was focused at open | all, real | MENU-010 Tab from a context menu continues from the opener's focus | 1 |
| MENU-010 | stale intent | controlled | `open: true`; dismiss by outside press; assign `open: true` again | stays closed; then `false` then `true` reopens | all, real | MENU-010 host intent does not resurrect a dismissed menu | 2 |
| MENU-010 | host refusal | outside press | controlled host leaves `open` unchanged after the request | stays open | all, real | MENU-010 a controlled host can refuse an outside press | 1 |
| MENU-010 | focus-out | programmatic | `input.focus()` while open | closes with reason `focus-out`; no restoration | all, real | MENU-010 focus moving outside closes the menu without restoring | 1 |
| MENU-010 | scroll | ancestor | scroll an ancestor of the trigger | closes with reason `scroll`; scrolling the popup itself does not | all, real | MENU-010 scrolling the page closes the menu but scrolling the popup does not | 2 |

**MENU-011 Non-item semantics**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-011 | sections | group, header | `F-sections` | section `role="group"` with `aria-labelledby`; header `role="presentation"` with an id; neither focusable nor reachable by arrows | all, real | MENU-011 sections and headers are non-item groups | 2 |
| MENU-011 | separator | `<hr>` and part | separator part on a `div` | `role="separator"`; not focusable; skipped by arrows and typeahead | all, real | MENU-011 separators are skipped | 2 |
| MENU-011 | shortcut | no binding | `F-rich` shortcut `F2`; press `F2` | nothing activates; the text is in the item's `aria-describedby` | all, real | MENU-011 shortcut text registers no shortcut | 2 |
| MENU-011 | text slots | label, description | `F-rich` | `aria-labelledby` the label, `aria-describedby` the description, ids generated and removed on destroy | all, real | MENU-011 label and description parts name and describe the item | 1 |
| MENU-011 | empty part | owned `hidden` and role | items present then removed | `empty` hidden then shown with `role="menuitem"`, `aria-disabled="true"`; not focusable | all, real | MENU-011 the empty part is shown only when the level has no item | 1 |
| MENU-011 | load-more | not an item | `F-load` | not focusable, not typeahead, not counted by arrows | all, real | MENU-011 the load-more part is not an item | 1 |
| MENU-011 | indicator | hidden from AT | `F-rich` | `aria-hidden="true"` | all, real | MENU-011 the indicator part is hidden from assistive technology | 1 |

**MENU-012 Load more**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-012 | short page | sentinel visible on open | `F-load` with few items | one `ui-load-more {key 'more', 'sentinel'}` on the part when the popup opens | all, real | MENU-012 a visible sentinel requests more once on open | 1 |
| MENU-012 | scroll | near the end | 40 items; scroll the popup to the bottom | one request; none while far | all, real, geometry | MENU-012 scrolling to the end requests more | 1 |
| MENU-012 | single flight | repeated reports | scroll away and partly back several times while `loading: true` | exactly one request; none while loading | all, real | MENU-012 requests never overlap while loading | 2 |
| MENU-012 | failure | loading falls, keys unchanged | host sets `loading` false, sentinel still visible | no new request; scrolling away and back requests again | all, real | MENU-012 a failed load does not loop and a scroll retries | 2 |
| MENU-012 | arrival | keys change | host appends items while the sentinel stays visible | the observer rebuilds; one more request if still visible; focus kept by key; one tab stop | all, real | MENU-012 arriving items rebuild the observer and keep focus by key | 1 |
| MENU-012 | selection | unloaded keys | `selectedKeys` holds keys of items not yet loaded; append them | they become checked; the committed selection is unchanged; no request | all, real | MENU-012 arriving items apply an existing selection without changing it | 1 |
| MENU-012 | navigation | order repaired | focus the last item, append, press ArrowDown | focus moves to the first new item | all, real | MENU-012 navigation uses the new order after items arrive | 1 |
| MENU-012 | projection | loading | set `loading` | part and popup `data-ui-activity="loading"`; part `role="menuitem"`, `tabindex="-1"` while it has content; removed afterwards | all, real | MENU-012 the loading state is projected | 1 |
| MENU-012 | per part | list of keys | `loading: ['more']` with two levels each having a part | only that part is loading | all, real | MENU-012 a key list marks only the named loaders | 1 |
| MENU-012 | submenu | own sentinel | a submenu with a load-more part; open it | its request carries its own key | all, real | MENU-012 a submenu loader requests with its own key | 1 |
| MENU-012 | removed | late completion | remove the menu, then host `update({loading:false})`; replacement with same keys | no effect on either; counted late callback | all, real | MENU-012 a late load completion after removal changes nothing | 1 |

**MENU-013 Removal while active**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-013 | remove root | open with a submenu open | remove the `ui-menu` | no popup remains in the top layer; no timer or listener (resource baseline); focus not on a removed node | all, real | MENU-013 removing an open menu leaves no popup or resource | 1 |
| MENU-013 | remove during open | pending hover | hover `share`, remove at 100 ms, advance | nothing opens, no error | all, real, clock | MENU-013 removal during a delayed submenu open leaves nothing behind | 1 |
| MENU-013 | disconnect and reconnect | same | disconnect during the delay, reconnect | no submenu opens from the old timer; the new attachment is closed | all, real, clock | MENU-013 a late submenu timer after disconnect does nothing | 1 |
| MENU-013 | remove the wrapper | open submenu | remove the `submenu` wrapper while open | the element reattaches; the submenu popup is gone; `openSubmenus` is empty | all, real | MENU-013 removing an open submenu wrapper closes its popup | 1 |
| MENU-013 | remove the trigger item | open submenu | remove the trigger item inside the wrapper | structure error reported; last valid state kept or reattached | all, real | MENU-013 removing the open submenu's trigger is handled | 1 |
| MENU-013 | focus | no stale focus | remove the focused item | no `tabindex="0"` on a removed node; focus on a survivor or the popup | all, real | MENU-013 no stale roving target remains | 1 |

**MENU-014 Attachment lifecycle**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-014 | property before upgrade | recover | set `.options` on an unupgraded `ui-test-upgrade`, define it | the options apply on first attach | all, real | MENU-014 options assigned before upgrade are recovered | 1 |
| MENU-014 | late parts | waiting | mount without the popup, append it later | `data-ui-ready="false"` then `"true"`; no error | all, real | MENU-014 required parts that arrive late attach the menu | 1 |
| MENU-014 | complete snapshot | omitted revert | `.options = {disabled: true, submenuDelay: 500}` then `{}` | both revert to defaults | all, real | MENU-014 a new options snapshot reverts omitted fields | 1 |
| MENU-014 | precedence | option over attribute | attribute `submenu-delay="500"` and an explicit option; then an attribute change | option first, then the later attribute | all, real | MENU-014 explicit options beat attributes and later attributes update | 2 |
| MENU-014 | synchronous | connected | set `.options` on a connected menu | applied before the setter returns | all, real | MENU-014 options reconcile synchronously | 1 |
| MENU-014 | no duplicates | requests | `update()`, `refresh()` and an equal `.options` while open | no request, no event | all, real | MENU-014 updates and refreshes emit no user requests | 1 |
| MENU-014 | direct | connected root | `attachMenu` on a detached root; second `attachMenu` on one root | first throws; second throws `menu is already attached` | all, real | MENU-014 direct attachment needs a connected root and rejects a duplicate | 2 |
| MENU-014 | direct | callbacks | `attachMenu` with `onAction`, `onOpenChange`, `onValueRequest` | callbacks called once per gesture; `false` refuses an uncontrolled request | all, real | MENU-014 direct callbacks mirror the events | 1 |
| MENU-014 | invalid structure | each error | duplicate key, missing key, key shared by an item and a section, non-native item, submenu without a popup (a case each) | the element reports the error and stays `data-ui-ready="false"`; correcting the markup attaches it | all, real | MENU-014 invalid structure is reported and recovers when fixed | 5 |
| MENU-014 | dynamic items | refresh | add, remove, reorder items | scan and projections follow; open menu keeps focus by key | all, real | MENU-014 item changes reconcile in place | 1 |
| MENU-014 | dynamic structure | wrappers | add and remove a `submenu` wrapper | the element reattaches; the new submenu works | all, real | MENU-014 adding or removing a submenu reattaches | 2 |
| MENU-014 | dynamic invalidity | after attach | introduce a duplicate key after attach | reported once; last valid snapshot kept; `data-ui-ready` stays `true`; recovers on fix | all, real | MENU-014 a key that becomes invalid after attach is reported once | 1 |

**MENU-015 Ownership and leaks**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-015 | replacement | baseline | open a menu with a submenu, replace the fixture | the resource baseline returns to zero | all, real | MENU-015 replacing an open menu releases every resource | 1 |
| MENU-015 | reconnect | preserve | uncontrolled selection, disconnect, reconnect | selection preserved; popup closed; path empty; `defaultOpen` re-applied | all, real | MENU-015 reconnect preserves uncontrolled selection and resets visibility | 2 |
| MENU-015 | duplicate and obsolete handles | destroyed | destroy a handle; call its methods; attach a new one on the same root | the old handle is inert and cannot touch the new attachment | all, real | MENU-015 an obsolete handle cannot affect a replacement | 2 |
| MENU-015 | black-box leaks | late events | after removal: advance past hover, typeahead and long-press deadlines; dispatch document `pointermove` and Escape; resolve a host promise calling `update` | no `ui-*` event, no style or attribute change, no suppressed key | all, real, clock | MENU-015 nothing from a removed menu reaches a replacement | 4 |
| MENU-015 | adoption | another document | move the element into an iframe document | old document services released; works in the new one | all, real | MENU-015 adoption into another document releases the old resources | 1 |

**MENU-016 Isolation and restoration**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-016 | two instances | same keys | `F-two`; open the first, act, open the second | events, focus, selection and open paths are separate | all, real | MENU-016 two menus with the same keys are isolated | 1 |
| MENU-016 | nested component | boundary | `F-nested`; keys inside the nested element | invisible to the menu: not scanned, not navigable, not duplicated keys | all, real | MENU-016 a nested component's items are not the menu's | 1 |
| MENU-016 | restore | host wins | host rewrites popup `aria-label`, an item's `role`, `tabindex` after the controller's write; destroy | the host's later values survive; unchanged writes are restored to the originals | all, real | MENU-016 destroy restores only unchanged controller writes | 3 |
| MENU-016 | restore | `popover` | legacy `popover="auto"` host attribute; attach; destroy | `manual` while attached, `auto` afterwards | all, real | MENU-016 the host's popover attribute is restored on destroy | 1 |

**MENU-017 Repeatability**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-017 | brief | same page, same order twice, then reversed | eight scenarios (open and select, submenu hover, long press, context menu, load more, typeahead, removal while open, controlled intent) run three passes | every pass passes; the resource baseline and harness invariants hold after each fixture replacement | all, real, clock | MENU-017 the scenario set passes forward, again, and reversed on one page | 3 |

**MENU-101 Legacy compatibility (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-101 | `data-ui-item` | alias | `F-legacy`; open, navigate, activate | works with no `data-ui-key`; the action key is the old id; `data-ui-key` written and removed on destroy | all, real | MENU-101 legacy data-ui-item items work | 1 |
| MENU-101 | React markup | enhance | `F-legacy` | trigger `disabled` removed; roles kept; popup `popover` becomes `manual`; destroy restores | all, real | MENU-101 the legacy rendered markup enhances and restores | 1 |
| MENU-101 | legacy options | attributes and commands | `disabled`, `default-open`, `show()`, `hide()`, `onOpenChange` | unchanged meaning | all, real | MENU-101 legacy options keep their meaning | 1 |
| MENU-101 | `aria-disabled` | breaking change | enabled items | no `aria-disabled="false"` is written any more | all, real | MENU-101 enabled items carry no aria-disabled | 1 |
| MENU-101 | `ui-action` | breaking change | one activation | detail has `key`, no `id` | all, real | MENU-101 the action detail is the collection detail | 1 |

**MENU-102 Controlled open intent (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-102 | request | trigger press | `open: false`; press | one request `{true, 'trigger'}`; stays closed until the host assigns `open: true`; then opens, one change | all, real | MENU-102 a controlled menu opens only when the host accepts | 1 |
| MENU-102 | refusal | not assigned | host ignores the request | stays closed; no change event | all, real | MENU-102 an unaccepted open request leaves the menu closed | 1 |
| MENU-102 | commands | `open()`, `hide()` | commands in controlled mode | requests with reason `command` | all, real | MENU-102 commands are requests when controlled | 1 |
| MENU-102 | mirror | follow dismissal | host sets `open: false` on every `ui-open-change {false}` | stays consistent after Escape and outside presses | all, real | MENU-102 a host mirroring open changes stays in step | 1 |
| MENU-102 | edge | same value | assign the same `open` twice | no effect the second time | all, real | MENU-102 intent is edge-triggered | 1 |
| MENU-102 | mode switch | rejected | `open` defined to undefined | `update` throws; state unchanged | all, real | MENU-102 the open control mode cannot change | 1 |

**MENU-103 Open request cancellation (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-103 | cancel | trigger press | `preventDefault()` on `ui-open-request` | stays closed; no open-change | all, real | MENU-103 a cancelled open request keeps the menu closed | 1 |
| MENU-103 | cancel | keyboard and Alt+ArrowDown | as above | same | all, real | MENU-103 a cancelled keyboard open keeps the menu closed | 2 |
| MENU-103 | cancel | close requests | cancel Escape and outside press | stays open | all, real | MENU-103 a cancelled dismissal keeps the menu open | 2 |

**MENU-104 Disabled projections (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-104 | tokens | each source of disabled | markup, `aria-disabled`, `disabledKeys` | `disabled` token and `aria-disabled="true"` | all, real | MENU-104 every source of disabled projects the same state | 3 |
| MENU-104 | loop | host aria-disabled | host-authored `aria-disabled="true"`, key added then removed from `disabledKeys` | host value survives; controller write removed only when its own | all, real | MENU-104 the controller never mistakes its own aria-disabled write for the host's | 2 |
| MENU-104 | submenu trigger | native disabled | `disabledKeys` on a submenu trigger, then removed | `disabled` set and removed; the trigger is enabled again afterwards | all, real | MENU-104 disabling a submenu trigger by key is reversible | 1 |
| MENU-104 | root | disabled option | `disabled` while open | closes; trigger `disabled`; token `disabled` on the root | all, real | MENU-104 disabling the menu closes it and disables the trigger | 1 |

**MENU-105 Relationship and ids (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-105 | trigger | attributes | open and close | `aria-haspopup="menu"`, `aria-expanded` mirrors actual visibility, `aria-controls` is the popup id | all, real | MENU-105 the trigger relationship follows actual visibility | 1 |
| MENU-105 | name | fallback | popup without a label | `aria-labelledby` points at the trigger; the trigger id is generated; both removed on destroy | all, real | MENU-105 an unnamed popup is labelled by its trigger | 1 |
| MENU-105 | name | host wins | popup with `aria-label` | no `aria-labelledby` written | all, real | MENU-105 a named popup keeps its host name | 1 |
| MENU-105 | submenu | labelled by trigger | unnamed submenu popup | `aria-labelledby` the trigger item | all, real | MENU-105 a submenu popup is named by its trigger item | 1 |

**MENU-106 Public projections (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-106 | item tokens | selected, pressed, highlighted | select, hold a press, focus | tokens appear and clear; `selected` mirrors `aria-checked` | all, real | MENU-106 item tokens follow selection, press and focus | 3 |
| MENU-106 | popup | `empty`, activity | empty then populated; loading | `data-ui-state="empty"`; `data-ui-activity` | all, real | MENU-106 the popup projects empty and loading | 2 |
| MENU-106 | root | open, disabled | open, disable | tokens `open`, `disabled` on the root; wrapper token `open` for a submenu | all, real | MENU-106 the root and wrappers project open and disabled | 1 |
| MENU-106 | placement | `data-ui-trigger` | open | popup `data-ui-trigger="menu"`, `data-ui-placement` side | all, real | MENU-106 the popup projects trigger type and placement | 1 |

**MENU-107 Roles and writes (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-107 | popup | role and tab stop | attach | popup `role="menu"`, `tabindex="-1"` | all, real | MENU-107 the popup is a menu with a programmatic tab stop | 1 |
| MENU-107 | host role | wins and restores | host `role` on an item | overwritten while attached by the controller's required role, restored at destroy | all, real | MENU-107 a host item role is replaced and restored | 1 |
| MENU-107 | trigger | `aria-description` | longPress; host-supplied description; locale `fr` | present with the ported string; a host value left alone; removed on mode change | all, real | MENU-107 the long-press description is written only when the host wrote none | 3 |

**MENU-108 Managed dismissal requests (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-108 | reasons | each dismissal | Escape, outside press, focus-out, scroll, trigger press | one request each with reasons `escape`, `outside-press`, `focus-out`, `scroll`, `trigger` | all, real | MENU-108 each dismissal arrives as one request with its reason | 5 |
| MENU-108 | manual | attribute | open | popup `popover="manual"` on every level | all, real | MENU-108 every level is a manual popover | 1 |
| MENU-108 | orphans | closing order | close the root while two submenus are open (every route) | deepest first; no level left open (engine fact 4) | all, real | MENU-108 closing the root never leaves a submenu open | 2 |

**MENU-109 Option validation (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-109 | enums | invalid values | `trigger: 'x'`, `selectionMode: 'x'`, `escapeKeyBehavior: 'x'` | direct and `update` throw `TypeError`, state unchanged; invalid attributes ignored | all, real | MENU-109 invalid enum options are rejected | 3 |
| MENU-109 | numbers | invalid | negative `submenuDelay`, `scrollOffset: NaN` | `TypeError` | all, real | MENU-109 invalid numeric options are rejected | 2 |
| MENU-109 | structures | invalid | `selectedKeys: {}`, `channels: 1`, `loading: 'x'` | `TypeError` | all, real | MENU-109 invalid structured options are rejected | 3 |

**MENU-110 Events (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-110 | order | one activation | select an item in a closing channel | log is `ui-value-request`, `ui-value-change`, `ui-action`, then `ui-open-change {false}` | all, real | MENU-110 an activation emits request, change, action, close in order | 1 |
| MENU-110 | target and bubbling | item events | listeners on the item and the root | `ui-action` and the value events dispatch on the item and bubble; one dispatch each | all, real | MENU-110 item events dispatch on the item and bubble once | 1 |
| MENU-110 | detail | shapes | read each detail | exactly the fields of 3.4 (`element`, `href`, modifiers, `channel`, `level`, `key`) | all, real | MENU-110 event details have the documented shape | 2 |
| MENU-110 | levels | open changes | open and close a submenu | `ui-open-change` on the wrapper with `level 1` and the trigger key; the root hears it | all, real | MENU-110 submenu open changes carry level and key and bubble | 1 |
| MENU-110 | no events | silent paths | `update()`, `refresh()`, reconnect | no request, no change | all, real | MENU-110 updates, refreshes and reconnects are silent | 1 |

**MENU-111 Announcements and messages (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-111 | loading | status part | `loading` becomes true | the status part holds "Loading more." (or `messages.loadingMore`) once | all, real | MENU-111 loading is announced once to the status part | 1 |
| MENU-111 | no results | empty | the last item is removed while open | "No results." (or the host message) | all, real | MENU-111 an emptied menu announces no results | 1 |
| MENU-111 | no status part | silent | same without a status part | nothing injected into the document | all, real | MENU-111 no status part means no announcement and no injection | 1 |

**MENU-112 Placement (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-112 | root default | `bottom start` | open | popup below the trigger, inline-start edges aligned; `data-ui-placement="bottom"` | all, real, geometry | MENU-112 the root menu opens below the trigger aligned to the start | 1 |
| MENU-112 | flip | near the bottom | trigger near the viewport bottom | opens above | all, real, geometry | MENU-112 the root menu flips when there is no room below | 1 |
| MENU-112 | submenu | `end top` | open `share` | right of the trigger item, tops aligned | all, real, geometry | MENU-112 a submenu opens beside its trigger item | 1 |
| MENU-112 | pass-through | `placement`, `offset`, `containerPadding` | options on the root | honoured; submenu ignores `placement` | all, real, geometry | MENU-112 popover placement options pass through to the root only | 2 |
| MENU-112 | context | offset 0 at the point | `F-ctx` | popup corner at the point; with an explicit `offset` the gap applies | all, real, geometry | MENU-112 a context menu sits at the point with no gap | 1 |

**MENU-113 Structure errors (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-113 | keys | tree-wide | the same key in the root and in a submenu; item key equal to a section key | `CollectionError` naming the key | all, real | MENU-113 keys are unique across the whole tree | 2 |
| MENU-113 | structure | wrappers and popups | `submenu` without a trigger; two popups; trigger that is a link; popup without an id | `MenuStructureError` | all, real | MENU-113 malformed submenus and popups are rejected | 4 |
| MENU-113 | items | native only | `<div data-ui-part="item">`; an `<a>` without `href` | `MenuStructureError` | all, real | MENU-113 items must be native buttons or links | 2 |
| MENU-113 | interactive content | forbidden | a button inside an item | `MenuStructureError` naming the item | all, real | MENU-113 interactive content inside an item is rejected | 1 |
| MENU-113 | duplicates | per level | two `load-more` parts; two `empty` parts; a section inside a section | `MenuStructureError` | all, real | MENU-113 duplicate optional parts are rejected | 3 |
| MENU-113 | direct | throws | each error through `attachMenu` | throws; no lifetime remains (a second attach works after fixing) | all, real | MENU-113 direct attachment throws and leaves nothing behind | 1 |

**MENU-114 Exports and non-browser evidence (new)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MENU-114 | form | unchanged | a form containing a menu with selection; submit | `FormData` equals the form without the menu | all, real | MENU-114 a menu adds nothing to a form submission | 1 |
| MENU-114 | exports | importable without a DOM | `import('/build/behaviours/menu.js')`, check `attachMenu` and `towardsSubmenu` | exported; no side effects at import | all, real | MENU-114 the behaviour module is importable and side-effect free | 1 |
| MENU-114 | React adapter | compiles and renders the same markup | `tsc` and the React adapter's existing tests | unchanged public React props except the narrowed types | none, static | MENU-114 the React adapter still compiles and renders the same markup | 0 |

### 11.3 Simulation boundaries

- `sim-pointer`: touch long press, touch cancel, pen, and touch taps in an engine that cannot run `touchscreen.tap`. They dispatch real `PointerEvent` and `MouseEvent` objects to real handlers; the events are untrusted and no physical touch exists.
- `sim-ime`: composition guards use constructed `KeyboardEvent`s; no operating-system IME is involved.
- `sim-platform`: the keyboard-originated context menu dispatches a `contextmenu` event after a real key press; Shift+F10, the Menu key and macOS Control+Enter cannot be generated in every engine and platform.
- Virtual clicks: `element.click()` from page code (`detail === 0`), which is how browse-mode assistive-technology activation reaches the page. It is not an assistive-technology test.
- Layout cases measure the real unstyled layout and derive expectations from it (`geometry`), after asserting their own layout guard.

### 11.4 Named evidence gaps

| ID | Gap | What it would need |
| --- | --- | --- |
| G-1 | A virtualised menu (recycled items, offscreen keys) | The virtualizer family integrated; its spec owns the cross-family scenario |
| G-2 | Real assistive-technology behaviour (screen readers announcing `menuitemradio`, the long-press description, the loading row) and real IME composition | Manual validation with named tools |
| G-3 | Physical touch long press, the iOS long-press context menu, native context menus on touch devices | A physical device |
| G-4 | Keyboard-invoked context menu through the operating system (Shift+F10, Menu key, Control+Enter) in every engine | Per-platform input; a `sim-platform` twin runs everywhere |
| G-5 | New-tab behaviour of a Ctrl or Meta click on a link in WebKit (MENU-004) | Engine difference: the case asserts the click's modifier detail instead |
| G-6 | Pointer-transit evidence on a physical mouse with real motion timing (the suite uses stepped Playwright moves and the controlled clock) | Manual validation |
| G-7 | Pinch zoom and virtual-keyboard viewport changes while a menu is open | Not generatable in desktop Playwright (popover G-01) |
| G-8 | Appearance: hover and focus styling, indicator rendering, transitions | A visual phase |
| G-9 | `aria-expanded` and `aria-controls` absent on a context-menu trigger (source parity) | MN-02 accepted; otherwise a recorded difference and the case asserts the difference |

### 11.5 Transition coverage index and counts

Every row of every machine table in section 8 has at least one case. The index maps row groups to requirements; the spec's own requirement-to-case table carries the exact titles.

| Machine rows | Requirements |
| --- | --- |
| M-01 to M-11 (attach, update, open, refresh, closed-state input) | 001, 014, 101, 102, 103, 104, 109 |
| M-12 to M-16 (opening, veto, refusal, destroy) | 001, 010, 102, 103, 015 |
| M-17 to M-20 (scan, refresh, update while open) | 002, 012, 014, 013 |
| M-21 to M-26 (close, request, observed levels) | 006, 009, 010, 108, 007 |
| M-27 to M-34 (submenu open, close, keys, focus) | 007, 008, 009 |
| M-35 to M-40 (hover, navigation, typeahead) | 002, 007 |
| M-41 to M-47 (activation, selection requests) | 003, 004, 005, 006, 110 |
| M-48 to M-57 (Tab, held press, transit flag, destroyed) | 003, 010, 013, 015 |
| X-01 to X-28 (trigger) | 001, 003, 104, 109 |
| H-01 to H-16 (hover and transit) | 007, 008 |
| S-01 to S-19 (load more) | 012, 111, 015 |
| Element lifecycle rows (reused) | 014, 015, 016 |

### 11.6 Counts

Computed from the matrix at draft revision 0: **245 rows** and **370 generated cases** (one row, the React adapter compile check of MENU-114, is static evidence with zero browser cases, so 244 browser rows). Brief requirements MENU-001 to MENU-017 account for 285 cases; the 14 requirements resolved here (MENU-101 to MENU-114) account for 85. Each case runs in Chromium, Firefox and WebKit (3 projects), so a full run is 1110 case executions, none retried. Rows labelled `sim-pointer`, `sim-ime` or `sim-platform` are simulation evidence and the report lists them separately from `real` rows.

| Requirement | Rows | Cases |
| --- | --- | --- |
| MENU-001 | 28 | 47 |
| MENU-002 | 24 | 44 |
| MENU-003 | 13 | 20 |
| MENU-004 | 8 | 10 |
| MENU-005 | 18 | 27 |
| MENU-006 | 8 | 16 |
| MENU-007 | 18 | 25 |
| MENU-008 | 5 | 6 |
| MENU-009 | 7 | 7 |
| MENU-010 | 13 | 16 |
| MENU-011 | 7 | 10 |
| MENU-012 | 11 | 13 |
| MENU-013 | 6 | 6 |
| MENU-014 | 12 | 19 |
| MENU-015 | 5 | 10 |
| MENU-016 | 4 | 6 |
| MENU-017 | 1 | 3 |
| MENU-101 | 5 | 5 |
| MENU-102 | 6 | 6 |
| MENU-103 | 3 | 5 |
| MENU-104 | 4 | 7 |
| MENU-105 | 4 | 4 |
| MENU-106 | 4 | 7 |
| MENU-107 | 3 | 5 |
| MENU-108 | 3 | 8 |
| MENU-109 | 3 | 8 |
| MENU-110 | 5 | 6 |
| MENU-111 | 3 | 3 |
| MENU-112 | 5 | 6 |
| MENU-113 | 6 | 13 |
| MENU-114 | 3 | 2 |

## 12. Assignment boundary

- **Allowed files** (the assignment's): `packages/design-system/src/behaviours/menu/` (`index.ts` public entry; further files such as `options.ts`, `model.ts` for the pure policy, `machines.ts` for M, X, H and S, `transit.ts`, `strings.ts` are allowed), `packages/design-system/src/elements/menu.ts`, `packages/design-system/tests/browser/menu.spec.js`, `packages/design-system/docs/components/menu.md`, `packages/design-system/docs/implementation/contracts/menu.md`, `packages/design-system/docs/implementation/reports/menu.json`, `packages/design-system/src/react/menu.tsx` (bounded compatibility edits only: 13.6).
- **Forbidden shared files**: everything in the assignment's `forbiddenSharedPaths`, in particular `src/internal/*` (including `position.ts`, which other legacy families still use: Menu uses `overlay.ts` through the popover only), `src/elements/base.ts`, `tests/browser/support/*`, `src/index.ts`, `package.json`, and the rest of `docs/implementation/`. Menu does not edit `src/behaviours/popover/`. Any change to those is returned as an ISSUE (13.1), not made. The existing `src/behaviours/menu/menu.spec.tsx` is a legacy Vitest specification that never ran (D-009); it is left in place or deleted by the orchestrator, not repaired.
- **One component browser file**: `tests/browser/menu.spec.js`.
- **Behaviour module exports** (public, importable without a DOM): `attachMenu`; the option, handle, request and detail types (`MenuOptions`, `ChannelOptions`, `MenuHandle`, `SelectionRequest`, `SelectionChange`, `ActionDetail`, `OpenChange`, `LoadMoreDetail`, `MenuMessages`); `MenuStructureError`; and the pure helpers `towardsSubmenu`, `closeOnSelectDefault`, `resolveChannel` and `selectionAfter` for the `unit` cases and for later menu-like families (select and combobox reuse the cascade and the selection algebra).
- **Expected commands** (conventions section 10, port 43226, one Playwright worker):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43226 KEEL_TEST_OUTPUT=test-results/menu npx playwright test -c playwright.config.js tests/browser/menu.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43226 KEEL_TEST_OUTPUT=test-results/menu npx playwright test -c playwright.config.js tests/browser/menu.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/menu src/elements/menu.ts tests/browser/menu.spec.js
```

- **Documentation output**: `docs/components/menu.md`, a consumer page in the style of `docs/components/popover.md` and `listbox.md` (markup, options, events, public state, keyboard, submenus, selection, loading, migration from the first menu, limits, evidence), every example coming from a fixture in the spec.
- **Evidence output**: `reports/menu.json` in the `templates/worker-report.json` shape, with the browser projects actually run, the spike results of 11.1, the simulation labels and the gaps of 11.4.
- **Blocked dependencies**: none for implementation once the issues of 13.1 are answered. MN-02 changes `src/behaviours/popover/`; if it is declined the worker implements the stated fallback and records the differences, so the assignment is not blocked either way. The `longPress` strings (MN-05) need approval before they are committed.

## 13. Differences, proposals, issues and approval

### 13.1 Issues that need an orchestrator decision (contract issues)

Each issue gives the exact proposed interface, the fallback the worker implements if it is declined, and the requirement IDs affected.

**MN-01 Hover intent and transit as a shared service (K03).** The repository has no hover-intent service (`internal/` has no `hover.ts`), and tooltip and preview-trigger need the same pieces. The worker may keep the machines (H) private but the **pure part** is shareable. Proposed `src/internal/hover.ts`:

```ts
export const TRANSIT = { allowedInvalidMovements: 2, throttleMs: 50, quietMs: 1000, recheckMs: 100, anglePadding: Math.PI / 12 } as const;
export interface TransitSample { readonly x: number; readonly y: number }
/** The source's angle test (useSafelyMouseToSubmenu): is the move from `previous` to `current` heading towards `rect`, which opened on `side` of the trigger? */
export function towardsSubmenu(previous: TransitSample, current: TransitSample, rect: DOMRectReadOnly, side: 'left' | 'right'): boolean;
```

The timers and the corridor counter are machine state, so they stay in the family (a flat machine per consumer). Fallback: the same function in `behaviours/menu/transit.ts`, exported as a unit-tested helper. Affects 007, 008.

**MN-02 Let the popover leave the trigger's attributes alone.** An attached popover always writes `aria-expanded`, `aria-controls` and `disabled` on its trigger (and removes a host `disabled`). Menu needs a different result in three places: a **context-menu trigger** should carry none of them (source `useMenuTrigger` removes `aria-haspopup`, `aria-expanded` and `aria-controls` for that mode); a **submenu trigger item** must keep a host-authored `disabled` and must not receive a `disabled` the controller then mistakes for the host's (7.2); and the root trigger's legacy `disabled` handling is the controller's own. Proposed additive popover option, default `true` (no change for existing callers):

```ts
interface PopoverOptions {
  /** false: the popover writes no attribute on the trigger part: not `aria-expanded`, `aria-controls`, `aria-haspopup`, `disabled` or `popovertarget`. The caller owns them. Default true. */
  triggerAttributes?: boolean;
}
```

Menu would then write `aria-expanded`, `aria-controls` and `aria-haspopup` itself from the observed open state (it already writes `aria-haspopup`), and `disabled` only on the root trigger. Fallback if declined: the popover keeps writing them; a context-menu trigger carries `aria-expanded` and `aria-controls` (recorded difference, gap G-9), and each submenu popover is given `disabled: effectiveDisabled(trigger)` with the loop guard of 7.2. Affects 001, 104, 105.

**MN-03 Nested popover attachments by wrapper, innermost first.** The popover resolves its parts with `part(root, …)`, so each level needs a root that owns exactly one `trigger` and one `popup`. Menu gives every submenu a `submenu` wrapper and attaches `attachPopover(wrapper)` innermost first so that an already attached wrapper (marked `data-ui-root`) is excluded from its parent's queries (8.6). This relies on `owned()` and the `data-ui-root` marking and on two popover attachments sharing a root being legal (the legacy menu already shares its root with the popover). Please confirm. The alternative, an optional `parts: { trigger, popup }` override on `attachPopover`, would remove the ordering dependency and is a popover change. Affects 007, 013, 014.

**MN-04 Pointer movement as pointer modality (K04).** `observeModality` records `keyboard` on `keydown` and `pointer` on `pointerdown` and `mousedown` but not on `pointermove`, so after a keyboard-opened menu the mouse would not move focus until a click (the source's `useFocusVisible` also listens to `pointermove`). Menu works around it with its own `pointermove` hover rule (6.3). Proposed: `modality.ts` sets `pointer` on a `pointermove` of a mouse or pen pointer whose position changed. Fallback: the workaround stands. Affects 002.

**MN-05 Port the `longPressMessage` strings.** The long-press description is one message in 34 locales (`react-aria/intl/menu/*.json`, Apache-2.0). Following D-029 and D-030 the worker would port it unchanged into `behaviours/menu/strings.ts` with attribution. Please approve, or ask for host-supplied text only (`messages.longPress`, no default). Affects 107, 111.

**MN-06 Keep key and tree-wide uniqueness in the family.** The shared `scanCollection` cannot see a submenu trigger that lives inside a nested wrapper, so Menu scans each level, scans each wrapper's trigger, merges them in document order and checks tree-wide uniqueness itself (8.6). A small shared option (`scanCollection(..., { extra: HTMLElement[] })`) would remove the merge. Low priority; fallback is the merge. Affects 014, 113.

**MN-07 Close reason for a selection.** `OPEN_REASONS` has no `select` and the popover's `hide()` carries none, so a controlled host sees a close after selection as `reason: 'command'` (SD-2). If the orchestrator wants it distinguishable, `select` joins the registry union and `PopoverHandle.hide(reason?)` accepts it. Fallback: `command`. Affects 006, 102.

**MN-08 Popover notification timing.** The popover delivers `ui-open-change` on the platform `toggle` task (D-042), so a nested level's observed state can lag its visible state by one task. The tree owner therefore (a) treats native `isOpen` as the authority for the `openSubmenus` readout, (b) hides deeper levels both at request time and on observation (6.6), and (c) must tolerate `hide(); show()` in one task producing no notification. Please confirm this is the intended use of the popover. Affects 007, 013, 108.

**MN-09 Interactive descendants.** Menu rejects interactive content inside an item (2.5), as listbox does. Confirm for the menu pattern (APG forbids it inside `menuitem`). Fallback: report and keep operating, as a diagnostic. Affects 113.

**MN-10 Messages.** `loadingMore` and `noResults` have English defaults and are host-overridable through `messages`, as listbox LB-10 (accepted there, A-10). Confirm the same for Menu. Affects 111.

**MN-11 Collection vocabulary in a menu.** Confirm the use of D-046 for Menu: parts `item`, `section`, `header`, `label`, `description`, `empty`, `load-more`, `status`; the selection reasons `pointer`, `touch`, `pen`, `keyboard`, `virtual` (the others have no menu source); `ui-action` on the item with `{key, reason, element, href, modifiers}`. Menu adds parts `trigger`, `popup`, `submenu`, `separator`, `shortcut`, `indicator`, and three detail fields on the value events (`key`, `channel`, `element`). Affects 110.

### 13.2 Proposals (Keel decisions, not in the source or the brief)

| ID | Proposal | Why | If rejected |
| --- | --- | --- | --- |
| P-1 | Every level is a **managed (manual) popover** with Keel-owned Escape, outside-press, focus-out and scroll requests | Engine facts 3 and 4: a native `auto` context menu is dismissed by its own pointer-up in Firefox and WebKit, and hiding a parent does not hide a manual child; managed mode also lets a controlled host refuse dismissal | Native `auto` for press menus and `manual` for context menus; two dismissal paths, and the explicit descendant closing stays |
| P-2 | `channels` option and the `data-ui-selection-mode` family of attributes: one independent selection channel per section or submenu, plus the root channel | The source gives every `Menu` and `MenuSection` its own selection props; the DOM has one element for the whole tree, so channels are keyed | Only the root channel: sections and submenus cannot hold independent selection (MENU-005 reduces) |
| P-3 | Items are native `<button>` or `<a href>` only | Native-first; Enter and Space are the browser's; the legacy menu already required buttons | Generic elements (`div`, `li`) through the press service's keyboard phases, as listbox 6.3 (about 10 more cases) |
| P-4 | Load-more is single-flight (listbox P-3) | MENU-012 requires it; the source calls on every intersecting report | Source behaviour: every report calls the host |
| P-5 | Loading and no-results announcements to the `status` part (listbox P-4) | K17 | Remove MENU-111 |
| P-6 | A `submenu` wrapper part, with the nested popup and the trigger item inside it, attached as one popover | One popover attachment needs one root with both parts; ARIA places the submenu popup next to its trigger | Ask the popover for `parts` (MN-03) |
| P-7 | A mouse or pen press on the trigger opens on **pointer down** | Source parity (open on mouse down, touch up) and the basis of press-drag-release | Open on click for every pointer; MENU-003 drag-release rows are removed |
| P-8 | Keys are unique across the whole tree, not per level | Selection channels and loaders are keyed by key; events carry it | Per-level uniqueness with level-qualified channel ids |
| P-9 | Hover focus follows real `pointermove` | MN-04 | `pointerenter` plus modality as listbox |
| P-10 | `ArrowRight` (LTR) on an already open submenu trigger focuses its first item | The source focuses the submenu element only, then needs one more key (SD-13) | Source behaviour |
| P-11 | Long-press description as `aria-description` on the trigger with the source string | D-030 precedent; the source's described-by node would need an injected element | Host-supplied or none (MN-05) |
| P-12 | `open(focus)` command and the `openSubmenus`, `isOpen`, `focusedKey`, `selectedKeys(channel?)` readouts | The source's `MenuTriggerState.open(focusStrategy)` and `RootMenuTriggerState.expandedKeysStack` | Commands `show()` and `hide()` only |
| P-13 | The transit corridor writes no style | The harness and the shared rules forbid unlisted writes; hover input is ignored in the machine instead | Own `pointer-events: none` on the parent popup, listed in 7.4 |

### 13.3 Source differences (orchestrator-classified, not user-approved)

| ID | Difference | Cases |
| --- | --- | --- |
| SD-1 | Keys are strings; numbers are coerced and `1` equals `"1"` (source `Key = string \| number`) | 005, 113 |
| SD-2 | Controlled open is intent plus request, observed visibility; dismissal is request-based (a controlled host can refuse it, which the source's fully controlled `isOpen` also allows); the close after a selection is requested with reason `command`; D-018 applies to a closed-by-platform surface | 006, 010, 102, 108 |
| SD-3 | `disabledKeys` is one tree-wide set, not per `Menu` | 003, 104 |
| SD-4 | No virtual focus, no Autocomplete integration, no virtualised menu (`isVirtualized`, `shouldUseVirtualFocus`, `keyboardDelegate`); `escapeKeyBehavior` is accepted and inert, as in the source for DOM focus | 109 |
| SD-5 | Selection changes are a cancelable `ui-value-request` plus a committed `ui-value-change` (source: one `onSelectionChange`; uncontrolled veto is new) | 005 |
| SD-6 | `autoFocus` is not an option: the opener's strategy decides (6.2); a menu cannot be told to focus `last` except through `open('last')` | 001, 002 |
| SD-7 | No router: link items rely on the browser; `routerOptions` is unsupported; no synthetic click for pointer activations | 004 |
| SD-8 | `selectionMode` and `selectionBehavior` render values are not projected (`aria-checked` and roles express the mode); Menu has only `toggle` behaviour | 005, 106 |
| SD-9 | No drag and drop (`allowsDragging`, `isDragging`, `isDropTarget`) | none |
| SD-10 | `data-has-submenu` becomes `aria-haspopup="menu"` and `data-open` becomes token `expanded` plus `aria-expanded` (semantic attributes are the selectors) | 007, 106 |
| SD-11 | The transit corridor ignores hover in the machine instead of writing `pointer-events: none` on the parent, so a deliberate click on a parent item still works during transit | 007 |
| SD-12 | A submenu trigger that opens a dialog (`type: 'dialog'`) is not supported | none |
| SD-13 | `ArrowRight` on an already open submenu trigger moves focus to the first item, not to the submenu element (P-10) | 007 |
| SD-14 | The source's menu popover is modal (outside content hidden, scrolling prevented, the dismissing press swallowed). Menu's is not: it writes no `aria-hidden`, `inert` or scroll lock, and the press that dismisses it reaches its target. The popover's modal mode would also contain Tab, which a menu must not (Tab closes) | 010 |
| SD-15 | Typeahead resets after 1000 ms like the source; the first Keel menu used 500 ms (B-12) | 002 |
| SD-16 | Section keys are required only for a section with its own channel (the source generates one) | 005 |
| SD-17 | `Collection` machinery, `idScope`, `addIdAndValue`, `dependencies`, `items`, `value` and render functions have no counterpart: the host renders keyed DOM | none |

### 13.4 Native equivalents and exclusions

Native: focus events (`focusin`, `focusout`), hover (`:hover`, `pointerenter`), key, pointer and touch listeners for the host's `on*` handlers, `<a>` link attributes, `dir`, `lang`, `hidden`, `inert`, the `aria-label` family, `id`. Excluded as framework or appearance: contexts, `render`, `slot`, `className`, `style`, render-prop functions, `routerOptions`, `suppressHydrationWarning`, the selection indicator's transition, `renderEmptyState` (replaced by the `empty` part). A Menu inside a Select or ComboBox popup is the consumer's composition, not part of this family.

### 13.5 What this draft relies on that the worker could not check

- The popover attaches and operates on a non-`ui-popover` root (a `submenu` wrapper, and the `ui-menu` element shared with the menu lifetime) and with `triggerAction: 'none'` on a trigger that is not a button (a context-menu region). The code reads that way; the first implementation step proves it.
- Two nested **manual** popovers, with the child inside the parent's popup, behave (focus, Escape, outside press, closing the child) as the popover's contract states for managed mode. Engine fact 4 was measured; the interaction with the managed Escape and outside-press listeners was not.
- `observeSentinel`'s root detection finds the popup as the scroll parent once the positioning service has written `max-height` and `overflow-y: auto`, and an `IntersectionObserver` on a sentinel inside a freshly opened popup reports on the first frame.
- Closing a popup during the `click` that follows a link activation can cancel the browser's navigation in some engine; the contract defers that close by one task (6.4) and a case proves it.
- A right click in WebKit and Firefox delivers `contextmenu` before the pointer-up, and Chromium on macOS delivers it at mouse down; the cases assert the end state, not the order.
- `touchscreen.tap` and `hasTouch` availability in Firefox (labelled twin otherwise).
- The Playwright `popup` event for a `target="_blank"` link works in WebKit; a modified click may not open a tab there (G-5).

### 13.6 Changes to existing Keel code and breaking changes

Existing files edited: `src/behaviours/menu/index.ts` (replaced), `src/elements/menu.ts` (replaced by a `UiElement` subclass), `src/react/menu.tsx` (bounded compatibility edit), and the Menu section of `docs/contracts.md` (the orchestrator updates the shared contract page at integration; the family documentation is `docs/components/menu.md`). `src/internal/position.ts` is untouched. The orchestrator adds the `exports` entries (they exist today) and no new state extension is needed.

**React adapter.** `MenuProps` keeps `label`, `items`, `trigger`, `className`, `triggerClassName`, `triggerVariant` and the legacy options. It narrows `MenuOptions` to `Pick<MenuOptions, 'disabled' | 'defaultOpen' | 'side' | 'align' | 'onOpenChange'> & { onAction?: (id: string) => void }` so no new React API appears, and wraps the action: `onAction: (detail) => props.onAction?.(detail.key)`. It additionally renders `data-ui-key={item.id}` next to `data-ui-item` (so React-rendered items satisfy the key rule without the alias). Strict Mode double attach keeps working because attach and destroy are idempotent and symmetric.

| ID | Old behaviour | New behaviour | Cases |
| --- | --- | --- | --- |
| B-1 | A mouse or pen press opened the menu on `click` (pointer up) | It opens on pointer down; touch, keyboard and assistive technology still open on the click | 001 |
| B-2 | The popup kept the host's `popover="auto"` and the platform dismissed it | The controller writes `popover="manual"` while attached (restored on destroy) and dismisses through requests | 108, 016, 101 |
| B-3 | `ui-action` detail was `{id}` on the root; direct `onAction(id)` | The detail is `{key, reason, element, href, modifiers}`, dispatched on the item (bubbles to the root); direct `onAction(detail)`; the React `onAction(id)` is adapted | 101, 110 |
| B-4 | Every item got `aria-disabled="true"` or `"false"` | `aria-disabled="true"` only when disabled | 101 |
| B-5 | Every item had `tabindex="-1"` | The focused item has `tabindex="0"` while open; the rest `-1` | 002 |
| B-6 | `hide()` did not restore focus | `hide()` closes through the popover, which restores focus to the trigger when the menu owned it | 001 |
| B-7 | Focus leaving the open menu did not close it | It closes (`closeOnFocusOut`, popover A-6) | 010 |
| B-8 | The trigger's click default was left alone | It is cancelled in `press` mode (no form submission) | 001 |
| B-9 | Items needed `data-ui-item`, unique within the menu | `data-ui-key` (alias `data-ui-item`), unique across the tree; native button or `a[href]` | 101, 113 |
| B-10 | `ui-open-change {open}` from the root only | `{open, level, key}`, and nested levels' changes also bubble to the root | 110 |
| B-11 | `value` and `input-value` attributes were observed (and had no effect) | They are not observed | 101 |
| B-12 | Typeahead reset after 500 ms and was case-insensitive only | 1000 ms, locale collator (accent-insensitive) | 002 |
| B-13 | An open menu stayed open when the page scrolled | It closes on a scroll of an ancestor of the trigger (popover A-8) | 010 |
| B-14 | Enter and Space on an item always closed | Space on a selectable item (single or multiple channel) does not close; Enter always does | 006 |
| B-15 | The popup was named only by the host | An unnamed popup is labelled by its trigger | 105 |
| B-16 | The element had no readiness projection | `data-ui-ready` | 014 |

### 13.7 Approval state

`contract-ready` is not set. Awaiting the orchestrator: decisions on MN-01 to MN-11, P-1 to P-13 and the classification of SD-1 to SD-17 and B-1 to B-16. The draft is complete enough to implement against once those are answered; nothing is silently approved.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit b2da0f8. These amendments override anything above that conflicts with them.

- **A-1 (MN-01).** Menu owns a new shared module `packages/design-system/src/internal/hover.ts` (added to your allowed paths): the pure `towardsSubmenu` corridor test and the `TRANSIT` constants exactly as you proposed, framework-free and DOM-read-free. Tooltip and preview-trigger will consume it; its interface is frozen once integrated. Timers and counters stay in each family's machine.
- **A-2 (MN-02).** Implemented centrally (decision D-050, POPOVER-116): `PopoverOptions.triggerAttributes` (default `true`); `false` leaves `aria-expanded`, `aria-controls`, `aria-haspopup`, `popovertarget` and `disabled` to the trigger's owner and restores earlier writes. Use it for the context-menu trigger and for submenu triggers whose host `disabled` must survive. G-9 is withdrawn.
- **A-3.** MN-03 (per-submenu popover attachments on `submenu` wrappers, innermost first), MN-06 (per-level scan and merge), MN-08, MN-09, MN-10 and MN-11 are confirmed as written.
- **A-4 (MN-04 declined).** `modality.ts` is unchanged; keep your menu-local `pointermove` hover rule (source useFocusVisible does not set pointer modality on move either).
- **A-5 (MN-05).** Port the `longPressMessage` string for every source locale into `src/behaviours/menu/strings.ts` with an Apache-2.0 attribution header, as for colour and drag-and-drop strings.
- **A-6 (MN-07 declined).** No `select` reason is added; the close after selection is a `command` request, recorded as a difference.
- **A-7 (modal source difference rejected).** Source parity: the root menu popover uses the popover family's modal mode (`nonModal: false`): focus containment, `hideOutside` and `preventScroll` while open, restored on close. Submenu popovers stay non-modal, as in the source. Menu's own Tab handling closes the menu before containment applies. The source's underlay that swallows the dismissing outside press is host rendering and not generated; that part remains a recorded difference. Add cases for outside content hidden while open and restored, document scroll prevented and restored, and Tab closing.
- **A-8.** P-1 to P-13 are accepted as orchestrator-classified Keel decisions; the remaining SD and all B-1 to B-16 are recorded compatibility differences and breaking changes, not user-approved deviations. Update the Menu section of `packages/design-system/docs/contracts.md` is the orchestrator's job at integration; put the migration notes in your `docs/components/menu.md`.
- **A-9.** Use `pointerPress`/`pointerPressAt` for pointer input (D-047); the harness warms up input and engines run in sequence in the full suite (D-048).
- **A-10.** Before implementing: delete your untracked draft of this contract, then `git merge --ff-only components/implementation` (or a normal merge if your branch already has merge commits) and confirm the hash.

## Orchestrator correction (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control, from the implementation report.

- **R2-1 (CI-1).** Fixed centrally (decision D-061): positioning stops clip checks at a fixed-position ancestor, so second-level submenus open. All MENU-006, MENU-007 and MENU-108 depth-2 cases pass on the integration tree in three engines.
- **R2-2 (CI-2).** The root menu is modal (A-7), and a modal popover prevents document scrolling, so no root dismissal with reason `scroll` exists. MENU-108 asserts that document scrolling raises no root request; MENU-010 covers the submenu scroll close.
- **R2-3 (CI-3, MENU-104).** A natively disabled item carries native `disabled` and the `disabled` token; `aria-disabled="true"` is written only for `disabledKeys` items.
- **R2-4.** CI-4 (popover toggle coalescing; see D-042), CI-5 (per-variant titles), the submenu trigger native `disabled` for `disabledKeys`, and the load-more machine remembering item arrival during loading are accepted as reported.
